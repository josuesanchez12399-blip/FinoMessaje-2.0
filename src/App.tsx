import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaConnection } from 'peerjs';
import type {
  AppMailRequest,
  AppSettings,
  ChatMessage,
  ChatMeta,
  CustomSticker,
  FavoriteMessage,
  FriendEntry,
  GameSignalPacket,
  GiftBoxPayload,
  GroupEntry,
  KartEventPayload,
  KartPosPayload,
  MiniGameId,
  MiniGameMatch,
  MiniGameRole,
  PinnedMsgInfo,
  ProfileData,
  ReplyInfo,
  RpsChoice,
  ScheduledMessage,
  SentMailRequest,
  TransportMode,
  UserStatusItem,
  WorkshopCooldowns,
  WorkshopFontPackItem,
  WorkshopGameItem,
  WorkshopIconPackItem,
  WorkshopItem,
  WorkshopThemeItem,
} from './types';
import { createDefaultProfile, DEFAULT_SETTINGS } from './types';
import { FinoDB } from './services/finoDb';
import { AmbientMusicEngine } from './services/ambientMusic';
import {
  type DirectoryInboxPacket,
  FinoTransportManager,
  GLOBAL_ICE_SERVERS,
  type RtcSignalPacket,
} from './services/transport';
import {
  CLIENT_ID,
  computeDmRoomCode,
  getMessagePreviewLabel,
  getSupportedAudioMime,
  myKnownIds,
  sanitizeRoom,
  STORAGE_NAME,
  STORAGE_ROOM,
  STORAGE_TUTORIAL,
} from './utils/media';
import { EntryHub } from './components/EntryHub';
import { ChatScreen } from './components/ChatScreen';
import { SettingsModal } from './components/SettingsModal';
import { ProfileModal } from './components/ProfileModal';
import { RoomMembersModal, SocialHubModal } from './components/SocialModals';
import {
  CreditsModal,
  FavoritesModal,
  ForwardModal,
  LightboxModal,
  MsgActionsModal,
  OfflineModal,
  TutorialModal,
} from './components/ChatActionModals';
import { StickerStudioModal } from './components/StickerStudioModal';
import { StickerActionsModal } from './components/StickerActionsModal';
import { PouAssistant } from './components/PouAssistant';
import { MailInboxModal } from './components/MailInboxModal';
import { SendRequestModal } from './components/SendRequestModal';
import { StatusesModal } from './components/StatusesModal';
import { StatusViewerModal } from './components/StatusViewerModal';
import { CallOverlay, IncomingCallBanner } from './components/CallOverlay';
import { PermissionsPromptModal } from './components/PermissionsPromptModal';
import {
  registerFinoServiceWorker,
  showBackgroundNotification,
  STORAGE_PERMS_PROMPTED,
} from './services/permissions';
import {
  type GreenScreenBgId,
  type VideoFilterId,
  VideoFilterProcessor,
} from './services/videoFilters';
import {
  checkC4Winner,
  checkTttWinner,
  createInitialMatch,
  dropC4Row,
  getMiniGameTitle,
  IncomingGameBanner,
  MiniGamesModal,
  resolveRpsRound,
} from './components/MiniGamesModal';
import {
  playGameDrawSound,
  playGameInviteSound,
  playGameLoseSound,
  playGameMoveSound,
  playGameWinSound,
  playScheduledSentSound,
  startCallRingtone,
  stopCallRingtone,
} from './utils/gameAudio';
import { IntroSplash } from './components/IntroSplash';
import { CreateProfileOnboarding } from './components/CreateProfileOnboarding';
import {
  ChatMenuModal,
  GiftComposerModal,
  ScheduleMessageModal,
} from './components/GiftAndScheduleModals';
import { KartRace3D } from './components/KartRace3D';
import { WorkshopModal } from './components/WorkshopModal';
import { CustomGamePlayModal } from './components/CustomGamePlayModal';
import { Duel1v1GameModal } from './components/Duel1v1GameModal';
import {
  applyWorkshopFontPackToDocument,
  applyWorkshopIconPackToDocument,
  applyWorkshopThemeToDocument,
  BUILTIN_WORKSHOP_FONT_PACKS,
  BUILTIN_WORKSHOP_ICON_PACKS,
  BUILTIN_WORKSHOP_THEMES,
  FONT_PACK_COOLDOWN_MS,
  GAME_COOLDOWN_MS,
  ICON_PACK_COOLDOWN_MS,
  registerCustomFontFace,
  STICKER_PACK_COOLDOWN_MS,
  THEME_COOLDOWN_MS,
} from './utils/workshopDefaults';

const STORAGE_USERS_RESET_KEY = 'fino_users_wiped_v3';

function isValidCompletedProfile(p?: Partial<ProfileData> | null): boolean {
  if (!p || !p.profileCompleted) return false;
  const clean = String(p.name || '').trim();
  const lower = clean.toLowerCase();
  return clean.length >= 2 && lower !== 'usuario' && lower !== 'user';
}

