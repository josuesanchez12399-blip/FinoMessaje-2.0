export type TransportMode = 'internet' | 'bluetooth' | 'hotspot';

export type ChatWallpaperMode =
  | 'default'
  | 'obsidian'
  | 'silvergrid'
  | 'silk'
  | 'ivory'
  | 'custom';

export type CallWallpaperMode =
  | 'default'
  | 'midnight'
  | 'monolith'
  | 'starlight'
  | 'custom'
  | 'anim-aurora'
  | 'anim-pulse'
  | 'anim-nebula'
  | 'anim-prism';

export type BgmMode = 'off' | 'chess' | 'bistro' | 'lounge' | 'rain_piano' | 'custom';

export type FramePreset =
  | 'none'
  | 'silver'
  | 'crystal'
  | 'gold'
  | 'crown'
  | 'neon'
  | 'custom';

export type BannerMode = 'anim-aurora' | 'anim-silver' | 'static-dark' | 'custom';

export interface AppSettings {
  theme: 'dark' | 'light';
  wallpaper: ChatWallpaperMode;
  customWallpaperData: string;
  customWallpaperIsVideo: boolean;
  callWallpaper: CallWallpaperMode;
  customCallWallpaperData: string;
  customCallWallpaperIsVideo: boolean;
  menuWallpaper?: ChatWallpaperMode;
  customMenuWallpaperData?: string;
  customMenuWallpaperIsVideo?: boolean;
  smooth60Hz: boolean;
  bgmMode: BgmMode;
  bgmVolume: number;
  customBgmName: string;
  noBlur: boolean;
  noAnim: boolean;
  noShadows: boolean;
  pauseVideos: boolean;
  limitDom: boolean;
  solidSurface: boolean;
  noFx: boolean;
  compactStickers: boolean;
  liteMedia: boolean;
  hidePou: boolean;
}

export interface MusicActivity {
  title: string;
  artist: string;
  player: string;
  playerPackage?: string;
  isPlaying: boolean;
  manual?: boolean;
}

export interface GameActivity {
  name: string;
  packageName?: string;
  autoDetected?: boolean;
  manual?: boolean;
}

export interface ProfileStats {
  messages: number;
  stickers: number;
  rooms: number;
  friends: number;
}

export interface ProfileData {
  clientId?: string;
  id?: string;
  name: string;
  bio: string;
  avatarData: string;
  avatarIsVideo?: boolean;
  avatarPulse?: boolean;
  bannerMode?: BannerMode;
  bannerData?: string;
  bannerIsVideo?: boolean;
  framePreset: FramePreset;
  customFrameColor: string;
  customFrameStyle: 'solid' | 'double' | 'dashed';
  customFrameWidth: string;
  customFrameImg: string;
  music: MusicActivity;
  game: GameActivity;
  stats: ProfileStats;
  joinedRooms: string[];
  peerId?: string;
  online?: boolean;
  ts?: number;
  lastSeenLocal?: number;
  isMe?: boolean;
  isOnlineDir?: boolean;
  profileCompleted?: boolean;
}

export interface ReplyInfo {
  id: string;
  senderId?: string;
  senderName: string;
  snippet: string;
}

export type GiftBoxStyle = 'obsidian' | 'gold' | 'crystal' | 'crimson';

export interface GiftBoxPayload {
  title?: string;
  message: string;
  style: GiftBoxStyle;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  image: string;
  sticker: string;
  stickerAudio?: string;
  stickerAudioDuration?: number;
  audio: string;
  audioDuration: number;
  video?: string;
  videoPoster?: string;
  videoDuration?: number;
  gift?: GiftBoxPayload | null;
  replyTo?: ReplyInfo | null;
  deletedForAll?: boolean;
  deliveryStatus?: 'pending' | 'sent' | 'failed';
  isSystem?: boolean;
  ts: number;
  room?: string;
}

export interface ScheduledMessage {
  id: string;
  room: string;
  roomTitle: string;
  transport: TransportMode;
  senderId: string;
  senderName: string;
  text: string;
  gift?: GiftBoxPayload | null;
  createdAt: number;
  sendAt: number;
  status: 'pending' | 'sent' | 'cancelled';
}

