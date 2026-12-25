import type { ChatMessage } from '../types';

export const STORAGE_TUTORIAL = 'finomessage_tutorial_seen_v3';
export const STORAGE_NAME = 'finomessage_username_v1';
export const STORAGE_ROOM = 'finomessage_last_room_v1';
export const STORAGE_DEVICE_ID = 'finomessage_device_id_v1';
export const STORAGE_LEGACY_IDS = 'finomessage_legacy_cids_v1';

export const CLIENT_ID: string = (() => {
  try {
    let id = localStorage.getItem(STORAGE_DEVICE_ID);
    if (!id) {
      id =
        sessionStorage.getItem('fm_cid') ||
        'fm_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
      localStorage.setItem(STORAGE_DEVICE_ID, id);
    }
    return id;
  } catch {
    return 'fm_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
  }
})();

export const myKnownIds = new Set<string>([CLIENT_ID]);
try {
  const legacy = JSON.parse(localStorage.getItem(STORAGE_LEGACY_IDS) || '[]');
  if (Array.isArray(legacy)) {
    legacy.forEach((x) => {
      if (typeof x === 'string' && x) myKnownIds.add(x);
    });
  }
  const sess = sessionStorage.getItem('fm_cid');
  if (sess) myKnownIds.add(sess);
  localStorage.setItem(STORAGE_LEGACY_IDS, JSON.stringify(Array.from(myKnownIds).slice(-8)));
} catch {
  // ignore storage errors
}

export function sanitizeRoom(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
}

export function hashRoomKey(room: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < room.length; i++) {
    const c = room.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36);
  const part2 = (h2 >>> 0).toString(36);
  return `${room.replace(/[^a-z0-9]/g, '').slice(0, 12)}_${part1}${part2}`;
}

export function computeDmRoomCode(peerId: string): string {
  const pair = [CLIENT_ID, peerId]
    .map((s) => s.replace(/[^a-z0-9]/gi, '').slice(-8))
    .sort();
  return sanitizeRoom(`dm_${pair[0]}_${pair[1]}`);
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatChatTimeShort(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
}

export function formatSecondsMmSs(sec: number): string {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function getMessagePreviewLabel(msg?: Partial<ChatMessage> | null): string {
  if (!msg) return '';
  if (msg.deletedForAll) return '🚫 Mensaje eliminado';
  if (msg.gift) return `🎁 ${msg.gift.title?.trim() || 'Caja de regalo'}`;
  if (msg.text) return msg.text;
  if (msg.image) return '📷 Foto';
  if (msg.video) return '🎥 Video';
  if (msg.audio) return '🎤 Nota de voz';
  if (msg.sticker && msg.stickerAudio) return '🔊 Sticker sonoro';
  if (msg.sticker) return '✨ Sticker';
  return 'Mensaje';
}

export function formatScheduledDateTime(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Hoy ${time}`;
  const tmr = new Date(now);
  tmr.setDate(tmr.getDate() + 1);
  if (d.toDateString() === tmr.toDateString()) return `Mañana ${time}`;
  return `${d.toLocaleDateString([], { day: '2-digit', month: '2-digit' })} ${time}`;
}

export function getSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/webm',
  ];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      // ignore
    }
  }
  return '';
}

const blobUrlCache = new Map<string, string>();

export function dataUrlToBlobUrl(dataUrl: string): string {
  if (!dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
  const cached = blobUrlCache.get(dataUrl);
  if (cached) return cached;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return dataUrl;
    const header = dataUrl.slice(5, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const isBase64 = header.includes(';base64');
    const mime = header.split(';')[0] || 'application/octet-stream';
    if (!isBase64) return dataUrl;
    const binary = atob(body);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    if (blobUrlCache.size > 48) {
      const oldestKey = blobUrlCache.keys().next().value;
      if (oldestKey) {
        const oldestUrl = blobUrlCache.get(oldestKey);
        if (oldestUrl) {
          try {
            URL.revokeObjectURL(oldestUrl);
          } catch {
            // ignore
          }
        }
        blobUrlCache.delete(oldestKey);
      }
    }
    blobUrlCache.set(dataUrl, url);
    return url;
  } catch {
    return dataUrl;
  }
}

export function readFileAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function compressImageFile(
  file: File,
  maxDim: number,
  quality: number,
  maxBytes = 220000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(img, 0, 0, width, height);
        let q = quality;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length > maxBytes && q > 0.25) {
          q -= 0.1;
          out = canvas.toDataURL('image/jpeg', q);
        }
        resolve(out);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.src = objectUrl;
  });
}

export async function readAnimatedOrStaticImage(
  file: File,
  maxDim: number,
  quality: number,
  maxBytes: number
): Promise<string> {
  if ((file.type === 'image/gif' || file.type === 'image/webp') && file.size <= 1400000) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  return compressImageFile(file, maxDim, quality, maxBytes);
}

export function captureVideoPoster(videoUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'metadata';
    const cleanup = () => {
      v.src = '';
    };
    const drawFrame = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 180;
        c.height = 180;
        const ctx = c.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        const vw = v.videoWidth || 180;
        const vh = v.videoHeight || 180;
        const side = Math.min(vw, vh);
        ctx.drawImage(v, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, 180, 180);
        resolve(c.toDataURL('image/jpeg', 0.72));
      } catch {
        resolve('');
      } finally {
        cleanup();
      }
    };
    v.onloadeddata = () => {
      try {
        v.currentTime = Math.min(0.2, (v.duration || 1) * 0.1);
      } catch {
        drawFrame();
      }
    };
    v.onseeked = drawFrame;
    v.onerror = () => {
      cleanup();
      resolve('');
    };
    v.src = videoUrl;
  });
}

export function convertStickerToPngDataUrl(src: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = Math.max(128, Math.min(512, img.naturalWidth || 256));
      const h = Math.max(128, Math.min(512, img.naturalHeight || 256));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        resolve(src.startsWith('data:image/') ? src : '');
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => resolve(src.startsWith('data:image/') ? src : '');
    img.src = src;
  });
}

export function convertImagePathToDataUrl(src: string, w = 180, h = 165): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/webp', 0.78));
      } else {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}