export function App() {
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [myProfile, setMyProfile] = useState<ProfileData>(() => createDefaultProfile(''));
  const [profileSetupRequired, setProfileSetupRequired] = useState(false);

  // Local media Blob URLs
  const [wallpaperVideoUrl, setWallpaperVideoUrl] = useState('');
  const [callWallpaperVideoUrl, setCallWallpaperVideoUrl] = useState('');
  const [menuWallpaperVideoUrl, setMenuWallpaperVideoUrl] = useState('');
  const [activeThemeVideoUrl, setActiveThemeVideoUrl] = useState('');
  const [customBgmUrl, setCustomBgmUrl] = useState('');
  const [myBannerVideoUrl, setMyBannerVideoUrl] = useState('');
  const [myAvatarVideoUrl, setMyAvatarVideoUrl] = useState('');

  // Entry & navigation state
  const [usernameInput, setUsernameInput] = useState('');
  const [roomInput, setRoomInput] = useState('sala123');
  const [currentUser, setCurrentUser] = useState('');
  const [currentRoom, setCurrentRoom] = useState('');
  const [selectedTransport, setSelectedTransport] = useState<TransportMode>('internet');
  const [inChat, setInChat] = useState(false);

  // Social & collections
  const [friendsList, setFriendsList] = useState<FriendEntry[]>([]);
  const [groupsList, setGroupsList] = useState<GroupEntry[]>([]);
  const [chatMetaMap, setChatMetaMap] = useState<Record<string, ChatMeta>>({});
  const [favoriteMsgs, setFavoriteMsgs] = useState<FavoriteMessage[]>([]);
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);

  // Live peers
  const [directoryPeers, setDirectoryPeers] = useState<Map<string, ProfileData>>(() => new Map());
  const [directoryStatusText, setDirectoryStatusText] = useState(
    'Conectando al directorio global de FinoMessage…'
  );
  const [peerProfiles, setPeerProfiles] = useState<Map<string, ProfileData>>(() => new Map());
  const [roomPeers, setRoomPeers] = useState<Map<string, ProfileData>>(() => new Map());
  const [connState, setConnState] = useState({
    mqttConnected: false,
    globalSignalConnected: false,
    peerOpen: false,
    myPeerId: '',
  });

  // Chat messages state for active room
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMsg, setPinnedMsg] = useState<PinnedMsgInfo | null>(null);
  const [replyTarget, setReplyTarget] = useState<ReplyInfo | null>(null);

  // Audio recording state
  const [isAudioRecording, setIsAudioRecording] = useState(false);
  const [audioRecSeconds, setAudioRecSeconds] = useState(0);

  // BGM focus state
  const [bgmUserPaused, setBgmUserPaused] = useState(false);
  const [bgmCallPaused, setBgmCallPaused] = useState(false);
  const [bgmVoicePlayPaused, setBgmVoicePlayPaused] = useState(false);
  const [bgmVoiceRecPaused, setBgmVoiceRecPaused] = useState(false);
  const bgmAudioElRef = useRef<HTMLAudioElement | null>(null);

  // Modals & overlays
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    fromCall: boolean;
    focus: false | 'bgm' | 'callwp';
  }>({ open: false, fromCall: false, focus: false });
  const [profileModal, setProfileModal] = useState<{
    open: boolean;
    isOwn: boolean;
    peerProfile: ProfileData | null;
  }>({ open: false, isOwn: true, peerProfile: null });
  const [roomMembersOpen, setRoomMembersOpen] = useState(false);
  const [socialHub, setSocialHub] = useState<{
    open: boolean;
    tab: 'search' | 'friends' | 'groups';
  }>({ open: false, tab: 'search' });
  const [msgActionsTarget, setMsgActionsTarget] = useState<ChatMessage | null>(null);
  const [forwardSourceMsg, setForwardSourceMsg] = useState<Partial<ChatMessage> | null>(null);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState('');
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [stickerStudio, setStickerStudio] = useState<{ open: boolean; editSrc: string }>({
    open: false,
    editSrc: '',
  });
  const [stickerActionsMsg, setStickerActionsMsg] = useState<ChatMessage | null>(null);
  const [gameModalOpen, setGameModalOpen] = useState(false);
  const [activeGameMatch, setActiveGameMatch] = useState<MiniGameMatch | null>(null);
  const [incomingGameInvite, setIncomingGameInvite] = useState<{
    match: MiniGameMatch;
  } | null>(null);
  const [kartSoloOpen, setKartSoloOpen] = useState(false);

  // Workshop / Mods & connectivity
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [workshopOpen, setWorkshopOpen] = useState(false);
  const [workshopItems, setWorkshopItems] = useState<WorkshopItem[]>([]);
  const [workshopDownloadedIds, setWorkshopDownloadedIds] = useState<Set<string>>(() => new Set());
  const [activeWorkshopThemeId, setActiveWorkshopThemeId] = useState<string | null>(null);
  const [activeWorkshopFontPackId, setActiveWorkshopFontPackId] = useState<string | null>(null);
  const [activeWorkshopIconPackId, setActiveWorkshopIconPackId] = useState<string | null>(null);
  const [workshopCooldowns, setWorkshopCooldowns] = useState<WorkshopCooldowns>({
    lastThemeAt: 0,
    lastFontPackAt: 0,
    lastStickerPackAt: 0,
    lastGameAt: 0,
    lastIconPackAt: 0,
  });
  const [activeCustomGame, setActiveCustomGame] = useState<WorkshopGameItem | null>(null);

  // In-app Mail (requests with optional message + Accept/Reject) & Estados (Statuses)
  const [mailOpen, setMailOpen] = useState(false);
  const [mailRequests, setMailRequests] = useState<AppMailRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<SentMailRequest[]>([]);
  const [sendReqState, setSendReqState] = useState<{
    open: boolean;
    target: (Partial<ProfileData> & { clientId: string }) | null;
    kind: 'friend_request' | 'dm_request';
  }>({ open: false, target: null, kind: 'friend_request' });

  const [statuses, setStatuses] = useState<UserStatusItem[]>([]);
  const [statusesOpen, setStatusesOpen] = useState(false);
  const [editingStatus, setEditingStatus] = useState<UserStatusItem | null>(null);
  const [statusViewer, setStatusViewer] = useState<{ open: boolean; authorId: string }>({
    open: false,
    authorId: '',
  });
  const [introDone, setIntroDone] = useState(false);

  // Gifts, scheduled messages, chat menu & media progress
  const [openedGifts, setOpenedGifts] = useState<Set<string>>(() => new Set());
  const [scheduledMsgs, setScheduledMsgs] = useState<ScheduledMessage[]>([]);
  const [giftComposerOpen, setGiftComposerOpen] = useState(false);
  const [scheduleModal, setScheduleModal] = useState<{
    open: boolean;
    text: string;
    gift: GiftBoxPayload | null;
  }>({ open: false, text: '', gift: null });
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [quickMenuTarget, setQuickMenuTarget] = useState<{
    roomCode: string;
    title: string;
    type: 'dm' | 'group' | 'room';
    peerId?: string;
    groupId?: string;
  } | null>(null);
  const [mediaProgress, setMediaProgress] = useState<{
    ratio: number;
    direction: 'in' | 'out';
  } | null>(null);
  const [callConnStatus, setCallConnStatus] = useState('');
  const [callFacingMode, setCallFacingMode] = useState<'user' | 'environment'>('user');

  // Toast & Pou speech
  const [toastState, setToastState] = useState<{ text: string; visible: boolean }>({
    text: '',
    visible: false,
  });
  const [pouSpeech, setPouSpeech] = useState<{
    text: string;
    showGuideBtn: boolean;
    seq: number;
  } | null>(null);

  // WebRTC call UI state
  const [incomingCallBanner, setIncomingCallBanner] = useState<{
    open: boolean;
    callerName: string;
    modeText: string;
  }>({ open: false, callerName: 'Llamada entrante', modeText: 'Voz en tiempo real' });
  const [callState, setCallState] = useState<{
    open: boolean;
    mode: 'audio' | 'video';
    peerName: string;
    peerAvatarData: string;
    timerText: string;
    hasRemoteVideo: boolean;
    hasLocalVideo: boolean;
    isMicMuted: boolean;
    isCamOff: boolean;
    remoteStream: MediaStream | null;
    localStream: MediaStream | null;
  }>({
    open: false,
    mode: 'audio',
    peerName: 'Conectando…',
    peerAvatarData: '',
    timerText: 'Estableciendo enlace',
    hasRemoteVideo: false,
    hasLocalVideo: false,
    isMicMuted: false,
    isCamOff: false,
    remoteStream: null,
    localStream: null,
  });

  // Mutable refs for transport/RTC callbacks without stale closures
  const transportRef = useRef<FinoTransportManager | null>(null);
  const currentRoomRef = useRef('');
  const currentUserRef = useRef('');
  const selectedTransportRef = useRef<TransportMode>('internet');
  const myProfileRef = useRef(myProfile);
  const settingsRef = useRef(settings);
  const messagesRef = useRef<ChatMessage[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const roomPeersRef = useRef<Map<string, ProfileData>>(new Map());
  const peerProfilesRef = useRef<Map<string, ProfileData>>(new Map());
  const friendsListRef = useRef<FriendEntry[]>([]);
  const groupsListRef = useRef<GroupEntry[]>([]);

  const toastTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioRecTimerRef = useRef<number | null>(null);
  const audioRecCancelledRef = useRef(false);
  const audioRecStartedAtRef = useRef(0);

  // Call mutable refs
  const activeCallRef = useRef<MediaConnection | null>(null);
  const incomingCallRef = useRef<MediaConnection | null>(null);
  const localRtcPcRef = useRef<RTCPeerConnection | null>(null);
  const incomingRtcOfferRef = useRef<RtcSignalPacket | null>(null);
  const rawLocalStreamRef = useRef<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const videoFilterProcRef = useRef<VideoFilterProcessor | null>(null);
  const [permsModalOpen, setPermsModalOpen] = useState(false);
  const [permsAutoPending, setPermsAutoPending] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_PERMS_PROMPTED) !== '1';
    } catch {
      return true;
    }
  });
  const [videoFilter, setVideoFilter] = useState<VideoFilterId>('none');
  const [greenBg, setGreenBg] = useState<GreenScreenBgId>('oled');
  const [greenSensitivity, setGreenSensitivity] = useState<number>(0.55);
  const [greenBgImageUrl, setGreenBgImageUrl] = useState<string>('');
  const videoFilterRef = useRef<VideoFilterId>('none');
  const greenBgRef = useRef<GreenScreenBgId>('oled');
  const greenSensitivityRef = useRef<number>(0.55);
  const greenBgImageUrlRef = useRef<string>('');
  useEffect(() => {
    videoFilterRef.current = videoFilter;
  }, [videoFilter]);
  useEffect(() => {
    greenBgRef.current = greenBg;
  }, [greenBg]);
  useEffect(() => {
    greenSensitivityRef.current = greenSensitivity;
  }, [greenSensitivity]);
  useEffect(() => {
    greenBgImageUrlRef.current = greenBgImageUrl;
  }, [greenBgImageUrl]);
  useEffect(() => {
    void registerFinoServiceWorker();
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; room?: string } | null;
      if (data?.type === 'fino_open_room' && data.room) {
        const target = sanitizeRoom(data.room);
        if (target && target !== currentRoomRef.current) {
          window.dispatchEvent(new CustomEvent('fino:open-room', { detail: { room: target } }));
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, []);
  const callTimerIntervalRef = useRef<number | null>(null);
  const callSecondsRef = useRef(0);
  const activeGameMatchRef = useRef<MiniGameMatch | null>(null);
  const handleIncomingGamePacketRef = useRef<(pkt: GameSignalPacket) => void>(() => {});
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteKartPosRef = useRef<KartPosPayload | null>(null);
  const remoteKartEventsRef = useRef<KartEventPayload[]>([]);
  const reactionTimerRef = useRef<number | null>(null);
  const mediaProgressClearRef = useRef<number | null>(null);
  const scheduledMsgsRef = useRef<ScheduledMessage[]>([]);
  useEffect(() => {
    scheduledMsgsRef.current = scheduledMsgs;
  }, [scheduledMsgs]);

  // Sync mirror refs
  useEffect(() => {
    currentRoomRef.current = currentRoom;
  }, [currentRoom]);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);
  useEffect(() => {
    selectedTransportRef.current = selectedTransport;
  }, [selectedTransport]);
  useEffect(() => {
    myProfileRef.current = myProfile;
  }, [myProfile]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    activeGameMatchRef.current = activeGameMatch;
  }, [activeGameMatch]);
  useEffect(() => {
    friendsListRef.current = friendsList;
  }, [friendsList]);
  useEffect(() => {
    groupsListRef.current = groupsList;
  }, [groupsList]);

  const showToast = useCallback((text: string) => {
    setToastState({ text, visible: true });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastState((prev) => ({ ...prev, visible: false }));
    }, 2400);
  }, []);

  const triggerPouSpeech = useCallback((text: string, showGuideBtn = false) => {
    setPouSpeech({ text, showGuideBtn, seq: Date.now() + Math.random() });
  }, []);

  const updateChatMeta = useCallback((roomCode: string, patch: Partial<ChatMeta>) => {
    if (!roomCode) return;
    setChatMetaMap((prev) => {
      const next = {
        ...prev,
        [roomCode]: { ...(prev[roomCode] || {}), ...patch, roomCode },
      };
      FinoDB.setKV('chat_meta_v1', next);
      return next;
    });
  }, []);

  const buildMyNetworkProfilePayload = useCallback((includeMedia = true) => {
    const prof = myProfileRef.current;
    const lite = settingsRef.current.liteMedia;
    return {
      clientId: CLIENT_ID,
      name: prof.name || currentUserRef.current || 'Usuario',
      bio: prof.bio || 'Disponible en FinoMessage',
      avatarData: includeMedia ? prof.avatarData || '' : '',
      avatarIsVideo: Boolean(prof.avatarIsVideo),
      avatarPulse: Boolean(prof.avatarPulse),
      bannerMode: prof.bannerMode || 'anim-aurora',
      bannerData: includeMedia && !lite ? prof.bannerData || '' : '',
      bannerIsVideo: Boolean(prof.bannerIsVideo),
      framePreset: prof.framePreset || 'none',
      customFrameColor: prof.customFrameColor || '#f5f5f7',
      customFrameStyle: prof.customFrameStyle || 'solid',
      customFrameWidth: prof.customFrameWidth || '4px',
      customFrameImg: includeMedia ? prof.customFrameImg || '' : '',
      music: prof.music || { title: '', artist: '', player: '', isPlaying: false },
      game: prof.game || { name: '' },
      stats: {
        ...(prof.stats || { messages: 0, stickers: 0, rooms: 0, friends: 0 }),
        friends: friendsListRef.current.length,
      },
      peerId: transportRef.current?.getMyPeerId() || '',
      ts: Date.now(),
    };
  }, []);

  const buildDirectoryCardPayload = useCallback(() => {
    const prof = myProfileRef.current;
    const valid = isValidCompletedProfile(prof);
    return {
      clientId: CLIENT_ID,
      name: valid ? prof.name.trim() : '',
      bio: prof.bio || 'Disponible en FinoMessage',
      avatarData:
        prof.avatarData && prof.avatarData.length <= 28000 ? prof.avatarData : '',
      framePreset: prof.framePreset || 'none',
      customFrameColor: prof.customFrameColor || '#f5f5f7',
      customFrameStyle: prof.customFrameStyle || 'solid',
      customFrameWidth: prof.customFrameWidth || '4px',
      music: prof.music || { title: '', artist: '', player: '', isPlaying: false },
      game: prof.game || { name: '' },
      stats: {
        ...(prof.stats || { messages: 0, stickers: 0, rooms: 0, friends: 0 }),
        friends: friendsListRef.current.length,
      },
      profileCompleted: valid,
      ts: Date.now(),
    };
  }, []);

  // ---------- FRIEND / SOCIAL HELPERS ----------
  const isFriendId = useCallback(
    (cid: string) => friendsList.some((f) => f.id === cid),
    [friendsList]
  );

  const addOrUpdateFriend = useCallback(
    (rawProfile: Partial<ProfileData> | null | undefined, silent = false) => {
      if (!rawProfile) return null;
      const cid = String(rawProfile.clientId || rawProfile.id || '').trim();
      if (!cid || myKnownIds.has(cid)) {
        if (!silent) showToast('No puedes agregarte a ti mismo');
        return null;
      }
      let nextEntry: FriendEntry | null = null;
      setFriendsList((prev) => {
        const idx = prev.findIndex((f) => f.id === cid);
        const entry: FriendEntry = {
          id: cid,
          clientId: cid,
          name: rawProfile.name || prev[idx]?.name || `Amigo ${cid.slice(-4)}`,
          bio: rawProfile.bio || prev[idx]?.bio || 'Disponible en FinoMessage',
          avatarData: rawProfile.avatarData || prev[idx]?.avatarData || '',
          framePreset: rawProfile.framePreset || prev[idx]?.framePreset || 'none',
          customFrameColor:
            rawProfile.customFrameColor || prev[idx]?.customFrameColor || '#f5f5f7',
          customFrameStyle:
            rawProfile.customFrameStyle || prev[idx]?.customFrameStyle || 'solid',
          customFrameWidth:
            rawProfile.customFrameWidth || prev[idx]?.customFrameWidth || '4px',
          customFrameImg: rawProfile.customFrameImg || prev[idx]?.customFrameImg || '',
          music: rawProfile.music || prev[idx]?.music || { title: '', artist: '', player: '', isPlaying: false },
          game: rawProfile.game || prev[idx]?.game || { name: '' },
          stats:
            rawProfile.stats || prev[idx]?.stats || { messages: 0, stickers: 0, rooms: 0, friends: 0 },
          addedAt: prev[idx]?.addedAt || Date.now(),
        };
        nextEntry = entry;
        const next = idx >= 0 ? prev.map((x, i) => (i === idx ? entry : x)) : [...prev, entry];
        FinoDB.setKV('friends_v1', next);
        return next;
      });
      if (!silent) {
        showToast(`${rawProfile.name || 'Usuario'} agregado a tus amigos`);
      }
      return nextEntry;
    },
    [showToast]
  );

  const removeFriendById = useCallback(
    (cid: string, notifyRemote = true) => {
      setFriendsList((prev) => {
        const next = prev.filter((f) => f.id !== cid);
        FinoDB.setKV('friends_v1', next);
        return next;
      });
      if (notifyRemote) {
        transportRef.current?.sendDirectInboxPacket(
          cid,
          {
            kind: 'friend_remove',
            fromId: CLIENT_ID,
            fromName: currentUserRef.current || myProfileRef.current.name || 'Usuario',
            ts: Date.now(),
          },
          buildDirectoryCardPayload()
        );
      }
      showToast('Amistad cancelada');
    },
    [buildDirectoryCardPayload, showToast]
  );

  const handleToggleFriend = useCallback(
    (prof: Partial<ProfileData>) => {
      const cid = String(prof.clientId || prof.id || '').trim();
      if (!cid || myKnownIds.has(cid)) return;
      if (friendsListRef.current.some((f) => f.id === cid)) {
        removeFriendById(cid);
      } else {
        setSendReqState({
          open: true,
          target: { ...prof, clientId: cid, name: prof.name || `Usuario ${cid.slice(-4)}` },
          kind: 'friend_request',
        });
      }
    },
    [removeFriendById]
  );

  // ---------- CALL HELPERS ----------
  const findMatchedPeerAvatar = useCallback((peerName: string): string => {
    const fromRoom = Array.from(roomPeersRef.current.values()).find((p) => p.name === peerName);
    if (fromRoom?.avatarData) return fromRoom.avatarData;
    const fromProfiles = Array.from(peerProfilesRef.current.values()).find(
      (p) => p.name === peerName
    );
    if (fromProfiles?.avatarData) return fromProfiles.avatarData;
    const fromFriends = friendsListRef.current.find((f) => f.name === peerName);
    return fromFriends?.avatarData || '';
  }, []);

  const stopCallTimer = useCallback(() => {
    if (callTimerIntervalRef.current !== null) {
      window.clearInterval(callTimerIntervalRef.current);
      callTimerIntervalRef.current = null;
    }
    callSecondsRef.current = 0;
  }, []);

  const endActiveCall = useCallback(
    (notify: boolean) => {
      stopCallTimer();
      stopCallRingtone();
      pendingIceCandidatesRef.current = [];
      if (notify && (localRtcPcRef.current || activeCallRef.current || incomingCallRef.current || incomingRtcOfferRef.current)) {
        const hangPkt: RtcSignalPacket = {
          kind: 'rtc_hangup',
          room: currentRoomRef.current,
          clientId: CLIENT_ID,
        };
        transportRef.current?.publishRtcSignal(hangPkt);
      }
      if (activeCallRef.current) {
        try {
          activeCallRef.current.close();
        } catch {
          // ignore
        }
        activeCallRef.current = null;
      }
      if (incomingCallRef.current) {
        try {
          incomingCallRef.current.close();
        } catch {
          // ignore
        }
        incomingCallRef.current = null;
      }
      incomingRtcOfferRef.current = null;
      if (localRtcPcRef.current) {
        try {
          localRtcPcRef.current.close();
        } catch {
          // ignore
        }
        localRtcPcRef.current = null;
      }
      if (videoFilterProcRef.current) {
        videoFilterProcRef.current.stop();
        videoFilterProcRef.current = null;
      }
      if (rawLocalStreamRef.current) {
        rawLocalStreamRef.current.getTracks().forEach((t) => t.stop());
        rawLocalStreamRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setIncomingCallBanner((prev) => ({ ...prev, open: false }));
      setBgmCallPaused(false);
      setCallConnStatus('');
      setCallState((prev) => ({
        ...prev,
        open: false,
        hasRemoteVideo: false,
        hasLocalVideo: false,
        remoteStream: null,
        localStream: null,
        isMicMuted: false,
        isCamOff: false,
        timerText: 'Estableciendo enlace',
      }));
      if (notify) showToast('Llamada finalizada');
    },
    [showToast, stopCallTimer]
  );

  const openCallStageUI = useCallback(
    (peerName: string, mode: 'audio' | 'video', stream: MediaStream | null) => {
      stopCallRingtone();
      setBgmCallPaused(true);
      setCallConnStatus('Llamando…');
      const avatar = findMatchedPeerAvatar(peerName);
      setCallState({
        open: true,
        mode,
        peerName,
        peerAvatarData: avatar,
        timerText: 'Conectando…',
        hasRemoteVideo: false,
        hasLocalVideo: mode === 'video' && Boolean(stream && stream.getVideoTracks().length > 0),
        isMicMuted: false,
        isCamOff: false,
        remoteStream: null,
        localStream: stream,
      });
    },
    [findMatchedPeerAvatar]
  );

  const attachRemoteStream = useCallback(
    (stream: MediaStream, mode: 'audio' | 'video') => {
      stopCallRingtone();
      setCallConnStatus('En llamada');
      const hasVid = stream.getVideoTracks().length > 0 && mode === 'video';
      setCallState((prev) => ({
        ...prev,
        remoteStream: stream,
        hasRemoteVideo: hasVid,
      }));
      if (callTimerIntervalRef.current === null) {
        callSecondsRef.current = 0;
        setCallState((prev) => ({ ...prev, timerText: '00:00' }));
        callTimerIntervalRef.current = window.setInterval(() => {
          callSecondsRef.current += 1;
          const mins = String(Math.floor(callSecondsRef.current / 60)).padStart(2, '0');
          const secs = String(callSecondsRef.current % 60).padStart(2, '0');
          setCallState((prev) => ({ ...prev, timerText: `${mins}:${secs}` }));
        }, 1000);
      }
    },
    []
  );

  const flushPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queue = pendingIceCandidatesRef.current.splice(0, pendingIceCandidatesRef.current.length);
    for (const c of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // ignore invalid/stale candidate
      }
    }
  }, []);

  const openCallStageWithPeerCall = useCallback(
    (call: MediaConnection, peerName: string, mode: 'audio' | 'video', stream: MediaStream | null) => {
      activeCallRef.current = call;
      openCallStageUI(peerName, mode, stream);
      call.on('stream', (remoteStream) => attachRemoteStream(remoteStream, mode));
      call.on('close', () => endActiveCall(false));
      call.on('error', () => {
        showToast('Enlace de llamada interrumpido');
        endActiveCall(false);
      });
    },
    [attachRemoteStream, endActiveCall, openCallStageUI, showToast]
  );

  const getUserMediaStream = useCallback(async (mode: 'audio' | 'video', facing: 'user' | 'environment' = 'user') => {
    if (mode === 'audio') {
      return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } },
      });
    } catch {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      } catch {
        showToast('Sin cámara disponible · iniciando solo voz');
        return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
    }
  }, [showToast]);

  const replaceOutgoingVideoTrack = useCallback(async (newTrack: MediaStreamTrack) => {
    const curStream = localStreamRef.current;
    if (curStream) {
      curStream.getVideoTracks().forEach((t) => {
        if (t !== newTrack) curStream.removeTrack(t);
      });
      if (!curStream.getVideoTracks().includes(newTrack)) {
        curStream.addTrack(newTrack);
      }
    }
    if (localRtcPcRef.current) {
      const sender = localRtcPcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(newTrack).catch(() => {});
    }
    if (activeCallRef.current && (activeCallRef.current as unknown as { peerConnection?: RTCPeerConnection }).peerConnection) {
      const pc = (activeCallRef.current as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
      const sender = pc?.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(newTrack).catch(() => {});
    }
    setCallState((prev) => ({
      ...prev,
      localStream: curStream ? new MediaStream(curStream.getTracks()) : new MediaStream([newTrack]),
      hasLocalVideo: !prev.isCamOff,
    }));
  }, []);

  const prepareCallStreamWithFilter = useCallback((rawStream: MediaStream, mode: 'audio' | 'video'): MediaStream => {
    rawLocalStreamRef.current = rawStream;
    if (mode !== 'video' || rawStream.getVideoTracks().length === 0 || videoFilterRef.current === 'none') {
      if (videoFilterProcRef.current) {
        videoFilterProcRef.current.stop();
        videoFilterProcRef.current = null;
      }
      return rawStream;
    }
    if (!videoFilterProcRef.current) {
      videoFilterProcRef.current = new VideoFilterProcessor({
        filter: videoFilterRef.current,
        greenBg: greenBgRef.current,
        greenSensitivity: greenSensitivityRef.current,
        greenBgImageUrl: greenBgImageUrlRef.current,
        lowEnd: Boolean(settings.noFx || settings.liteMedia || settings.solidSurface),
      });
    } else {
      videoFilterProcRef.current.updateOptions({
        filter: videoFilterRef.current,
        greenBg: greenBgRef.current,
        greenSensitivity: greenSensitivityRef.current,
        greenBgImageUrl: greenBgImageUrlRef.current,
        lowEnd: Boolean(settings.noFx || settings.liteMedia || settings.solidSurface),
      });
    }
    const videoOnly = new MediaStream(rawStream.getVideoTracks());
    const filteredStream = videoFilterProcRef.current.start(videoOnly);
    const out = new MediaStream([
      ...rawStream.getAudioTracks(),
      ...filteredStream.getVideoTracks(),
    ]);
    return out;
  }, [settings.liteMedia, settings.noFx, settings.solidSurface]);

  const handleChangeVideoFilter = useCallback(async (nextFilter: VideoFilterId) => {
    setVideoFilter(nextFilter);
    videoFilterRef.current = nextFilter;

    const raw = rawLocalStreamRef.current;
    if (!raw || raw.getVideoTracks().length === 0) return;

    if (nextFilter === 'none') {
      if (videoFilterProcRef.current) {
        videoFilterProcRef.current.stop();
        videoFilterProcRef.current = null;
      }
      const rawTrack = raw.getVideoTracks()[0];
      if (rawTrack) await replaceOutgoingVideoTrack(rawTrack);
      return;
    }

    if (!videoFilterProcRef.current) {
      videoFilterProcRef.current = new VideoFilterProcessor({
        filter: nextFilter,
        greenBg: greenBgRef.current,
        greenSensitivity: greenSensitivityRef.current,
        greenBgImageUrl: greenBgImageUrlRef.current,
        lowEnd: Boolean(settings.noFx || settings.liteMedia || settings.solidSurface),
      });
    } else {
      videoFilterProcRef.current.updateOptions({
        filter: nextFilter,
        greenBg: greenBgRef.current,
        greenSensitivity: greenSensitivityRef.current,
        greenBgImageUrl: greenBgImageUrlRef.current,
        lowEnd: Boolean(settings.noFx || settings.liteMedia || settings.solidSurface),
      });
    }

    const out = videoFilterProcRef.current.start(new MediaStream(raw.getVideoTracks()));
    const filteredTrack = out.getVideoTracks()[0];
    if (filteredTrack) {
      await replaceOutgoingVideoTrack(filteredTrack);
    }
  }, [replaceOutgoingVideoTrack, settings.liteMedia, settings.noFx, settings.solidSurface]);

  const handleChangeGreenBg = useCallback((bg: GreenScreenBgId) => {
    setGreenBg(bg);
    greenBgRef.current = bg;
    videoFilterProcRef.current?.updateOptions({ greenBg: bg });
  }, []);

  const handleChangeGreenSensitivity = useCallback((val: number) => {
    setGreenSensitivity(val);
    greenSensitivityRef.current = val;
    videoFilterProcRef.current?.updateOptions({ greenSensitivity: val });
  }, []);

  const handlePickGreenBgImage = useCallback((file: File) => {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result || '');
        if (!url) return;
        setGreenBgImageUrl(url);
        greenBgImageUrlRef.current = url;
        setGreenBg('image');
        greenBgRef.current = 'image';
        videoFilterProcRef.current?.updateOptions({ greenBg: 'image', greenBgImageUrl: url });
        showToast('Fondo de pantalla verde actualizado');
      };
      reader.readAsDataURL(file);
    } catch {
      showToast('No se pudo cargar la imagen de fondo');
    }
  }, [showToast]);

  const handleFlipCamera = useCallback(async () => {
    const nextFacing: 'user' | 'environment' = callFacingMode === 'user' ? 'environment' : 'user';
    try {
      const vidStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      const newTrack = vidStream.getVideoTracks()[0];
      if (!newTrack) return;

      const raw = rawLocalStreamRef.current;
      if (raw) {
        raw.getVideoTracks().forEach((t) => {
          t.stop();
          raw.removeTrack(t);
        });
        raw.addTrack(newTrack);
      } else {
        rawLocalStreamRef.current = vidStream;
      }

      if (videoFilterRef.current !== 'none' && videoFilterProcRef.current) {
        const out = videoFilterProcRef.current.start(new MediaStream([newTrack]));
        const filteredTrack = out.getVideoTracks()[0];
        if (filteredTrack) {
          await replaceOutgoingVideoTrack(filteredTrack);
        }
      } else {
        const curStream = localStreamRef.current;
        if (curStream) {
          curStream.getVideoTracks().forEach((t) => {
            if (t !== newTrack) {
              t.stop();
              curStream.removeTrack(t);
            }
          });
        }
        await replaceOutgoingVideoTrack(newTrack);
      }
      setCallFacingMode(nextFacing);
    } catch {
      showToast('No se pudo cambiar de cámara');
    }
  }, [callFacingMode, replaceOutgoingVideoTrack, showToast]);

  const bindRtcPcState = useCallback((pc: RTCPeerConnection) => {
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'connected') setCallConnStatus('En llamada');
      else if (st === 'connecting') setCallConnStatus('Conectando…');
      else if (st === 'disconnected') setCallConnStatus('Reconectando…');
      else if (st === 'failed') {
        showToast('No se pudo conectar la llamada');
        endActiveCall(false);
      }
    };
  }, [endActiveCall, showToast]);

  const startWebRtcCall = useCallback(
    async (mode: 'audio' | 'video', isGlobal: boolean, displayPeerName: string) => {
      let stream: MediaStream;
      try {
        const raw = await getUserMediaStream(mode, callFacingMode);
        stream = prepareCallStreamWithFilter(raw, mode);
      } catch {
        showToast('Permiso de micrófono/cámara requerido');
        return;
      }
      pendingIceCandidatesRef.current = [];
      localStreamRef.current = stream;
      const pc = new RTCPeerConnection({
        iceServers: isGlobal ? GLOBAL_ICE_SERVERS : [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      localRtcPcRef.current = pc;
      bindRtcPcState(pc);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => {
        if (!e.candidate) return;
        transportRef.current?.publishRtcSignal({
          kind: 'rtc_ice',
          room: currentRoomRef.current,
          clientId: CLIENT_ID,
          candidate: e.candidate.toJSON(),
        });
      };
      pc.ontrack = (e) => {
        if (e.streams && e.streams[0]) attachRemoteStream(e.streams[0], mode);
      };
      openCallStageUI(displayPeerName, mode, stream);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      transportRef.current?.publishRtcSignal({
        kind: 'rtc_offer',
        room: currentRoomRef.current,
        clientId: CLIENT_ID,
        callerName: currentUserRef.current || myProfileRef.current.name,
        mode,
        sdp: offer,
      });
    },
    [attachRemoteStream, bindRtcPcState, callFacingMode, getUserMediaStream, openCallStageUI, prepareCallStreamWithFilter, showToast]
  );

  const startOutgoingCall = useCallback(
    async (mode: 'audio' | 'video') => {
      if (selectedTransportRef.current === 'bluetooth') {
        showToast('Usa Hotspot o Online Global para llamadas');
        return;
      }
      const peers = Array.from(roomPeersRef.current.values());
      if (!peers.length) {
        if (selectedTransportRef.current === 'hotspot') {
          showToast('Conecta el otro celular por Hotspot a la misma sala');
          setOfflineModalOpen(true);
        } else {
          showToast('Tu amigo aún no ha entrado a la sala');
        }
        return;
      }
      const target = peers.sort(
        (a, b) => (b.lastSeenLocal || b.ts || 0) - (a.lastSeenLocal || a.ts || 0)
      )[0];
      const mgr = transportRef.current;
      if (mgr && mgr.isPeerOpen() && target.peerId && target.peerId !== mgr.getMyPeerId()) {
        let stream: MediaStream;
        try {
          const raw = await getUserMediaStream(mode, callFacingMode);
          stream = prepareCallStreamWithFilter(raw, mode);
        } catch {
          showToast('Permiso de micrófono/cámara requerido');
          return;
        }
        localStreamRef.current = stream;
        const call = mgr.createPeerMediaCall(target.peerId, stream, {
          callerName: currentUserRef.current || myProfileRef.current.name,
          mode,
        });
        if (call) {
          openCallStageWithPeerCall(call, target.name || 'Participante', mode, stream);
          return;
        }
      }
      await startWebRtcCall(
        mode,
        true,
        target.name || (selectedTransportRef.current === 'hotspot' ? 'Hotspot' : 'Participante')
      );
    },
    [callFacingMode, getUserMediaStream, openCallStageWithPeerCall, prepareCallStreamWithFilter, showToast, startWebRtcCall]
  );

  const acceptIncomingCall = useCallback(async () => {
    stopCallRingtone();
    if (incomingRtcOfferRef.current) {
      const offerMsg = incomingRtcOfferRef.current;
      incomingRtcOfferRef.current = null;
      setIncomingCallBanner((prev) => ({ ...prev, open: false }));
      const mode: 'audio' | 'video' = offerMsg.mode === 'video' ? 'video' : 'audio';
      try {
        const raw = await getUserMediaStream(mode, callFacingMode);
        const stream = prepareCallStreamWithFilter(raw, mode);
        localStreamRef.current = stream;
        const pc = new RTCPeerConnection({ iceServers: GLOBAL_ICE_SERVERS });
        localRtcPcRef.current = pc;
        bindRtcPcState(pc);
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        pc.onicecandidate = (e) => {
          if (!e.candidate) return;
          transportRef.current?.publishRtcSignal({
            kind: 'rtc_ice',
            room: currentRoomRef.current,
            clientId: CLIENT_ID,
            candidate: e.candidate.toJSON(),
          });
        };
        pc.ontrack = (e) => {
          if (e.streams && e.streams[0]) attachRemoteStream(e.streams[0], mode);
        };
        openCallStageUI(offerMsg.callerName || 'Participante', mode, stream);
        if (offerMsg.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(offerMsg.sdp));
          await flushPendingIceCandidates(pc);
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        transportRef.current?.publishRtcSignal({
          kind: 'rtc_answer',
          room: currentRoomRef.current,
          clientId: CLIENT_ID,
          sdp: answer,
        });
      } catch {
        endActiveCall(false);
      }
      return;
    }

    const call = incomingCallRef.current;
    if (!call) return;
    incomingCallRef.current = null;
    const meta = (call.metadata || {}) as { callerName?: string; mode?: string };
    const mode: 'audio' | 'video' = meta.mode === 'video' ? 'video' : 'audio';
    setIncomingCallBanner((prev) => ({ ...prev, open: false }));
    try {
      const raw = await getUserMediaStream(mode, callFacingMode);
      const stream = prepareCallStreamWithFilter(raw, mode);
      localStreamRef.current = stream;
      call.answer(stream);
      openCallStageWithPeerCall(call, meta.callerName || 'Participante', mode, stream);
    } catch {
      call.close();
    }
  }, [attachRemoteStream, bindRtcPcState, callFacingMode, endActiveCall, flushPendingIceCandidates, getUserMediaStream, openCallStageUI, openCallStageWithPeerCall, prepareCallStreamWithFilter]);

  const declineIncomingCall = useCallback(() => {
    stopCallRingtone();
    if (incomingCallRef.current) {
      try {
        incomingCallRef.current.close();
      } catch {
        // ignore
      }
      incomingCallRef.current = null;
    }
    if (incomingRtcOfferRef.current) {
      transportRef.current?.publishRtcSignal({
        kind: 'rtc_hangup',
        room: currentRoomRef.current,
        clientId: CLIENT_ID,
      });
      incomingRtcOfferRef.current = null;
    }
    pendingIceCandidatesRef.current = [];
    setIncomingCallBanner((prev) => ({ ...prev, open: false }));
  }, []);

  // ---------- ROOM & MESSAGE INGESTION ----------
  const persistRoomMessages = useCallback((room: string, msgs: ChatMessage[]) => {
    if (!room) return;
    const compact = msgs.slice(-160);
    FinoDB.setKV(`room_msgs_${room}`, compact);
    const last = compact[compact.length - 1];
    if (last) {
      updateChatMeta(room, {
        lastText: getMessagePreviewLabel(last),
        lastTs: last.ts || Date.now(),
      });
    }
  }, [updateChatMeta]);

  const ingestIncomingChatMessage = useCallback(
    (msg: Partial<ChatMessage>) => {
      if (!msg || !msg.ts) return;
      const room = currentRoomRef.current;
      const id = String(msg.id || `${msg.senderId}_${msg.ts}`);
      if (deletedIdsRef.current.has(id)) return;
      if (
        !msg.text &&
        !msg.image &&
        !msg.video &&
        !msg.sticker &&
        !msg.audio &&
        !msg.gift &&
        !msg.deletedForAll &&
        !msg.isSystem
      ) {
        return;
      }

      const rawMsg = msg as Partial<ChatMessage> & { replyToJson?: string; giftJson?: string };
      let parsedReply = msg.replyTo || null;
      if (!parsedReply && rawMsg.replyToJson) {
        try {
          parsedReply = JSON.parse(rawMsg.replyToJson);
        } catch {
          parsedReply = null;
        }
      }
      let parsedGift = msg.gift || null;
      if (!parsedGift && rawMsg.giftJson) {
        try {
          parsedGift = JSON.parse(rawMsg.giftJson);
        } catch {
          parsedGift = null;
        }
      }

      const normalized: ChatMessage = {
        id,
        senderId: String(msg.senderId || ''),
        senderName: String(msg.senderName || 'Usuario'),
        text: msg.deletedForAll ? '' : String(msg.text || ''),
        image: msg.deletedForAll ? '' : String(msg.image || ''),
        video: msg.deletedForAll ? '' : String(msg.video || ''),
        videoPoster: msg.deletedForAll ? '' : String(msg.videoPoster || ''),
        videoDuration: Number(msg.videoDuration || 0),
        sticker: msg.deletedForAll ? '' : String(msg.sticker || ''),
        stickerAudio: msg.deletedForAll ? '' : String(msg.stickerAudio || ''),
        stickerAudioDuration: Number(msg.stickerAudioDuration || 0),
        audio: msg.deletedForAll ? '' : String(msg.audio || ''),
        audioDuration: Number(msg.audioDuration || 0),
        gift: msg.deletedForAll ? null : parsedGift,
        isSystem: Boolean(msg.isSystem),
        deliveryStatus: msg.deliveryStatus,
        replyTo: parsedReply,
        deletedForAll: Boolean(msg.deletedForAll),
        ts: Number(msg.ts),
        room,
      };

      if (seenIdsRef.current.has(id)) {
        if (normalized.deletedForAll) {
          setMessages((prev) => {
            const next = prev.map((m) =>
              m.id === id
                ? { ...m, deletedForAll: true, text: '', image: '', video: '', sticker: '', stickerAudio: '', audio: '', gift: null }
                : m
            );
            persistRoomMessages(room, next);
            return next;
          });
        }
        return;
      }

      seenIdsRef.current.add(id);
      setMessages((prev) => {
        const next = [...prev, normalized].sort((a, b) => a.ts - b.ts);
        const trimmed = next.length > 180 ? next.slice(-180) : next;
        persistRoomMessages(room, trimmed);
        return trimmed;
      });
      if (
        !normalized.isSystem &&
        !normalized.deletedForAll &&
        normalized.senderId &&
        !myKnownIds.has(normalized.senderId)
      ) {
        const preview = getMessagePreviewLabel(normalized) || 'Nuevo mensaje';
        void showBackgroundNotification({
          title: normalized.senderName || 'FinoMessage',
          body: preview,
          tag: `fino_msg_${room}`,
          room,
        });
      }
    },
    [persistRoomMessages]
  );

  const applyRemoteDeleteForAll = useCallback(
    (msgId: string) => {
      if (!msgId) return;
      const room = currentRoomRef.current;
      setMessages((prev) => {
        const next = prev.map((m) =>
          m.id === msgId
            ? { ...m, deletedForAll: true, text: '', image: '', sticker: '', audio: '' }
            : m
        );
        persistRoomMessages(room, next);
        return next;
      });
      setPinnedMsg((prev) => {
        if (prev && prev.id === msgId) {
          FinoDB.setKV(`room_pin_${room}`, null);
          return null;
        }
        return prev;
      });
    },
    [persistRoomMessages]
  );

  const applyRemotePinPacket = useCallback(
    (pkt: { id?: string; pinned?: boolean; senderName?: string; preview?: string }) => {
      const room = currentRoomRef.current;
      if (!room) return;
      if (pkt.pinned === false) {
        setPinnedMsg(null);
        FinoDB.setKV(`room_pin_${room}`, null);
      } else if (pkt.id) {
        const info: PinnedMsgInfo = {
          id: String(pkt.id),
          senderName: String(pkt.senderName || ''),
          preview: String(pkt.preview || 'Mensaje fijado'),
        };
        setPinnedMsg(info);
        FinoDB.setKV(`room_pin_${room}`, info);
      }
    },
    []
  );

  const handlePeerSignal = useCallback((d: Record<string, unknown>) => {
    const pid = String(d.clientId || '');
    if (!pid || myKnownIds.has(pid)) return;
    if (d.online === false) {
      roomPeersRef.current.delete(pid);
      setRoomPeers(new Map(roomPeersRef.current));
      return;
    }

    if (d.kind === 'profile_media' && typeof d.dataUrl === 'string' && d.dataUrl) {
      const field = d.field === 'banner' ? 'banner' : 'avatar';
      const isVid = Boolean(d.isVideo) || d.dataUrl.startsWith('data:video/');
      const prev = peerProfilesRef.current.get(pid) || createDefaultProfile('Participante');
      const updated: ProfileData = {
        ...prev,
        clientId: pid,
        ...(field === 'avatar'
          ? { avatarData: d.dataUrl, avatarIsVideo: isVid }
          : { bannerMode: 'custom' as const, bannerData: d.dataUrl, bannerIsVideo: isVid }),
        lastSeenLocal: Date.now(),
      };
      peerProfilesRef.current.set(pid, updated);
      setPeerProfiles(new Map(peerProfilesRef.current));
      if (roomPeersRef.current.has(pid)) {
        roomPeersRef.current.set(pid, updated);
        setRoomPeers(new Map(roomPeersRef.current));
      }
      FinoDB.setKV('peer_profiles_v1', Object.fromEntries(peerProfilesRef.current));
      if (friendsListRef.current.some((f) => f.id === pid)) {
        addOrUpdateFriend(updated, true);
      }
      return;
    }

    let music = d.music as ProfileData['music'] | undefined;
    let game = d.game as ProfileData['game'] | undefined;
    let stats = d.stats as ProfileData['stats'] | undefined;
    try {
      if (!music && typeof d.musicJson === 'string') music = JSON.parse(d.musicJson);
    } catch {
      // ignore
    }
    try {
      if (!game && typeof d.gameJson === 'string') game = JSON.parse(d.gameJson);
    } catch {
      // ignore
    }
    try {
      if (!stats && typeof d.statsJson === 'string') stats = JSON.parse(d.statsJson);
    } catch {
      // ignore
    }

    const prev = peerProfilesRef.current.get(pid) || createDefaultProfile(String(d.name || 'Participante'));
    const merged: ProfileData = {
      ...prev,
      clientId: pid,
      name: String(d.name || prev.name || 'Participante'),
      bio: String(d.bio || prev.bio || 'En sala'),
      avatarData: typeof d.avatarData === 'string' && d.avatarData ? d.avatarData : prev.avatarData,
      avatarIsVideo:
        d.avatarIsVideo !== undefined ? Boolean(d.avatarIsVideo) : prev.avatarIsVideo,
      avatarPulse: d.avatarPulse !== undefined ? Boolean(d.avatarPulse) : prev.avatarPulse,
      bannerMode: (d.bannerMode as ProfileData['bannerMode']) || prev.bannerMode || 'anim-aurora',
      bannerData: typeof d.bannerData === 'string' && d.bannerData ? d.bannerData : prev.bannerData,
      bannerIsVideo:
        d.bannerIsVideo !== undefined ? Boolean(d.bannerIsVideo) : prev.bannerIsVideo,
      framePreset: (d.framePreset as ProfileData['framePreset']) || prev.framePreset || 'none',
      customFrameColor: String(d.customFrameColor || prev.customFrameColor || '#f5f5f7'),
      customFrameStyle:
        (d.customFrameStyle as ProfileData['customFrameStyle']) || prev.customFrameStyle || 'solid',
      customFrameWidth: String(d.customFrameWidth || prev.customFrameWidth || '4px'),
      customFrameImg:
        typeof d.customFrameImg === 'string' ? d.customFrameImg : prev.customFrameImg || '',
      music: music || prev.music,
      game: game || prev.game,
      stats: stats || prev.stats,
      peerId: String(d.peerId || prev.peerId || ''),
      ts: Number(d.ts || Date.now()),
      lastSeenLocal: Date.now(),
    };

    peerProfilesRef.current.set(pid, merged);
    setPeerProfiles(new Map(peerProfilesRef.current));
    roomPeersRef.current.set(pid, merged);
    setRoomPeers(new Map(roomPeersRef.current));
    FinoDB.setKV('peer_profiles_v1', Object.fromEntries(peerProfilesRef.current));

    if (friendsListRef.current.some((f) => f.id === pid)) {
      addOrUpdateFriend(merged, true);
    }
    if (merged.peerId) {
      transportRef.current?.connectPeerData(merged.peerId);
    }
  }, [addOrUpdateFriend]);

  // ---------- TRANSPORT BOOTSTRAP ----------
  useEffect(() => {
    const mgr = new FinoTransportManager(
      {
        onChatMessage: (m) => ingestIncomingChatMessage(m),
        onRemoteDelete: (id) => applyRemoteDeleteForAll(id),
        onRemotePin: (pkt) => applyRemotePinPacket(pkt),
        onPeerSignal: (d) => handlePeerSignal(d),
        onRtcSignal: (pkt) => {
          if (pkt.kind === 'rtc_offer' && !activeCallRef.current && !localRtcPcRef.current) {
            pendingIceCandidatesRef.current = [];
            incomingRtcOfferRef.current = {
              ...pkt,
              isGlobal: true,
            };
            startCallRingtone();
            setIncomingCallBanner({
              open: true,
              callerName: pkt.callerName || 'Participante',
              modeText:
                pkt.mode === 'video' ? 'Videollamada entrante' : 'Llamada de voz entrante',
            });
            void showBackgroundNotification({
              title: pkt.callerName || 'Llamada entrante',
              body:
                pkt.mode === 'video'
                  ? 'Videollamada entrante en FinoMessage'
                  : 'Llamada de voz entrante en FinoMessage',
              tag: 'fino_call_incoming',
              room: currentRoomRef.current,
            });
            return;
          }
          if (pkt.kind === 'rtc_answer' && localRtcPcRef.current && pkt.sdp) {
            const pc = localRtcPcRef.current;
            pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp))
              .then(() => flushPendingIceCandidates(pc))
              .catch(() => {});
            return;
          }
          if (pkt.kind === 'rtc_ice' && pkt.candidate) {
            const pc = localRtcPcRef.current;
            if (pc && pc.remoteDescription) {
              pc.addIceCandidate(new RTCIceCandidate(pkt.candidate)).catch(() => {});
            } else {
              pendingIceCandidatesRef.current.push(pkt.candidate);
            }
            return;
          }
          if (pkt.kind === 'rtc_hangup') {
            endActiveCall(false);
          }
        },
        onGamePacket: (pkt) => handleIncomingGamePacketRef.current(pkt),
        onPeerCall: (call) => {
          if (activeCallRef.current || localRtcPcRef.current) {
            call.close();
            return;
          }
          incomingCallRef.current = call;
          const meta = (call.metadata || {}) as { callerName?: string; mode?: string };
          startCallRingtone();
          setIncomingCallBanner({
            open: true,
            callerName: meta.callerName || 'Participante',
            modeText:
              meta.mode === 'video' ? 'Videollamada entrante' : 'Llamada de voz entrante',
          });
          void showBackgroundNotification({
            title: meta.callerName || 'Llamada entrante',
            body:
              meta.mode === 'video'
                ? 'Videollamada entrante en FinoMessage'
                : 'Llamada de voz entrante en FinoMessage',
            tag: 'fino_call_incoming',
            room: currentRoomRef.current,
          });
        },
        onMediaTransferProgress: (info) => {
          setMediaProgress({ ratio: info.ratio, direction: info.direction });
          if (mediaProgressClearRef.current !== null) {
            window.clearTimeout(mediaProgressClearRef.current);
          }
          if (info.ratio >= 1) {
            mediaProgressClearRef.current = window.setTimeout(() => setMediaProgress(null), 900);
          }
        },
        onConnectionChange: (st) => {
          setConnState(st);
          if (st.mqttConnected || st.peerOpen) {
            setMessages((prev) => {
              let changed = false;
              const next = prev.map((m) => {
                if (m.deliveryStatus === 'pending') {
                  changed = true;
                  return { ...m, deliveryStatus: 'sent' as const };
                }
                return m;
              });
              if (changed && currentRoomRef.current) {
                FinoDB.setKV(`room_msgs_${currentRoomRef.current}`, next.slice(-160));
                return next;
              }
              return prev;
            });
          }
        },
        getRecentMessagesForSync: () => messagesRef.current.slice(-40),
        getMyProfilePayload: (inc) => buildMyNetworkProfilePayload(inc),
      },
      {
        onStatusChange: (txt) => setDirectoryStatusText(txt),
        onDirectoryPeer: (pid, data) => {
          setDirectoryPeers((prev) => {
            const next = new Map(prev);
            const existing = next.get(pid) || createDefaultProfile(String(data.name || 'Usuario'));
            const merged = { ...existing, ...data, clientId: pid };
            next.set(pid, merged);
            return next;
          });
          setPeerProfiles((prev) => {
            const next = new Map(prev);
            const existing = next.get(pid) || createDefaultProfile(String(data.name || 'Usuario'));
            const merged = { ...existing, ...data, clientId: pid };
            next.set(pid, merged);
            peerProfilesRef.current = next;
            return next;
          });
        },
        onInboxPacket: (pkt: DirectoryInboxPacket) => {
          const fromId = String(pkt.fromId || pkt.profile?.clientId || '');
          if (!fromId || myKnownIds.has(fromId)) return;

          if (
            pkt.kind === 'friend_request' ||
            pkt.kind === 'dm_request' ||
            (pkt.kind === 'friend_ping' && !friendsListRef.current.some((f) => f.id === fromId)) ||
            (pkt.kind === 'dm_invite' && !friendsListRef.current.some((f) => f.id === fromId))
          ) {
            const reqKind: AppMailRequest['kind'] =
              pkt.kind === 'dm_request' || pkt.kind === 'dm_invite' ? 'dm_request' : 'friend_request';
            const reqId = pkt.reqId || `req_${fromId}_${reqKind}`;
            const incoming: AppMailRequest = {
              id: reqId,
              kind: reqKind,
              fromId,
              fromName: pkt.fromName || pkt.profile?.name || 'Usuario',
              fromAvatar: pkt.profile?.avatarData || '',
              fromFrame: pkt.profile?.framePreset || 'none',
              message: pkt.message || '',
              roomCode: pkt.roomCode || computeDmRoomCode(fromId),
              profile: pkt.profile,
              ts: pkt.ts || Date.now(),
              status: 'pending',
            };
            setMailRequests((prev) => {
              if (prev.some((r) => r.id === reqId && r.status !== 'pending')) return prev;
              const next = [incoming, ...prev.filter((r) => r.id !== reqId)].slice(0, 60);
              FinoDB.setKV('mail_inbox_v1', next);
              return next;
            });
            showToast(`Correo: ${incoming.fromName} te envió una solicitud`);
            void showBackgroundNotification({
              title: incoming.fromName || 'FinoMessage',
              body:
                reqKind === 'dm_request'
                  ? 'Te envió una solicitud de mensaje'
                  : 'Te envió una solicitud de amistad',
              tag: `fino_mail_${reqId}`,
            });
          } else if (pkt.kind === 'request_accept') {
            const reqId = pkt.reqId || '';
            if (pkt.profile) addOrUpdateFriend(pkt.profile, true);
            setSentRequests((prev) => {
              const next = prev.filter((s) => s.toId !== fromId && (!reqId || s.id !== reqId));
              FinoDB.setKV('mail_sent_v1', next);
              return next;
            });
            if (pkt.roomCode) {
              updateChatMeta(pkt.roomCode, {
                title: pkt.fromName || pkt.profile?.name || 'Amigo',
                peerId: fromId,
                lastText: '¡Solicitud aceptada! Ya pueden chatear',
                lastTs: Date.now(),
              });
            }
            showToast(`${pkt.fromName || 'Tu contacto'} aceptó tu solicitud`);
          } else if (pkt.kind === 'request_reject') {
            const reqId = pkt.reqId || '';
            setSentRequests((prev) => {
              const next = prev.filter((s) => s.toId !== fromId && (!reqId || s.id !== reqId));
              FinoDB.setKV('mail_sent_v1', next);
              return next;
            });
            showToast(`${pkt.fromName || 'El usuario'} rechazó tu solicitud`);
          } else if (pkt.kind === 'friend_remove' && pkt.fromId) {
            removeFriendById(pkt.fromId, false);
            showToast(`${pkt.fromName || 'Un contacto'} canceló la amistad`);
          } else if (pkt.kind === 'group_invite' && pkt.roomCode) {
            const reqId = `grp_req_${pkt.roomCode}`;
            const alreadyMember = groupsListRef.current.some((g) => g.roomCode === pkt.roomCode);
            if (alreadyMember) return;
            const incoming: AppMailRequest = {
              id: reqId,
              kind: 'group_invite',
              fromId,
              fromName: pkt.fromName || 'Amigo',
              fromAvatar: pkt.profile?.avatarData || '',
              message: pkt.message || `Te invitó al grupo "${pkt.groupName || 'Grupo'}"`,
              roomCode: pkt.roomCode,
              groupId: pkt.groupId,
              groupName: pkt.groupName || 'Grupo',
              members: pkt.members || [],
              ts: pkt.ts || Date.now(),
              status: 'pending',
            };
            setMailRequests((prev) => {
              if (prev.some((r) => r.id === reqId && r.status === 'pending')) return prev;
              const next = [incoming, ...prev.filter((r) => r.id !== reqId)].slice(0, 60);
              FinoDB.setKV('mail_inbox_v1', next);
              return next;
            });
            showToast(`Correo: invitación al grupo "${pkt.groupName || 'Grupo'}"`);
            void showBackgroundNotification({
              title: incoming.fromName || 'FinoMessage',
              body: `Te invitó al grupo "${pkt.groupName || 'Grupo'}"`,
              tag: `fino_mail_${reqId}`,
            });
          } else if (pkt.kind === 'group_leave' && pkt.roomCode) {
            setGroupsList((prev) => {
              const next = prev.map((g) =>
                g.roomCode === pkt.roomCode
                  ? { ...g, members: (g.members || []).filter((m) => m.id !== pkt.fromId) }
                  : g
              );
              FinoDB.setKV('groups_v1', next);
              return next;
            });
            showToast(`${pkt.fromName || 'Alguien'} salió del grupo ${pkt.groupName || ''}`);
          } else if (pkt.kind === 'dm_invite' && pkt.roomCode) {
            // Existing friend direct chat notification
            updateChatMeta(pkt.roomCode, {
              title: pkt.fromName || 'Amigo',
              peerId: pkt.fromId,
              lastText: 'Abrió el chat contigo',
              lastTs: Date.now(),
            });
            showToast(`${pkt.fromName || 'Un amigo'} abrió un chat contigo`);
            void showBackgroundNotification({
              title: pkt.fromName || 'FinoMessage',
              body: 'Abrió un chat contigo',
              tag: `fino_msg_${pkt.roomCode}`,
              room: pkt.roomCode,
            });
          }
        },
        onWorkshopItem: (item: WorkshopItem) => {
          setWorkshopItems((prev) => {
            const existing = prev.find((x) => x.id === item.id);
            if (existing) {
              const incomingTs = item.updatedAt || item.createdAt || 0;
              const existingTs = existing.updatedAt || existing.createdAt || 0;
              if (incomingTs <= existingTs) return prev;
              const next = prev.map((x) => (x.id === item.id ? item : x));
              FinoDB.setKV('ws_items_v1', next);
              return next;
            }
            const next = [item, ...prev].slice(0, 80);
            FinoDB.setKV('ws_items_v1', next);
            return next;
          });
        },
        onWorkshopDelete: (authorId: string, itemId: string) => {
          setWorkshopItems((prev) => {
            const target = prev.find((x) => x.id === itemId);
            if (!target) return prev;
            if (authorId && target.authorId && target.authorId !== authorId) return prev;
            const next = prev.filter((x) => x.id !== itemId);
            FinoDB.setKV('ws_items_v1', next);
            return next;
          });
        },
        onStatusItem: (st: UserStatusItem) => {
          if (!st || !st.id || !st.authorId || st.expiresAt <= Date.now()) return;
          setStatuses((prev) => {
            const without = prev.filter((x) => x.id !== st.id && x.expiresAt > Date.now());
            const next = [st, ...without].slice(0, 100);
            FinoDB.setKV('statuses_v1', next);
            return next;
          });
        },
        onStatusDelete: (authorId: string, statusId: string) => {
          setStatuses((prev) => {
            const next = prev.filter((x) => !(x.id === statusId && x.authorId === authorId));
            FinoDB.setKV('statuses_v1', next);
            return next;
          });
        },
      }
    );
    transportRef.current = mgr;
    const onOnline = () => {
      setIsOnline(true);
      mgr.reconnectIfNeeded(buildDirectoryCardPayload());
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        setIsOnline(navigator.onLine);
        mgr.reconnectIfNeeded(buildDirectoryCardPayload());
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVis);
      mgr.destroy();
    };
  }, [
    addOrUpdateFriend,
    applyRemoteDeleteForAll,
    applyRemotePinPacket,
    buildDirectoryCardPayload,
    buildMyNetworkProfilePayload,
    endActiveCall,
    flushPendingIceCandidates,
    handlePeerSignal,
    ingestIncomingChatMessage,
    removeFriendById,
    showToast,
    updateChatMeta,
  ]);

  // ---------- HYDRATION ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [
          savedSettings,
          savedProfile,
          savedFriends,
          savedGroups,
          savedChatMeta,
          savedFavorites,
          savedPeerProfiles,
          savedStickers,
          savedOpenedGifts,
          savedScheduledMsgs,
          savedWsItems,
          savedWsDownloaded,
          savedWsActiveTheme,
          savedWsActiveIconPack,
          savedWsCooldowns,
          wpUrl,
          callWpUrl,
          menuWpUrl,
          bgmUrl,
          banUrl,
          avUrl,
        ] = await Promise.all([
          FinoDB.getKV<Partial<AppSettings>>('app_settings_v2'),
          FinoDB.getKV<Partial<ProfileData>>('my_profile_v2'),
          FinoDB.getKV<FriendEntry[]>('friends_v1'),
          FinoDB.getKV<GroupEntry[]>('groups_v1'),
          FinoDB.getKV<Record<string, ChatMeta>>('chat_meta_v1'),
          FinoDB.getKV<FavoriteMessage[]>('favorites_v1'),
          FinoDB.getKV<Record<string, ProfileData>>('peer_profiles_v1'),
          FinoDB.getStickers(),
          FinoDB.getKV<string[]>('opened_gifts_v1'),
          FinoDB.getKV<ScheduledMessage[]>('scheduled_msgs_v1'),
          FinoDB.getKV<WorkshopItem[]>('ws_items_v1'),
          FinoDB.getKV<string[]>('ws_downloaded_v1'),
          FinoDB.getKV<string | null>('ws_active_theme_v1'),
          FinoDB.getKV<string | null>('ws_active_iconpack_v1'),
          FinoDB.getKV<WorkshopCooldowns>('ws_cooldowns_v1'),
          FinoDB.getMediaUrl('wallpaper_video'),
          FinoDB.getMediaUrl('call_wallpaper_video'),
          FinoDB.getMediaUrl('menu_wallpaper_video'),
          FinoDB.getMediaUrl('bgm_audio'),
          FinoDB.getMediaUrl('banner_video'),
          FinoDB.getMediaUrl('avatar_video'),
        ]);

        if (cancelled) return;

        let savedRoom = 'sala123';
        let alreadyWipedV3 = false;
        try {
          savedRoom = localStorage.getItem(STORAGE_ROOM) || 'sala123';
          alreadyWipedV3 = localStorage.getItem(STORAGE_USERS_RESET_KEY) === '1';
        } catch {
          // ignore
        }

        // One-time purge of all legacy pre-v3 users & directory peers so only completed profiles exist
        let effectiveFriends = Array.isArray(savedFriends) ? savedFriends : [];
        let effectivePeerProfiles = savedPeerProfiles && typeof savedPeerProfiles === 'object' ? savedPeerProfiles : {};
        let effectiveProfileRaw = savedProfile || null;
        if (!alreadyWipedV3) {
          effectiveFriends = [];
          effectivePeerProfiles = {};
          if (!effectiveProfileRaw?.profileCompleted) {
            effectiveProfileRaw = null;
          }
          try {
            localStorage.setItem(STORAGE_USERS_RESET_KEY, '1');
            localStorage.removeItem(STORAGE_NAME);
          } catch {
            // ignore
          }
          FinoDB.setKV('friends_v1', []);
          FinoDB.setKV('peer_profiles_v1', {});
          FinoDB.setKV('mail_inbox_v1', []);
          FinoDB.setKV('mail_sent_v1', []);
          if (!effectiveProfileRaw) {
            FinoDB.setKV('my_profile_v2', null);
          }
        }

        const mergedSettings = { ...DEFAULT_SETTINGS, ...(savedSettings || {}) };
        const profileValid = isValidCompletedProfile(effectiveProfileRaw);
        const mergedProfile: ProfileData = {
          ...createDefaultProfile(profileValid ? effectiveProfileRaw!.name! : ''),
          ...(effectiveProfileRaw || {}),
          name: profileValid ? effectiveProfileRaw!.name!.trim() : '',
          profileCompleted: profileValid,
        };

        setSettings(mergedSettings);
        setMyProfile(mergedProfile);
        setProfileSetupRequired(!profileValid);
        setUsernameInput(profileValid ? mergedProfile.name : '');
        setRoomInput(savedRoom);

        setFriendsList(effectiveFriends);
        if (Array.isArray(savedGroups)) setGroupsList(savedGroups);
        if (savedChatMeta && typeof savedChatMeta === 'object') setChatMetaMap(savedChatMeta);
        if (Array.isArray(savedFavorites)) setFavoriteMsgs(savedFavorites);
        const peerMap = new Map<string, ProfileData>(Object.entries(effectivePeerProfiles));
        peerProfilesRef.current = peerMap;
        setPeerProfiles(peerMap);
        if (Array.isArray(savedStickers)) setCustomStickers(savedStickers);
        if (Array.isArray(savedOpenedGifts)) {
          setOpenedGifts(new Set(savedOpenedGifts.filter((id) => typeof id === 'string')));
        }
        if (Array.isArray(savedScheduledMsgs)) {
          setScheduledMsgs(savedScheduledMsgs);
        }
        if (Array.isArray(savedWsItems)) setWorkshopItems(savedWsItems);
        if (Array.isArray(savedWsDownloaded)) {
          setWorkshopDownloadedIds(new Set(savedWsDownloaded));
        }
        if (savedWsCooldowns && typeof savedWsCooldowns === 'object') {
          setWorkshopCooldowns({
            lastThemeAt: Number(savedWsCooldowns.lastThemeAt || 0),
            lastFontPackAt: Number(savedWsCooldowns.lastFontPackAt || 0),
            lastStickerPackAt: Number(savedWsCooldowns.lastStickerPackAt || 0),
            lastGameAt: Number(savedWsCooldowns.lastGameAt || 0),
            lastIconPackAt: Number(savedWsCooldowns.lastIconPackAt || 0),
          });
        }
        let hydratedActiveTheme: WorkshopThemeItem | null = null;
        if (savedWsActiveTheme) {
          const allT = [
            ...BUILTIN_WORKSHOP_THEMES,
            ...(Array.isArray(savedWsItems)
              ? savedWsItems.filter((x): x is WorkshopThemeItem => x.kind === 'theme')
              : []),
          ];
          const found = allT.find((t) => t.id === savedWsActiveTheme) || null;
          if (found) {
            hydratedActiveTheme = found;
            setActiveWorkshopThemeId(found.id);
            applyWorkshopThemeToDocument(found);
          }
        }
        const savedWsActiveFont = await FinoDB.getKV<string | null>('ws_active_fontpack_v1');
        if (savedWsActiveFont) {
          const allF = [
            ...BUILTIN_WORKSHOP_FONT_PACKS,
            ...(Array.isArray(savedWsItems)
              ? savedWsItems.filter((x): x is WorkshopFontPackItem => x.kind === 'font_pack')
              : []),
          ];
          const foundFont = allF.find((f) => f.id === savedWsActiveFont) || null;
          if (foundFont) {
            if (foundFont.customFontName && foundFont.customFontData) {
              registerCustomFontFace(foundFont.customFontName, foundFont.customFontData);
            }
            setActiveWorkshopFontPackId(foundFont.id);
            applyWorkshopFontPackToDocument(foundFont, hydratedActiveTheme);
          }
        }
        if (savedWsActiveIconPack) {
          const allI = [
            ...BUILTIN_WORKSHOP_ICON_PACKS,
            ...(Array.isArray(savedWsItems)
              ? savedWsItems.filter((x): x is WorkshopIconPackItem => x.kind === 'icon_pack')
              : []),
          ];
          const foundIcon = allI.find((p) => p.id === savedWsActiveIconPack) || null;
          if (foundIcon) {
            setActiveWorkshopIconPackId(foundIcon.id);
            applyWorkshopIconPackToDocument(foundIcon);
          }
        }

        const [savedMail, savedSent, savedStatuses] = await Promise.all([
          FinoDB.getKV<AppMailRequest[]>('mail_inbox_v1'),
          FinoDB.getKV<SentMailRequest[]>('mail_sent_v1'),
          FinoDB.getKV<UserStatusItem[]>('statuses_v1'),
        ]);
        if (alreadyWipedV3 && Array.isArray(savedMail)) setMailRequests(savedMail);
        if (alreadyWipedV3 && Array.isArray(savedSent)) setSentRequests(savedSent);
        if (Array.isArray(savedStatuses)) {
          setStatuses(savedStatuses.filter((s) => s.expiresAt > Date.now()));
        }

        setWallpaperVideoUrl(wpUrl);
        setCallWallpaperVideoUrl(callWpUrl);
        setMenuWallpaperVideoUrl(menuWpUrl);
        setCustomBgmUrl(bgmUrl);
        setMyBannerVideoUrl(banUrl);
        setMyAvatarVideoUrl(avUrl);
        setHydrated(true);

        // Connect global directory shortly after hydration (only publishes if profile is properly completed!)
        window.setTimeout(() => {
          transportRef.current?.ensureDirectoryMqtt({
            clientId: CLIENT_ID,
            name: profileValid ? mergedProfile.name : '',
            bio: mergedProfile.bio || 'Disponible en FinoMessage',
            avatarData:
              mergedProfile.avatarData && mergedProfile.avatarData.length <= 28000
                ? mergedProfile.avatarData
                : '',
            framePreset: mergedProfile.framePreset || 'none',
            customFrameColor: mergedProfile.customFrameColor || '#f5f5f7',
            customFrameStyle: mergedProfile.customFrameStyle || 'solid',
            customFrameWidth: mergedProfile.customFrameWidth || '4px',
            music: mergedProfile.music,
            game: mergedProfile.game,
            stats: {
              ...mergedProfile.stats,
              friends: effectiveFriends.length,
            },
            profileCompleted: profileValid,
            ts: Date.now(),
          });
        }, 500);

        window.setTimeout(() => {
          if (!settingsRef.current.hidePou && profileValid) {
            triggerPouSpeech('¡Hola! Soy Pou. Tócame si quieres un chiste de humor negro.', true);
          }
        }, 1800);
      } catch {
        setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [triggerPouSpeech]);

  // ---------- BODY CLASSES & THEME SYNC ----------
  useEffect(() => {
    const body = document.body;
    const isLight = settings.theme === 'light';
    body.setAttribute('data-theme', isLight ? 'light' : 'dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isLight ? '#eef0f4' : '#000000');

    body.classList.toggle('perf-60hz', Boolean(settings.smooth60Hz));
    body.classList.toggle('perf-noblur', Boolean(settings.noBlur));
    body.classList.toggle('perf-noanim', Boolean(settings.noAnim));
    body.classList.toggle('perf-noshadow', Boolean(settings.noShadows));
    body.classList.toggle('perf-pausevid', Boolean(settings.pauseVideos));
    body.classList.toggle('perf-solid', Boolean(settings.solidSurface));
    body.classList.toggle('perf-nofx', Boolean(settings.noFx));
    body.classList.toggle('perf-compact-stickers', Boolean(settings.compactStickers));
    body.classList.toggle('perf-litemedia', Boolean(settings.liteMedia));
    body.classList.toggle('perf-hidepou', Boolean(settings.hidePou));
  }, [settings]);

  // ---------- BGM AUDIO ENGINE SYNC ----------
  const bgmBlocked = bgmUserPaused || bgmCallPaused || bgmVoicePlayPaused || bgmVoiceRecPaused;
  const bgmPlayingNow = settings.bgmMode !== 'off' && !bgmBlocked;

  useEffect(() => {
    AmbientMusicEngine.attachAudioElement(bgmAudioElRef.current);
    AmbientMusicEngine.setCustomUrl(customBgmUrl);
  }, [customBgmUrl]);

  useEffect(() => {
    AmbientMusicEngine.setVolume(settings.bgmVolume ?? 38);
  }, [settings.bgmVolume]);

  useEffect(() => {
    if (!hydrated) return;
    if (settings.bgmMode === 'off' || bgmBlocked) {
      AmbientMusicEngine.stop();
    } else {
      AmbientMusicEngine.start(settings.bgmMode, false, settingsRef.current.bgmVolume ?? 38);
    }
  }, [hydrated, settings.bgmMode, bgmBlocked, customBgmUrl]);

  // Stale peer pruning in room
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!currentRoomRef.current) return;
      const now = Date.now();
      let removed = false;
      roomPeersRef.current.forEach((p, pid) => {
        if (now - (p.lastSeenLocal || p.ts || 0) > 45000) {
          roomPeersRef.current.delete(pid);
          removed = true;
        }
      });
      if (removed) setRoomPeers(new Map(roomPeersRef.current));
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  // ---------- ACTIONS ----------
  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>, toastMsg?: string) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.bgmMode !== undefined) {
          setBgmUserPaused(false);
        }
        FinoDB.setKV('app_settings_v2', next);
        return next;
      });
      if (toastMsg) showToast(toastMsg);
    },
    [showToast]
  );

  const handleSaveOwnProfile = useCallback(
    (updated: ProfileData, bannerVidUrl?: string, avatarVidUrl?: string) => {
      const merged: ProfileData = {
        ...updated,
        profileCompleted: true,
        stats: {
          ...updated.stats,
          friends: friendsListRef.current.length,
        },
      };
      setMyProfile(merged);
      setProfileSetupRequired(false);
      if (bannerVidUrl !== undefined) setMyBannerVideoUrl(bannerVidUrl);
      if (avatarVidUrl !== undefined) setMyAvatarVideoUrl(avatarVidUrl);
      setUsernameInput(merged.name);
      try {
        localStorage.setItem(STORAGE_NAME, merged.name);
      } catch {
        // ignore
      }
      FinoDB.setKV('my_profile_v2', merged);
      transportRef.current?.broadcastProfile(true);
      transportRef.current?.publishDirectoryCard({
        clientId: CLIENT_ID,
        name: merged.name,
        bio: merged.bio,
        avatarData:
          merged.avatarData && merged.avatarData.length <= 28000 ? merged.avatarData : '',
        framePreset: merged.framePreset,
        customFrameColor: merged.customFrameColor,
        customFrameStyle: merged.customFrameStyle,
        customFrameWidth: merged.customFrameWidth,
        music: merged.music,
        game: merged.game,
        stats: merged.stats,
        profileCompleted: true,
        ts: Date.now(),
      });
      setProfileModal({ open: false, isOwn: true, peerProfile: null });
      showToast('Perfil creado y guardado');
    },
    [showToast]
  );

  const handleUpdateActivity = useCallback(
    (patch: Partial<ProfileData>, toastMsg?: string) => {
      setMyProfile((prev) => {
        const next = { ...prev, ...patch };
        FinoDB.setKV('my_profile_v2', next);
        return next;
      });
      window.setTimeout(() => {
        transportRef.current?.broadcastProfile(false);
        transportRef.current?.publishDirectoryCard(buildDirectoryCardPayload());
      }, 40);
      if (toastMsg) showToast(toastMsg);
    },
    [buildDirectoryCardPayload, showToast]
  );

  const joinRoom = useCallback(
    async (rawName: string, rawRoom: string, explicitTitle?: string, overrideMode?: TransportMode) => {
      const name = rawName.trim() || myProfileRef.current.name || 'Usuario';
      const room = sanitizeRoom(rawRoom);
      if (!name || !room) {
        showToast('Completa tu nombre y código de sala');
        return;
      }

      const mode = overrideMode || selectedTransportRef.current;
      try {
        localStorage.setItem(STORAGE_NAME, name);
        localStorage.setItem(STORAGE_ROOM, room);
      } catch {
        // ignore
      }

      // Update profile name + joinedRooms
      setMyProfile((prev) => {
        const joined = prev.joinedRooms.includes(room)
          ? prev.joinedRooms
          : [...prev.joinedRooms, room];
        const next: ProfileData = {
          ...prev,
          name,
          joinedRooms: joined,
          stats: { ...prev.stats, rooms: joined.length },
        };
        FinoDB.setKV('my_profile_v2', next);
        return next;
      });

      if (explicitTitle) {
        updateChatMeta(room, { title: explicitTitle, lastTs: Date.now() });
      }

      seenIdsRef.current.clear();
      deletedIdsRef.current.clear();
      roomPeersRef.current.clear();
      setRoomPeers(new Map());
      setReplyTarget(null);
      setMessages([]);
      setPinnedMsg(null);
      setCurrentUser(name);
      setCurrentRoom(room);
      currentUserRef.current = name;
      currentRoomRef.current = room;
      setInChat(true);

      // Load local persisted history, deleted IDs, and pinned message
      const [savedDel, savedPin, savedMsgs] = await Promise.all([
        FinoDB.getKV<string[]>(`room_deleted_${room}`),
        FinoDB.getKV<PinnedMsgInfo>(`room_pin_${room}`),
        FinoDB.getKV<ChatMessage[]>(`room_msgs_${room}`),
      ]);

      if (currentRoomRef.current !== room) return;

      if (Array.isArray(savedDel)) {
        savedDel.forEach((id) => deletedIdsRef.current.add(id));
      }
      if (savedPin && savedPin.id) {
        setPinnedMsg(savedPin);
      }
      if (Array.isArray(savedMsgs)) {
        savedMsgs.forEach((m) => {
          if (m && m.id && !deletedIdsRef.current.has(m.id)) {
            seenIdsRef.current.add(m.id);
          }
        });
        setMessages(
          savedMsgs
            .filter((m) => m && m.id && !deletedIdsRef.current.has(m.id))
            .sort((a, b) => a.ts - b.ts)
        );
      }

      transportRef.current?.enterRoom(room, name, mode, buildDirectoryCardPayload());

      if (mode === 'bluetooth') {
        showToast('Modo Bluetooth: enlace local activo');
      } else if (mode === 'hotspot') {
        showToast('Modo Hotspot: enlace activo');
      }
    },
    [buildDirectoryCardPayload, showToast, updateChatMeta]
  );

  // Handle room navigation requested by clicking a mobile notification
  useEffect(() => {
    const onOpenRoom = (ev: Event) => {
      const room = (ev as CustomEvent<{ room?: string }>).detail?.room;
      if (!room) return;
      const myName = currentUserRef.current || myProfileRef.current.name || 'Usuario';
      if (room !== currentRoomRef.current) {
        void joinRoom(myName, room);
      }
    };
    window.addEventListener('fino:open-room', onOpenRoom);
    return () => window.removeEventListener('fino:open-room', onOpenRoom);
  }, [joinRoom]);

  const leaveRoom = useCallback(() => {
    const curGame = activeGameMatchRef.current;
    if (curGame && curGame.status !== 'LEFT' && currentRoomRef.current) {
      transportRef.current?.publishGamePacket({
        kind: 'game_leave',
        room: currentRoomRef.current,
        clientId: CLIENT_ID,
        matchId: curGame.matchId,
        leaverName: currentUserRef.current || myProfileRef.current.name || 'Compañero',
        ts: Date.now(),
      });
    }
    activeGameMatchRef.current = null;
    setActiveGameMatch(null);
    setIncomingGameInvite(null);
    setGameModalOpen(false);
    endActiveCall(false);
    transportRef.current?.leaveRoom();
    roomPeersRef.current.clear();
    setRoomPeers(new Map());
    setMessages([]);
    setPinnedMsg(null);
    setReplyTarget(null);
    setCurrentRoom('');
    currentRoomRef.current = '';
    setInChat(false);
  }, [endActiveCall]);

  // ---------- 2-PLAYER CHAT MINIGAMES ----------
  const handleIncomingGamePacket = useCallback(
    (pkt: GameSignalPacket) => {
      if (!currentRoomRef.current || pkt.room !== currentRoomRef.current) return;

      if (pkt.kind === 'game_invite') {
        if (pkt.targetId && !myKnownIds.has(pkt.targetId)) return;
        setIncomingGameInvite({ match: pkt.match });
        playGameInviteSound();
        return;
      }

      if (pkt.kind === 'game_accept') {
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.matchId || cur.hostId !== CLIENT_ID) return;
        const next: MiniGameMatch = {
          ...cur,
          guestId: pkt.guestId,
          guestName: pkt.guestName || cur.guestName || 'Compañero',
          status: 'PLAYING',
          seq: cur.seq + 1,
          reactionPhase: cur.gameId === 'reaction' ? 'wait' : cur.reactionPhase,
          reactionGoAt: 0,
          reactionHostMs: null,
          reactionGuestMs: null,
          reactionHostFoul: false,
          reactionGuestFoul: false,
          kartStartAt: cur.gameId === 'kart3d' ? Date.now() + 500 : cur.kartStartAt,
        };
        activeGameMatchRef.current = next;
        setActiveGameMatch(next);
        if (next.gameId === 'kart3d') {
          remoteKartPosRef.current = null;
          remoteKartEventsRef.current = [];
          setGameModalOpen(false);
        }
        transportRef.current?.publishGamePacket({
          kind: 'game_state',
          room: cur.room,
          clientId: CLIENT_ID,
          match: next,
          ts: Date.now(),
        });
        playGameMoveSound();
        showToast(`${next.guestName} aceptó jugar ${getMiniGameTitle(next.gameId)}`);
        return;
      }

      if (pkt.kind === 'game_decline') {
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.matchId) return;
        activeGameMatchRef.current = null;
        setActiveGameMatch(null);
        showToast(`${pkt.declinerName || 'Tu compañero'} rechazó el reto`);
        return;
      }

      if (pkt.kind === 'game_state') {
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.match.matchId) return;
        if (pkt.match.seq <= cur.seq && pkt.match.round <= cur.round) return;

        const myRole: MiniGameRole = pkt.match.hostId === CLIENT_ID ? 'host' : 'guest';
        if (pkt.match.status === 'GAME_OVER' && cur.status !== 'GAME_OVER') {
          if (pkt.match.winner === 'draw') playGameDrawSound();
          else if (pkt.match.winner === myRole) playGameWinSound();
          else playGameLoseSound();
        } else if (pkt.match.seq > cur.seq) {
          playGameMoveSound();
        }

        if (pkt.match.gameId === 'kart3d' && pkt.match.status === 'PLAYING') {
          if (cur.status !== 'PLAYING') {
            remoteKartPosRef.current = null;
            remoteKartEventsRef.current = [];
          }
          setGameModalOpen(false);
        }
        activeGameMatchRef.current = pkt.match;
        setActiveGameMatch(pkt.match);
        return;
      }

      if (pkt.kind === 'game_rps_pick') {
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.matchId || cur.round !== pkt.round) return;
        const updated: MiniGameMatch = {
          ...cur,
          rpsHostPick: pkt.role === 'host' ? pkt.choice : cur.rpsHostPick,
          rpsGuestPick: pkt.role === 'guest' ? pkt.choice : cur.rpsGuestPick,
        };
        if (
          updated.rpsHostPick &&
          updated.rpsGuestPick &&
          updated.rpsResolvedRound < updated.round
        ) {
          const roundWinner = resolveRpsRound(updated.rpsHostPick, updated.rpsGuestPick);
          const scores = { ...updated.scores };
          if (roundWinner === 'host') scores.host += 1;
          else if (roundWinner === 'guest') scores.guest += 1;
          else scores.draws += 1;
          updated.rpsRoundWinner = roundWinner;
          updated.rpsResolvedRound = updated.round;
          updated.scores = scores;
          if (scores.host >= 3 || scores.guest >= 3) {
            updated.status = 'GAME_OVER';
            updated.winner = scores.host >= 3 ? 'host' : 'guest';
          }
          const myRole: MiniGameRole = updated.hostId === CLIENT_ID ? 'host' : 'guest';
          if (updated.status === 'GAME_OVER') {
            if (updated.winner === myRole) playGameWinSound();
            else playGameLoseSound();
          } else if (roundWinner === 'draw') {
            playGameDrawSound();
          } else if (roundWinner === myRole) {
            playGameWinSound();
          } else {
            playGameLoseSound();
          }
        } else {
          playGameMoveSound();
        }
        activeGameMatchRef.current = updated;
        setActiveGameMatch(updated);
        return;
      }

      if (pkt.kind === 'game_reaction_hit') {
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.matchId || cur.round !== pkt.round) return;
        const isHost = cur.hostId === CLIENT_ID;
        const updated: MiniGameMatch = {
          ...cur,
          reactionHostMs: pkt.role === 'host' ? pkt.ms : cur.reactionHostMs,
          reactionGuestMs: pkt.role === 'guest' ? pkt.ms : cur.reactionGuestMs,
          reactionHostFoul: pkt.role === 'host' ? Boolean(pkt.foul) : cur.reactionHostFoul,
          reactionGuestFoul: pkt.role === 'guest' ? Boolean(pkt.foul) : cur.reactionGuestFoul,
        };
        if (isHost && updated.reactionPhase !== 'done') {
          let roundWinner: MiniGameRole | null = null;
          if (updated.reactionHostFoul) roundWinner = 'guest';
          else if (updated.reactionGuestFoul) roundWinner = 'host';
          else if (updated.reactionHostMs !== null && updated.reactionHostMs !== undefined) {
            if (
              updated.reactionGuestMs === null ||
              updated.reactionGuestMs === undefined ||
              updated.reactionHostMs <= updated.reactionGuestMs
            ) {
              roundWinner = 'host';
            } else {
              roundWinner = 'guest';
            }
          } else if (updated.reactionGuestMs !== null && updated.reactionGuestMs !== undefined) {
            roundWinner = 'guest';
          }
          if (roundWinner) {
            if (reactionTimerRef.current !== null) {
              window.clearTimeout(reactionTimerRef.current);
              reactionTimerRef.current = null;
            }
            const scores = { ...updated.scores };
            if (roundWinner === 'host') scores.host += 1;
            else scores.guest += 1;
            updated.reactionPhase = 'done';
            updated.scores = scores;
            updated.seq = cur.seq + 1;
            if (scores.host >= 3 || scores.guest >= 3) {
              updated.status = 'GAME_OVER';
              updated.winner = scores.host >= 3 ? 'host' : 'guest';
              if (updated.winner === 'host') playGameWinSound();
              else playGameLoseSound();
            } else if (roundWinner === 'host') {
              playGameWinSound();
            } else {
              playGameLoseSound();
            }
            transportRef.current?.publishGamePacket({
              kind: 'game_state',
              room: updated.room,
              clientId: CLIENT_ID,
              match: updated,
              ts: Date.now(),
            });
          }
        }
        activeGameMatchRef.current = updated;
        setActiveGameMatch(updated);
        return;
      }

      if (pkt.kind === 'game_kart_pos') {
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.matchId || pkt.clientId === CLIENT_ID) return;
        remoteKartPosRef.current = pkt.pos;
        return;
      }

      if (pkt.kind === 'game_kart_event') {
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.matchId || pkt.clientId === CLIENT_ID) return;
        remoteKartEventsRef.current.push(pkt.event);
        return;
      }

      if (pkt.kind === 'game_leave') {
        setIncomingGameInvite((prev) =>
          prev && prev.match.matchId === pkt.matchId ? null : prev
        );
        const cur = activeGameMatchRef.current;
        if (!cur || cur.matchId !== pkt.matchId) return;
        if (reactionTimerRef.current !== null) {
          window.clearTimeout(reactionTimerRef.current);
          reactionTimerRef.current = null;
        }
        activeGameMatchRef.current = null;
        setActiveGameMatch(null);
        showToast(`${pkt.leaverName || 'Tu compañero'} salió del minijuego`);
      }
    },
    [showToast]
  );

  useEffect(() => {
    handleIncomingGamePacketRef.current = handleIncomingGamePacket;
  }, [handleIncomingGamePacket]);

  const handleSendGameInvite = useCallback(
    (gameId: MiniGameId, targetPeer: ProfileData | null) => {
      if (!currentRoomRef.current) return;
      const myName = currentUserRef.current || myProfileRef.current.name || 'Usuario';
      const targetId = targetPeer?.clientId || targetPeer?.id || '';
      const match = createInitialMatch({
        room: currentRoomRef.current,
        gameId,
        hostId: CLIENT_ID,
        hostName: myName,
        guestId: targetId,
        guestName: targetPeer?.name || 'Compañero',
        status: 'INVITED',
        seq: 1,
      });
      activeGameMatchRef.current = match;
      setActiveGameMatch(match);
      transportRef.current?.publishGamePacket({
        kind: 'game_invite',
        room: currentRoomRef.current,
        clientId: CLIENT_ID,
        targetId: targetId || undefined,
        match,
        ts: Date.now(),
      });
      playGameMoveSound();
      showToast(`Reto enviado: ${getMiniGameTitle(gameId)}`);
    },
    [showToast]
  );

  const handleAcceptGameInvite = useCallback(
    (overrideMatch?: MiniGameMatch) => {
      const sourceMatch = overrideMatch || incomingGameInvite?.match || activeGameMatchRef.current;
      if (!sourceMatch || !currentRoomRef.current) return;
      const myName = currentUserRef.current || myProfileRef.current.name || 'Usuario';
      const accepted: MiniGameMatch = {
        ...sourceMatch,
        guestId: CLIENT_ID,
        guestName: myName,
        status: 'PLAYING',
        seq: sourceMatch.seq + 1,
      };
      activeGameMatchRef.current = accepted;
      setActiveGameMatch(accepted);
      setIncomingGameInvite(null);
      if (accepted.gameId === 'kart3d') {
        remoteKartPosRef.current = null;
        remoteKartEventsRef.current = [];
        setGameModalOpen(false);
      } else {
        setGameModalOpen(true);
      }
      transportRef.current?.publishGamePacket({
        kind: 'game_accept',
        room: currentRoomRef.current,
        clientId: CLIENT_ID,
        matchId: accepted.matchId,
        guestId: CLIENT_ID,
        guestName: myName,
        ts: Date.now(),
      });
      playGameMoveSound();
    },
    [incomingGameInvite]
  );

  const handleDeclineGameInvite = useCallback(
    (overrideMatch?: MiniGameMatch) => {
      const sourceMatch = overrideMatch || incomingGameInvite?.match || activeGameMatchRef.current;
      setIncomingGameInvite(null);
      if (activeGameMatchRef.current?.matchId === sourceMatch?.matchId) {
        activeGameMatchRef.current = null;
        setActiveGameMatch(null);
      }
      if (sourceMatch && currentRoomRef.current) {
        transportRef.current?.publishGamePacket({
          kind: 'game_decline',
          room: currentRoomRef.current,
          clientId: CLIENT_ID,
          matchId: sourceMatch.matchId,
          declinerName: currentUserRef.current || myProfileRef.current.name || 'Compañero',
          ts: Date.now(),
        });
      }
    },
    [incomingGameInvite]
  );

  const handlePlayTttCell = useCallback((index: number) => {
    const cur = activeGameMatchRef.current;
    if (!cur || cur.gameId !== 'tictactoe' || cur.status !== 'PLAYING') return;
    const myRole: MiniGameRole = cur.hostId === CLIENT_ID ? 'host' : 'guest';
    if (cur.turn !== myRole || cur.tttBoard[index] !== null) return;

    const nextBoard = [...cur.tttBoard];
    nextBoard[index] = myRole;
    const res = checkTttWinner(nextBoard);
    const nextScores = { ...cur.scores };
    if (res.winner === 'host') nextScores.host += 1;
    else if (res.winner === 'guest') nextScores.guest += 1;
    else if (res.winner === 'draw') nextScores.draws += 1;

    const next: MiniGameMatch = {
      ...cur,
      seq: cur.seq + 1,
      tttBoard: nextBoard,
      turn: myRole === 'host' ? 'guest' : 'host',
      status: res.winner ? 'GAME_OVER' : 'PLAYING',
      winner: res.winner,
      winCells: res.winCells,
      scores: nextScores,
    };

    if (res.winner === 'draw') playGameDrawSound();
    else if (res.winner === myRole) playGameWinSound();
    else if (res.winner) playGameLoseSound();
    else playGameMoveSound();

    activeGameMatchRef.current = next;
    setActiveGameMatch(next);
    transportRef.current?.publishGamePacket({
      kind: 'game_state',
      room: cur.room,
      clientId: CLIENT_ID,
      match: next,
      ts: Date.now(),
    });
  }, []);

  const handlePlayC4Column = useCallback((col: number) => {
    const cur = activeGameMatchRef.current;
    if (!cur || cur.gameId !== 'connect4' || cur.status !== 'PLAYING') return;
    const myRole: MiniGameRole = cur.hostId === CLIENT_ID ? 'host' : 'guest';
    if (cur.turn !== myRole) return;
    const row = dropC4Row(cur.c4Board, col);
    if (row === -1) return;

    const nextBoard = [...cur.c4Board];
    nextBoard[row * 7 + col] = myRole;
    const res = checkC4Winner(nextBoard);
    const nextScores = { ...cur.scores };
    if (res.winner === 'host') nextScores.host += 1;
    else if (res.winner === 'guest') nextScores.guest += 1;
    else if (res.winner === 'draw') nextScores.draws += 1;

    const next: MiniGameMatch = {
      ...cur,
      seq: cur.seq + 1,
      c4Board: nextBoard,
      turn: myRole === 'host' ? 'guest' : 'host',
      status: res.winner ? 'GAME_OVER' : 'PLAYING',
      winner: res.winner,
      winCells: res.winCells,
      scores: nextScores,
    };

    if (res.winner === 'draw') playGameDrawSound();
    else if (res.winner === myRole) playGameWinSound();
    else if (res.winner) playGameLoseSound();
    else playGameMoveSound();

    activeGameMatchRef.current = next;
    setActiveGameMatch(next);
    transportRef.current?.publishGamePacket({
      kind: 'game_state',
      room: cur.room,
      clientId: CLIENT_ID,
      match: next,
      ts: Date.now(),
    });
  }, []);

  const handlePlayRpsChoice = useCallback((choice: RpsChoice) => {
    const cur = activeGameMatchRef.current;
    if (!cur || cur.gameId !== 'rps' || cur.status !== 'PLAYING') return;
    const myRole: MiniGameRole = cur.hostId === CLIENT_ID ? 'host' : 'guest';
    const alreadyPicked = myRole === 'host' ? cur.rpsHostPick : cur.rpsGuestPick;
    if (alreadyPicked) return;

    const updated: MiniGameMatch = {
      ...cur,
      rpsHostPick: myRole === 'host' ? choice : cur.rpsHostPick,
      rpsGuestPick: myRole === 'guest' ? choice : cur.rpsGuestPick,
    };

    if (
      updated.rpsHostPick &&
      updated.rpsGuestPick &&
      updated.rpsResolvedRound < updated.round
    ) {
      const roundWinner = resolveRpsRound(updated.rpsHostPick, updated.rpsGuestPick);
      const scores = { ...updated.scores };
      if (roundWinner === 'host') scores.host += 1;
      else if (roundWinner === 'guest') scores.guest += 1;
      else scores.draws += 1;
      updated.rpsRoundWinner = roundWinner;
      updated.rpsResolvedRound = updated.round;
      updated.scores = scores;
      if (scores.host >= 3 || scores.guest >= 3) {
        updated.status = 'GAME_OVER';
        updated.winner = scores.host >= 3 ? 'host' : 'guest';
      }
      if (updated.status === 'GAME_OVER') {
        if (updated.winner === myRole) playGameWinSound();
        else playGameLoseSound();
      } else if (roundWinner === 'draw') {
        playGameDrawSound();
      } else if (roundWinner === myRole) {
        playGameWinSound();
      } else {
        playGameLoseSound();
      }
    } else {
      playGameMoveSound();
    }

    activeGameMatchRef.current = updated;
    setActiveGameMatch(updated);
    transportRef.current?.publishGamePacket({
      kind: 'game_rps_pick',
      room: cur.room,
      clientId: CLIENT_ID,
      matchId: cur.matchId,
      round: cur.round,
      role: myRole,
      choice,
      ts: Date.now(),
    });
  }, []);

  const handleNextRpsRound = useCallback(() => {
    const cur = activeGameMatchRef.current;
    if (!cur || cur.gameId !== 'rps' || cur.status !== 'PLAYING') return;
    const next: MiniGameMatch = {
      ...cur,
      seq: cur.seq + 1,
      round: cur.round + 1,
      rpsHostPick: null,
      rpsGuestPick: null,
      rpsRoundWinner: null,
    };
    activeGameMatchRef.current = next;
    setActiveGameMatch(next);
    playGameMoveSound();
    transportRef.current?.publishGamePacket({
      kind: 'game_state',
      room: cur.room,
      clientId: CLIENT_ID,
      match: next,
      ts: Date.now(),
    });
  }, []);

  // Host triggers green signal after 2.0-4.5s for Reaction Duel
  useEffect(() => {
    const m = activeGameMatch;
    if (!m || m.gameId !== 'reaction' || m.status !== 'PLAYING' || m.reactionPhase !== 'wait') {
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = null;
      }
      return;
    }
    if (m.hostId !== CLIENT_ID) return;
    if (reactionTimerRef.current !== null) return;
    const delay = 2000 + Math.floor(Math.random() * 2500);
    reactionTimerRef.current = window.setTimeout(() => {
      reactionTimerRef.current = null;
      const cur = activeGameMatchRef.current;
      if (!cur || cur.matchId !== m.matchId || cur.round !== m.round || cur.reactionPhase !== 'wait') {
        return;
      }
      const next: MiniGameMatch = {
        ...cur,
        seq: cur.seq + 1,
        reactionPhase: 'go',
        reactionGoAt: Date.now(),
      };
      activeGameMatchRef.current = next;
      setActiveGameMatch(next);
      transportRef.current?.publishGamePacket({
        kind: 'game_state',
        room: next.room,
        clientId: CLIENT_ID,
        match: next,
        ts: Date.now(),
      });
      playGameMoveSound();
    }, delay);
  }, [activeGameMatch]);

  const handleFlipMemoryCard = useCallback((index: number) => {
    const cur = activeGameMatchRef.current;
    if (!cur || cur.gameId !== 'memory' || cur.status !== 'PLAYING' || !cur.memoryBoard) return;
    const myRole: MiniGameRole = cur.hostId === CLIENT_ID ? 'host' : 'guest';
    if (cur.turn !== myRole) return;
    const revealed = cur.memoryRevealed || [];
    if (revealed.length >= 2 || revealed.includes(index) || cur.memoryBoard[index]?.matchedBy) {
      return;
    }
    const nextRevealed = [...revealed, index];
    const nextBoard = cur.memoryBoard.map((c) => ({ ...c }));
    const nextPairs = { ...(cur.memoryPairs || { host: 0, guest: 0 }) };
    let nextTurn: MiniGameRole = myRole;
    let nextStatus: MiniGameMatch['status'] = 'PLAYING';
    let winner: MiniGameMatch['winner'] = null;
    const nextScores = { ...cur.scores };

    if (nextRevealed.length === 2) {
      const [a, b] = nextRevealed;
      if (nextBoard[a].symbol === nextBoard[b].symbol) {
        nextBoard[a].matchedBy = myRole;
        nextBoard[b].matchedBy = myRole;
        nextPairs[myRole] += 1;
        nextScores[myRole] = nextPairs[myRole];
        nextRevealed.length = 0;
        const totalMatched = nextPairs.host + nextPairs.guest;
        if (totalMatched >= nextBoard.length / 2) {
          nextStatus = 'GAME_OVER';
          winner =
            nextPairs.host > nextPairs.guest
              ? 'host'
              : nextPairs.guest > nextPairs.host
              ? 'guest'
              : 'draw';
          if (winner === 'draw') playGameDrawSound();
          else if (winner === myRole) playGameWinSound();
          else playGameLoseSound();
        } else {
          playGameMoveSound();
        }
      } else {
        playGameMoveSound();
        const showState: MiniGameMatch = {
          ...cur,
          seq: cur.seq + 1,
          memoryBoard: nextBoard,
          memoryRevealed: nextRevealed,
          memoryPairs: nextPairs,
        };
        activeGameMatchRef.current = showState;
        setActiveGameMatch(showState);
        transportRef.current?.publishGamePacket({
          kind: 'game_state',
          room: cur.room,
          clientId: CLIENT_ID,
          match: showState,
          ts: Date.now(),
        });
        const matchId = cur.matchId;
        window.setTimeout(() => {
          const latest = activeGameMatchRef.current;
          if (!latest || latest.matchId !== matchId || latest.status !== 'PLAYING') return;
          const hidden: MiniGameMatch = {
            ...latest,
            seq: latest.seq + 1,
            memoryRevealed: [],
            turn: myRole === 'host' ? 'guest' : 'host',
          };
          activeGameMatchRef.current = hidden;
          setActiveGameMatch(hidden);
          transportRef.current?.publishGamePacket({
            kind: 'game_state',
            room: hidden.room,
            clientId: CLIENT_ID,
            match: hidden,
            ts: Date.now(),
          });
        }, 720);
        return;
      }
    } else {
      playGameMoveSound();
    }

    const next: MiniGameMatch = {
      ...cur,
      seq: cur.seq + 1,
      memoryBoard: nextBoard,
      memoryRevealed: nextRevealed,
      memoryPairs: nextPairs,
      scores: nextScores,
      turn: nextTurn,
      status: nextStatus,
      winner,
    };
    activeGameMatchRef.current = next;
    setActiveGameMatch(next);
    transportRef.current?.publishGamePacket({
      kind: 'game_state',
      room: cur.room,
      clientId: CLIENT_ID,
      match: next,
      ts: Date.now(),
    });
  }, []);

  const handleReactionTap = useCallback(() => {
    const cur = activeGameMatchRef.current;
    if (!cur || cur.gameId !== 'reaction' || cur.status !== 'PLAYING') return;
    if (cur.reactionPhase === 'done') return;
    const myRole: MiniGameRole = cur.hostId === CLIENT_ID ? 'host' : 'guest';
    const isFoul = cur.reactionPhase === 'wait';
    const ms = isFoul ? null : Math.max(1, Date.now() - (cur.reactionGoAt || Date.now()));

    if (cur.hostId === CLIENT_ID) {
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = null;
      }
      const roundWinner: MiniGameRole = isFoul ? 'guest' : 'host';
      const scores = { ...cur.scores };
      if (roundWinner === 'host') scores.host += 1;
      else scores.guest += 1;
      const next: MiniGameMatch = {
        ...cur,
        seq: cur.seq + 1,
        reactionPhase: 'done',
        reactionHostMs: ms,
        reactionHostFoul: isFoul,
        scores,
        status: scores.host >= 3 || scores.guest >= 3 ? 'GAME_OVER' : 'PLAYING',
        winner: scores.host >= 3 ? 'host' : scores.guest >= 3 ? 'guest' : null,
      };
      if (next.status === 'GAME_OVER') {
        if (next.winner === 'host') playGameWinSound();
        else playGameLoseSound();
      } else if (roundWinner === 'host') {
        playGameWinSound();
      } else {
        playGameLoseSound();
      }
      activeGameMatchRef.current = next;
      setActiveGameMatch(next);
      transportRef.current?.publishGamePacket({
        kind: 'game_state',
        room: cur.room,
        clientId: CLIENT_ID,
        match: next,
        ts: Date.now(),
      });
    } else {
      const next: MiniGameMatch = {
        ...cur,
        reactionGuestMs: ms,
        reactionGuestFoul: isFoul,
      };
      activeGameMatchRef.current = next;
      setActiveGameMatch(next);
      transportRef.current?.publishGamePacket({
        kind: 'game_reaction_hit',
        room: cur.room,
        clientId: CLIENT_ID,
        matchId: cur.matchId,
        round: cur.round,
        role: myRole,
        ms,
        foul: isFoul,
        ts: Date.now(),
      });
      playGameMoveSound();
    }
  }, []);

  const handleReactionNextRound = useCallback(() => {
    const cur = activeGameMatchRef.current;
    if (!cur || cur.gameId !== 'reaction' || cur.status !== 'PLAYING') return;
    if (reactionTimerRef.current !== null) {
      window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
    const next: MiniGameMatch = {
      ...cur,
      seq: cur.seq + 1,
      round: cur.round + 1,
      reactionPhase: 'wait',
      reactionGoAt: 0,
      reactionHostMs: null,
      reactionGuestMs: null,
      reactionHostFoul: false,
      reactionGuestFoul: false,
    };
    activeGameMatchRef.current = next;
    setActiveGameMatch(next);
    playGameMoveSound();
    transportRef.current?.publishGamePacket({
      kind: 'game_state',
      room: cur.room,
      clientId: CLIENT_ID,
      match: next,
      ts: Date.now(),
    });
  }, []);

  const handleRematchGame = useCallback(() => {
    const cur = activeGameMatchRef.current;
    if (!cur) return;
    if (reactionTimerRef.current !== null) {
      window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
    const nextStarter: MiniGameRole = cur.starter === 'host' ? 'guest' : 'host';
    const next = createInitialMatch({
      room: cur.room,
      gameId: cur.gameId,
      hostId: cur.hostId,
      hostName: cur.hostName,
      guestId: cur.guestId,
      guestName: cur.guestName,
      matchId: cur.matchId,
      scores:
        cur.gameId === 'rps' || cur.gameId === 'reaction' || cur.gameId === 'memory'
          ? { host: 0, guest: 0, draws: 0 }
          : cur.scores,
      round: cur.gameId === 'rps' || cur.gameId === 'reaction' ? 1 : cur.round + 1,
      starter: nextStarter,
      status: 'PLAYING',
      seq: cur.seq + 1,
    });
    activeGameMatchRef.current = next;
    setActiveGameMatch(next);
    playGameMoveSound();
    transportRef.current?.publishGamePacket({
      kind: 'game_state',
      room: cur.room,
      clientId: CLIENT_ID,
      match: next,
      ts: Date.now(),
    });
  }, []);

  const handleLeaveGameMatch = useCallback((keepModalOpen = false) => {
    if (reactionTimerRef.current !== null) {
      window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
    const cur = activeGameMatchRef.current;
    if (cur && cur.status !== 'LEFT' && currentRoomRef.current) {
      transportRef.current?.publishGamePacket({
        kind: 'game_leave',
        room: currentRoomRef.current,
        clientId: CLIENT_ID,
        matchId: cur.matchId,
        leaverName: currentUserRef.current || myProfileRef.current.name || 'Compañero',
        ts: Date.now(),
      });
    }
    remoteKartPosRef.current = null;
    remoteKartEventsRef.current = [];
    activeGameMatchRef.current = null;
    setActiveGameMatch(null);
    if (!keepModalOpen) setGameModalOpen(false);
  }, []);

  const handleSwitchTransportMode = useCallback(
    (mode: TransportMode) => {
      setSelectedTransport(mode);
      selectedTransportRef.current = mode;
      if (currentRoomRef.current) {
        joinRoom(
          currentUserRef.current || myProfileRef.current.name || 'Usuario',
          currentRoomRef.current,
          undefined,
          mode
        );
        showToast(
          mode === 'internet'
            ? 'Cambiado a Online Global'
            : mode === 'bluetooth'
            ? 'Cambiado a Bluetooth'
            : 'Cambiado a Hotspot'
        );
      }
    },
    [joinRoom, showToast]
  );

  const openDirectChatWithPeer = useCallback(
    (peerCid: string, peerName: string, autoCall: '' | 'audio' | 'video' = '') => {
      if (!peerCid || myKnownIds.has(peerCid)) return;
      const isFriendAlready = friendsListRef.current.some((f) => f.id === peerCid);
      const peerObj =
        directoryPeers.get(peerCid) ||
        peerProfilesRef.current.get(peerCid) ||
        friendsListRef.current.find((f) => f.id === peerCid);

      // If not a friend yet, send a chat request to their in-app mailbox first
      if (!isFriendAlready) {
        setSocialHub((prev) => ({ ...prev, open: false }));
        setProfileModal((prev) => ({ ...prev, open: false }));
        setSendReqState({
          open: true,
          target: {
            ...(peerObj || {}),
            clientId: peerCid,
            name: peerName || peerObj?.name || `Usuario ${peerCid.slice(-4)}`,
          },
          kind: 'dm_request',
        });
        return;
      }

      const dmRoom = computeDmRoomCode(peerCid);
      const myName = (
        currentUserRef.current ||
        usernameInput.trim() ||
        myProfileRef.current.name ||
        'Usuario'
      ).trim();

      setSelectedTransport('internet');
      selectedTransportRef.current = 'internet';
      setRoomInput(dmRoom);
      setSocialHub((prev) => ({ ...prev, open: false }));
      setProfileModal((prev) => ({ ...prev, open: false }));

      transportRef.current?.sendDirectInboxPacket(
        peerCid,
        {
          kind: 'dm_invite',
          fromId: CLIENT_ID,
          fromName: myName,
          roomCode: dmRoom,
          profile: {
            ...buildDirectoryCardPayload(),
            clientId: CLIENT_ID,
          },
        },
        buildDirectoryCardPayload()
      );

      joinRoom(myName, dmRoom, peerName || 'Amigo', 'internet');

      if (autoCall === 'audio' || autoCall === 'video') {
        window.setTimeout(() => startOutgoingCall(autoCall), 900);
      }
    },
    [buildDirectoryCardPayload, directoryPeers, joinRoom, startOutgoingCall, usernameInput]
  );

  const handleJoinGroup = useCallback(
    (group: GroupEntry) => {
      const myName = (
        currentUserRef.current ||
        usernameInput.trim() ||
        myProfileRef.current.name ||
        'Usuario'
      ).trim();
      setSelectedTransport('internet');
      selectedTransportRef.current = 'internet';
      setRoomInput(group.roomCode);
      setSocialHub((prev) => ({ ...prev, open: false }));
      joinRoom(myName, group.roomCode, group.name || 'Grupo', 'internet');
    },
    [joinRoom, usernameInput]
  );

  const handleCreateGroup = useCallback(
    (name: string, memberIds: string[]) => {
      const myName = (
        currentUserRef.current ||
        usernameInput.trim() ||
        myProfileRef.current.name ||
        'Usuario'
      ).trim();
      const slug = sanitizeRoom(name).slice(0, 12) || 'grupo';
      const roomCode = `${slug}_${Math.random().toString(36).slice(2, 6)}`;
      const members = [
        { id: CLIENT_ID, name: myName },
        ...memberIds.map((id) => {
          const f = friendsListRef.current.find((x) => x.id === id);
          return { id, name: f ? f.name : id };
        }),
      ];
      const grp: GroupEntry = {
        id: `grp_${Date.now()}`,
        name,
        roomCode,
        members,
        createdAt: Date.now(),
      };
      setGroupsList((prev) => {
        const next = [...prev, grp];
        FinoDB.setKV('groups_v1', next);
        return next;
      });
      updateChatMeta(roomCode, {
        title: name,
        isGroup: true,
        lastText: `Grupo creado (${members.length} miembros)`,
        lastTs: Date.now(),
      });
      memberIds.forEach((cid) => {
        transportRef.current?.sendDirectInboxPacket(
          cid,
          {
            kind: 'group_invite',
            fromId: CLIENT_ID,
            fromName: myName,
            groupId: grp.id,
            groupName: name,
            roomCode,
            members,
          },
          buildDirectoryCardPayload()
        );
      });
      showToast(`Grupo "${name}" creado`);
      handleJoinGroup(grp);
    },
    [buildDirectoryCardPayload, handleJoinGroup, showToast, updateChatMeta, usernameInput]
  );

  // ---------- SENDING MESSAGES ----------
  const sendChatPayload = useCallback(
    (data: {
      text?: string;
      image?: string;
      video?: string;
      videoPoster?: string;
      videoDuration?: number;
      sticker?: string;
      stickerAudio?: string;
      stickerAudioDuration?: number;
      audio?: string;
      audioDuration?: number;
      gift?: GiftBoxPayload | null;
      isSystem?: boolean;
    }) => {
      const room = currentRoomRef.current;
      if (!room) return;
      const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const ts = Date.now();
      const payload: ChatMessage = {
        id,
        senderId: CLIENT_ID,
        senderName: currentUserRef.current || myProfileRef.current.name || 'Usuario',
        text: data.text || '',
        image: data.image || '',
        video: data.video || '',
        videoPoster: data.videoPoster || '',
        videoDuration: data.videoDuration || 0,
        sticker: data.sticker || '',
        stickerAudio: data.stickerAudio || '',
        stickerAudioDuration: data.stickerAudioDuration || 0,
        audio: data.audio || '',
        audioDuration: data.audioDuration || 0,
        gift: data.gift || null,
        isSystem: Boolean(data.isSystem),
        replyTo: data.isSystem ? null : replyTarget ? { ...replyTarget } : null,
        ts,
      };
      if (!data.isSystem && replyTarget) setReplyTarget(null);

      if (!data.isSystem) {
        setMyProfile((prev) => {
          const next: ProfileData = {
            ...prev,
            stats: {
              ...prev.stats,
              messages: (prev.stats.messages || 0) + 1,
              stickers: (prev.stats.stickers || 0) + (data.sticker ? 1 : 0),
            },
          };
          FinoDB.setKV('my_profile_v2', next);
          return next;
        });
      }

      const delivered = transportRef.current?.sendChatMessage(payload) ?? false;
      payload.deliveryStatus = data.isSystem ? undefined : delivered ? 'sent' : 'pending';
      ingestIncomingChatMessage(payload);
    },
    [ingestIncomingChatMessage, replyTarget]
  );

  // ---------- GIFT UNWRAP, SCHEDULED MESSAGES & CHAT MANAGEMENT ----------
  const handleUnwrapGift = useCallback((msgId: string) => {
    setOpenedGifts((prev) => {
      if (prev.has(msgId)) return prev;
      const next = new Set(prev);
      next.add(msgId);
      FinoDB.setKV('opened_gifts_v1', Array.from(next).slice(-300));
      return next;
    });
  }, []);

  const dispatchScheduledItem = useCallback(
    async (item: ScheduledMessage) => {
      const payload: ChatMessage = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        senderId: item.senderId || CLIENT_ID,
        senderName: item.senderName || currentUserRef.current || myProfileRef.current.name || 'Usuario',
        text: item.text || '',
        image: '',
        sticker: '',
        audio: '',
        audioDuration: 0,
        gift: item.gift || null,
        ts: Date.now(),
      };
      if (item.room === currentRoomRef.current) {
        const delivered = transportRef.current?.sendChatMessage(payload) ?? false;
        payload.deliveryStatus = delivered ? 'sent' : 'pending';
        ingestIncomingChatMessage(payload);
      } else {
        const prev = (await FinoDB.getKV<ChatMessage[]>(`room_msgs_${item.room}`)) || [];
        prev.push(payload);
        await FinoDB.setKV(`room_msgs_${item.room}`, prev.slice(-160));
        updateChatMeta(item.room, {
          title: item.roomTitle || `#${item.room}`,
          lastText: getMessagePreviewLabel(payload),
          lastTs: payload.ts,
        });
        transportRef.current?.forwardToArbitraryRoom(item.room, payload);
      }
      playScheduledSentSound();
      showToast(`Mensaje programado enviado a ${item.roomTitle || `#${item.room}`}`);
    },
    [ingestIncomingChatMessage, showToast, updateChatMeta]
  );

  const handleCreateScheduled = useCallback(
    (payload: { text: string; gift?: GiftBoxPayload | null; sendAt: number }) => {
      const room = currentRoomRef.current;
      if (!room) return;
      const entry: ScheduledMessage = {
        id: `sch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        room,
        roomTitle: chatMetaMap[room]?.title || `#${room}`,
        transport: selectedTransportRef.current,
        senderId: CLIENT_ID,
        senderName: currentUserRef.current || myProfileRef.current.name || 'Usuario',
        text: payload.text || '',
        gift: payload.gift || null,
        createdAt: Date.now(),
        sendAt: payload.sendAt,
        status: 'pending',
      };
      setScheduledMsgs((prev) => {
        const next = [...prev, entry];
        FinoDB.setKV('scheduled_msgs_v1', next);
        return next;
      });
      showToast('Mensaje programado guardado');
    },
    [chatMetaMap, showToast]
  );

  const handleCancelScheduled = useCallback(
    (id: string) => {
      setScheduledMsgs((prev) => {
        const next = prev.filter((m) => m.id !== id);
        FinoDB.setKV('scheduled_msgs_v1', next);
        return next;
      });
      showToast('Mensaje programado cancelado');
    },
    [showToast]
  );

  const handleSendScheduledNow = useCallback(
    (id: string) => {
      const target = scheduledMsgsRef.current.find((m) => m.id === id && m.status === 'pending');
      if (!target) return;
      setScheduledMsgs((prev) => {
        const next = prev.filter((m) => m.id !== id);
        FinoDB.setKV('scheduled_msgs_v1', next);
        return next;
      });
      dispatchScheduledItem(target);
    },
    [dispatchScheduledItem]
  );

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const due = scheduledMsgsRef.current.filter((m) => m.status === 'pending' && m.sendAt <= now);
      if (!due.length) return;
      const dueIds = new Set(due.map((d) => d.id));
      setScheduledMsgs((prev) => {
        const next = prev.filter((m) => !dueIds.has(m.id));
        FinoDB.setKV('scheduled_msgs_v1', next);
        return next;
      });
      due.forEach((item) => {
        dispatchScheduledItem(item);
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [dispatchScheduledItem, hydrated]);

  const handleDeleteChatHistory = useCallback(
    async (room: string) => {
      if (!room) return;
      await FinoDB.deleteRoomData(room);
      if (currentRoomRef.current === room) {
        seenIdsRef.current.clear();
        deletedIdsRef.current.clear();
        setMessages([]);
        setPinnedMsg(null);
        setReplyTarget(null);
      }
      setChatMetaMap((prev) => {
        const existing = prev[room];
        if (!existing) return prev;
        const next = { ...prev, [room]: { ...existing, lastText: '', lastTs: 0 } };
        FinoDB.setKV('chat_meta_v1', next);
        return next;
      });
      showToast('Historial del chat borrado');
    },
    [showToast]
  );

  const handleLeaveAndRemoveChat = useCallback(
    (room: string) => {
      if (!room) return;
      if (currentRoomRef.current === room) {
        leaveRoom();
      }
      setMyProfile((prev) => {
        const joined = prev.joinedRooms.filter((r) => r !== room);
        const next: ProfileData = {
          ...prev,
          joinedRooms: joined,
          stats: { ...prev.stats, rooms: joined.length },
        };
        FinoDB.setKV('my_profile_v2', next);
        return next;
      });
      setChatMetaMap((prev) => {
        if (!prev[room]) return prev;
        const next = { ...prev };
        delete next[room];
        FinoDB.setKV('chat_meta_v1', next);
        return next;
      });
      showToast('Saliste del chat');
    },
    [leaveRoom, showToast]
  );

  const handleLeaveGroup = useCallback(
    (group: GroupEntry) => {
      const myName = currentUserRef.current || myProfileRef.current.name || 'Usuario';
      const notice: ChatMessage = {
        id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: CLIENT_ID,
        senderName: myName,
        text: `${myName} salió del grupo`,
        image: '',
        sticker: '',
        audio: '',
        audioDuration: 0,
        isSystem: true,
        ts: Date.now(),
      };
      if (currentRoomRef.current === group.roomCode) {
        transportRef.current?.sendChatMessage(notice);
      } else {
        transportRef.current?.forwardToArbitraryRoom(group.roomCode, notice);
      }
      (group.members || []).forEach((m) => {
        if (!m.id || myKnownIds.has(m.id)) return;
        transportRef.current?.sendDirectInboxPacket(
          m.id,
          {
            kind: 'group_leave',
            fromId: CLIENT_ID,
            fromName: myName,
            groupId: group.id,
            groupName: group.name,
            roomCode: group.roomCode,
            ts: Date.now(),
          },
          buildDirectoryCardPayload()
        );
      });
      setGroupsList((prev) => {
        const next = prev.filter((g) => g.id !== group.id);
        FinoDB.setKV('groups_v1', next);
        return next;
      });
      handleLeaveAndRemoveChat(group.roomCode);
      showToast(`Saliste de "${group.name}"`);
    },
    [buildDirectoryCardPayload, handleLeaveAndRemoveChat, showToast]
  );

  const sendStickerPayload = useCallback(
    async (src: string, stickerAudio?: string, stickerAudioDuration?: number) => {
      sendChatPayload({
        sticker: src,
        stickerAudio: stickerAudio || '',
        stickerAudioDuration: stickerAudioDuration || 0,
      });
    },
    [sendChatPayload]
  );

  // ---------- WORKSHOP / MODS ACTIONS ----------
  const handleApplyWorkshopTheme = useCallback(
    (theme: WorkshopThemeItem | null) => {
      if (!theme) {
        setActiveWorkshopThemeId(null);
        applyWorkshopThemeToDocument(null);
        FinoDB.setKV('ws_active_theme_v1', null);
        showToast('Tema original restaurado');
        return;
      }
      setActiveWorkshopThemeId(theme.id);
      applyWorkshopThemeToDocument(theme);
      FinoDB.setKV('ws_active_theme_v1', theme.id);
      showToast(`Tema aplicado: ${theme.title}`);
    },
    [showToast]
  );

  // Resolve active Workshop theme vertical video wallpaper (data URL or local FinoDB blob)
  useEffect(() => {
    let cancelled = false;
    if (!activeWorkshopThemeId) {
      setActiveThemeVideoUrl('');
      return;
    }
    const found =
      BUILTIN_WORKSHOP_THEMES.find((t) => t.id === activeWorkshopThemeId) ||
      workshopItems.find(
        (it): it is WorkshopThemeItem => it.kind === 'theme' && it.id === activeWorkshopThemeId
      ) ||
      null;
    const raw = found?.config.wallpaperVideo || '';
    if (!raw) {
      setActiveThemeVideoUrl('');
      return;
    }
    if (raw.startsWith('data:video/') || raw.startsWith('http')) {
      setActiveThemeVideoUrl(raw);
      return;
    }
    if (raw.startsWith('local:')) {
      const key = raw.slice('local:'.length);
      FinoDB.getMediaUrl(key).then((url) => {
        if (!cancelled) setActiveThemeVideoUrl(url || '');
      });
    } else {
      setActiveThemeVideoUrl('');
    }
    return () => {
      cancelled = true;
    };
  }, [activeWorkshopThemeId, workshopItems]);

  const handleApplyWorkshopIconPack = useCallback(
    (pack: WorkshopIconPackItem | null) => {
      if (!pack) {
        setActiveWorkshopIconPackId(null);
        applyWorkshopIconPackToDocument(null);
        FinoDB.setKV('ws_active_iconpack_v1', null);
        showToast('Íconos originales restaurados');
        return;
      }
      setActiveWorkshopIconPackId(pack.id);
      applyWorkshopIconPackToDocument(pack);
      FinoDB.setKV('ws_active_iconpack_v1', pack.id);
      showToast(`Íconos aplicados: ${pack.title}`);
    },
    [showToast]
  );

  const activeWorkshopIconPack = useMemo(() => {
    if (!activeWorkshopIconPackId) return null;
    const fromBuiltIn = BUILTIN_WORKSHOP_ICON_PACKS.find((p) => p.id === activeWorkshopIconPackId);
    if (fromBuiltIn) return fromBuiltIn;
    return (
      workshopItems.find(
        (it): it is WorkshopIconPackItem =>
          it.kind === 'icon_pack' && it.id === activeWorkshopIconPackId
      ) || null
    );
  }, [activeWorkshopIconPackId, workshopItems]);

  const handleApplyWorkshopFontPack = useCallback(
    (pack: WorkshopFontPackItem | null) => {
      const activeTheme = activeWorkshopThemeId
        ? BUILTIN_WORKSHOP_THEMES.find((t) => t.id === activeWorkshopThemeId) ||
          workshopItems.find(
            (it): it is WorkshopThemeItem => it.kind === 'theme' && it.id === activeWorkshopThemeId
          ) ||
          null
        : null;
      if (!pack) {
        setActiveWorkshopFontPackId(null);
        applyWorkshopFontPackToDocument(null, activeTheme);
        FinoDB.setKV('ws_active_fontpack_v1', null);
        showToast('Fuente original restaurada');
        return;
      }
      setActiveWorkshopFontPackId(pack.id);
      applyWorkshopFontPackToDocument(pack, activeTheme);
      FinoDB.setKV('ws_active_fontpack_v1', pack.id);
      showToast(`Fuente aplicada: ${pack.title}`);
    },
    [activeWorkshopThemeId, showToast, workshopItems]
  );

  const handleDownloadWorkshopItem = useCallback(
    async (item: WorkshopItem) => {
      if (!isOnline && !item.builtin) {
        showToast('Necesitas Wi-Fi / internet para descargar mods nuevos');
        return;
      }
      setWorkshopDownloadedIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        FinoDB.setKV('ws_downloaded_v1', Array.from(next));
        return next;
      });
      if (item.kind === 'sticker_pack') {
        const newStickers: CustomSticker[] = [];
        for (const entry of item.stickers) {
          const stObj: CustomSticker = {
            id: `ws_${item.id}_${entry.id}`,
            data: entry.data,
            audio: entry.audio,
            audioDuration: entry.audioDuration,
            packId: item.id,
            ts: Date.now(),
          };
          await FinoDB.saveSticker(stObj);
          newStickers.push(stObj);
        }
        setCustomStickers((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          return [...prev, ...newStickers.filter((x) => !ids.has(x.id))];
        });
        showToast(`Pack "${item.title}" instalado (${newStickers.length} stickers)`);
      } else if (item.kind === 'theme') {
        handleApplyWorkshopTheme(item);
      } else if (item.kind === 'font_pack') {
        handleApplyWorkshopFontPack(item);
      } else if (item.kind === 'icon_pack') {
        handleApplyWorkshopIconPack(item);
      } else if (item.kind === 'game') {
        showToast(`Juego "${item.title}" descargado`);
      }
    },
    [
      handleApplyWorkshopFontPack,
      handleApplyWorkshopIconPack,
      handleApplyWorkshopTheme,
      isOnline,
      showToast,
    ]
  );

  const handlePublishWorkshopItem = useCallback(
    (item: WorkshopItem) => {
      const now = Date.now();
      if (item.kind === 'theme' && now < workshopCooldowns.lastThemeAt + THEME_COOLDOWN_MS) {
        showToast('Debes esperar 10 minutos entre temas');
        return;
      }
      if (
        item.kind === 'font_pack' &&
        now < (workshopCooldowns.lastFontPackAt || 0) + FONT_PACK_COOLDOWN_MS
      ) {
        showToast('Debes esperar 5 minutos entre paquetes de fuentes');
        return;
      }
      if (
        item.kind === 'icon_pack' &&
        now < (workshopCooldowns.lastIconPackAt || 0) + ICON_PACK_COOLDOWN_MS
      ) {
        showToast('Debes esperar 10 minutos entre packs de íconos');
        return;
      }
      if (
        item.kind === 'sticker_pack' &&
        now < workshopCooldowns.lastStickerPackAt + STICKER_PACK_COOLDOWN_MS
      ) {
        showToast('Debes esperar 2 horas entre paquetes de stickers');
        return;
      }
      if (item.kind === 'game' && now < workshopCooldowns.lastGameAt + GAME_COOLDOWN_MS) {
        showToast('Debes esperar 2 horas entre juegos');
        return;
      }
      setWorkshopCooldowns((prev) => {
        const next: WorkshopCooldowns = {
          lastThemeAt: item.kind === 'theme' ? now : prev.lastThemeAt,
          lastFontPackAt: item.kind === 'font_pack' ? now : prev.lastFontPackAt || 0,
          lastIconPackAt: item.kind === 'icon_pack' ? now : prev.lastIconPackAt || 0,
          lastStickerPackAt: item.kind === 'sticker_pack' ? now : prev.lastStickerPackAt,
          lastGameAt: item.kind === 'game' ? now : prev.lastGameAt,
        };
        FinoDB.setKV('ws_cooldowns_v1', next);
        return next;
      });
      setWorkshopItems((prev) => {
        const next = [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 80);
        FinoDB.setKV('ws_items_v1', next);
        return next;
      });
      setWorkshopDownloadedIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        FinoDB.setKV('ws_downloaded_v1', Array.from(next));
        return next;
      });
      const published = transportRef.current?.publishWorkshopItem(item);
      showToast(
        published
          ? '¡Publicado en la Workshop!'
          : 'Guardado en tu dispositivo (se compartirá al conectar)'
      );
    },
    [showToast, workshopCooldowns]
  );

  const handleUpdateWorkshopItem = useCallback(
    (item: WorkshopItem) => {
      setWorkshopItems((prev) => {
        const next = prev.some((x) => x.id === item.id)
          ? prev.map((x) => (x.id === item.id ? item : x))
          : [item, ...prev];
        FinoDB.setKV('ws_items_v1', next);
        return next;
      });
      if (item.kind === 'theme' && activeWorkshopThemeId === item.id) {
        applyWorkshopThemeToDocument(item);
      } else if (item.kind === 'font_pack' && activeWorkshopFontPackId === item.id) {
        applyWorkshopFontPackToDocument(item);
      } else if (item.kind === 'icon_pack' && activeWorkshopIconPackId === item.id) {
        applyWorkshopIconPackToDocument(item);
      }
      transportRef.current?.publishWorkshopItem(item);
      showToast(`"${item.title}" actualizado`);
    },
    [activeWorkshopFontPackId, activeWorkshopIconPackId, activeWorkshopThemeId, showToast]
  );

  const handleDeleteWorkshopItem = useCallback(
    (item: WorkshopItem) => {
      setWorkshopItems((prev) => {
        const next = prev.filter((x) => x.id !== item.id);
        FinoDB.setKV('ws_items_v1', next);
        return next;
      });
      setWorkshopDownloadedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        FinoDB.setKV('ws_downloaded_v1', Array.from(next));
        return next;
      });
      if (item.kind === 'theme' && activeWorkshopThemeId === item.id) {
        setActiveWorkshopThemeId(null);
        applyWorkshopThemeToDocument(null);
        FinoDB.setKV('ws_active_theme_v1', null);
      } else if (item.kind === 'font_pack' && activeWorkshopFontPackId === item.id) {
        setActiveWorkshopFontPackId(null);
        applyWorkshopFontPackToDocument(null);
        FinoDB.setKV('ws_active_fontpack_v1', null);
      } else if (item.kind === 'icon_pack' && activeWorkshopIconPackId === item.id) {
        setActiveWorkshopIconPackId(null);
        applyWorkshopIconPackToDocument(null);
        FinoDB.setKV('ws_active_iconpack_v1', null);
      }
      transportRef.current?.deleteWorkshopItem(item.kind, item.id, item.authorId);
      showToast(`"${item.title}" eliminado`);
    },
    [activeWorkshopFontPackId, activeWorkshopIconPackId, activeWorkshopThemeId, showToast]
  );

  // ---------- MAIL / REQUESTS & ESTADOS ----------
  const handleSendMailRequest = useCallback(
    (
      target: Partial<ProfileData> & { clientId: string },
      message: string,
      kind: 'friend_request' | 'dm_request'
    ) => {
      const targetId = String(target.clientId || '').trim();
      if (!targetId || myKnownIds.has(targetId)) return;
      const myName = (
        currentUserRef.current ||
        usernameInput.trim() ||
        myProfileRef.current.name ||
        'Usuario'
      ).trim();
      const reqId = `req_${CLIENT_ID.slice(-5)}_${targetId.slice(-5)}_${Date.now().toString(36)}`;
      const dmRoom = computeDmRoomCode(targetId);
      const sentItem: SentMailRequest = {
        id: reqId,
        toId: targetId,
        toName: target.name || `Usuario ${targetId.slice(-4)}`,
        kind,
        message: message || undefined,
        ts: Date.now(),
      };
      setSentRequests((prev) => {
        const next = [sentItem, ...prev.filter((x) => !(x.toId === targetId && x.kind === kind))].slice(0, 40);
        FinoDB.setKV('mail_sent_v1', next);
        return next;
      });
      transportRef.current?.sendDirectInboxPacket(
        targetId,
        {
          kind,
          reqId,
          fromId: CLIENT_ID,
          fromName: myName,
          message,
          roomCode: dmRoom,
          profile: {
            ...buildDirectoryCardPayload(),
            clientId: CLIENT_ID,
          },
          ts: sentItem.ts,
        },
        buildDirectoryCardPayload(),
        { retain: true, subtopic: `req/${reqId}` }
      );
      showToast(`Solicitud enviada a ${sentItem.toName}`);
    },
    [buildDirectoryCardPayload, showToast, usernameInput]
  );

  const handleAcceptMailRequest = useCallback(
    (req: AppMailRequest) => {
      const myName = (
        currentUserRef.current ||
        usernameInput.trim() ||
        myProfileRef.current.name ||
        'Usuario'
      ).trim();

      setMailRequests((prev) => {
        const next = prev.map((r) => (r.id === req.id ? { ...r, status: 'accepted' as const } : r));
        FinoDB.setKV('mail_inbox_v1', next);
        return next;
      });
      transportRef.current?.clearRetainedInboxRequest(CLIENT_ID, req.id);

      if (req.kind === 'group_invite' && req.roomCode) {
        setGroupsList((prev) => {
          if (prev.some((g) => g.roomCode === req.roomCode)) return prev;
          const next: GroupEntry[] = [
            ...prev,
            {
              id: req.groupId || `grp_${Date.now()}`,
              name: req.groupName || 'Grupo',
              roomCode: req.roomCode!,
              members: req.members || [],
              createdAt: req.ts || Date.now(),
            },
          ];
          FinoDB.setKV('groups_v1', next);
          return next;
        });
        showToast(`Te uniste al grupo "${req.groupName || 'Grupo'}"`);
        setMailOpen(false);
        return;
      }

      const peerProf: Partial<ProfileData> = req.profile || {
        clientId: req.fromId,
        name: req.fromName,
        avatarData: req.fromAvatar || '',
        framePreset: req.fromFrame || 'none',
      };
      addOrUpdateFriend(peerProf, true);

      const dmRoom = req.roomCode || computeDmRoomCode(req.fromId);
      transportRef.current?.sendDirectInboxPacket(
        req.fromId,
        {
          kind: 'request_accept',
          reqId: req.id,
          fromId: CLIENT_ID,
          fromName: myName,
          roomCode: dmRoom,
          profile: {
            ...buildDirectoryCardPayload(),
            clientId: CLIENT_ID,
          },
          ts: Date.now(),
        },
        buildDirectoryCardPayload()
      );
      updateChatMeta(dmRoom, {
        title: req.fromName || 'Amigo',
        peerId: req.fromId,
        lastText: '¡Solicitud aceptada! Toca para chatear',
        lastTs: Date.now(),
      });
      showToast(`Aceptaste a ${req.fromName}`);
      if (req.kind === 'dm_request') {
        setMailOpen(false);
        joinRoom(myName, dmRoom, req.fromName || 'Amigo', 'internet');
      }
    },
    [addOrUpdateFriend, buildDirectoryCardPayload, joinRoom, showToast, updateChatMeta, usernameInput]
  );

  const handleRejectMailRequest = useCallback(
    (req: AppMailRequest) => {
      const myName = (
        currentUserRef.current ||
        usernameInput.trim() ||
        myProfileRef.current.name ||
        'Usuario'
      ).trim();

      setMailRequests((prev) => {
        const next = prev.map((r) => (r.id === req.id ? { ...r, status: 'rejected' as const } : r));
        FinoDB.setKV('mail_inbox_v1', next);
        return next;
      });
      transportRef.current?.clearRetainedInboxRequest(CLIENT_ID, req.id);

      if (req.kind !== 'group_invite') {
        transportRef.current?.sendDirectInboxPacket(
          req.fromId,
          {
            kind: 'request_reject',
            reqId: req.id,
            fromId: CLIENT_ID,
            fromName: myName,
            ts: Date.now(),
          },
          buildDirectoryCardPayload()
        );
      }
      showToast('Solicitud rechazada');
    },
    [buildDirectoryCardPayload, showToast, usernameInput]
  );

  const handleCancelSentRequest = useCallback(
    (req: SentMailRequest) => {
      setSentRequests((prev) => {
        const next = prev.filter((x) => x.id !== req.id);
        FinoDB.setKV('mail_sent_v1', next);
        return next;
      });
      transportRef.current?.clearRetainedInboxRequest(req.toId, req.id);
      showToast('Solicitud cancelada');
    },
    [showToast]
  );

  const handlePublishStatus = useCallback(
    (st: UserStatusItem) => {
      setStatuses((prev) => {
        const next = [st, ...prev.filter((x) => x.id !== st.id && x.expiresAt > Date.now())].slice(0, 100);
        FinoDB.setKV('statuses_v1', next);
        return next;
      });
      transportRef.current?.publishStatusItem(st);
      showToast(`Estado publicado (${st.durationHours}h)`);
    },
    [showToast]
  );

  const handleUpdateStatus = useCallback(
    (st: UserStatusItem) => {
      setStatuses((prev) => {
        const next = prev.map((x) => (x.id === st.id ? st : x)).filter((x) => x.expiresAt > Date.now());
        FinoDB.setKV('statuses_v1', next);
        return next;
      });
      transportRef.current?.publishStatusItem(st);
    },
    []
  );

  const handleToggleHidePou = useCallback(() => {
    const nextHidden = !settingsRef.current.hidePou;
    handleUpdateSettings(
      { hidePou: nextHidden },
      nextHidden ? 'Pou oculto (actívalo en el menú ⋮)' : 'Pou visible de nuevo'
    );
  }, [handleUpdateSettings]);

  const handleCloseStatusViewer = useCallback(() => {
    setStatusViewer({ open: false, authorId: '' });
  }, []);

  const handleDeleteStatus = useCallback(
    (statusId: string) => {
      setStatuses((prev) => {
        const next = prev.filter((x) => x.id !== statusId);
        FinoDB.setKV('statuses_v1', next);
        return next;
      });
      transportRef.current?.deleteStatusItem(CLIENT_ID, statusId);
      showToast('Estado eliminado');
    },
    [showToast]
  );

  const handleDeleteAccount = useCallback(async () => {
    try {
      // Clear retained directory profile and own statuses on the network first
      transportRef.current?.clearDirectoryCard();
      statuses
        .filter((s) => s.authorId === CLIENT_ID)
        .forEach((s) => {
          transportRef.current?.deleteStatusItem(CLIENT_ID, s.id);
        });
    } catch {
      // ignore network clear errors
    }

    setSettingsModal({ open: false, fromCall: false, focus: false });
    setProfileModal({ open: false, isOwn: false, peerProfile: null });
    showToast('Cuenta eliminada. Reiniciando…');

    // Allow retained delete packets a brief window to flush before reloading
    await new Promise<void>((resolve) => window.setTimeout(resolve, 260));

    try {
      await FinoDB.clearAll();
    } catch {
      // ignore
    }

    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('finomessage_') || k.startsWith('fino_'))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem(STORAGE_NAME);
      localStorage.removeItem(STORAGE_ROOM);
      localStorage.removeItem(STORAGE_TUTORIAL);
      localStorage.setItem(STORAGE_USERS_RESET_KEY, '1');
    } catch {
      // ignore
    }

    try {
      sessionStorage.removeItem('fm_cid');
    } catch {
      // ignore
    }

    window.location.reload();
  }, [statuses, showToast]);

  // Clean expired statuses periodically
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setStatuses((prev) => {
        const filtered = prev.filter((x) => x.expiresAt > now);
        if (filtered.length !== prev.length) {
          FinoDB.setKV('statuses_v1', filtered);
          return filtered;
        }
        return prev;
      });
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const visibleStatuses = useMemo(() => {
    const now = Date.now();
    const friendIds = new Set(friendsList.map((f) => f.id));
    return statuses
      .filter((st) => {
        if (st.expiresAt <= now) return false;
        if (st.authorId === CLIENT_ID) return true;
        // Only show statuses from added contacts (friends/family)
        if (!friendIds.has(st.authorId)) return false;
        if (st.privacy === 'selected') return (st.targetIds || []).includes(CLIENT_ID);
        if (st.privacy === 'except') return !(st.targetIds || []).includes(CLIENT_ID);
        return true;
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [statuses, friendsList]);

  // ---------- MESSAGE ACTIONS ----------
  const handleToggleFavorite = useCallback(
    (msg: ChatMessage) => {
      const existing = favoriteMsgs.some((f) => f.id === msg.id);
      if (existing) {
        setFavoriteMsgs((prev) => {
          const next = prev.filter((f) => f.id !== msg.id);
          FinoDB.setKV('favorites_v1', next);
          return next;
        });
        showToast('Quitado de favoritos');
        return;
      }
      const entry: FavoriteMessage = {
        id: msg.id,
        room: currentRoomRef.current,
        senderId: msg.senderId,
        senderName: msg.senderName,
        text: msg.text || '',
        image: msg.image || '',
        video: msg.video || '',
        videoPoster: msg.videoPoster || '',
        videoDuration: msg.videoDuration || 0,
        sticker: msg.sticker || '',
        stickerAudio: msg.stickerAudio || '',
        stickerAudioDuration: msg.stickerAudioDuration || 0,
        audio: msg.audio || '',
        audioDuration: msg.audioDuration || 0,
        gift: msg.gift || null,
        ts: msg.ts,
      };
      setFavoriteMsgs((prev) => {
        const next = [entry, ...prev].slice(0, 60);
        FinoDB.setKV('favorites_v1', next);
        return next;
      });
      showToast('Guardado en favoritos ★');
    },
    [favoriteMsgs, showToast]
  );

  const handleTogglePin = useCallback(
    (msg: ChatMessage) => {
      const room = currentRoomRef.current;
      if (!room) return;
      if (pinnedMsg && pinnedMsg.id === msg.id) {
        setPinnedMsg(null);
        FinoDB.setKV(`room_pin_${room}`, null);
        transportRef.current?.broadcastControlPacket({
          kind: 'pin_msg',
          id: msg.id,
          pinned: false,
          clientId: CLIENT_ID,
          room,
        });
        showToast('Mensaje desfijado');
      } else {
        const info: PinnedMsgInfo = {
          id: msg.id,
          senderName: msg.senderName || 'Usuario',
          preview: getMessagePreviewLabel(msg),
        };
        setPinnedMsg(info);
        FinoDB.setKV(`room_pin_${room}`, info);
        transportRef.current?.broadcastControlPacket({
          kind: 'pin_msg',
          ...info,
          pinned: true,
          clientId: CLIENT_ID,
          room,
        });
        showToast('Mensaje fijado 📌');
      }
    },
    [pinnedMsg, showToast]
  );

  const handleDeleteForMe = useCallback(
    (msgId: string) => {
      const room = currentRoomRef.current;
      if (!room) return;
      deletedIdsRef.current.add(msgId);
      FinoDB.setKV(`room_deleted_${room}`, Array.from(deletedIdsRef.current).slice(-200));
      setMessages((prev) => {
        const next = prev.filter((m) => m.id !== msgId);
        persistRoomMessages(room, next);
        return next;
      });
      showToast('Mensaje eliminado para ti');
    },
    [persistRoomMessages, showToast]
  );

  const handleDeleteForAll = useCallback(
    (msg: ChatMessage) => {
      const room = currentRoomRef.current;
      if (!room) return;
      applyRemoteDeleteForAll(msg.id);
      transportRef.current?.broadcastControlPacket(
        { kind: 'delete_msg', id: msg.id, clientId: CLIENT_ID, room },
        msg
      );
      showToast('Mensaje eliminado para todos');
    },
    [applyRemoteDeleteForAll, showToast]
  );

  const handleForwardToRoom = useCallback(
    async (targetRoom: string, label: string, src: Partial<ChatMessage>) => {
      const myName = (
        currentUserRef.current ||
        myProfileRef.current.name ||
        'Usuario'
      ).trim();
      const payload: ChatMessage = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        senderId: CLIENT_ID,
        senderName: myName,
        text: src.text || '',
        image: src.image || '',
        sticker: src.sticker || '',
        audio: src.audio || '',
        audioDuration: src.audioDuration || 0,
        ts: Date.now(),
      };
      if (targetRoom === currentRoomRef.current) {
        ingestIncomingChatMessage(payload);
        transportRef.current?.sendChatMessage(payload);
      } else {
        const prev = (await FinoDB.getKV<ChatMessage[]>(`room_msgs_${targetRoom}`)) || [];
        prev.push(payload);
        await FinoDB.setKV(`room_msgs_${targetRoom}`, prev.slice(-160));
        updateChatMeta(targetRoom, {
          title: label,
          lastText: getMessagePreviewLabel(payload),
          lastTs: payload.ts,
        });
        transportRef.current?.forwardToArbitraryRoom(targetRoom, payload);
      }
      showToast(`Reenviado a ${label}`);
    },
    [ingestIncomingChatMessage, showToast, updateChatMeta]
  );

  // ---------- VOICE NOTE RECORDING ----------
  const stopAudioRecInternals = useCallback((cancel: boolean) => {
    audioRecCancelledRef.current = cancel;
    if (audioRecTimerRef.current !== null) {
      window.clearInterval(audioRecTimerRef.current);
      audioRecTimerRef.current = null;
    }
    setIsAudioRecording(false);
    setBgmVoiceRecPaused(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        return;
      } catch {
        // fallback cleanup below
      }
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
  }, []);

  const handleStartAudioRecording = useCallback(async () => {
    if (isAudioRecording) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Tu navegador no permite grabar audio aquí; usa el botón de adjuntar');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      audioChunksRef.current = [];
      audioRecCancelledRef.current = false;
      audioRecStartedAtRef.current = Date.now();

      const mime = getSupportedAudioMime();
      let rec: MediaRecorder;
      try {
        rec = mime
          ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      } catch {
        rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      }
      mediaRecorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        if (audioStreamRef.current) {
          audioStreamRef.current.getTracks().forEach((t) => t.stop());
          audioStreamRef.current = null;
        }
        if (audioRecCancelledRef.current || !audioChunksRef.current.length) return;
        const durSec = Math.max(
          1,
          Math.round((Date.now() - audioRecStartedAtRef.current) / 1000)
        );
        const blob = new Blob(audioChunksRef.current, { type: rec.mimeType || mime || 'audio/webm' });
        if (blob.size > 2400000) {
          showToast('Nota de voz demasiado larga (máx ~90s)');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            sendChatPayload({ audio: reader.result, audioDuration: durSec });
          }
        };
        reader.readAsDataURL(blob);
      };

      setBgmVoiceRecPaused(true);
      setIsAudioRecording(true);
      setAudioRecSeconds(0);
      rec.start(250);
      audioRecTimerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - audioRecStartedAtRef.current) / 1000);
        setAudioRecSeconds(sec);
        if (sec >= 90) {
          stopAudioRecInternals(false);
        }
      }, 400);
    } catch {
      showToast('Permiso de micrófono requerido para notas de voz');
    }
  }, [isAudioRecording, sendChatPayload, showToast, stopAudioRecInternals]);

  // ---------- ESCAPE KEY HANDLER ----------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxSrc) {
        setLightboxSrc('');
        return;
      }
      if (statusViewer.open) {
        setStatusViewer({ open: false, authorId: '' });
        return;
      }
      if (statusesOpen) {
        setStatusesOpen(false);
        return;
      }
      if (mailOpen) {
        setMailOpen(false);
        return;
      }
      if (sendReqState.open) {
        setSendReqState({ open: false, target: null, kind: 'friend_request' });
        return;
      }
      if (activeCustomGame) {
        setActiveCustomGame(null);
        return;
      }
      if (workshopOpen) {
        setWorkshopOpen(false);
        return;
      }
      if (kartSoloOpen) {
        setKartSoloOpen(false);
        return;
      }
      if (chatMenuOpen) {
        setChatMenuOpen(false);
        return;
      }
      if (quickMenuTarget) {
        setQuickMenuTarget(null);
        return;
      }
      if (scheduleModal.open) {
        setScheduleModal({ open: false, text: '', gift: null });
        return;
      }
      if (giftComposerOpen) {
        setGiftComposerOpen(false);
        return;
      }
      if (forwardSourceMsg) {
        setForwardSourceMsg(null);
        return;
      }
      if (msgActionsTarget) {
        setMsgActionsTarget(null);
        return;
      }
      if (favoritesOpen) {
        setFavoritesOpen(false);
        return;
      }
      if (creditsOpen) {
        setCreditsOpen(false);
        return;
      }
      if (stickerActionsMsg) {
        setStickerActionsMsg(null);
        return;
      }
      if (stickerStudio.open) {
        setStickerStudio({ open: false, editSrc: '' });
        return;
      }
      if (settingsModal.open) {
        setSettingsModal({ open: false, fromCall: false, focus: false });
        return;
      }
      if (profileModal.open) {
        setProfileModal((p) => ({ ...p, open: false }));
        return;
      }
      if (roomMembersOpen) {
        setRoomMembersOpen(false);
        return;
      }
      if (socialHub.open) {
        setSocialHub((s) => ({ ...s, open: false }));
        return;
      }
      if (offlineModalOpen) {
        setOfflineModalOpen(false);
        return;
      }
      if (tutorialOpen) {
        setTutorialOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeCustomGame,
    chatMenuOpen,
    creditsOpen,
    favoritesOpen,
    forwardSourceMsg,
    giftComposerOpen,
    kartSoloOpen,
    lightboxSrc,
    msgActionsTarget,
    offlineModalOpen,
    profileModal.open,
    quickMenuTarget,
    roomMembersOpen,
    scheduleModal.open,
    settingsModal.open,
    socialHub.open,
    stickerActionsMsg,
    stickerStudio.open,
    tutorialOpen,
    workshopOpen,
  ]);

  // ---------- DERIVED STATUS ----------
  const { peerStatusOnline, peerStatusText } = useMemo(() => {
    const count = roomPeers.size;
    if (selectedTransport === 'bluetooth') {
      return {
        peerStatusOnline: count > 0,
        peerStatusText:
          count > 0
            ? `${count} enlace(s) Bluetooth activos`
            : 'Bluetooth · Esperando enlace local',
      };
    }
    if (selectedTransport === 'hotspot') {
      const signalReady = connState.mqttConnected || connState.globalSignalConnected || connState.peerOpen;
      return {
        peerStatusOnline: count > 0 || signalReady,
        peerStatusText:
          count > 0
            ? `${count} enlace(s) en Hotspot`
            : signalReady
            ? 'Hotspot activo · Esperando al otro celular'
            : 'Hotspot · Conectando enlace local',
      };
    }
    const signalReady = connState.mqttConnected || connState.globalSignalConnected || connState.peerOpen;
    if (count > 0) {
      return {
        peerStatusOnline: true,
        peerStatusText: `${count} persona(s) en línea · Listo para chat y llamada`,
      };
    }
    return {
      peerStatusOnline: signalReady,
      peerStatusText: signalReady
        ? 'Sala global activa · Esperando a tu amigo'
        : 'Conectando red global…',
    };
  }, [connState, roomPeers.size, selectedTransport]);

  const activeRoomTitle = useMemo(() => {
    if (!currentRoom) return '';
    return chatMetaMap[currentRoom]?.title || `#${currentRoom}`;
  }, [chatMetaMap, currentRoom]);

  const activeProfileModalData = profileModal.isOwn
    ? {
        ...myProfile,
        stats: { ...myProfile.stats, friends: friendsList.length },
      }
    : profileModal.peerProfile || myProfile;

  const activeProfileIsFriend = Boolean(
    !profileModal.isOwn &&
      profileModal.peerProfile &&
      isFriendId(String(profileModal.peerProfile.clientId || profileModal.peerProfile.id || ''))
  );

  return (
    <>
      {/* Hidden Custom BGM Audio Element */}
      <audio ref={bgmAudioElRef} loop preload="auto" style={{ display: 'none' }} />

      {/* Subtle Monochrome Background Glow + Menu / Theme Wallpapers */}
      <div className="ambient-stage" aria-hidden="true">
        <div className="ambient-orb orb-a" />
        <div className="ambient-orb orb-b" />
        <div className="ambient-orb orb-c" />
        <div className="ambient-wallpaper" />
        {(!settings.menuWallpaper || settings.menuWallpaper === 'default') &&
          activeThemeVideoUrl &&
          !settings.pauseVideos && (
            <video
              key={activeThemeVideoUrl}
              src={activeThemeVideoUrl}
              autoPlay
              loop
              muted
              playsInline
              className="ambient-wallpaper-video"
            />
          )}
        {settings.menuWallpaper && settings.menuWallpaper !== 'default' && (
          <div
            className={`ambient-menu-wp-layer wp-${settings.menuWallpaper}${
              settings.menuWallpaper === 'custom' && settings.customMenuWallpaperIsVideo
                ? ' wp-video'
                : ''
            }`}
            style={
              settings.menuWallpaper === 'custom' &&
              !settings.customMenuWallpaperIsVideo &&
              settings.customMenuWallpaperData
                ? {
                    backgroundImage: `url("${settings.customMenuWallpaperData}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : undefined
            }
          >
            {settings.menuWallpaper === 'custom' &&
              settings.customMenuWallpaperIsVideo &&
              menuWallpaperVideoUrl &&
              !settings.pauseVideos && (
                <video
                  key={menuWallpaperVideoUrl}
                  src={menuWallpaperVideoUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="ambient-wallpaper-video"
                />
              )}
          </div>
        )}
        <div className="ambient-wallpaper-dim" />
      </div>

      <main className="app-shell">
        <EntryHub
          active={!inChat}
          myProfile={myProfile}
          myAvatarVideoUrl={myAvatarVideoUrl}
          pauseVideos={settings.pauseVideos}
          bgmPlayingNow={bgmPlayingNow}
          hidePou={Boolean(settings.hidePou)}
          friendsList={friendsList}
          groupsList={groupsList}
          chatMetaMap={chatMetaMap}
          directoryPeers={directoryPeers}
          peerProfiles={peerProfiles}
          roomPeers={roomPeers}
          selectedTransport={selectedTransport}
          usernameInput={usernameInput}
          roomInput={roomInput}
          onChangeUsername={setUsernameInput}
          onChangeRoom={setRoomInput}
          onSelectTransport={handleSwitchTransportMode}
          onOpenMyProfile={() =>
            setProfileModal({ open: true, isOwn: true, peerProfile: null })
          }
          onOpenPeerProfile={(p) =>
            setProfileModal({
              open: true,
              isOwn: false,
              peerProfile: { ...createDefaultProfile(p.name || 'Usuario'), ...p },
            })
          }
          onOpenMusicSettings={() =>
            setSettingsModal({ open: true, fromCall: false, focus: 'bgm' })
          }
          onOpenCredits={() => setCreditsOpen(true)}
          onOpenSettings={() =>
            setSettingsModal({ open: true, fromCall: false, focus: false })
          }
          onOpenTutorial={() => setTutorialOpen(true)}
          onOpenFavorites={() => setFavoritesOpen(true)}
          onToggleHidePou={handleToggleHidePou}
          onOpenWorkshop={() => {
            setWorkshopOpen(true);
            if (isOnline) {
              transportRef.current?.ensureDirectoryMqtt(buildDirectoryCardPayload(), false);
            }
          }}
          activeIconPack={activeWorkshopIconPack}
          pendingMailCount={mailRequests.filter((r) => r.status === 'pending').length}
          onOpenMail={() => {
            setMailOpen(true);
            if (isOnline) {
              transportRef.current?.ensureDirectoryMqtt(buildDirectoryCardPayload(), false);
            }
          }}
          visibleStatuses={visibleStatuses}
          onOpenStatusesModal={(editSt) => {
            setEditingStatus(editSt || null);
            setStatusesOpen(true);
          }}
          onDeleteStatus={handleDeleteStatus}
          onViewStatuses={(authorId) => setStatusViewer({ open: true, authorId })}
          onOpenSocialHub={(tab) => {
            setSocialHub({ open: true, tab });
            transportRef.current?.ensureDirectoryMqtt(buildDirectoryCardPayload(), true);
          }}
          onOpenDirectChat={openDirectChatWithPeer}
          onJoinGroup={handleJoinGroup}
          onJoinRoom={(name, room) => joinRoom(name, room)}
          onQuickChatAction={(info) => setQuickMenuTarget(info)}
          onToast={showToast}
        />

        <ChatScreen
          active={inChat}
          currentRoom={currentRoom}
          roomTitle={activeRoomTitle}
          selectedTransport={selectedTransport}
          peerStatusOnline={peerStatusOnline}
          peerStatusText={peerStatusText}
          settings={settings}
          wallpaperVideoUrl={wallpaperVideoUrl}
          myProfile={myProfile}
          myAvatarVideoUrl={myAvatarVideoUrl}
          messages={messages}
          pinnedMsg={pinnedMsg}
          favoriteMsgs={favoriteMsgs}
          peerProfiles={peerProfiles}
          customStickers={customStickers}
          replyTarget={replyTarget}
          isAudioRecording={isAudioRecording}
          audioRecSeconds={audioRecSeconds}
          openedGifts={openedGifts}
          scheduledCount={scheduledMsgs.filter((m) => m.room === currentRoom && m.status === 'pending').length}
          mediaProgress={mediaProgress}
          onLeaveRoom={leaveRoom}
          onOpenOfflineModal={() => setOfflineModalOpen(true)}
          onOpenChatMenu={() => setChatMenuOpen(true)}
          onOpenGiftComposer={() => setGiftComposerOpen(true)}
          onOpenScheduleModal={(prefill) =>
            setScheduleModal({ open: true, text: prefill || '', gift: null })
          }
          onUnwrapGift={handleUnwrapGift}
          onOpenMyProfile={() =>
            setProfileModal({ open: true, isOwn: true, peerProfile: null })
          }
          onOpenPeerProfile={(p) =>
            setProfileModal({
              open: true,
              isOwn: false,
              peerProfile: { ...createDefaultProfile(p.name || 'Participante'), ...p },
            })
          }
          onOpenMiniGames={() => setGameModalOpen(true)}
          activeGameMatch={activeGameMatch}
          onStartVoiceCall={() => startOutgoingCall('audio')}
          onStartVideoCall={() => startOutgoingCall('video')}
          onUnpinMessage={() => {
            if (!currentRoom) return;
            setPinnedMsg(null);
            FinoDB.setKV(`room_pin_${currentRoom}`, null);
            transportRef.current?.broadcastControlPacket({
              kind: 'pin_msg',
              pinned: false,
              clientId: CLIENT_ID,
              room: currentRoom,
            });
            showToast('Mensaje desfijado');
          }}
          onCancelReply={() => setReplyTarget(null)}
          onSetReplyTarget={(msg) => {
            setReplyTarget({
              id: msg.id,
              senderId: msg.senderId,
              senderName: myKnownIds.has(String(msg.senderId || ''))
                ? 'Tú'
                : msg.senderName || 'Participante',
              snippet: getMessagePreviewLabel(msg).slice(0, 90),
            });
          }}
          onOpenMessageActions={(msg) => setMsgActionsTarget(msg)}
          onOpenStickerActions={(msg) => setStickerActionsMsg(msg)}
          onOpenStickerStudio={() => setStickerStudio({ open: true, editSrc: '' })}
          onDeleteSticker={async (id) => {
            await FinoDB.deleteSticker(id);
            setCustomStickers((prev) => prev.filter((s) => s.id !== id));
            showToast('Sticker eliminado');
          }}
          onSendSticker={sendStickerPayload}
          onSendMessage={sendChatPayload}
          onStartAudioRecording={handleStartAudioRecording}
          onStopAudioRecording={() => stopAudioRecInternals(false)}
          onCancelAudioRecording={() => stopAudioRecInternals(true)}
          onOpenLightbox={(src) => setLightboxSrc(src)}
          onVoicePlayFocusChange={(playing) => setBgmVoicePlayPaused(playing)}
          onToast={showToast}
        />
      </main>

      {/* Modals */}
      <SettingsModal
        open={settingsModal.open}
        openedFromCall={settingsModal.fromCall}
        focusTarget={settingsModal.focus}
        settings={settings}
        selectedTransport={selectedTransport}
        customBgmUrl={customBgmUrl}
        bgmPaused={bgmUserPaused}
        onClose={() => setSettingsModal({ open: false, fromCall: false, focus: false })}
        onUpdateSettings={handleUpdateSettings}
        onSetWallpaperVideo={setWallpaperVideoUrl}
        onSetCallWallpaperVideo={setCallWallpaperVideoUrl}
        onSetMenuWallpaperVideo={setMenuWallpaperVideoUrl}
        onSetCustomBgm={(url, name) => {
          setCustomBgmUrl(url);
          setBgmUserPaused(false);
          handleUpdateSettings({ bgmMode: 'custom', customBgmName: name });
        }}
        onClearCustomBgm={async () => {
          await FinoDB.deleteMedia('bgm_audio');
          setCustomBgmUrl('');
          handleUpdateSettings(
            { bgmMode: settings.bgmMode === 'custom' ? 'off' : settings.bgmMode, customBgmName: '' },
            'Canción personalizada eliminada'
          );
        }}
        onToggleBgmPause={() => setBgmUserPaused((v) => !v)}
        onSwitchTransportMode={handleSwitchTransportMode}
        onOpenSocialHub={() => {
          setSettingsModal({ open: false, fromCall: false, focus: false });
          setSocialHub({ open: true, tab: 'search' });
          transportRef.current?.ensureDirectoryMqtt(buildDirectoryCardPayload(), true);
        }}
        onOpenCredits={() => {
          setSettingsModal({ open: false, fromCall: false, focus: false });
          setCreditsOpen(true);
        }}
        onOpenPermissions={() => {
          setSettingsModal({ open: false, fromCall: false, focus: false });
          setPermsModalOpen(true);
        }}
        onDeleteAccount={handleDeleteAccount}
        onToast={showToast}
      />

      <ProfileModal
        open={profileModal.open}
        isOwn={profileModal.isOwn}
        profile={activeProfileModalData}
        myBannerVideoUrl={myBannerVideoUrl}
        myAvatarVideoUrl={myAvatarVideoUrl}
        pauseVideos={settings.pauseVideos}
        liteMedia={settings.liteMedia}
        friendsCount={friendsList.length}
        isFriend={activeProfileIsFriend}
        onClose={() => setProfileModal((p) => ({ ...p, open: false }))}
        onSaveOwnProfile={handleSaveOwnProfile}
        onUpdateActivity={handleUpdateActivity}
        onToggleFriend={(p) => handleToggleFriend(p)}
        onOpenDirectChat={openDirectChatWithPeer}
        onDeleteAccount={handleDeleteAccount}
        onToast={showToast}
      />

      <RoomMembersModal
        open={roomMembersOpen}
        currentRoom={currentRoom}
        currentUser={currentUser}
        myProfile={myProfile}
        myAvatarVideoUrl={myAvatarVideoUrl}
        friendsCount={friendsList.length}
        roomPeers={roomPeers}
        peerProfiles={peerProfiles}
        messages={messages}
        isFriendId={isFriendId}
        onClose={() => setRoomMembersOpen(false)}
        onOpenSocialHub={() => {
          setSocialHub({ open: true, tab: 'search' });
          transportRef.current?.ensureDirectoryMqtt(buildDirectoryCardPayload(), true);
        }}
        onOpenMyProfile={() =>
          setProfileModal({ open: true, isOwn: true, peerProfile: null })
        }
        onOpenPeerProfile={(p) =>
          setProfileModal({
            open: true,
            isOwn: false,
            peerProfile: { ...createDefaultProfile(p.name || 'Participante'), ...p },
          })
        }
        onToggleFriend={(p) => handleToggleFriend(p)}
      />

      <SocialHubModal
        open={socialHub.open}
        activeTab={socialHub.tab}
        directoryStatusText={directoryStatusText}
        directoryPeers={directoryPeers}
        peerProfiles={peerProfiles}
        friendsList={friendsList}
        groupsList={groupsList}
        isFriendId={isFriendId}
        onChangeTab={(tab) => setSocialHub((prev) => ({ ...prev, tab }))}
        onClose={() => setSocialHub((prev) => ({ ...prev, open: false }))}
        onRefreshDirectory={() =>
          transportRef.current?.ensureDirectoryMqtt(buildDirectoryCardPayload(), true)
        }
        onAddById={(cid) => {
          if (myKnownIds.has(cid)) {
            showToast('Ese es tu propio ID');
            return;
          }
          const dirMatch = directoryPeers.get(cid) || peerProfilesRef.current.get(cid);
          setSendReqState({
            open: true,
            target: {
              ...(dirMatch || {}),
              clientId: cid,
              name: dirMatch?.name || `Usuario ${cid.slice(-4)}`,
            },
            kind: 'friend_request',
          });
        }}
        onToggleFriend={(p) => handleToggleFriend(p)}
        onRemoveFriend={removeFriendById}
        onOpenDirectChat={(cid, name) => openDirectChatWithPeer(cid, name)}
        onOpenPeerProfile={(p) =>
          setProfileModal({
            open: true,
            isOwn: false,
            peerProfile: { ...createDefaultProfile(p.name || 'Usuario'), ...p },
          })
        }
        onCreateGroup={handleCreateGroup}
        onJoinGroup={handleJoinGroup}
        onDeleteGroup={(gid) => {
          const grp = groupsListRef.current.find((g) => g.id === gid);
          if (grp) {
            handleLeaveGroup(grp);
          } else {
            setGroupsList((prev) => {
              const next = prev.filter((g) => g.id !== gid);
              FinoDB.setKV('groups_v1', next);
              return next;
            });
            showToast('Grupo eliminado');
          }
        }}
        onToast={showToast}
      />

      <StickerStudioModal
        open={stickerStudio.open}
        liteMedia={settings.liteMedia}
        editSourceSrc={stickerStudio.editSrc}
        onClose={() => setStickerStudio({ open: false, editSrc: '' })}
        onStickerSaved={(st) => setCustomStickers((prev) => [...prev, st])}
        onSendSticker={sendStickerPayload}
        onToast={showToast}
      />

      <StickerActionsModal
        open={Boolean(stickerActionsMsg)}
        msg={stickerActionsMsg}
        customStickers={customStickers}
        onClose={() => setStickerActionsMsg(null)}
        onAddCustomSticker={(st) => setCustomStickers((prev) => [...prev, st])}
        onRemoveCustomSticker={async (id) => {
          setCustomStickers((prev) => prev.filter((s) => s.id !== id));
        }}
        onResendSticker={sendStickerPayload}
        onEditInStudio={(src) => setStickerStudio({ open: true, editSrc: src })}
        onOpenLightbox={(src) => setLightboxSrc(src)}
        onToast={showToast}
      />

      <MsgActionsModal
        open={Boolean(msgActionsTarget)}
        msg={msgActionsTarget}
        isFavorited={Boolean(msgActionsTarget && favoriteMsgs.some((f) => f.id === msgActionsTarget.id))}
        pinnedMsg={pinnedMsg}
        onClose={() => setMsgActionsTarget(null)}
        onReply={(msg) =>
          setReplyTarget({
            id: msg.id,
            senderId: msg.senderId,
            senderName: myKnownIds.has(String(msg.senderId || ''))
              ? 'Tú'
              : msg.senderName || 'Participante',
            snippet: getMessagePreviewLabel(msg).slice(0, 90),
          })
        }
        onForward={(msg) => setForwardSourceMsg(msg)}
        onToggleFavorite={handleToggleFavorite}
        onTogglePin={handleTogglePin}
        onDeleteForMe={handleDeleteForMe}
        onDeleteForAll={handleDeleteForAll}
      />

      <ForwardModal
        open={Boolean(forwardSourceMsg)}
        sourceMsg={forwardSourceMsg}
        currentRoom={currentRoom}
        friendsList={friendsList}
        groupsList={groupsList}
        onClose={() => setForwardSourceMsg(null)}
        onForwardToRoom={handleForwardToRoom}
        onToast={showToast}
      />

      <FavoritesModal
        open={favoritesOpen}
        favorites={favoriteMsgs}
        onClose={() => setFavoritesOpen(false)}
        onForward={(fav) => setForwardSourceMsg(fav)}
        onRemoveFavorite={(id) => {
          setFavoriteMsgs((prev) => {
            const next = prev.filter((f) => f.id !== id);
            FinoDB.setKV('favorites_v1', next);
            return next;
          });
          showToast('Favorito eliminado');
        }}
      />

      <LightboxModal
        open={Boolean(lightboxSrc)}
        src={lightboxSrc}
        onClose={() => setLightboxSrc('')}
      />

      <CreditsModal open={creditsOpen} onClose={() => setCreditsOpen(false)} onToast={showToast} />

      <TutorialModal
        open={tutorialOpen}
        onClose={() => {
          setTutorialOpen(false);
          try {
            localStorage.setItem(STORAGE_TUTORIAL, '1');
          } catch {
            // ignore
          }
        }}
      />

      <OfflineModal
        open={offlineModalOpen}
        mode={selectedTransport}
        room={currentRoom}
        peerCount={roomPeers.size}
        onClose={() => setOfflineModalOpen(false)}
        onToast={showToast}
      />

      {/* Interactive Pou */}
      <PouAssistant
        hidden={Boolean(settings.hidePou)}
        noAnim={settings.noAnim}
        inChatOffline={inChat && selectedTransport !== 'internet'}
        selectedTransport={selectedTransport}
        bubbleSpeech={pouSpeech}
        onOpenSettings={() =>
          setSettingsModal({ open: true, fromCall: false, focus: false })
        }
        onOpenOfflineModal={() => setOfflineModalOpen(true)}
        onHidePou={() =>
          handleUpdateSettings({ hidePou: true }, 'Pou oculto (actívalo en el menú ⋮)')
        }
      />

      {/* 2-Player Chat Minigames */}
      <MiniGamesModal
        open={gameModalOpen}
        currentRoom={currentRoom}
        myName={currentUser || myProfile.name || 'Tú'}
        roomPeers={Array.from(roomPeers.values())}
        activeMatch={activeGameMatch}
        incomingInvite={incomingGameInvite?.match || null}
        onClose={() => setGameModalOpen(false)}
        onCopyRoomCode={async () => {
          if (!currentRoom) return;
          try {
            await navigator.clipboard.writeText(currentRoom);
            showToast('Código de sala copiado');
          } catch {
            showToast(`Código: ${currentRoom}`);
          }
        }}
        onSendInvite={handleSendGameInvite}
        onPlayKartSolo={() => {
          setGameModalOpen(false);
          setKartSoloOpen(true);
        }}
        onAcceptInvite={() => handleAcceptGameInvite()}
        onDeclineInvite={() => handleDeclineGameInvite()}
        onPlayTttCell={handlePlayTttCell}
        onPlayC4Column={handlePlayC4Column}
        onPlayRpsChoice={handlePlayRpsChoice}
        onNextRpsRound={handleNextRpsRound}
        onFlipMemoryCard={handleFlipMemoryCard}
        onReactionTap={handleReactionTap}
        onReactionNextRound={handleReactionNextRound}
        onRematch={handleRematchGame}
        onLeaveMatch={() => handleLeaveGameMatch(false)}
        onSwitchGameView={() => handleLeaveGameMatch(true)}
      />

      {/* Gift Composer, Scheduled Messages & Chat Menu */}
      <GiftComposerModal
        open={giftComposerOpen}
        onClose={() => setGiftComposerOpen(false)}
        onSendGift={(gift) => {
          sendChatPayload({ gift });
          setGiftComposerOpen(false);
          showToast('Caja de regalo enviada');
        }}
        onScheduleGift={(gift) => {
          setGiftComposerOpen(false);
          setScheduleModal({ open: true, text: '', gift });
        }}
      />

      <ScheduleMessageModal
        open={scheduleModal.open}
        roomCode={currentRoom}
        roomTitle={activeRoomTitle}
        initialText={scheduleModal.text}
        initialGift={scheduleModal.gift}
        pendingList={scheduledMsgs}
        onClose={() => setScheduleModal({ open: false, text: '', gift: null })}
        onCreateScheduled={handleCreateScheduled}
        onCancelScheduled={handleCancelScheduled}
        onSendScheduledNow={handleSendScheduledNow}
      />

      {(() => {
        const menuRoom = quickMenuTarget?.roomCode || currentRoom;
        const menuGroup = groupsList.find((g) => g.roomCode === menuRoom) || null;
        const metaPeerId = quickMenuTarget?.peerId || chatMetaMap[menuRoom]?.peerId || '';
        const dmPeerId =
          metaPeerId ||
          (menuRoom && !menuGroup
            ? Array.from(roomPeers.keys()).find((k) => !myKnownIds.has(k)) || ''
            : '');
        const dmFriend = dmPeerId ? friendsList.find((f) => f.id === dmPeerId) : undefined;
        const isMenuOpen = Boolean(quickMenuTarget) || chatMenuOpen;
        return (
          <ChatMenuModal
            open={isMenuOpen}
            roomCode={menuRoom}
            roomTitle={quickMenuTarget?.title || activeRoomTitle || `#${menuRoom}`}
            isGroup={Boolean(menuGroup)}
            canUnfriend={Boolean(dmFriend)}
            friendName={dmFriend?.name}
            scheduledCount={scheduledMsgs.filter((m) => m.room === menuRoom && m.status === 'pending').length}
            hidePou={Boolean(settings.hidePou)}
            onToggleHidePou={handleToggleHidePou}
            onClose={() => {
              setChatMenuOpen(false);
              setQuickMenuTarget(null);
            }}
            onOpenSchedule={() => {
              setChatMenuOpen(false);
              setQuickMenuTarget(null);
              if (quickMenuTarget && quickMenuTarget.roomCode !== currentRoom) {
                joinRoom(
                  currentUser || myProfile.name || 'Usuario',
                  quickMenuTarget.roomCode,
                  quickMenuTarget.title
                );
              }
              setScheduleModal({ open: true, text: '', gift: null });
            }}
            onOpenFavorites={() => {
              setChatMenuOpen(false);
              setQuickMenuTarget(null);
              setFavoritesOpen(true);
            }}
            onOpenPeople={() => {
              setChatMenuOpen(false);
              setQuickMenuTarget(null);
              if (quickMenuTarget && quickMenuTarget.roomCode !== currentRoom) {
                joinRoom(
                  currentUser || myProfile.name || 'Usuario',
                  quickMenuTarget.roomCode,
                  quickMenuTarget.title
                );
              }
              setRoomMembersOpen(true);
            }}
            onOpenSettings={() => {
              setChatMenuOpen(false);
              setQuickMenuTarget(null);
              setSettingsModal({ open: true, fromCall: false, focus: false });
            }}
            onDeleteChat={() => {
              setChatMenuOpen(false);
              setQuickMenuTarget(null);
              handleDeleteChatHistory(menuRoom);
            }}
            onUnfriend={
              dmFriend
                ? () => {
                    setChatMenuOpen(false);
                    setQuickMenuTarget(null);
                    removeFriendById(dmFriend.id, true);
                  }
                : undefined
            }
            onLeaveGroup={
              menuGroup
                ? () => {
                    setChatMenuOpen(false);
                    setQuickMenuTarget(null);
                    handleLeaveGroup(menuGroup);
                  }
                : undefined
            }
            onLeaveChat={() => {
              setChatMenuOpen(false);
              setQuickMenuTarget(null);
              handleLeaveAndRemoveChat(menuRoom);
            }}
          />
        );
      })()}

      {/* 3D Mario-Kart-style Racing Game */}
      {(kartSoloOpen ||
        (activeGameMatch?.gameId === 'kart3d' && activeGameMatch.status === 'PLAYING')) && (
        <KartRace3D
          myName={currentUser || myProfile.name || 'Tú'}
          rivalName={
            kartSoloOpen
              ? 'Turbo Bot'
              : activeGameMatch?.hostId === CLIENT_ID
              ? activeGameMatch.guestName || 'Rival'
              : activeGameMatch?.hostName || 'Rival'
          }
          isHost={kartSoloOpen ? true : activeGameMatch?.hostId === CLIENT_ID}
          isSolo={kartSoloOpen}
          remotePosRef={kartSoloOpen ? undefined : remoteKartPosRef}
          remoteEventsRef={kartSoloOpen ? undefined : remoteKartEventsRef}
          onSendPos={
            kartSoloOpen || !activeGameMatch
              ? undefined
              : (pos) => {
                  const cur = activeGameMatchRef.current;
                  if (!cur || cur.gameId !== 'kart3d') return;
                  const role: MiniGameRole = cur.hostId === CLIENT_ID ? 'host' : 'guest';
                  transportRef.current?.publishGamePacket({
                    kind: 'game_kart_pos',
                    room: cur.room,
                    clientId: CLIENT_ID,
                    matchId: cur.matchId,
                    role,
                    pos,
                    ts: Date.now(),
                  });
                }
          }
          onSendEvent={
            kartSoloOpen || !activeGameMatch
              ? undefined
              : (ev) => {
                  const cur = activeGameMatchRef.current;
                  if (!cur || cur.gameId !== 'kart3d') return;
                  const role: MiniGameRole = cur.hostId === CLIENT_ID ? 'host' : 'guest';
                  transportRef.current?.publishGamePacket({
                    kind: 'game_kart_event',
                    room: cur.room,
                    clientId: CLIENT_ID,
                    matchId: cur.matchId,
                    role,
                    event: ev,
                    ts: Date.now(),
                  });
                }
          }
          onRaceFinish={(ms, won) => {
            if (kartSoloOpen) {
              showToast(won ? `¡Ganaste en ${(ms / 1000).toFixed(1)}s!` : 'Carrera terminada');
            } else {
              showToast(won ? `¡1° lugar! ${(ms / 1000).toFixed(1)}s` : `Finalizaste en ${(ms / 1000).toFixed(1)}s`);
            }
          }}
          onExit={() => {
            if (kartSoloOpen) {
              setKartSoloOpen(false);
            } else {
              handleLeaveGameMatch(false);
            }
          }}
        />
      )}

      <IncomingGameBanner
        invite={incomingGameInvite}
        onAccept={() => handleAcceptGameInvite(incomingGameInvite?.match)}
        onDecline={() => handleDeclineGameInvite(incomingGameInvite?.match)}
      />

      {/* WebRTC Incoming & Active Calls */}
      <IncomingCallBanner
        open={incomingCallBanner.open}
        callerName={incomingCallBanner.callerName}
        modeText={incomingCallBanner.modeText}
        onDecline={declineIncomingCall}
        onAccept={acceptIncomingCall}
      />

      <CallOverlay
        open={callState.open}
        mode={callState.mode}
        peerName={callState.peerName}
        peerAvatarData={callState.peerAvatarData}
        timerText={callState.timerText}
        connectionStatus={callConnStatus}
        hasRemoteVideo={callState.hasRemoteVideo}
        hasLocalVideo={callState.hasLocalVideo}
        isMicMuted={callState.isMicMuted}
        isCamOff={callState.isCamOff}
        settings={settings}
        callWallpaperVideoUrl={callWallpaperVideoUrl}
        remoteStream={callState.remoteStream}
        localStream={callState.localStream}
        onOpenCallWallpaperSettings={() =>
          setSettingsModal({ open: true, fromCall: true, focus: 'callwp' })
        }
        onToggleMic={() => {
          if (!localStreamRef.current) return;
          const next = !callState.isMicMuted;
          localStreamRef.current.getAudioTracks().forEach((t) => {
            t.enabled = !next;
          });
          setCallState((prev) => ({ ...prev, isMicMuted: next }));
        }}
        onToggleCam={() => {
          if (!localStreamRef.current) return;
          const next = !callState.isCamOff;
          localStreamRef.current.getVideoTracks().forEach((t) => {
            t.enabled = !next;
          });
          rawLocalStreamRef.current?.getVideoTracks().forEach((t) => {
            t.enabled = !next;
          });
          setCallState((prev) => ({ ...prev, isCamOff: next }));
        }}
        onFlipCamera={callState.mode === 'video' ? handleFlipCamera : undefined}
        videoFilter={videoFilter}
        greenBg={greenBg}
        greenSensitivity={greenSensitivity}
        onChangeVideoFilter={handleChangeVideoFilter}
        onChangeGreenBg={handleChangeGreenBg}
        onChangeGreenSensitivity={handleChangeGreenSensitivity}
        onPickGreenBgImage={handlePickGreenBgImage}
        onHangup={() => endActiveCall(true)}
      />

      {/* Workshop de Mods & Juegos de la Comunidad */}
      <WorkshopModal
        open={workshopOpen}
        isOnline={isOnline && selectedTransport === 'internet'}
        myName={currentUser || myProfile.name || 'Creador'}
        communityItems={workshopItems}
        downloadedIds={workshopDownloadedIds}
        activeThemeId={activeWorkshopThemeId}
        activeFontPackId={activeWorkshopFontPackId}
        activeIconPackId={activeWorkshopIconPackId}
        cooldowns={workshopCooldowns}
        onClose={() => setWorkshopOpen(false)}
        onDownloadItem={handleDownloadWorkshopItem}
        onApplyTheme={handleApplyWorkshopTheme}
        onApplyFontPack={handleApplyWorkshopFontPack}
        onApplyIconPack={handleApplyWorkshopIconPack}
        onPublishItem={handlePublishWorkshopItem}
        onUpdateItem={handleUpdateWorkshopItem}
        onDeleteItem={handleDeleteWorkshopItem}
        onPlayGame={(g) => setActiveCustomGame(g)}
        onToast={showToast}
      />

      {activeCustomGame &&
      (activeCustomGame.template === 'duel1v1' ||
        activeCustomGame.template === 'pong1v1' ||
        activeCustomGame.template === 'penalties1v1') ? (
        <Duel1v1GameModal
          game={activeCustomGame}
          canShareToChat={Boolean(inChat && currentRoom)}
          onClose={() => setActiveCustomGame(null)}
          onShareTextToChat={(txt) => sendChatPayload({ text: txt })}
        />
      ) : (
        <CustomGamePlayModal
          game={activeCustomGame}
          canShareToChat={Boolean(inChat && currentRoom)}
          onClose={() => setActiveCustomGame(null)}
          onShareTextToChat={(txt) => sendChatPayload({ text: txt })}
        />
      )}

      {/* Send Request with optional short message */}
      <SendRequestModal
        open={sendReqState.open}
        target={sendReqState.target}
        kind={sendReqState.kind}
        onClose={() => setSendReqState({ open: false, target: null, kind: 'friend_request' })}
        onSend={handleSendMailRequest}
      />

      {/* In-app Mailbox / Solicitudes */}
      <MailInboxModal
        open={mailOpen}
        incoming={mailRequests}
        sent={sentRequests}
        isOnline={isOnline}
        onClose={() => setMailOpen(false)}
        onAccept={handleAcceptMailRequest}
        onReject={handleRejectMailRequest}
        onCancelSent={handleCancelSentRequest}
      />

      {/* Estados Composer & Manager */}
      <StatusesModal
        open={statusesOpen}
        isOnline={isOnline}
        myProfile={myProfile}
        friendsList={friendsList}
        myStatuses={statuses.filter((s) => s.authorId === CLIENT_ID && s.expiresAt > Date.now())}
        editingStatus={editingStatus}
        onClose={() => {
          setStatusesOpen(false);
          setEditingStatus(null);
        }}
        onPublishStatus={handlePublishStatus}
        onUpdateStatus={handleUpdateStatus}
        onDeleteStatus={handleDeleteStatus}
        onToast={showToast}
      />

      {/* Estados Fullscreen Viewer */}
      <StatusViewerModal
        open={statusViewer.open}
        items={visibleStatuses.filter((s) => s.authorId === statusViewer.authorId)}
        startIndex={0}
        onClose={handleCloseStatusViewer}
        onEditStatus={(st) => {
          setEditingStatus(st);
          setStatusesOpen(true);
        }}
        onDeleteStatus={handleDeleteStatus}
        onReplyAuthor={(authorId, authorName) => openDirectChatWithPeer(authorId, authorName)}
      />

      {/* Global Toast */}
      <div
        className={`glass-toast${toastState.visible ? ' show' : ''}`}
        role="status"
        aria-live="polite"
      >
        {toastState.text}
      </div>

      {/* Required First-Time Profile Creation */}
      <CreateProfileOnboarding
        open={hydrated && introDone && profileSetupRequired}
        initialProfile={myProfile}
        liteMedia={Boolean(settings.liteMedia)}
        onComplete={(completed) => handleSaveOwnProfile(completed)}
        onToast={showToast}
      />

      {/* Startup Permissions Prompt (Notifications, Nearby, Mic, Video) */}
      <PermissionsPromptModal
        open={hydrated && introDone && !profileSetupRequired && (permsAutoPending || permsModalOpen)}
        onFinish={() => {
          try {
            localStorage.setItem(STORAGE_PERMS_PROMPTED, '1');
          } catch {
            // ignore
          }
          setPermsAutoPending(false);
          setPermsModalOpen(false);
        }}
        onToast={showToast}
      />

      {/* App Launch Intro Splash */}
      {!introDone && (
        <IntroSplash noAnim={Boolean(settings.noAnim)} onFinish={() => setIntroDone(true)} />
      )}
    </>
  );
}

export default App;