export interface PinnedMsgInfo {
  id: string;
  senderName: string;
  preview: string;
}

export interface FavoriteMessage {
  id: string;
  room: string;
  senderId: string;
  senderName: string;
  text: string;
  image: string;
  sticker: string;
  stickerAudio?: string;
  stickerAudioDuration?: number;
  audio: string;
  audioDuration: number;
  video?: string;
  videoPoster?: string;
  videoDuration?: number;
  gift?: GiftBoxPayload | null;
  ts: number;
}

export interface FriendEntry {
  id: string;
  clientId: string;
  name: string;
  bio: string;
  avatarData: string;
  framePreset: FramePreset;
  customFrameColor: string;
  customFrameStyle: 'solid' | 'double' | 'dashed';
  customFrameWidth: string;
  customFrameImg?: string;
  music: MusicActivity;
  game: GameActivity;
  stats: ProfileStats;
  addedAt: number;
}

export interface GroupMember {
  id: string;
  name: string;
}

export interface GroupEntry {
  id: string;
  name: string;
  roomCode: string;
  members: GroupMember[];
  createdAt: number;
}

export interface ChatMeta {
  roomCode: string;
  title?: string;
  peerId?: string;
  isGroup?: boolean;
  lastText?: string;
  lastTs?: number;
}

export interface CustomSticker {
  id: string;
  data: string;
  audio?: string;
  audioDuration?: number;
  packId?: string;
  ts: number;
  builtin?: boolean;
}

// ---------- WORKSHOP / MODS ----------
export type WorkshopCategory = 'themes' | 'fonts' | 'icons' | 'stickers' | 'games';

export type WorkshopFontId = 'inter' | 'playfair' | 'mono' | 'rounded' | 'editorial' | 'space';
export type WorkshopIconStyle = 'outline' | 'rounded' | 'bold' | 'minimal';
export type WorkshopAnimStyle = 'spring' | 'snappy' | 'float' | 'minimal';
export type WorkshopGlassDepth = 'soft' | 'deep' | 'flat';
export type WorkshopAnimSpeed = 'relaxed' | 'normal' | 'snappy' | 'instant';

export interface WorkshopThemeConfig {
  bgPure: string;
  glassBg: string;
  glassBorder: string;
  accentSolid: string;
  accentContrast: string;
  textPrimary: string;
  textSecondary: string;
  blurPx: number;
  glassSat?: number; // 100..220 (%)
  glassHighlight?: number; // 0..0.6 specular edge opacity
  glassDepth?: WorkshopGlassDepth;
  animSpeed?: WorkshopAnimSpeed;
  font: WorkshopFontId;
  iconStyle: WorkshopIconStyle;
  animStyle: WorkshopAnimStyle;
  radiusScale: number;
  isLight?: boolean;
  /** CSS background string (gradient/pattern) or compressed data:image/... URL */
  wallpaper?: string;
  /** Optional vertical looping video (data:video/... for small videos or local:<key> stored in FinoDB) */
  wallpaperVideo?: string;
  wallpaperVideoVertical?: boolean;
  wallpaperBlur?: number;
  wallpaperDim?: number;
}

export interface WorkshopThemeItem {
  id: string;
  kind: 'theme';
  title: string;
  description: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  updatedAt?: number;
  builtin?: boolean;
  config: WorkshopThemeConfig;
}

export interface WorkshopFontPackItem {
  id: string;
  kind: 'font_pack';
  title: string;
  description: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  updatedAt?: number;
  builtin?: boolean;
  baseFont: WorkshopFontId;
  brandFont?: WorkshopFontId;
  customFontName?: string;
  /** Optional base64 data URL (woff2/ttf/otf) or local:<key> in FinoDB */
  customFontData?: string;
  accentColor?: string;
  fontScale?: number; // 0.88..1.16
  letterSpacing?: number; // -0.03..0.08 em
  weightBias?: 'normal' | 'medium' | 'bold';
  sampleText?: string;
}

export interface WorkshopStickerEntry {
  id: string;
  data: string;
  audio?: string;
  audioDuration?: number;
  label?: string;
}

export interface WorkshopStickerPackItem {
  id: string;
  kind: 'sticker_pack';
  title: string;
  description: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  updatedAt?: number;
  builtin?: boolean;
  hasAudio: boolean;
  stickers: WorkshopStickerEntry[];
}

