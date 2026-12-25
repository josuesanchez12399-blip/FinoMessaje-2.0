import mqtt, { type MqttClient } from 'mqtt';
import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type {
  ChatMessage,
  GameSignalPacket,
  PinnedMsgInfo,
  ProfileData,
  TransportMode,
  UserStatusItem,
  WorkshopItem,
} from '../types';
import { CLIENT_ID, hashRoomKey, myKnownIds } from '../utils/media';

export const GLOBAL_MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

export const GLOBAL_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const CHUNK_SIZE = 12000;
const DIRECT_MQTT_LIMIT = 14000;
const MAX_CHUNKS_PER_MEDIA = 480; // ~5.7MB safety cap

export interface RtcSignalPacket {
  kind: 'rtc_offer' | 'rtc_answer' | 'rtc_ice' | 'rtc_hangup';
  room?: string;
  callId?: string;
  clientId?: string;
  callerName?: string;
  mode?: 'audio' | 'video';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  isGlobal?: boolean;
}

export interface DirectoryInboxPacket {
  kind:
    | 'friend_ping'
    | 'friend_request'
    | 'friend_remove'
    | 'group_invite'
    | 'group_leave'
    | 'dm_invite'
    | 'dm_request'
    | 'request_accept'
    | 'request_reject';
  reqId?: string;
  message?: string;
  fromId: string;
  fromName?: string;
  profile?: Partial<ProfileData> & { clientId: string };
  groupId?: string;
  groupName?: string;
  roomCode?: string;
  members?: { id: string; name: string }[];
  ts?: number;
}

export interface TransportCallbacks {
  onChatMessage: (msg: Partial<ChatMessage>) => void;
  onRemoteDelete: (msgId: string) => void;
  onRemotePin: (pkt: { id?: string; pinned?: boolean; senderName?: string; preview?: string }) => void;
  onPeerSignal: (data: Record<string, unknown>) => void;
  onRtcSignal: (pkt: RtcSignalPacket) => void;
  onGamePacket: (pkt: GameSignalPacket) => void;
  onPeerCall: (call: MediaConnection) => void;
  onConnectionChange: (state: {
    mqttConnected: boolean;
    globalSignalConnected: boolean;
    peerOpen: boolean;
    myPeerId: string;
  }) => void;
  onMediaTransferProgress?: (info: { msgId: string; ratio: number; direction: 'in' | 'out' }) => void;
  getRecentMessagesForSync: () => ChatMessage[];
  getMyProfilePayload: (includeMedia: boolean) => Record<string, unknown>;
}

export interface DirectoryCallbacks {
  onStatusChange: (statusText: string, connected: boolean) => void;
  onDirectoryPeer: (pid: string, data: Partial<ProfileData>) => void;
  onInboxPacket: (pkt: DirectoryInboxPacket) => void;
  onWorkshopItem?: (item: WorkshopItem) => void;
  onWorkshopDelete?: (authorId: string, itemId: string) => void;
  onStatusItem?: (status: UserStatusItem) => void;
  onStatusDelete?: (authorId: string, statusId: string) => void;
}

type GunChain = {
  get: (key: string) => GunChain;
  put: (val: unknown) => void;
  map: () => GunChain;
  on: (cb: (data: Record<string, unknown> | null, id: string) => void) => void;
  off: () => void;
};

interface ChunkAssembly {
  meta: Partial<ChatMessage>;
  total: number;
  parts: (string | null)[];
  received: number;
  updatedAt: number;
}

interface MediaChunkPacket {
  kind: 'media_chunk';
  room: string;
  clientId: string;
  msgId: string;
  idx: number;
  total: number;
  data: string;
  meta?: Partial<ChatMessage>;
  ts: number;
}

let gunInstance: GunChain | null = null;

async function ensureGunInstance(): Promise<GunChain | null> {
  if (gunInstance) return gunInstance;
  try {
    const mod = await import('gun');
    const GunCtor = (mod.default || mod) as unknown as (opts: {
      peers: string[];
      localStorage: boolean;
    }) => GunChain;
    if (typeof GunCtor === 'function') {
      gunInstance = GunCtor({
        peers: ['https://relay.peer.ooo/gun', 'https://peer.wallie.io/gun'],
        localStorage: false,
      });
    }
  } catch {
    // Gun fallback unavailable; MQTT + ntfy + PeerJS remain active
  }
  return gunInstance;
}

export class FinoTransportManager {
  private callbacks: TransportCallbacks;
  private dirCallbacks: DirectoryCallbacks;

  private room = '';
  private user = '';
  private mode: TransportMode = 'internet';

  private mqttClient: MqttClient | null = null;
  private mqttConnected = false;
  private mqttBrokerIdx = 0;
  private mqttTopicBase = '';

  private ntfyEventSource: EventSource | null = null;
  private ntfyTopic = '';
  private globalSignalConnected = false;

  private peer: Peer | null = null;
  private myPeerId = '';
  private peerDataConns = new Map<string, DataConnection>();
  private peerPendingMsgs = new Map<string, Record<string, unknown>[]>();

  private roomMessagesRef: GunChain | null = null;
  private roomPresenceRef: GunChain | null = null;

  private directoryMqttClient: MqttClient | null = null;
  private directoryConnected = false;
  private directoryBrokerIdx = 0;
  private lastDirCard: Record<string, unknown> | null = null;

  private localMeshChannel: BroadcastChannel | null = null;
  private presenceInterval: number | null = null;
  private offlinePresenceInterval: number | null = null;
  private chunkCleanupInterval: number | null = null;

  private incomingChunks = new Map<string, ChunkAssembly>();
  private workshopChunks = new Map<string, { total: number; parts: (string | null)[]; received: number; updatedAt: number }>();
  private statusChunks = new Map<string, { total: number; parts: (string | null)[]; received: number; updatedAt: number }>();
  private pendingInboxQueue: { topic: string; payload: string; retain: boolean; qos: 0 | 1 }[] = [];
  private lastProfileMediaSig = '';
  private pendingOutgoingQueue: { room: string; payload: ChatMessage }[] = [];
  private deliveredMediaReqIds = new Set<string>();

  constructor(callbacks: TransportCallbacks, dirCallbacks: DirectoryCallbacks) {
    this.callbacks = callbacks;
    this.dirCallbacks = dirCallbacks;
    this.chunkCleanupInterval = window.setInterval(() => {
      const cutoff = Date.now() - 120000;
      this.incomingChunks.forEach((entry, key) => {
        if (entry.updatedAt < cutoff) {
          this.incomingChunks.delete(key);
        }
      });
    }, 30000);
  }

  destroy() {
    this.leaveRoom();
    if (this.chunkCleanupInterval !== null) {
      window.clearInterval(this.chunkCleanupInterval);
      this.chunkCleanupInterval = null;
    }
    if (this.directoryMqttClient) {
      try {
        this.directoryMqttClient.end(true);
      } catch {
        // ignore
      }
      this.directoryMqttClient = null;
      this.directoryConnected = false;
    }
  }

  getMyPeerId() {
    return this.myPeerId;
  }

  isPeerOpen() {
    return Boolean(this.peer && this.peer.open);
  }

  isConnected(): boolean {
    if (this.mode === 'bluetooth') return true;
    return this.mqttConnected || this.globalSignalConnected || this.hasOpenPeerData();
  }

  private hasOpenPeerData(): boolean {
    let ok = false;
    this.peerDataConns.forEach((c) => {
      if (c.open) ok = true;
    });
    return ok;
  }