export type WorkshopIconShape = 'circle' | 'squircle' | 'sharp';

export interface WorkshopIconSlots {
  music?: string;
  mail?: string;
  mods?: string;
  settings?: string;
  tutorial?: string;
  chats?: string;
  contacts?: string;
}

export interface WorkshopIconPackItem {
  id: string;
  kind: 'icon_pack';
  title: string;
  description: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  updatedAt?: number;
  builtin?: boolean;
  shape: WorkshopIconShape;
  strokeWidth: number;
  tintColor?: string;
  glow?: boolean;
  bgOpacity?: number;
  /** Optional emoji or compressed data:image/... overrides per app button slot */
  customIcons?: WorkshopIconSlots;
}

export type WorkshopGameTemplate =
  | 'trivia'
  | 'truth_dare'
  | 'word_guess'
  | 'duel1v1'
  | 'pong1v1'
  | 'penalties1v1';

export interface WorkshopTriviaQuestion {
  q: string;
  options: [string, string, string, string];
  correctIdx: number;
}

export interface WorkshopWordEntry {
  word: string;
  hint: string;
}

export interface WorkshopGameItem {
  id: string;
  kind: 'game';
  title: string;
  description: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  updatedAt?: number;
  builtin?: boolean;
  players?: '1v1' | 'chat';
  template: WorkshopGameTemplate;
  triviaQuestions?: WorkshopTriviaQuestion[];
  prompts?: string[];
  words?: WorkshopWordEntry[];
}

export type WorkshopItem =
  | WorkshopThemeItem
  | WorkshopFontPackItem
  | WorkshopIconPackItem
  | WorkshopStickerPackItem
  | WorkshopGameItem;

export interface WorkshopCooldowns {
  lastThemeAt: number;
  lastFontPackAt?: number;
  lastIconPackAt?: number;
  lastStickerPackAt: number;
  lastGameAt: number;
}

// ---------- MAIL / REQUESTS & ESTADOS ----------
export interface AppMailRequest {
  id: string;
  kind: 'friend_request' | 'dm_request' | 'group_invite';
  fromId: string;
  fromName: string;
  fromAvatar?: string;
  fromFrame?: FramePreset;
  message?: string;
  roomCode?: string;
  groupId?: string;
  groupName?: string;
  members?: GroupMember[];
  profile?: Partial<ProfileData>;
  ts: number;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface SentMailRequest {
  id: string;
  toId: string;
  toName: string;
  kind: 'friend_request' | 'dm_request';
  message?: string;
  ts: number;
}

export interface StatusMusicTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  previewUrl: string;
  durationSec?: number;
}

export type StatusPrivacyMode = 'all' | 'selected' | 'except';

export interface UserStatusItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  authorFrame?: FramePreset;
  kind: 'text' | 'image' | 'video';
  text?: string;
  bgStyle: string;
  textColor?: string;
  mediaData?: string;
  mediaDuration?: number;
  music?: StatusMusicTrack | null;
  privacy: StatusPrivacyMode;
  targetIds: string[];
  durationHours: number;
  createdAt: number;
  expiresAt: number;
}


export interface LocalMeshDevice {
  id: string;
  name: string;
  mode: TransportMode;
  lastSeen: number;
}

export type MiniGameId = 'tictactoe' | 'connect4' | 'rps' | 'memory' | 'reaction' | 'kart3d';

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export type MiniGameRole = 'host' | 'guest';

export type MiniGameStatus = 'INVITED' | 'PLAYING' | 'GAME_OVER' | 'LEFT';

export interface MemoryCard {
  symbol: string;
  matchedBy: MiniGameRole | null;
}

export interface KartPosPayload {
  x: number;
  z: number;
  y?: number;
  yaw: number;
  speed: number;
  lap: number;
  progress: number;
  boosting?: boolean;
  spinning?: boolean;
}

export interface KartEventPayload {
  type: 'banana' | 'emp' | 'finish';
  x?: number;
  z?: number;
  finishMs?: number;
}

export interface MiniGameMatch {
  matchId: string;
  room: string;
  gameId: MiniGameId;
  hostId: string;
  hostName: string;
  guestId: string;
  guestName: string;
  status: MiniGameStatus;
  seq: number;
  round: number;
  turn: MiniGameRole;
  starter: MiniGameRole;
  winner: MiniGameRole | 'draw' | null;
  winCells: number[];
  scores: { host: number; guest: number; draws: number };
  tttBoard: (MiniGameRole | null)[];
  c4Board: (MiniGameRole | null)[];
  rpsHostPick: RpsChoice | null;
  rpsGuestPick: RpsChoice | null;
  rpsRoundWinner: MiniGameRole | 'draw' | null;
  rpsResolvedRound: number;
  memoryBoard?: MemoryCard[];
  memoryRevealed?: number[];
  memoryPairs?: { host: number; guest: number };
  reactionPhase?: 'wait' | 'go' | 'done';
  reactionGoAt?: number;
  reactionHostMs?: number | null;
  reactionGuestMs?: number | null;
  reactionHostFoul?: boolean;
  reactionGuestFoul?: boolean;
  kartStartAt?: number;
  kartHostMs?: number | null;
  kartGuestMs?: number | null;
}

export type GameSignalPacket =
  | {
      kind: 'game_invite';
      room: string;
      clientId: string;
      targetId?: string;
      match: MiniGameMatch;
      ts: number;
    }
  | {
      kind: 'game_accept';
      room: string;
      clientId: string;
      matchId: string;
      guestId: string;
      guestName: string;
      ts: number;
    }
  | {
      kind: 'game_decline';
      room: string;
      clientId: string;
      matchId: string;
      declinerName: string;
      ts: number;
    }
  | {
      kind: 'game_state';
      room: string;
      clientId: string;
      match: MiniGameMatch;
      ts: number;
    }
  | {
      kind: 'game_rps_pick';
      room: string;
      clientId: string;
      matchId: string;
      round: number;
      role: MiniGameRole;
      choice: RpsChoice;
      ts: number;
    }
  | {
      kind: 'game_reaction_hit';
      room: string;
      clientId: string;
      matchId: string;
      round: number;
      role: MiniGameRole;
      ms: number | null;
      foul?: boolean;
      ts: number;
    }
  | {
      kind: 'game_kart_pos';
      room: string;
      clientId: string;
      matchId: string;
      role: MiniGameRole;
      pos: KartPosPayload;
      ts: number;
    }
  | {
      kind: 'game_kart_event';
      room: string;
      clientId: string;
      matchId: string;
      role: MiniGameRole;
      event: KartEventPayload;
      ts: number;
    }
  | {
      kind: 'game_leave';
      room: string;
      clientId: string;
      matchId: string;
      leaverName: string;
      ts: number;
    };

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  wallpaper: 'default',
  customWallpaperData: '',
  customWallpaperIsVideo: false,
  callWallpaper: 'anim-aurora',
  customCallWallpaperData: '',
  customCallWallpaperIsVideo: false,
  menuWallpaper: 'default',
  customMenuWallpaperData: '',
  customMenuWallpaperIsVideo: false,
  smooth60Hz: true,
  bgmMode: 'off',
  bgmVolume: 38,
  customBgmName: '',
  noBlur: false,
  noAnim: false,
  noShadows: false,
  pauseVideos: false,
  limitDom: false,
  solidSurface: false,
  noFx: false,
  compactStickers: false,
  liteMedia: false,
  hidePou: false,
};

export function createDefaultProfile(name = 'Usuario'): ProfileData {
  return {
    name,
    bio: 'Disponible en FinoMessage',
    avatarData: '',
    avatarIsVideo: false,
    avatarPulse: false,
    bannerMode: 'anim-aurora',
    bannerData: '',
    bannerIsVideo: false,
    framePreset: 'none',
    customFrameColor: '#f5f5f7',
    customFrameStyle: 'solid',
    customFrameWidth: '4px',
    customFrameImg: '',
    music: { title: '', artist: '', player: '', playerPackage: '', isPlaying: false, manual: false },
    game: { name: '', packageName: '', autoDetected: false, manual: false },
    stats: { messages: 0, stickers: 0, rooms: 0, friends: 0 },
    joinedRooms: [],
  };
}