  private emitConnChange() {
    this.callbacks.onConnectionChange({
      mqttConnected: this.mqttConnected,
      globalSignalConnected: this.globalSignalConnected,
      peerOpen: Boolean(this.peer && this.peer.open),
      myPeerId: this.myPeerId,
    });
  }

  reconnectIfNeeded(cardPayload?: Record<string, unknown>) {
    if (cardPayload) this.lastDirCard = cardPayload;
    if (this.lastDirCard && (!this.directoryMqttClient || !this.directoryConnected)) {
      this.ensureDirectoryMqtt(this.lastDirCard, false);
    }
    if (!this.room || !this.usesNetworkRoom()) return;
    if (!this.mqttConnected) {
      this.connectMqttBroker(this.room);
    } else {
      this.broadcastProfile(true);
      this.flushPendingOutgoing();
    }
    if (!this.ntfyEventSource || this.ntfyEventSource.readyState === EventSource.CLOSED) {
      this.connectNtfyStream(this.room);
    }
    if (!this.peer || this.peer.destroyed) {
      this.setupPeerJS(this.room);
    }
  }

  // ---------- DIRECTORY & INBOX ----------
  ensureDirectoryMqtt(cardPayload: Record<string, unknown>, forceRefresh = false) {
    this.lastDirCard = cardPayload;
    if (this.directoryMqttClient && this.directoryConnected && !forceRefresh) return;
    this.dirCallbacks.onStatusChange('Conectando al directorio global de FinoMessage…', false);

    if (this.directoryMqttClient && this.directoryConnected) {
      if (forceRefresh) {
        this.publishDirectoryCard(cardPayload);
        this.dirCallbacks.onStatusChange('Directorio conectado · Actualizado.', true);
      }
      return;
    }

    if (this.directoryMqttClient) {
      try {
        this.directoryMqttClient.end(true);
      } catch {
        // ignore
      }
      this.directoryMqttClient = null;
    }

    try {
      const url = GLOBAL_MQTT_BROKERS[this.directoryBrokerIdx % GLOBAL_MQTT_BROKERS.length];
      const client = mqtt.connect(url, {
        clientId: `fmdir_${CLIENT_ID}_${Math.random().toString(36).slice(2, 6)}`,
        clean: true,
        connectTimeout: 7500,
        reconnectPeriod: 4500,
      });
      this.directoryMqttClient = client;

      const failoverTimer = window.setTimeout(() => {
        if (!this.directoryConnected && this.directoryMqttClient === client) {
          this.directoryBrokerIdx++;
          try {
            client.end(true);
          } catch {
            // ignore
          }
          this.directoryMqttClient = null;
          if (this.lastDirCard) {
            this.ensureDirectoryMqtt(this.lastDirCard, false);
          }
        }
      }, 7500);

      client.on('connect', () => {
        window.clearTimeout(failoverTimer);
        this.directoryConnected = true;
        client.subscribe('finomessage/global/v3/directory/#', { qos: 0 });
        client.subscribe(`finomessage/global/v2/inbox/${CLIENT_ID}`, { qos: 1 });
        client.subscribe(`finomessage/global/v2/inbox/${CLIENT_ID}/#`, { qos: 1 });
        client.subscribe('finomessage/global/v2/workshop/#', { qos: 0 });
        client.subscribe('finomessage/global/v2/workshop_chunks/#', { qos: 0 });
        client.subscribe('finomessage/global/v2/statuses/#', { qos: 0 });
        client.subscribe('finomessage/global/v2/status_chunks/#', { qos: 0 });
        // Clear legacy v2 retained directory entry once so old unverified users are purged
        try {
          client.publish(`finomessage/global/v2/directory/${CLIENT_ID}`, '', { retain: true, qos: 0 });
        } catch {
          // ignore
        }
        const activeCard = this.lastDirCard || cardPayload;
        if (activeCard && activeCard.profileCompleted) {
          this.publishDirectoryCard(activeCard);
        }
        this.flushPendingInboxQueue();
        this.dirCallbacks.onStatusChange(
          'Directorio global conectado · Mostrando usuarios verificados.',
          true
        );
      });

      client.on('message', (topic, payloadBuf) => {
        const rawStr = payloadBuf.toString();
        if (topic.startsWith('finomessage/global/v2/statuses/')) {
          const parts = topic.split('/');
          const authorId = parts[4] || '';
          const statusId = parts[5] || '';
          if (!rawStr) {
            if (authorId && statusId) this.dirCallbacks.onStatusDelete?.(authorId, statusId);
            return;
          }
        }
        if (!rawStr) return;
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(rawStr);
        } catch {
          return;
        }
        if (!data || typeof data !== 'object') return;
        if (topic.startsWith('finomessage/global/v3/directory/')) {
          const pid = String(data.clientId || '');
          const peerName = String(data.name || '').trim();
          const lower = peerName.toLowerCase();
          if (
            !pid ||
            myKnownIds.has(pid) ||
            !data.profileCompleted ||
            peerName.length < 2 ||
            lower === 'usuario' ||
            lower === 'user'
          ) {
            return;
          }
          this.dirCallbacks.onDirectoryPeer(pid, data as Partial<ProfileData>);
        } else if (
          topic === `finomessage/global/v2/inbox/${CLIENT_ID}` ||
          topic.startsWith(`finomessage/global/v2/inbox/${CLIENT_ID}/`)
        ) {
          this.dirCallbacks.onInboxPacket(data as unknown as DirectoryInboxPacket);
        } else if (topic.startsWith('finomessage/global/v2/workshop/')) {
          if (data.deleted && data.id) {
            this.dirCallbacks.onWorkshopDelete?.(String(data.authorId || ''), String(data.id));
          } else if (data.id && data.kind && data.title) {
            this.dirCallbacks.onWorkshopItem?.(data as unknown as WorkshopItem);
          }
        } else if (topic.startsWith('finomessage/global/v2/workshop_chunks/')) {
          this.handleWorkshopChunk(data);
        } else if (topic.startsWith('finomessage/global/v2/statuses/')) {
          if (data.id && data.authorId && Number(data.expiresAt) > Date.now()) {
            this.dirCallbacks.onStatusItem?.(data as unknown as UserStatusItem);
          } else if (data.id && data.authorId) {
            this.dirCallbacks.onStatusDelete?.(String(data.authorId), String(data.id));
          }
        } else if (topic.startsWith('finomessage/global/v2/status_chunks/')) {
          this.handleStatusChunk(data);
        }
      });

      client.on('close', () => {
        this.directoryConnected = false;
        this.dirCallbacks.onStatusChange('Reconectando directorio global…', false);
      });

      client.on('error', () => {
        this.directoryConnected = false;
        this.dirCallbacks.onStatusChange('Sin conexión al directorio global.', false);
      });
    } catch {
      this.dirCallbacks.onStatusChange('Sin conexión al directorio global.', false);
    }
  }

  publishDirectoryCard(cardPayload: Record<string, unknown>) {
    this.lastDirCard = cardPayload;
    if (!this.directoryMqttClient || !this.directoryConnected) return;
    const peerName = String(cardPayload.name || '').trim();
    const lower = peerName.toLowerCase();
    if (!cardPayload.profileCompleted || peerName.length < 2 || lower === 'usuario' || lower === 'user') {
      return;
    }
    try {
      this.directoryMqttClient.publish(
        `finomessage/global/v3/directory/${CLIENT_ID}`,
        JSON.stringify(cardPayload),
        { retain: true, qos: 0 }
      );
    } catch {
      // ignore
    }
  }

  clearDirectoryCard() {
    this.lastDirCard = null;
    if (!this.directoryMqttClient || !this.directoryConnected) return;
    try {
      this.directoryMqttClient.publish(`finomessage/global/v2/directory/${CLIENT_ID}`, '', { retain: true, qos: 0 });
      this.directoryMqttClient.publish(`finomessage/global/v3/directory/${CLIENT_ID}`, '', { retain: true, qos: 0 });
    } catch {
      // ignore
    }
  }

  private handleWorkshopChunk(chunk: Record<string, unknown>) {
    const itemId = String(chunk.itemId || '');
    const idx = Number(chunk.idx);
    const total = Number(chunk.total);
    if (!itemId || !Number.isInteger(idx) || !Number.isInteger(total) || total < 1 || total > MAX_CHUNKS_PER_MEDIA) {
      return;
    }
    if (this.workshopChunks.size > 24) {
      const now = Date.now();
      this.workshopChunks.forEach((v, k) => {
        if (now - v.updatedAt > 60000) this.workshopChunks.delete(k);
      });
    }
    let entry = this.workshopChunks.get(itemId);
    if (!entry || entry.total !== total) {
      entry = { total, parts: new Array(total).fill(null), received: 0, updatedAt: Date.now() };
      this.workshopChunks.set(itemId, entry);
    }
    if (entry.parts[idx] === null) {
      entry.parts[idx] = String(chunk.data || '');
      entry.received++;
    }
    entry.updatedAt = Date.now();
    if (entry.received >= entry.total) {
      const raw = entry.parts.join('');
      this.workshopChunks.delete(itemId);
      try {
        const parsed = JSON.parse(raw) as WorkshopItem;
        if (parsed && parsed.id && parsed.kind && parsed.title) {
          this.dirCallbacks.onWorkshopItem?.(parsed);
        }
      } catch {
        // ignore corrupted payload
      }
    }
  }

  publishWorkshopItem(item: WorkshopItem): boolean {
    if (!this.directoryMqttClient || !this.directoryConnected) return false;
    const json = JSON.stringify(item);
    try {
      if (json.length <= 16000) {
        this.directoryMqttClient.publish(
          `finomessage/global/v2/workshop/${item.kind}/${item.id}`,
          json,
          { retain: true, qos: 0 }
        );
        return true;
      }
      const total = Math.ceil(json.length / CHUNK_SIZE);
      if (total > MAX_CHUNKS_PER_MEDIA) return false;
      const sendBatch = (startIdx: number) => {
        if (!this.directoryMqttClient || !this.directoryConnected) return;
        const end = Math.min(total, startIdx + 3);
        for (let i = startIdx; i < end; i++) {
          const pkt = JSON.stringify({
            itemId: item.id,
            idx: i,
            total,
            data: json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          });
          this.directoryMqttClient.publish(
            `finomessage/global/v2/workshop_chunks/${item.id}/${i}`,
            pkt,
            { retain: false, qos: 0 }
          );
        }
        if (end < total) {
          window.setTimeout(() => sendBatch(end), 45);
        }
      };
      sendBatch(0);
      return true;
    } catch {
      return false;
    }
  }

  deleteWorkshopItem(kind: WorkshopItem['kind'], itemId: string, authorId: string): boolean {
    if (!this.directoryMqttClient || !this.directoryConnected) return false;
    try {
      const tombstone = JSON.stringify({ id: itemId, kind, authorId, deleted: true, updatedAt: Date.now() });
      this.directoryMqttClient.publish(
        `finomessage/global/v2/workshop/${kind}/${itemId}`,
        tombstone,
        { retain: true, qos: 0 }
      );
      return true;
    } catch {
      return false;
    }
  }

  private flushPendingInboxQueue() {
    if (!this.directoryMqttClient || !this.directoryConnected) return;
    while (this.pendingInboxQueue.length > 0) {
      const q = this.pendingInboxQueue.shift()!;
      try {
        this.directoryMqttClient.publish(q.topic, q.payload, {
          qos: q.qos,
          retain: q.retain,
        });
      } catch {
        // ignore
      }
    }
  }

  private handleStatusChunk(chunk: Record<string, unknown>) {
    const statusId = String(chunk.statusId || '');
    const idx = Number(chunk.idx);
    const total = Number(chunk.total);
    if (!statusId || !Number.isInteger(idx) || !Number.isInteger(total) || total < 1 || total > MAX_CHUNKS_PER_MEDIA) {
      return;
    }
    if (this.statusChunks.size > 30) {
      const now = Date.now();
      this.statusChunks.forEach((v, k) => {
        if (now - v.updatedAt > 120000) this.statusChunks.delete(k);
      });
    }
    let entry = this.statusChunks.get(statusId);
    if (!entry || entry.total !== total) {
      entry = { total, parts: new Array(total).fill(null), received: 0, updatedAt: Date.now() };
      this.statusChunks.set(statusId, entry);
    }
    if (entry.parts[idx] === null) {
      entry.parts[idx] = String(chunk.data || '');
      entry.received++;
    }
    entry.updatedAt = Date.now();
    if (entry.received >= entry.total) {
      const raw = entry.parts.join('');
      this.statusChunks.delete(statusId);
      try {
        const parsed = JSON.parse(raw) as UserStatusItem;
        if (parsed && parsed.id && parsed.authorId && Number(parsed.expiresAt) > Date.now()) {
          this.dirCallbacks.onStatusItem?.(parsed);
        }
      } catch {
        // ignore corrupted payload
      }
    }
  }

  publishStatusItem(status: UserStatusItem): boolean {
    if (!this.directoryMqttClient || !this.directoryConnected) {
      if (this.lastDirCard) this.ensureDirectoryMqtt(this.lastDirCard);
      const json = JSON.stringify(status);
      if (json.length <= 16000) {
        this.pendingInboxQueue.push({
          topic: `finomessage/global/v2/statuses/${status.authorId}/${status.id}`,
          payload: json,
          retain: true,
          qos: 0,
        });
        return true;
      }
      return false;
    }
    const json = JSON.stringify(status);
    try {
      if (json.length <= 16000) {
        this.directoryMqttClient.publish(
          `finomessage/global/v2/statuses/${status.authorId}/${status.id}`,
          json,
          { retain: true, qos: 0 }
        );
        return true;
      }
      const total = Math.ceil(json.length / CHUNK_SIZE);
      if (total > MAX_CHUNKS_PER_MEDIA) return false;
      const sendBatch = (startIdx: number) => {
        if (!this.directoryMqttClient || !this.directoryConnected) return;
        const end = Math.min(total, startIdx + 3);
        for (let i = startIdx; i < end; i++) {
          const pkt = JSON.stringify({
            statusId: status.id,
            idx: i,
            total,
            data: json.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          });
          this.directoryMqttClient.publish(
            `finomessage/global/v2/status_chunks/${status.authorId}/${status.id}/${i}`,
            pkt,
            { retain: true, qos: 0 }
          );
        }
        if (end < total) {
          window.setTimeout(() => sendBatch(end), 40);
        }
      };
      sendBatch(0);
      return true;
    } catch {
      return false;
    }
  }

  deleteStatusItem(authorId: string, statusId: string) {
    if (!this.directoryMqttClient || !this.directoryConnected) return;
    try {
      this.directoryMqttClient.publish(
        `finomessage/global/v2/statuses/${authorId}/${statusId}`,
        '',
        { retain: true, qos: 0 }
      );
    } catch {
      // ignore
    }
  }

  sendDirectInboxPacket(
    targetId: string,
    pkt: DirectoryInboxPacket,
    myCardPayload: Record<string, unknown>,
    opts?: { retain?: boolean; subtopic?: string }
  ) {
    if (!targetId) return;
    const topic = opts?.subtopic
      ? `finomessage/global/v2/inbox/${targetId}/${opts.subtopic}`
      : `finomessage/global/v2/inbox/${targetId}`;
    const payload = JSON.stringify(pkt);
    const retain = Boolean(opts?.retain);
    if (!this.directoryMqttClient || !this.directoryConnected) {
      this.pendingInboxQueue.push({ topic, payload, retain, qos: 1 });
      if (this.pendingInboxQueue.length > 40) this.pendingInboxQueue.shift();
      this.ensureDirectoryMqtt(myCardPayload);
      return;
    }
    try {
      this.directoryMqttClient.publish(topic, payload, { qos: 1, retain });
    } catch {
      this.pendingInboxQueue.push({ topic, payload, retain, qos: 1 });
    }
  }

  clearRetainedInboxRequest(targetId: string, reqId: string) {
    if (!this.directoryMqttClient || !this.directoryConnected || !targetId || !reqId) return;
    try {
      this.directoryMqttClient.publish(
        `finomessage/global/v2/inbox/${targetId}/req/${reqId}`,
        '',
        { qos: 1, retain: true }
      );
    } catch {
      // ignore
    }
  }

  // ---------- ROOM SESSION ----------
  enterRoom(
    room: string,
    user: string,
    mode: TransportMode,
    cardPayload: Record<string, unknown>
  ) {
    this.leaveRoom();
    this.room = room;
    this.user = user;
    this.mode = mode;
    this.lastDirCard = cardPayload;

    if (mode === 'internet' || mode === 'hotspot') {
      const rHash = hashRoomKey(room);
      this.mqttTopicBase = `finomessage/global/v2/${rHash}`;
      this.ntfyTopic = `finomessage_g2_${rHash}`;
      this.mqttBrokerIdx = 0;

      // Always open local BroadcastChannel too so same-device/local tabs work even without internet
      this.startLocalMeshChannel(room);
      this.connectMqttBroker(room);
      this.connectNtfyStream(room);
      this.setupPeerJS(room);
      this.ensureDirectoryMqtt(cardPayload);
      this.subscribeToGunRoom(room);
    } else {
      this.startLocalMeshChannel(room);
    }
  }

  leaveRoom() {
    if (this.roomPresenceRef) {
      try {
        this.roomPresenceRef.get(CLIENT_ID).put({
          clientId: CLIENT_ID,
          name: this.user,
          online: false,
          ts: Date.now(),
        });
      } catch {
        // ignore
      }
    }

    const oldClient = this.mqttClient;
    const oldTopic = this.mqttTopicBase;
    this.mqttClient = null;
    this.mqttConnected = false;
    this.globalSignalConnected = false;

    if (oldClient) {
      try {
        if (oldTopic) {
          oldClient.publish(
            `${oldTopic}/presence/${CLIENT_ID}`,
            JSON.stringify({ clientId: CLIENT_ID, online: false, ts: Date.now() }),
            { retain: true, qos: 0 },
            () => {
              try {
                oldClient.end(true);
              } catch {
                // ignore
              }
            }
          );
          window.setTimeout(() => {
            try {
              oldClient.end(true);
            } catch {
              // ignore
            }
          }, 180);
        } else {
          oldClient.end(true);
        }
      } catch {
        // ignore
      }
    }

    if (this.ntfyEventSource) {
      try {
        this.ntfyEventSource.close();
      } catch {
        // ignore
      }
      this.ntfyEventSource = null;
    }

    this.peerDataConns.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    this.peerDataConns.clear();
    this.peerPendingMsgs.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.myPeerId = '';

    if (this.roomMessagesRef) {
      try {
        this.roomMessagesRef.off();
      } catch {
        // ignore
      }
      this.roomMessagesRef = null;
    }
    if (this.roomPresenceRef) {
      try {
        this.roomPresenceRef.off();
      } catch {
        // ignore
      }
      this.roomPresenceRef = null;
    }

    if (this.localMeshChannel) {
      try {
        this.localMeshChannel.postMessage({
          kind: 'presence',
          room: this.room,
          clientId: CLIENT_ID,
          online: false,
          ts: Date.now(),
        });
        this.localMeshChannel.close();
      } catch {
        // ignore
      }
      this.localMeshChannel = null;
    }

    if (this.presenceInterval !== null) {
      window.clearInterval(this.presenceInterval);
      this.presenceInterval = null;
    }
    if (this.offlinePresenceInterval !== null) {
      window.clearInterval(this.offlinePresenceInterval);
      this.offlinePresenceInterval = null;
    }

    this.incomingChunks.clear();
    this.deliveredMediaReqIds.clear();
    this.room = '';
    this.emitConnChange();
  }

  private startLocalMeshChannel(room: string) {
    if (typeof BroadcastChannel === 'undefined') return;
    if (this.localMeshChannel) {
      try {
        this.localMeshChannel.close();
      } catch {
        // ignore
      }
    }
    const ch = new BroadcastChannel(`finomessage_local_mesh_${room}`);
    this.localMeshChannel = ch;
    ch.onmessage = (ev) => {
      const frame = ev.data;
      if (!frame || frame.room !== this.room || myKnownIds.has(String(frame.clientId || ''))) return;
      if (frame.kind === 'presence' || frame.kind === 'profile') {
        this.callbacks.onPeerSignal(frame);
      } else if (frame.kind === 'chat') {
        this.callbacks.onChatMessage(frame);
      } else if (frame.kind === 'media_chunk') {
        this.handleIncomingMediaChunk(frame as MediaChunkPacket);
      } else if (frame.kind === 'delete_msg') {
        this.callbacks.onRemoteDelete(String(frame.id || ''));
      } else if (frame.kind === 'pin_msg') {
        this.callbacks.onRemotePin(frame);
      } else if (typeof frame.kind === 'string' && frame.kind.startsWith('rtc_')) {
        this.callbacks.onRtcSignal(frame as RtcSignalPacket);
      } else if (typeof frame.kind === 'string' && frame.kind.startsWith('game_')) {
        this.callbacks.onGamePacket(frame as GameSignalPacket);
      }
    };

    const ping = () => {
      this.broadcastProfile(true);
    };
    window.setTimeout(ping, 60);
    if (this.offlinePresenceInterval !== null) {
      window.clearInterval(this.offlinePresenceInterval);
    }
    this.offlinePresenceInterval = window.setInterval(ping, 6000);
  }

  private usesNetworkRoom(): boolean {
    return this.mode === 'internet' || this.mode === 'hotspot';
  }

  private connectMqttBroker(room: string) {
    if (!this.usesNetworkRoom() || this.room !== room) return;
    if (this.mqttClient) {
      try {
        this.mqttClient.end(true);
      } catch {
        // ignore
      }
      this.mqttClient = null;
    }

    const url = GLOBAL_MQTT_BROKERS[this.mqttBrokerIdx % GLOBAL_MQTT_BROKERS.length];
    const topicBase = this.mqttTopicBase;
    const client = mqtt.connect(url, {
      clientId: `fm_${CLIENT_ID}_${Math.random().toString(36).slice(2, 6)}`,
      clean: true,
      connectTimeout: 8000,
      reconnectPeriod: 3500,
      will: {
        topic: `${topicBase}/presence/${CLIENT_ID}`,
        payload: JSON.stringify({ clientId: CLIENT_ID, online: false, ts: Date.now() }),
        qos: 0,
        retain: true,
      },
    });
    this.mqttClient = client;

    const failoverTimer = window.setTimeout(() => {
      if (
        !this.mqttConnected &&
        this.mqttClient === client &&
        this.usesNetworkRoom() &&
        this.room === room
      ) {
        this.mqttBrokerIdx++;
        this.connectMqttBroker(room);
      }
    }, 6500);

    client.on('connect', () => {
      window.clearTimeout(failoverTimer);
      if (this.room !== room || !this.usesNetworkRoom()) {
        client.end(true);
        return;
      }
      this.mqttConnected = true;
      this.globalSignalConnected = true;
      client.subscribe(`${topicBase}/#`, { qos: 1 }, () => {
        this.broadcastProfile(true);
        this.flushPendingOutgoing();
        try {
          client.publish(
            `${topicBase}/sync`,
            JSON.stringify({ kind: 'sync_req', clientId: CLIENT_ID }),
            { qos: 0 }
          );
        } catch {
          // ignore
        }
      });
      this.emitConnChange();
    });

    client.on('message', (topic, payloadBuf) => {
      if (this.room !== room) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(payloadBuf.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (topic.endsWith('/chat')) {
        if (msg.kind === 'delete_msg') this.callbacks.onRemoteDelete(String(msg.id || ''));
        else if (msg.kind === 'pin_msg') {
          this.callbacks.onRemotePin(msg as unknown as Partial<PinnedMsgInfo> & { pinned?: boolean });
        } else if (msg.kind === 'media_chunk') {
          this.handleIncomingMediaChunk(msg as unknown as MediaChunkPacket);
        } else {
          this.callbacks.onChatMessage(msg as Partial<ChatMessage>);
        }
      } else if (topic.endsWith('/media')) {
        if (msg.kind === 'media_chunk') {
          this.handleIncomingMediaChunk(msg as unknown as MediaChunkPacket);
        }
      } else if (topic.includes('/presence/')) {
        this.callbacks.onPeerSignal(msg);
      } else if (topic.endsWith('/sync')) {
        if (msg.clientId === CLIENT_ID) return;
        if (msg.kind === 'sync_req') {
          this.sendHistorySyncToRoom();
        } else if (msg.kind === 'history_sync' && Array.isArray(msg.messages)) {
          msg.messages.forEach((m) => this.callbacks.onChatMessage(m as Partial<ChatMessage>));
        } else if (msg.kind === 'media_req' && msg.msgId) {
          this.fulfillMediaRequest(String(msg.msgId));
        } else if (msg.kind === 'delete_msg') {
          this.callbacks.onRemoteDelete(String(msg.id || ''));
        } else if (msg.kind === 'pin_msg') {
          this.callbacks.onRemotePin(msg as unknown as Partial<PinnedMsgInfo> & { pinned?: boolean });
        }
      } else if (topic.endsWith('/rtc')) {
        if (msg.clientId === CLIENT_ID) return;
        this.callbacks.onRtcSignal(msg as unknown as RtcSignalPacket);
      } else if (topic.endsWith('/game')) {
        if (msg.clientId === CLIENT_ID) return;
        this.callbacks.onGamePacket(msg as unknown as GameSignalPacket);
      }
    });

    client.on('close', () => {
      this.mqttConnected = false;
      this.emitConnChange();
    });

    client.on('error', () => {
      this.mqttConnected = false;
      this.emitConnChange();
    });
  }

  private connectNtfyStream(room: string) {
    if (!this.usesNetworkRoom() || typeof EventSource === 'undefined' || !this.ntfyTopic) return;
    if (this.ntfyEventSource) {
      try {
        this.ntfyEventSource.close();
      } catch {
        // ignore
      }
    }
    const es = new EventSource(`https://ntfy.sh/${encodeURIComponent(this.ntfyTopic)}/sse?since=10m`);
    this.ntfyEventSource = es;

    es.onopen = () => {
      if (this.room !== room) return;
      this.globalSignalConnected = true;
      this.emitConnChange();
      const prof = this.callbacks.getMyProfilePayload(false);
      this.publishNtfyPacket({
        kind: 'presence',
        clientId: CLIENT_ID,
        name: prof.name,
        peerId: this.myPeerId,
        bio: prof.bio,
        online: true,
        ts: Date.now(),
      });
    };

    es.onerror = () => {
      if (!this.mqttConnected) {
        this.globalSignalConnected = false;
        this.emitConnChange();
      }
    };

    es.onmessage = (ev) => {
      if (this.room !== room) return;
      let outer: { event?: string; message?: string };
      try {
        outer = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!outer || outer.event !== 'message' || !outer.message) return;
      let pkt: Record<string, unknown>;
      try {
        pkt = JSON.parse(outer.message);
      } catch {
        return;
      }
      if (!pkt || myKnownIds.has(String(pkt.clientId || ''))) return;
      if (pkt.kind === 'chat') this.callbacks.onChatMessage(pkt as Partial<ChatMessage>);
      else if (pkt.kind === 'media_chunk') {
        this.handleIncomingMediaChunk(pkt as unknown as MediaChunkPacket);
      } else if (pkt.kind === 'delete_msg') this.callbacks.onRemoteDelete(String(pkt.id || ''));
      else if (pkt.kind === 'pin_msg') {
        this.callbacks.onRemotePin(pkt as unknown as Partial<PinnedMsgInfo> & { pinned?: boolean });
      } else if (pkt.kind === 'presence') this.callbacks.onPeerSignal(pkt);
      else if (typeof pkt.kind === 'string' && pkt.kind.startsWith('rtc_')) {
        this.callbacks.onRtcSignal(pkt as unknown as RtcSignalPacket);
      } else if (typeof pkt.kind === 'string' && pkt.kind.startsWith('game_')) {
        this.callbacks.onGamePacket(pkt as unknown as GameSignalPacket);
      }
    };
  }

  private publishNtfyPacket(obj: Record<string, unknown>) {
    if (!this.ntfyTopic) return;
    const body = JSON.stringify(obj);
    if (body.length > 3500) return;
    fetch(`https://ntfy.sh/${encodeURIComponent(this.ntfyTopic)}`, {
      method: 'POST',
      body,
    }).catch(() => {});
  }

  private async subscribeToGunRoom(room: string) {
    const gun = await ensureGunInstance();
    if (this.room !== room || !this.usesNetworkRoom()) return;
    if (gun) {
      const roomNode = gun.get('finomessage_rooms_v2').get(room);
      this.roomMessagesRef = roomNode.get('messages');
      this.roomPresenceRef = roomNode.get('presence');

      this.roomMessagesRef.map().on((data, id) => {
        if (!data || typeof data !== 'object' || !data.ts) return;
        const msgObj: Partial<ChatMessage> = {
          ...(data as Partial<ChatMessage>),
          id,
        };
        if (typeof data.giftJson === 'string' && data.giftJson) {
          try {
            msgObj.gift = JSON.parse(data.giftJson);
          } catch {
            // ignore
          }
        }
        this.callbacks.onChatMessage(msgObj);
      });

      this.roomPresenceRef.map().on((data, id) => {
        if (!data || typeof data !== 'object' || myKnownIds.has(id)) return;
        const ts = Number(data.ts || 0);
        if (data.online && Date.now() - ts < 45000) {
          this.callbacks.onPeerSignal({ ...data, clientId: id });
        } else {
          this.callbacks.onPeerSignal({ clientId: id, online: false });
        }
      });
    }

    const publishPresence = () => {
      this.broadcastProfile(false);
    };
    publishPresence();
    if (this.presenceInterval !== null) window.clearInterval(this.presenceInterval);
    this.presenceInterval = window.setInterval(publishPresence, 12000);
  }

  private setupPeerJS(room: string) {
    const safeRoom = room.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'sala';
    this.myPeerId = `fm-${safeRoom}-${CLIENT_ID.replace(/[^a-z0-9]/gi, '').slice(0, 12)}`;
    try {
      const peer = new Peer(this.myPeerId, {
        debug: 0,
        config: { iceServers: GLOBAL_ICE_SERVERS },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.room !== room) return;
        this.emitConnChange();
        this.broadcastProfile(true);
        this.flushPendingOutgoing();
      });

      peer.on('connection', (conn) => this.bindPeerDataConnection(conn));

      peer.on('call', (call) => {
        this.callbacks.onPeerCall(call);
      });

      peer.on('error', () => {
        // Keep MQTT + ntfy fallback signaling working
      });
    } catch {
      // Ignore PeerJS init error
    }
  }

  private bindPeerDataConnection(conn: DataConnection) {
    if (!conn || !conn.peer) return;
    this.peerDataConns.set(conn.peer, conn);
    conn.on('open', () => {
      const pending = this.peerPendingMsgs.get(conn.peer);
      if (pending && pending.length) {
        pending.forEach((p) => {
          try {
            conn.send(p);
          } catch {
            // ignore
          }
        });
        this.peerPendingMsgs.delete(conn.peer);
      }
      this.sendHistorySyncToRoom();
      this.emitConnChange();
    });
    conn.on('data', (raw) => {
      const d = raw as Record<string, unknown>;
      if (!d || typeof d !== 'object') return;
      if (d.kind === 'chat' && d.payload) {
        this.callbacks.onChatMessage(d.payload as Partial<ChatMessage>);
      } else if (d.kind === 'media_chunk') {
        this.handleIncomingMediaChunk(d as unknown as MediaChunkPacket);
      } else if (d.kind === 'history_sync' && Array.isArray(d.messages)) {
        d.messages.forEach((m) => this.callbacks.onChatMessage(m as Partial<ChatMessage>));
      } else if (d.kind === 'delete_msg') {
        this.callbacks.onRemoteDelete(String(d.id || ''));
      } else if (d.kind === 'pin_msg') {
        this.callbacks.onRemotePin(d as unknown as Partial<PinnedMsgInfo> & { pinned?: boolean });
      } else if (typeof d.kind === 'string' && d.kind.startsWith('rtc_')) {
        if (d.clientId === CLIENT_ID) return;
        this.callbacks.onRtcSignal(d as unknown as RtcSignalPacket);
      } else if (typeof d.kind === 'string' && d.kind.startsWith('game_')) {
        if (d.clientId === CLIENT_ID) return;
        this.callbacks.onGamePacket(d as unknown as GameSignalPacket);
      }
    });
    conn.on('close', () => {
      this.peerDataConns.delete(conn.peer);
      this.peerPendingMsgs.delete(conn.peer);
      this.emitConnChange();
    });
    conn.on('error', () => {
      this.peerDataConns.delete(conn.peer);
      this.peerPendingMsgs.delete(conn.peer);
    });
  }

  private sendToAllPeerConns(pkt: Record<string, unknown>) {
    this.peerDataConns.forEach((conn, peerId) => {
      if (conn.open) {
        try {
          conn.send(pkt);
        } catch {
          // ignore
        }
      } else {
        const q = this.peerPendingMsgs.get(peerId) || [];
        if (q.length < 40) {
          q.push(pkt);
          this.peerPendingMsgs.set(peerId, q);
        }
      }
    });
  }

  connectPeerData(targetPeerId: string) {
    if (
      !this.peer ||
      !this.peer.open ||
      !targetPeerId ||
      targetPeerId === this.myPeerId ||
      this.peerDataConns.has(targetPeerId)
    ) {
      return;
    }
    try {
      const conn = this.peer.connect(targetPeerId, { reliable: true });
      this.bindPeerDataConnection(conn);
    } catch {
      // ignore
    }
  }

  createPeerMediaCall(
    targetPeerId: string,
    stream: MediaStream,
    metadata: { callerName: string; mode: 'audio' | 'video'; callId?: string }
  ): MediaConnection | null {
    if (!this.peer || !this.peer.open || !targetPeerId || targetPeerId === this.myPeerId) {
      return null;
    }
    try {
      return this.peer.call(targetPeerId, stream, { metadata });
    } catch {
      return null;
    }
  }

  broadcastProfile(includeMedia = true) {
    if (!this.room) return;
    const profPayload: Record<string, unknown> = {
      ...this.callbacks.getMyProfilePayload(includeMedia),
      kind: 'profile',
      room: this.room,
      clientId: CLIENT_ID,
      peerId: this.myPeerId,
      online: true,
      ts: Date.now(),
    };

    if (this.localMeshChannel) {
      try {
        this.localMeshChannel.postMessage(profPayload);
      } catch {
        // ignore
      }
    }

    if (this.usesNetworkRoom()) {
      const json = JSON.stringify(profPayload);
      const avatarStr = typeof profPayload.avatarData === 'string' ? profPayload.avatarData : '';
      const bannerStr = typeof profPayload.bannerData === 'string' ? profPayload.bannerData : '';
      const tooBig = json.length > 26000;
      if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
        try {
          if (!tooBig) {
            this.mqttClient.publish(`${this.mqttTopicBase}/presence/${CLIENT_ID}`, json, {
              retain: true,
              qos: 0,
            });
          } else {
            const light = JSON.stringify({
              ...this.callbacks.getMyProfilePayload(false),
              kind: 'profile',
              room: this.room,
              clientId: CLIENT_ID,
              peerId: this.myPeerId,
              online: true,
              ts: Date.now(),
            });
            this.mqttClient.publish(`${this.mqttTopicBase}/presence/${CLIENT_ID}`, light, {
              retain: true,
              qos: 0,
            });
          }
        } catch {
          // ignore
        }
      }
      if (includeMedia && tooBig) {
        const sig = `${this.room}:${avatarStr.length}:${avatarStr.slice(-16)}:${bannerStr.length}:${bannerStr.slice(-16)}`;
        if (sig !== this.lastProfileMediaSig) {
          this.lastProfileMediaSig = sig;
          if (avatarStr.length > 100) {
            this.sendProfileMediaChunked('avatar', avatarStr, Boolean(profPayload.avatarIsVideo));
          }
          if (bannerStr.length > 100) {
            this.sendProfileMediaChunked('banner', bannerStr, Boolean(profPayload.bannerIsVideo));
          }
        }
      }
      this.publishNtfyPacket({
        kind: 'presence',
        clientId: CLIENT_ID,
        name: profPayload.name,
        bio: profPayload.bio,
        peerId: this.myPeerId,
        online: true,
        ts: Date.now(),
      });
      if (this.roomPresenceRef && includeMedia) {
        try {
          this.roomPresenceRef.get(CLIENT_ID).put({
            clientId: CLIENT_ID,
            name: profPayload.name,
            peerId: this.myPeerId,
            bio: profPayload.bio,
            avatarData:
              String(profPayload.avatarData || '').length < 30000
                ? profPayload.avatarData || ''
                : '',
            avatarPulse: profPayload.avatarPulse || false,
            bannerMode: profPayload.bannerMode || 'anim-aurora',
            framePreset: profPayload.framePreset || 'none',
            customFrameColor: profPayload.customFrameColor || '#f5f5f7',
            customFrameStyle: profPayload.customFrameStyle || 'solid',
            customFrameWidth: profPayload.customFrameWidth || '4px',
            musicJson: JSON.stringify(profPayload.music || {}),
            gameJson: JSON.stringify(profPayload.game || {}),
            statsJson: JSON.stringify(profPayload.stats || {}),
            online: true,
            ts: Date.now(),
          });
        } catch {
          // ignore
        }
      }
    }
  }

  // ---------- CHUNKED MEDIA ENGINE ----------
  private handleIncomingMediaChunk(chunk: MediaChunkPacket) {
    if (!chunk || !chunk.msgId || myKnownIds.has(String(chunk.clientId || ''))) return;
    const total = Number(chunk.total || 0);
    const idx = Number(chunk.idx || 0);
    if (total <= 0 || total > MAX_CHUNKS_PER_MEDIA || idx < 0 || idx >= total) return;

    let entry = this.incomingChunks.get(chunk.msgId);
    if (!entry) {
      entry = {
        meta: chunk.meta || { id: chunk.msgId },
        total,
        parts: new Array(total).fill(null),
        received: 0,
        updatedAt: Date.now(),
      };
      this.incomingChunks.set(chunk.msgId, entry);
    }
    if (chunk.meta && !entry.meta.senderId) {
      entry.meta = { ...entry.meta, ...chunk.meta };
    }
    if (entry.parts[idx] === null) {
      entry.parts[idx] = String(chunk.data || '');
      entry.received++;
    }
    entry.updatedAt = Date.now();

    this.callbacks.onMediaTransferProgress?.({
      msgId: chunk.msgId,
      ratio: Math.min(1, entry.received / entry.total),
      direction: 'in',
    });

    if (entry.received >= entry.total) {
      const fullJson = entry.parts.join('');
      this.incomingChunks.delete(chunk.msgId);
      try {
        const assembled = JSON.parse(fullJson) as Record<string, unknown>;
        if (assembled && assembled.kind === 'profile_media' && assembled.clientId) {
          this.callbacks.onPeerSignal(assembled);
        } else if (assembled && assembled.id) {
          this.callbacks.onChatMessage(assembled as Partial<ChatMessage>);
        }
      } catch {
        // corrupted chunk set; ignore safely
      }
    }
  }

  private sendProfileMediaChunked(field: 'avatar' | 'banner', dataUrl: string, isVideo: boolean) {
    if (!this.room || !dataUrl) return;
    const msgId = `pm_${CLIENT_ID}_${field}_${Date.now().toString(36)}`;
    const envelope = JSON.stringify({
      kind: 'profile_media',
      room: this.room,
      clientId: CLIENT_ID,
      field,
      isVideo,
      dataUrl,
      ts: Date.now(),
    });
    const total = Math.ceil(envelope.length / CHUNK_SIZE);
    if (total > MAX_CHUNKS_PER_MEDIA) return;
    const sendBatch = (startIdx: number) => {
      if (!this.room) return;
      const end = Math.min(total, startIdx + 3);
      for (let i = startIdx; i < end; i++) {
        const pkt: MediaChunkPacket = {
          kind: 'media_chunk',
          room: this.room,
          clientId: CLIENT_ID,
          msgId,
          idx: i,
          total,
          data: envelope.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          ts: Date.now(),
        };
        const pktStr = JSON.stringify(pkt);
        if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
          try {
            this.mqttClient.publish(`${this.mqttTopicBase}/media`, pktStr, { qos: 0 });
          } catch {
            // ignore
          }
        }
        this.sendToAllPeerConns(pkt as unknown as Record<string, unknown>);
      }
      if (end < total) {
        window.setTimeout(() => sendBatch(end), 45);
      }
    };
    sendBatch(0);
  }

  private fulfillMediaRequest(msgId: string) {
    if (this.deliveredMediaReqIds.has(msgId)) return;
    const list = this.callbacks.getRecentMessagesForSync();
    const target = list.find((m) => m.id === msgId);
    if (!target) return;
    this.deliveredMediaReqIds.add(msgId);
    window.setTimeout(() => this.deliveredMediaReqIds.delete(msgId), 15000);
    this.sendChunkedNetworkPayload(target);
  }

  private sendChunkedNetworkPayload(payload: ChatMessage) {
    const jsonStr = JSON.stringify(payload);
    if (jsonStr.length <= DIRECT_MQTT_LIMIT) {
      if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
        try {
          this.mqttClient.publish(`${this.mqttTopicBase}/chat`, jsonStr, { qos: 1 });
        } catch {
          // ignore
        }
      }
      this.sendToAllPeerConns({ kind: 'chat', payload });
      this.publishNtfyPacket({ kind: 'chat', clientId: CLIENT_ID, ...payload });
      return;
    }

    const total = Math.ceil(jsonStr.length / CHUNK_SIZE);
    if (total > MAX_CHUNKS_PER_MEDIA) return;

    const meta: Partial<ChatMessage> = {
      id: payload.id,
      senderId: payload.senderId,
      senderName: payload.senderName,
      ts: payload.ts,
    };

    const sendBatch = (startIdx: number) => {
      if (!this.room && !this.hasOpenPeerData()) return;
      const batchEnd = Math.min(total, startIdx + 3);
      for (let i = startIdx; i < batchEnd; i++) {
        const slice = jsonStr.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        const pkt: MediaChunkPacket = {
          kind: 'media_chunk',
          room: this.room,
          clientId: CLIENT_ID,
          msgId: payload.id,
          idx: i,
          total,
          data: slice,
          meta: i === 0 ? meta : undefined,
          ts: payload.ts,
        };
        const pktStr = JSON.stringify(pkt);
        if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
          try {
            this.mqttClient.publish(`${this.mqttTopicBase}/media`, pktStr, { qos: 1 });
          } catch {
            // ignore
          }
        }
        this.sendToAllPeerConns(pkt as unknown as Record<string, unknown>);
      }
      this.callbacks.onMediaTransferProgress?.({
        msgId: payload.id,
        ratio: batchEnd / total,
        direction: 'out',
      });
      if (batchEnd < total) {
        window.setTimeout(() => sendBatch(batchEnd), 45);
      }
    };

    sendBatch(0);
  }

  private flushPendingOutgoing() {
    if (!this.pendingOutgoingQueue.length || !this.room) return;
    const toSend = this.pendingOutgoingQueue.filter((q) => q.room === this.room);
    this.pendingOutgoingQueue = this.pendingOutgoingQueue.filter((q) => q.room !== this.room);
    toSend.forEach((item, idx) => {
      window.setTimeout(() => {
        this.sendChunkedNetworkPayload(item.payload);
      }, idx * 140);
    });
  }

  sendHistorySyncToRoom() {
    if (!this.usesNetworkRoom()) return;
    const recent = this.callbacks.getRecentMessagesForSync();
    if (!recent.length) return;

    // 1. Send lightweight messages (text/gifts/deleted) in small batches
    const lightMsgs: ChatMessage[] = [];
    const mediaMsgs: ChatMessage[] = [];
    recent.forEach((m) => {
      const sz = JSON.stringify(m).length;
      if (sz <= 4000) lightMsgs.push(m);
      else mediaMsgs.push(m);
    });

    if (lightMsgs.length) {
      const packet = JSON.stringify({
        kind: 'history_sync',
        clientId: CLIENT_ID,
        room: this.room,
        messages: lightMsgs.slice(-25),
      });
      if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
        try {
          this.mqttClient.publish(`${this.mqttTopicBase}/sync`, packet, { qos: 0 });
        } catch {
          // ignore
        }
      }
      this.sendToAllPeerConns({
        kind: 'history_sync',
        clientId: CLIENT_ID,
        messages: lightMsgs.slice(-25),
      });
    }

    // 2. Send up to 6 most recent media messages individually via chunking so broker never drops them
    mediaMsgs.slice(-6).forEach((m, idx) => {
      window.setTimeout(() => {
        this.sendChunkedNetworkPayload(m);
      }, 260 + idx * 380);
    });
  }

  sendChatMessage(payload: ChatMessage): boolean {
    let deliveredAny = false;

    // Always broadcast directly to local BroadcastChannel (lossless for offline tabs!)
    if (this.localMeshChannel) {
      try {
        this.localMeshChannel.postMessage({
          kind: 'chat',
          room: this.room,
          ...payload,
        });
        deliveredAny = true;
      } catch {
        // ignore
      }
    }

    if (this.usesNetworkRoom()) {
      const canSendNet =
        this.mqttConnected || this.hasOpenPeerData() || this.globalSignalConnected;
      if (canSendNet) {
        this.sendChunkedNetworkPayload(payload);
        deliveredAny = true;
      } else {
        // Queue for automatic flush once online/reconnected
        this.pendingOutgoingQueue.push({ room: this.room, payload });
        if (this.pendingOutgoingQueue.length > 35) {
          this.pendingOutgoingQueue.shift();
        }
      }

      // Mirror lightweight metadata / small images to Gun as extra redundancy
      if (this.roomMessagesRef) {
        try {
          const safeImg = (payload.image || '').length < 28000 ? payload.image : '';
          const safeSticker = (payload.sticker || '').length < 28000 ? payload.sticker : '';
          const safeAudio = (payload.audio || '').length < 28000 ? payload.audio : '';
          this.roomMessagesRef.get(payload.id).put({
            senderId: payload.senderId,
            senderName: payload.senderName,
            text: payload.text || '',
            image: safeImg,
            sticker: safeSticker,
            audio: safeAudio,
            audioDuration: payload.audioDuration || 0,
            giftJson: payload.gift ? JSON.stringify(payload.gift) : '',
            isSystem: Boolean(payload.isSystem),
            replyToJson: payload.replyTo ? JSON.stringify(payload.replyTo) : '',
            ts: payload.ts,
          });
        } catch {
          // ignore
        }
      }
    }
    return deliveredAny;
  }

  forwardToArbitraryRoom(targetRoom: string, payload: ChatMessage) {
    const rHash = hashRoomKey(targetRoom);
    const topicBase = `finomessage/global/v2/${rHash}`;
    const jsonStr = JSON.stringify(payload);
    const activeClient =
      this.mqttClient && this.mqttConnected
        ? this.mqttClient
        : this.directoryMqttClient && this.directoryConnected
          ? this.directoryMqttClient
          : null;

    if (activeClient) {
      try {
        if (jsonStr.length <= DIRECT_MQTT_LIMIT) {
          activeClient.publish(`${topicBase}/chat`, jsonStr, { qos: 1 });
        } else {
          const total = Math.ceil(jsonStr.length / CHUNK_SIZE);
          if (total <= MAX_CHUNKS_PER_MEDIA) {
            for (let i = 0; i < total; i++) {
              const pkt: MediaChunkPacket = {
                kind: 'media_chunk',
                room: targetRoom,
                clientId: CLIENT_ID,
                msgId: payload.id,
                idx: i,
                total,
                data: jsonStr.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
                meta: i === 0 ? { id: payload.id, senderId: payload.senderId, senderName: payload.senderName, ts: payload.ts } : undefined,
                ts: payload.ts,
              };
              activeClient.publish(`${topicBase}/media`, JSON.stringify(pkt), { qos: 1 });
            }
          }
        }
      } catch {
        // ignore
      }
    }

    // Also try BroadcastChannel for same-device cross-tab scheduled delivery
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const tmp = new BroadcastChannel(`finomessage_local_mesh_${targetRoom}`);
        tmp.postMessage({ kind: 'chat', room: targetRoom, ...payload });
        window.setTimeout(() => tmp.close(), 120);
      } catch {
        // ignore
      }
    }

    if (jsonStr.length <= 3500) {
      fetch(`https://ntfy.sh/${encodeURIComponent(`finomessage_g2_${rHash}`)}`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'chat', clientId: CLIENT_ID, ...payload }),
      }).catch(() => {});
    }
  }

  broadcastControlPacket(pkt: Record<string, unknown>, deleteGunMsg?: ChatMessage) {
    if (this.localMeshChannel) {
      try {
        this.localMeshChannel.postMessage(pkt);
      } catch {
        // ignore
      }
    }

    const jsonStr = JSON.stringify(pkt);
    if (this.usesNetworkRoom()) {
      if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
        try {
          this.mqttClient.publish(`${this.mqttTopicBase}/chat`, jsonStr, { qos: 1 });
        } catch {
          // ignore
        }
      }
      this.sendToAllPeerConns(pkt);
      this.publishNtfyPacket(pkt);
      if (deleteGunMsg && this.roomMessagesRef) {
        try {
          this.roomMessagesRef.get(deleteGunMsg.id).put({
            senderId: deleteGunMsg.senderId,
            senderName: deleteGunMsg.senderName,
            text: '',
            image: '',
            sticker: '',
            audio: '',
            deletedForAll: true,
            ts: deleteGunMsg.ts,
          });
        } catch {
          // ignore
        }
      }
    }
  }

  publishRtcSignal(pkt: RtcSignalPacket) {
    const tagged: RtcSignalPacket = { ...pkt, room: this.room, clientId: CLIENT_ID };
    if (this.localMeshChannel) {
      try {
        this.localMeshChannel.postMessage(tagged);
      } catch {
        // ignore
      }
    }

    if (this.usesNetworkRoom()) {
      const json = JSON.stringify(tagged);
      if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
        try {
          this.mqttClient.publish(`${this.mqttTopicBase}/rtc`, json, { qos: 1 });
        } catch {
          // ignore
        }
      }
      this.sendToAllPeerConns(tagged as unknown as Record<string, unknown>);
      this.publishNtfyPacket(tagged as unknown as Record<string, unknown>);
    }
  }

  publishGamePacket(pkt: GameSignalPacket) {
    if (this.localMeshChannel) {
      try {
        this.localMeshChannel.postMessage(pkt);
      } catch {
        // ignore
      }
    }

    if (this.usesNetworkRoom()) {
      const isHighFreq = pkt.kind === 'game_kart_pos';
      const json = JSON.stringify(pkt);
      if (this.mqttClient && this.mqttConnected && this.mqttTopicBase) {
        try {
          this.mqttClient.publish(`${this.mqttTopicBase}/game`, json, { qos: isHighFreq ? 0 : 1 });
        } catch {
          // ignore
        }
      }
      this.sendToAllPeerConns(pkt as unknown as Record<string, unknown>);
      // Skip ntfy.sh for high-frequency kart position packets to avoid rate-limiting
      if (!isHighFreq) {
        this.publishNtfyPacket(pkt as unknown as Record<string, unknown>);
      }
    }
  }
}
