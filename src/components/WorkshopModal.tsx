import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  WorkshopAnimSpeed,
  WorkshopAnimStyle,
  WorkshopCategory,
  WorkshopCooldowns,
  WorkshopFontId,
  WorkshopFontPackItem,
  WorkshopGameItem,
  WorkshopGameTemplate,
  WorkshopGlassDepth,
  WorkshopIconPackItem,
  WorkshopIconShape,
  WorkshopIconSlots,
  WorkshopIconStyle,
  WorkshopItem,
  WorkshopStickerEntry,
  WorkshopStickerPackItem,
  WorkshopThemeConfig,
  WorkshopThemeItem,
  WorkshopTriviaQuestion,
  WorkshopWordEntry,
} from '../types';
import {
  BUILTIN_WORKSHOP_FONT_PACKS,
  BUILTIN_WORKSHOP_GAMES,
  BUILTIN_WORKSHOP_ICON_PACKS,
  BUILTIN_WORKSHOP_THEMES,
  FONT_PACK_COOLDOWN_MS,
  formatCooldownRemaining,
  GAME_COOLDOWN_MS,
  ICON_PACK_COOLDOWN_MS,
  isWallpaperImageUrl,
  registerCustomFontFace,
  resolveWallpaperCssValue,
  STICKER_PACK_COOLDOWN_MS,
  THEME_COOLDOWN_MS,
  WORKSHOP_FONT_LABELS,
  WORKSHOP_FONT_STACKS,
  WORKSHOP_WALLPAPER_PRESETS,
} from '../utils/workshopDefaults';
import {
  CLIENT_ID,
  compressImageFile,
  dataUrlToBlobUrl,
  getSupportedAudioMime,
  readFileAsDataUrl,
} from '../utils/media';
import { FinoDB } from '../services/finoDb';
import { ColorFieldChip, HslColorPicker } from './HslColorPicker';

interface WorkshopModalProps {
  open: boolean;
  isOnline: boolean;
  myName: string;
  communityItems: WorkshopItem[];
  downloadedIds: Set<string>;
  activeThemeId: string | null;
  activeFontPackId?: string | null;
  activeIconPackId: string | null;
  cooldowns: WorkshopCooldowns;
  onClose: () => void;
  onDownloadItem: (item: WorkshopItem) => void;
  onApplyTheme: (theme: WorkshopThemeItem | null) => void;
  onApplyFontPack?: (pack: WorkshopFontPackItem | null) => void;
  onApplyIconPack: (pack: WorkshopIconPackItem | null) => void;
  onPublishItem: (item: WorkshopItem) => void;
  onUpdateItem?: (item: WorkshopItem) => void;
  onDeleteItem?: (item: WorkshopItem) => void;
  onPlayGame: (game: WorkshopGameItem) => void;
  onToast: (msg: string) => void;
}

const DEFAULT_CUSTOM_THEME: WorkshopThemeConfig = {
  bgPure: '#0b0e17',
  glassBg: 'rgba(18, 24, 42, 0.62)',
  glassBorder: 'rgba(148, 163, 184, 0.28)',
  accentSolid: '#a78bfa',
  accentContrast: '#0b0618',
  textPrimary: '#f8fafc',
  textSecondary: 'rgba(226, 232, 240, 0.72)',
  blurPx: 18,
  glassSat: 165,
  glassHighlight: 0.28,
  glassDepth: 'deep',
  animSpeed: 'normal',
  font: 'inter',
  iconStyle: 'outline',
  animStyle: 'spring',
  radiusScale: 1,
  isLight: false,
  wallpaper: WORKSHOP_WALLPAPER_PRESETS[7].value,
  wallpaperBlur: 0,
  wallpaperDim: 0.08,
};

const ICON_SLOT_META: { key: keyof WorkshopIconSlots; label: string; fallback: string }[] = [
  { key: 'music', label: 'Música', fallback: '🎵' },
  { key: 'mail', label: 'Correo', fallback: '✉️' },
  { key: 'mods', label: 'Mods', fallback: '🧩' },
  { key: 'settings', label: 'Ajustes', fallback: '⚙️' },
  { key: 'tutorial', label: 'Guía', fallback: '❓' },
];

const ThemeMiniThumbnail: React.FC<{
  config: WorkshopThemeConfig;
  title: string;
  videoUrl?: string;
  isActive?: boolean;
}> = ({ config, title, videoUrl, isActive }) => {
  const fontStack = WORKSHOP_FONT_STACKS[config.font] || WORKSHOP_FONT_STACKS.inter;
  const isGrid =
    Boolean(config.wallpaper) &&
    config.wallpaper!.includes('linear-gradient(') &&
    config.wallpaper!.includes('1px');

  return (
    <div
      className={`ws-mini-phone${isActive ? ' active' : ''}`}
      style={{
        backgroundColor: config.bgPure,
        backgroundImage: config.wallpaper ? resolveWallpaperCssValue(config.wallpaper) : 'none',
        backgroundSize: isGrid ? '14px 14px, 14px 14px, cover, cover' : 'cover',
        backgroundPosition: 'center',
        borderColor: config.glassBorder,
        fontFamily: fontStack,
      }}
    >
      {videoUrl && (
        <video
          src={videoUrl}
          autoPlay
          loop
          muted
          playsInline
          className="ws-theme-preview-video"
        />
      )}
      {(config.wallpaper || videoUrl) && (
        <div
          aria-hidden="true"
          className="ws-mini-phone-scrim"
          style={{
            background: config.isLight
              ? `rgba(255,252,245,${Math.min(0.45, config.wallpaperDim ?? 0.04)})`
              : `rgba(4,6,10,${Math.min(0.55, config.wallpaperDim ?? 0.08)})`,
          }}
        />
      )}
      <div className="ws-mini-phone-inner">
        <div
          className="ws-mini-topbar"
          style={{
            background: config.glassBg,
            borderColor: config.glassBorder,
          }}
        >
          <span
            className="ws-mini-avatar"
            style={{ background: config.accentSolid }}
          />
          <span className="ws-mini-title" style={{ color: config.textPrimary }}>
            {title || 'FinoMessage'}
          </span>
          <span
            className="ws-mini-aa"
            style={{ color: config.textSecondary, borderColor: config.glassBorder }}
          >
            Aa
          </span>
        </div>

        <div className="ws-mini-bubbles">
          <div
            className="ws-mini-bubble theirs"
            style={{
              background: config.glassBg,
              borderColor: config.glassBorder,
              color: config.textPrimary,
            }}
          >
            Hola, mira este tema
          </div>
          <div
            className="ws-mini-bubble mine"
            style={{
              background: config.accentSolid,
              color: config.accentContrast,
            }}
          >
            Se ve brutal ✨
          </div>
        </div>

        <div
          className="ws-mini-composer"
          style={{
            background: config.glassBg,
            borderColor: config.glassBorder,
          }}
        >
          <span className="ws-mini-input-line" style={{ background: config.textSecondary }} />
          <span className="ws-mini-send-dot" style={{ background: config.accentSolid }} />
        </div>
      </div>
    </div>
  );
};

export const WorkshopModal: React.FC<WorkshopModalProps> = ({
  open,
  isOnline,
  myName,
  communityItems,
  downloadedIds,
  activeThemeId,
  activeFontPackId = null,
  activeIconPackId,
  cooldowns,
  onClose,
  onDownloadItem,
  onApplyTheme,
  onApplyFontPack,
  onApplyIconPack,
  onPublishItem,
  onUpdateItem,
  onDeleteItem,
  onPlayGame,
  onToast,
}) => {
  const [tab, setTab] = useState<WorkshopCategory>('themes');
  const [showCreate, setShowCreate] = useState(false);
  const [editingItem, setEditingItem] = useState<WorkshopItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'installed' | 'mine'>('all');
  const [nowTick, setNowTick] = useState(Date.now());

  // Theme creator state
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tCfg, setTCfg] = useState<WorkshopThemeConfig>(DEFAULT_CUSTOM_THEME);
  const themeWpInputRef = useRef<HTMLInputElement | null>(null);
  const themeWpVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [tVideoPreviewUrl, setTVideoPreviewUrl] = useState('');
  const tVideoFileRef = useRef<File | null>(null);
  const [activeThemeColorKey, setActiveThemeColorKey] = useState<
    'bgPure' | 'accentSolid' | 'textPrimary' | 'accentContrast' | null
  >(null);

  // Font pack creator state
  const [fTitle, setFTitle] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fBase, setFBase] = useState<WorkshopFontId>('inter');
  const [fBrand, setFBrand] = useState<WorkshopFontId>('playfair');
  const [fSample, setFSample] = useState('Elegancia en cada mensaje.');
  const [fAccent, setFAccent] = useState('#a78bfa');
  const [fScale, setFScale] = useState(1);
  const [fSpacing, setFSpacing] = useState(0);
  const [fWeight, setFWeight] = useState<'normal' | 'medium' | 'bold'>('normal');
  const [fCustomName, setFCustomName] = useState('');
  const [fCustomData, setFCustomData] = useState('');
  const [showFontColorPicker, setShowFontColorPicker] = useState(false);
  const fontFileInputRef = useRef<HTMLInputElement | null>(null);

  // Sticker pack creator state
  const [pTitle, setPTitle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pStickers, setPStickers] = useState<WorkshopStickerEntry[]>([]);
  const [recStickerIdx, setRecStickerIdx] = useState<number | null>(null);
  const packImgInputRef = useRef<HTMLInputElement | null>(null);
  const packAudioInputRef = useRef<HTMLInputElement | null>(null);
  const audioTargetIdxRef = useRef<number | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef(0);

  // Game creator state
  const [gTitle, setGTitle] = useState('');
  const [gDesc, setGDesc] = useState('');
  const [gTemplate, setGTemplate] = useState<WorkshopGameTemplate>('trivia');
  const [gTriviaQ, setGTriviaQ] = useState('');
  const [gOpts, setGOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [gCorrect, setGCorrect] = useState(0);
  const [gTriviaList, setGTriviaList] = useState<WorkshopTriviaQuestion[]>([]);
  const [gPromptText, setGPromptText] = useState('');
  const [gPromptList, setGPromptList] = useState<string[]>([]);
  const [gWord, setGWord] = useState('');
  const [gHint, setGHint] = useState('');
  const [gWordList, setGWordList] = useState<WorkshopWordEntry[]>([]);

  // Icon pack creator state
  const [iTitle, setITitle] = useState('');
  const [iDesc, setIDesc] = useState('');
  const [iShape, setIShape] = useState<WorkshopIconShape>('squircle');
  const [iStroke, setIStroke] = useState(1.85);
  const [iTint, setITint] = useState('#38bdf8');
  const [iUseTint, setIUseTint] = useState(true);
  const [iGlow, setIGlow] = useState(true);
  const [iSlots, setISlots] = useState<WorkshopIconSlots>({});
  const iconImgInputRef = useRef<HTMLInputElement | null>(null);
  const iconTargetSlotRef = useRef<keyof WorkshopIconSlots | null>(null);
  const [showIconColorPicker, setShowIconColorPicker] = useState(false);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  // Ensure any custom font packs in catalog register their @font-face for preview cards
  useEffect(() => {
    if (!open) return;
    communityItems.forEach((it) => {
      if (it.kind === 'font_pack' && it.customFontName && it.customFontData) {
        registerCustomFontFace(it.customFontName, it.customFontData);
      }
    });
  }, [open, communityItems]);

  const themeCooldownLeft = Math.max(0, cooldowns.lastThemeAt + THEME_COOLDOWN_MS - nowTick);
  const fontCooldownLeft = Math.max(0, (cooldowns.lastFontPackAt || 0) + FONT_PACK_COOLDOWN_MS - nowTick);
  const iconCooldownLeft = Math.max(0, (cooldowns.lastIconPackAt || 0) + ICON_PACK_COOLDOWN_MS - nowTick);
  const packCooldownLeft = Math.max(0, cooldowns.lastStickerPackAt + STICKER_PACK_COOLDOWN_MS - nowTick);
  const gameCooldownLeft = Math.max(0, cooldowns.lastGameAt + GAME_COOLDOWN_MS - nowTick);

  const filterList = <T extends WorkshopItem>(list: T[]): T[] => {
    if (filterMode === 'mine') {
      return list.filter((it) => !it.builtin && it.authorId === CLIENT_ID);
    }
    if (!isOnline || filterMode === 'installed') {
      return list.filter((it) => it.builtin || downloadedIds.has(it.id) || it.authorId === CLIENT_ID);
    }
    return list;
  };

  const allThemes = useMemo(() => {
    const map = new Map<string, WorkshopThemeItem>();
    BUILTIN_WORKSHOP_THEMES.forEach((t) => map.set(t.id, t));
    communityItems.forEach((it) => {
      if (it.kind === 'theme') map.set(it.id, it);
    });
    const list = Array.from(map.values()).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return filterList(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityItems, downloadedIds, isOnline, filterMode]);

  const allFontPacks = useMemo(() => {
    const map = new Map<string, WorkshopFontPackItem>();
    BUILTIN_WORKSHOP_FONT_PACKS.forEach((f) => map.set(f.id, f));
    communityItems.forEach((it) => {
      if (it.kind === 'font_pack') map.set(it.id, it);
    });
    const list = Array.from(map.values()).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return filterList(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityItems, downloadedIds, isOnline, filterMode]);

  const allIconPacks = useMemo(() => {
    const map = new Map<string, WorkshopIconPackItem>();
    BUILTIN_WORKSHOP_ICON_PACKS.forEach((p) => map.set(p.id, p));
    communityItems.forEach((it) => {
      if (it.kind === 'icon_pack') map.set(it.id, it);
    });
    const list = Array.from(map.values()).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return filterList(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityItems, downloadedIds, isOnline, filterMode]);

  const allPacks = useMemo(() => {
    const list = communityItems
      .filter((it): it is WorkshopStickerPackItem => it.kind === 'sticker_pack')
      .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return filterList(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityItems, downloadedIds, isOnline, filterMode]);

  const allGames = useMemo(() => {
    const map = new Map<string, WorkshopGameItem>();
    BUILTIN_WORKSHOP_GAMES.forEach((g) => map.set(g.id, g));
    communityItems.forEach((it) => {
      if (it.kind === 'game') map.set(it.id, it);
    });
    const list = Array.from(map.values()).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return filterList(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityItems, downloadedIds, isOnline, filterMode]);

  if (!open) return null;

  const isEditing = Boolean(editingItem);
  const activeCooldown = isEditing
    ? 0
    : tab === 'themes'
    ? themeCooldownLeft
    : tab === 'fonts'
    ? fontCooldownLeft
    : tab === 'icons'
    ? iconCooldownLeft
    : tab === 'stickers'
    ? packCooldownLeft
    : gameCooldownLeft;

  const resetForms = () => {
    setEditingItem(null);
    setTTitle('');
    setTDesc('');
    setTCfg(DEFAULT_CUSTOM_THEME);
    setTVideoPreviewUrl('');
    tVideoFileRef.current = null;
    setActiveThemeColorKey(null);
    setFTitle('');
    setFDesc('');
    setFBase('inter');
    setFBrand('playfair');
    setFSample('Elegancia en cada mensaje.');
    setFAccent('#a78bfa');
    setFScale(1);
    setFSpacing(0);
    setFWeight('normal');
    setFCustomName('');
    setFCustomData('');
    setShowFontColorPicker(false);
    setITitle('');
    setIDesc('');
    setIShape('squircle');
    setIStroke(1.85);
    setITint('#38bdf8');
    setIUseTint(true);
    setIGlow(true);
    setISlots({});
    setShowIconColorPicker(false);
    setPTitle('');
    setPDesc('');
    setPStickers([]);
    setGTitle('');
    setGDesc('');
    setGTemplate('trivia');
    setGTriviaQ('');
    setGOpts(['', '', '', '']);
    setGCorrect(0);
    setGTriviaList([]);
    setGPromptText('');
    setGPromptList([]);
    setGWord('');
    setGHint('');
    setGWordList([]);
  };

  const startEditItem = (item: WorkshopItem) => {
    setEditingItem(item);
    setConfirmDeleteId(null);
    if (item.kind === 'theme') {
      setTab('themes');
      setTTitle(item.title);
      setTDesc(item.description);
      setTCfg({ ...DEFAULT_CUSTOM_THEME, ...item.config });
      tVideoFileRef.current = null;
      setTVideoPreviewUrl('');
    } else if (item.kind === 'font_pack') {
      setTab('fonts');
      setFTitle(item.title);
      setFDesc(item.description);
      setFBase(item.baseFont);
      setFBrand(item.brandFont || item.baseFont);
      setFSample(item.sampleText || 'Elegancia en cada mensaje.');
      setFAccent(item.accentColor || '#a78bfa');
      setFScale(item.fontScale ?? 1);
      setFSpacing(item.letterSpacing ?? 0);
      setFWeight(item.weightBias || 'normal');
      setFCustomName(item.customFontName || '');
      setFCustomData(item.customFontData || '');
    } else if (item.kind === 'icon_pack') {
      setTab('icons');
      setITitle(item.title);
      setIDesc(item.description);
      setIShape(item.shape);
      setIStroke(item.strokeWidth);
      setITint(item.tintColor || '#38bdf8');
      setIUseTint(Boolean(item.tintColor));
      setIGlow(Boolean(item.glow));
      setISlots({ ...(item.customIcons || {}) });
    } else if (item.kind === 'sticker_pack') {
      setTab('stickers');
      setPTitle(item.title);
      setPDesc(item.description);
      setPStickers([...item.stickers]);
    } else if (item.kind === 'game') {
      setTab('games');
      setGTitle(item.title);
      setGDesc(item.description);
      setGTemplate(item.template);
      setGTriviaList([...(item.triviaQuestions || [])]);
      setGPromptList([...(item.prompts || [])]);
      setGWordList([...(item.words || [])]);
    }
    setShowCreate(true);
  };

  const handleSaveTheme = async () => {
    const editing = editingItem?.kind === 'theme' ? editingItem : null;
    if (!editing && themeCooldownLeft > 0) {
      onToast(`Espera ${formatCooldownRemaining(themeCooldownLeft)} para crear otro tema`);
      return;
    }
    if (!tTitle.trim()) {
      onToast('Escribe un nombre para el tema');
      return;
    }
    const themeId = editing ? editing.id : `ws_theme_${CLIENT_ID.slice(-5)}_${Date.now().toString(36)}`;
    let finalCfg: WorkshopThemeConfig = { ...tCfg };
    const vidFile = tVideoFileRef.current;
    if (vidFile) {
      try {
        if (vidFile.size <= 1600000) {
          const dataUrl = await readFileAsDataUrl(vidFile);
          finalCfg = { ...finalCfg, wallpaperVideo: dataUrl, wallpaperVideoVertical: true };
        } else {
          const key = `ws_theme_video_${themeId}`;
          await FinoDB.saveMediaBlob(key, vidFile);
          finalCfg = { ...finalCfg, wallpaperVideo: `local:${key}`, wallpaperVideoVertical: true };
          onToast('Video grande guardado en tu dispositivo');
        }
      } catch {
        onToast('No se pudo guardar el video animado');
      }
    }
    const item: WorkshopThemeItem = {
      id: themeId,
      kind: 'theme',
      title: tTitle.trim().slice(0, 32),
      description: tDesc.trim().slice(0, 90) || 'Tema personalizado',
      authorId: editing ? editing.authorId : CLIENT_ID,
      authorName: myName || 'Creador',
      createdAt: editing ? editing.createdAt : Date.now(),
      updatedAt: editing ? Date.now() : undefined,
      config: finalCfg,
    };
    if (editing && onUpdateItem) {
      onUpdateItem(item);
    } else {
      onPublishItem(item);
    }
    onApplyTheme(item);
    resetForms();
    setShowCreate(false);
  };

  const handleFontFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 480000) {
      onToast('Usa un archivo de fuente ligero (≤ 480 KB, .woff2 o .ttf)');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const baseName = file.name.replace(/\.(woff2?|ttf|otf)$/i, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'MiFuente';
      const registered = registerCustomFontFace(baseName, dataUrl);
      if (!registered) {
        onToast('Formato de fuente no válido (usa .woff2, .ttf u .otf)');
        return;
      }
      setFCustomName(baseName);
      setFCustomData(dataUrl);
      if (!fTitle.trim()) setFTitle(baseName.slice(0, 28));
      onToast(`Fuente "${baseName}" cargada`);
    } catch {
      onToast('No se pudo cargar el archivo de fuente');
    }
  };

  const handleSaveFontPack = () => {
    const editing = editingItem?.kind === 'font_pack' ? editingItem : null;
    if (!editing && fontCooldownLeft > 0) {
      onToast(`Espera ${formatCooldownRemaining(fontCooldownLeft)} para crear otra fuente`);
      return;
    }
    if (!fTitle.trim()) {
      onToast('Escribe un nombre para tu paquete de fuente');
      return;
    }
    const item: WorkshopFontPackItem = {
      id: editing ? editing.id : `ws_font_${CLIENT_ID.slice(-5)}_${Date.now().toString(36)}`,
      kind: 'font_pack',
      title: fTitle.trim().slice(0, 32),
      description: fDesc.trim().slice(0, 90) || `Fuente ${WORKSHOP_FONT_LABELS[fBase].split(' ')[0]} personalizada`,
      authorId: editing ? editing.authorId : CLIENT_ID,
      authorName: myName || 'Creador',
      createdAt: editing ? editing.createdAt : Date.now(),
      updatedAt: editing ? Date.now() : undefined,
      baseFont: fBase,
      brandFont: fBrand,
      customFontName: fCustomName || undefined,
      customFontData: fCustomData || undefined,
      accentColor: fAccent,
      fontScale: fScale,
      letterSpacing: fSpacing,
      weightBias: fWeight,
      sampleText: fSample.trim().slice(0, 60) || 'Elegancia en cada mensaje.',
    };
    if (editing && onUpdateItem) {
      onUpdateItem(item);
    } else {
      onPublishItem(item);
    }
    onApplyFontPack?.(item);
    resetForms();
    setShowCreate(false);
  };

  const handleIconSlotImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const slot = iconTargetSlotRef.current;
    if (!file || !slot) return;
    try {
      const dataUrl = await compressImageFile(file, 96, 0.78, 35000);
      setISlots((prev) => ({ ...prev, [slot]: dataUrl }));
      onToast('Ícono personalizado cargado');
    } catch {
      onToast('No se pudo procesar la imagen del ícono');
    }
  };

  const handleSaveIconPack = () => {
    const editing = editingItem?.kind === 'icon_pack' ? editingItem : null;
    if (!editing && iconCooldownLeft > 0) {
      onToast(`Espera ${formatCooldownRemaining(iconCooldownLeft)} para crear otro pack de íconos`);
      return;
    }
    if (!iTitle.trim()) {
      onToast('Escribe un nombre para tu pack de íconos');
      return;
    }
    const cleanSlots: WorkshopIconSlots = {};
    ICON_SLOT_META.forEach(({ key }) => {
      const val = iSlots[key]?.trim();
      if (val) cleanSlots[key] = val;
    });
    const item: WorkshopIconPackItem = {
      id: editing ? editing.id : `ws_icons_${CLIENT_ID.slice(-5)}_${Date.now().toString(36)}`,
      kind: 'icon_pack',
      title: iTitle.trim().slice(0, 32),
      description: iDesc.trim().slice(0, 90) || 'Pack de íconos personalizado',
      authorId: editing ? editing.authorId : CLIENT_ID,
      authorName: myName || 'Creador',
      createdAt: editing ? editing.createdAt : Date.now(),
      updatedAt: editing ? Date.now() : undefined,
      shape: iShape,
      strokeWidth: iStroke,
      tintColor: iUseTint ? iTint : undefined,
      glow: iGlow && iUseTint,
      customIcons: Object.keys(cleanSlots).length > 0 ? cleanSlots : undefined,
    };
    if (editing && onUpdateItem) {
      onUpdateItem(item);
    } else {
      onPublishItem(item);
    }
    onApplyIconPack(item);
    resetForms();
    setShowCreate(false);
  };

  const handleThemeWallpaperFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 720, 0.68, 130000);
      tVideoFileRef.current = null;
      if (tVideoPreviewUrl) URL.revokeObjectURL(tVideoPreviewUrl);
      setTVideoPreviewUrl('');
      setTCfg((p) => ({
        ...p,
        wallpaper: dataUrl,
        wallpaperVideo: undefined,
        wallpaperBlur: p.wallpaperBlur ?? 2,
        wallpaperDim: p.wallpaperDim ?? 0.3,
      }));
      onToast('Fondo de pantalla cargado');
    } catch {
      onToast('No se pudo procesar la imagen de fondo');
    }
  };

  const handleThemeWallpaperVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      onToast('Selecciona un archivo de video válido');
      return;
    }
    if (file.size > 35000000) {
      onToast('Usa un video vertical menor a 35 MB');
      return;
    }
    if (tVideoPreviewUrl) URL.revokeObjectURL(tVideoPreviewUrl);
    const previewUrl = URL.createObjectURL(file);
    tVideoFileRef.current = file;
    setTVideoPreviewUrl(previewUrl);
    setTCfg((p) => ({
      ...p,
      wallpaperVideoVertical: true,
      wallpaperBlur: p.wallpaperBlur ?? 0,
      wallpaperDim: p.wallpaperDim ?? 0.2,
    }));
    onToast('Video animado listo para la vista previa');
  };

  const handleAddPackStickerImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 6 - pStickers.length);
    if (!files.length) return;
    for (const f of files) {
      try {
        const data = await compressImageFile(f, 220, 0.7, 90000);
        setPStickers((prev) => [
          ...prev,
          { id: `ps_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, data },
        ]);
      } catch {
        onToast('No se pudo procesar una imagen');
      }
    }
  };

  const handlePackAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const idx = audioTargetIdxRef.current;
    if (!file || idx === null) return;
    if (file.size > 260000) {
      onToast('Usa un audio corto (≤ 250 KB) para paquetes de la Workshop');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPStickers((prev) =>
        prev.map((st, i) => (i === idx ? { ...st, audio: dataUrl, audioDuration: 3 } : st))
      );
      onToast('Audio agregado al sticker');
    } catch {
      onToast('No se pudo cargar el audio');
    }
  };

  const toggleRecordPackAudio = async (idx: number) => {
    if (recStickerIdx !== null) {
      if (recRef.current && recRef.current.state !== 'inactive') {
        try {
          recRef.current.stop();
        } catch {
          // ignore
        }
      }
      setRecStickerIdx(null);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      onToast('Micrófono no disponible; sube un audio corto');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      recChunksRef.current = [];
      recStartRef.current = Date.now();
      const mime = getSupportedAudioMime();
      const rec = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 20000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 20000 });
      recRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        recStreamRef.current?.getTracks().forEach((t) => t.stop());
        recStreamRef.current = null;
        if (!recChunksRef.current.length) return;
        const dur = Math.max(1, Math.min(5, Math.round((Date.now() - recStartRef.current) / 1000)));
        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || mime || 'audio/webm' });
        if (blob.size > 260000) {
          onToast('Audio demasiado pesado (máx 4–5s)');
          return;
        }
        readFileAsDataUrl(blob)
          .then((audio) => {
            setPStickers((prev) =>
              prev.map((st, i) => (i === idx ? { ...st, audio, audioDuration: dur } : st))
            );
            onToast(`Sonido grabado (${dur}s)`);
          })
          .catch(() => onToast('Error al guardar audio'));
      };
      setRecStickerIdx(idx);
      rec.start(200);
      window.setTimeout(() => {
        if (rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {
            // ignore
          }
          setRecStickerIdx(null);
        }
      }, 4500);
    } catch {
      onToast('Permiso de micrófono requerido');
    }
  };

  const handleSavePack = () => {
    const editing = editingItem?.kind === 'sticker_pack' ? editingItem : null;
    if (!editing && packCooldownLeft > 0) {
      onToast(`Espera ${formatCooldownRemaining(packCooldownLeft)} para crear otro paquete`);
      return;
    }
    if (!pTitle.trim() || pStickers.length === 0) {
      onToast('Ponle nombre al paquete y agrega al menos 1 sticker');
      return;
    }
    const item: WorkshopStickerPackItem = {
      id: editing ? editing.id : `ws_pack_${CLIENT_ID.slice(-5)}_${Date.now().toString(36)}`,
      kind: 'sticker_pack',
      title: pTitle.trim().slice(0, 32),
      description: pDesc.trim().slice(0, 90) || `${pStickers.length} sticker(s)`,
      authorId: editing ? editing.authorId : CLIENT_ID,
      authorName: myName || 'Creador',
      createdAt: editing ? editing.createdAt : Date.now(),
      updatedAt: editing ? Date.now() : undefined,
      hasAudio: pStickers.some((s) => Boolean(s.audio)),
      stickers: pStickers,
    };
    if (editing && onUpdateItem) {
      onUpdateItem(item);
    } else {
      onPublishItem(item);
    }
    resetForms();
    setShowCreate(false);
  };

  const handleSaveGame = () => {
    const editing = editingItem?.kind === 'game' ? editingItem : null;
    if (!editing && gameCooldownLeft > 0) {
      onToast(`Espera ${formatCooldownRemaining(gameCooldownLeft)} para crear otro juego`);
      return;
    }
    if (!gTitle.trim()) {
      onToast('Escribe un nombre para tu juego');
      return;
    }
    if (gTemplate === 'trivia' && gTriviaList.length === 0) {
      onToast('Agrega al menos 1 pregunta de Trivia');
      return;
    }
    if (gTemplate === 'truth_dare' && gPromptList.length === 0) {
      onToast('Agrega al menos 1 tarjeta de Verdad o Reto');
      return;
    }
    if (gTemplate === 'word_guess' && gWordList.length === 0) {
      onToast('Agrega al menos 1 palabra con pista');
      return;
    }
    const item: WorkshopGameItem = {
      id: editing ? editing.id : `ws_game_${CLIENT_ID.slice(-5)}_${Date.now().toString(36)}`,
      kind: 'game',
      title: gTitle.trim().slice(0, 32),
      description: gDesc.trim().slice(0, 95) || 'Juego personalizado',
      authorId: editing ? editing.authorId : CLIENT_ID,
      authorName: myName || 'Creador',
      createdAt: editing ? editing.createdAt : Date.now(),
      updatedAt: editing ? Date.now() : undefined,
      template: gTemplate,
      triviaQuestions: gTemplate === 'trivia' ? gTriviaList : undefined,
      prompts: gTemplate === 'truth_dare' ? gPromptList : undefined,
      words: gTemplate === 'word_guess' ? gWordList : undefined,
    };
    if (editing && onUpdateItem) {
      onUpdateItem(item);
    } else {
      onPublishItem(item);
    }
    resetForms();
    setShowCreate(false);
  };

  const renderOwnerActions = (item: WorkshopItem) => {
    const isMine = !item.builtin && item.authorId === CLIENT_ID;
    if (!isMine) return null;
    if (confirmDeleteId === item.id) {
      return (
        <div className="ws-owner-confirm">
          <span>¿Borrar?</span>
          <button
            type="button"
            className="mini-chip danger"
            onClick={() => {
              onDeleteItem?.(item);
              setConfirmDeleteId(null);
            }}
          >
            Sí
          </button>
          <button
            type="button"
            className="mini-chip"
            onClick={() => setConfirmDeleteId(null)}
          >
            No
          </button>
        </div>
      );
    }
    return (
      <div className="ws-owner-btns">
        <button
          type="button"
          className="ws-icon-action-btn"
          title="Editar"
          aria-label={`Editar ${item.title}`}
          onClick={() => startEditItem(item)}
        >
          Editar
        </button>
        <button
          type="button"
          className="ws-icon-action-btn danger"
          title="Borrar"
          aria-label={`Borrar ${item.title}`}
          onClick={() => setConfirmDeleteId(item.id)}
        >
          Borrar
        </button>
      </div>
    );
  };

  const fontPreviewFamily =
    fCustomName && fCustomData
      ? `"${fCustomName}", ${WORKSHOP_FONT_STACKS[fBase]}`
      : WORKSHOP_FONT_STACKS[fBase];

  return (
    <div
      className="overlay-backdrop open"
      role="dialog"
      aria-modal="true"
      aria-label="Workshop de Mods"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card workshop-sheet ws-redesigned">
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title" style={{ fontFamily: 'var(--font-brand)' }}>
              Workshop
            </h2>
            <p className="sheet-subtitle">
              {isOnline
                ? 'Temas, fuentes, íconos, stickers y juegos · Edita o borra tus creaciones'
                : 'Modo local · Puedes crear, editar y aplicar tus packs sin conexión'}
            </p>
          </div>
          <button
            className="icon-circle-btn glass-interactive"
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="ws-tabs-row ws-tabs-5">
          {([
            ['themes', 'Temas'],
            ['fonts', 'Fuentes'],
            ['icons', 'Íconos'],
            ['stickers', 'Stickers'],
            ['games', 'Juegos'],
          ] as [WorkshopCategory, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`ws-tab-btn${tab === id ? ' active' : ''}`}
              onClick={() => {
                setTab(id);
                setShowCreate(false);
                setEditingItem(null);
                setConfirmDeleteId(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ws-toolbar">
          <div className="ws-filter-group">
            {([
              ['all', 'Todos'],
              ['installed', 'Instalados'],
              ['mine', 'Míos'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`mini-chip${filterMode === key ? ' active' : ''}`}
                onClick={() => setFilterMode(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="ws-toolbar-right">
            {tab === 'themes' && activeThemeId && (
              <button type="button" className="mini-chip" onClick={() => onApplyTheme(null)}>
                Restaurar
              </button>
            )}
            {tab === 'fonts' && activeFontPackId && (
              <button type="button" className="mini-chip" onClick={() => onApplyFontPack?.(null)}>
                Restaurar
              </button>
            )}
            {tab === 'icons' && activeIconPackId && (
              <button type="button" className="mini-chip" onClick={() => onApplyIconPack(null)}>
                Restaurar
              </button>
            )}
            <button
              type="button"
              className={`mini-chip${showCreate ? ' danger' : ' active'}`}
              onClick={() => {
                if (showCreate) {
                  resetForms();
                  setShowCreate(false);
                } else {
                  resetForms();
                  setShowCreate(true);
                }
              }}
            >
              {showCreate
                ? 'Cancelar'
                : activeCooldown > 0
                ? formatCooldownRemaining(activeCooldown)
                : `+ Crear ${
                    tab === 'themes'
                      ? 'Tema'
                      : tab === 'fonts'
                      ? 'Fuente'
                      : tab === 'icons'
                      ? 'Íconos'
                      : tab === 'stickers'
                      ? 'Pack'
                      : 'Juego'
                  }`}
            </button>
          </div>
        </div>

        <div className="ws-scroll-body">
          {/* ============ CREATE / EDIT: THEMES ============ */}
          {showCreate && tab === 'themes' && (
            <div className="ws-create-card wa-pane-enter">
              <div className="ws-create-head">
                <strong>{isEditing ? `Editando: ${editingItem?.title}` : 'Nuevo tema'}</strong>
                <span>{isEditing ? 'Sin tiempo de espera al editar' : 'Con miniatura en vivo'}</span>
              </div>

              <ThemeMiniThumbnail
                config={tCfg}
                title={tTitle || 'FinoMessage'}
                videoUrl={tVideoPreviewUrl}
              />

              <input
                className="glass-input"
                placeholder="Nombre del tema (ej. Obsidiana Violeta)"
                maxLength={32}
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
              />
              <input
                className="glass-input"
                placeholder="Descripción corta"
                maxLength={90}
                value={tDesc}
                onChange={(e) => setTDesc(e.target.value)}
              />

              <div className="ws-color-grid">
                <ColorFieldChip
                  label="Fondo"
                  value={tCfg.bgPure}
                  active={activeThemeColorKey === 'bgPure'}
                  onToggle={() =>
                    setActiveThemeColorKey((k) => (k === 'bgPure' ? null : 'bgPure'))
                  }
                />
                <ColorFieldChip
                  label="Acento"
                  value={tCfg.accentSolid}
                  active={activeThemeColorKey === 'accentSolid'}
                  onToggle={() =>
                    setActiveThemeColorKey((k) => (k === 'accentSolid' ? null : 'accentSolid'))
                  }
                />
                <ColorFieldChip
                  label="Texto"
                  value={tCfg.textPrimary}
                  active={activeThemeColorKey === 'textPrimary'}
                  onToggle={() =>
                    setActiveThemeColorKey((k) => (k === 'textPrimary' ? null : 'textPrimary'))
                  }
                />
                <ColorFieldChip
                  label="Botón txt"
                  value={tCfg.accentContrast}
                  active={activeThemeColorKey === 'accentContrast'}
                  onToggle={() =>
                    setActiveThemeColorKey((k) =>
                      k === 'accentContrast' ? null : 'accentContrast'
                    )
                  }
                />
              </div>
              {activeThemeColorKey && (
                <HslColorPicker
                  value={tCfg[activeThemeColorKey]}
                  onChange={(hex) =>
                    setTCfg((p) => ({ ...p, [activeThemeColorKey]: hex }))
                  }
                />
              )}

              <div className="ws-select-row">
                <label>
                  Fuente
                  <select
                    className="glass-input"
                    value={tCfg.font}
                    onChange={(e) => setTCfg((p) => ({ ...p, font: e.target.value as WorkshopFontId }))}
                  >
                    {Object.entries(WORKSHOP_FONT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Íconos
                  <select
                    className="glass-input"
                    value={tCfg.iconStyle}
                    onChange={(e) => setTCfg((p) => ({ ...p, iconStyle: e.target.value as WorkshopIconStyle }))}
                  >
                    <option value="outline">Trazo fino</option>
                    <option value="rounded">Redondeado</option>
                    <option value="bold">Grueso</option>
                    <option value="minimal">Minimal</option>
                  </select>
                </label>
                <label>
                  Modo
                  <select
                    className="glass-input"
                    value={tCfg.isLight ? 'light' : 'dark'}
                    onChange={(e) => setTCfg((p) => ({ ...p, isLight: e.target.value === 'light' }))}
                  >
                    <option value="dark">Oscuro</option>
                    <option value="light">Claro</option>
                  </select>
                </label>
              </div>

              <div className="ws-select-row">
                <label>
                  Animación
                  <select
                    className="glass-input"
                    value={tCfg.animStyle}
                    onChange={(e) => setTCfg((p) => ({ ...p, animStyle: e.target.value as WorkshopAnimStyle }))}
                  >
                    <option value="spring">Elástica suave</option>
                    <option value="snappy">Rápida</option>
                    <option value="float">Flotante</option>
                    <option value="minimal">Mínima</option>
                  </select>
                </label>
                <label>
                  Blur ({tCfg.blurPx}px)
                  <input
                    type="range"
                    min={4}
                    max={28}
                    value={tCfg.blurPx}
                    onChange={(e) => setTCfg((p) => ({ ...p, blurPx: Number(e.target.value) }))}
                  />
                </label>
                <label>
                  Relieve
                  <select
                    className="glass-input"
                    value={tCfg.glassDepth || 'deep'}
                    onChange={(e) =>
                      setTCfg((p) => ({ ...p, glassDepth: e.target.value as WorkshopGlassDepth }))
                    }
                  >
                    <option value="deep">Profundo</option>
                    <option value="soft">Suave</option>
                    <option value="flat">Plano</option>
                  </select>
                </label>
              </div>

              <div className="ws-select-row">
                <label>
                  Saturación ({tCfg.glassSat ?? 165}%)
                  <input
                    type="range"
                    min={100}
                    max={220}
                    value={tCfg.glassSat ?? 165}
                    onChange={(e) => setTCfg((p) => ({ ...p, glassSat: Number(e.target.value) }))}
                  />
                </label>
                <label>
                  Reflejo ({Math.round((tCfg.glassHighlight ?? 0.28) * 100)}%)
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={Math.round((tCfg.glassHighlight ?? 0.28) * 100)}
                    onChange={(e) =>
                      setTCfg((p) => ({ ...p, glassHighlight: Number(e.target.value) / 100 }))
                    }
                  />
                </label>
                <label>
                  Velocidad
                  <select
                    className="glass-input"
                    value={tCfg.animSpeed || 'normal'}
                    onChange={(e) =>
                      setTCfg((p) => ({ ...p, animSpeed: e.target.value as WorkshopAnimSpeed }))
                    }
                  >
                    <option value="relaxed">Suave</option>
                    <option value="normal">Normal</option>
                    <option value="snappy">Rápida</option>
                    <option value="instant">Instantánea</option>
                  </select>
                </label>
              </div>

              <div className="ws-wp-section">
                <div className="ws-wp-head">
                  <span>Fondo de pantalla</span>
                  <div className="chip-row">
                    <input
                      ref={themeWpInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleThemeWallpaperFile}
                    />
                    <input
                      ref={themeWpVideoInputRef}
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={handleThemeWallpaperVideo}
                    />
                    <button
                      type="button"
                      className="mini-chip active"
                      onClick={() => {
                        if (themeWpInputRef.current) {
                          themeWpInputRef.current.value = '';
                          themeWpInputRef.current.click();
                        }
                      }}
                    >
                      Imagen
                    </button>
                    <button
                      type="button"
                      className="mini-chip active"
                      onClick={() => {
                        if (themeWpVideoInputRef.current) {
                          themeWpVideoInputRef.current.value = '';
                          themeWpVideoInputRef.current.click();
                        }
                      }}
                    >
                      Video
                    </button>
                    {(tCfg.wallpaper || tVideoPreviewUrl) && (
                      <button
                        type="button"
                        className="mini-chip danger"
                        onClick={() => {
                          tVideoFileRef.current = null;
                          if (tVideoPreviewUrl) URL.revokeObjectURL(tVideoPreviewUrl);
                          setTVideoPreviewUrl('');
                          setTCfg((p) => ({ ...p, wallpaper: '', wallpaperVideo: undefined }));
                        }}
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </div>
                <div className="ws-wp-preset-grid">
                  {WORKSHOP_WALLPAPER_PRESETS.map((wp) => {
                    const selected = (tCfg.wallpaper || '') === wp.value;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        className={`ws-wp-swatch${selected ? ' active' : ''}`}
                        style={{
                          background: wp.value || tCfg.bgPure,
                          backgroundSize: wp.id === 'cyber_matrix' ? '12px 12px, 12px 12px, cover, cover' : 'cover',
                        }}
                        title={wp.label}
                        onClick={() =>
                          setTCfg((p) => ({
                            ...p,
                            wallpaper: wp.value,
                            wallpaperBlur: 0,
                            wallpaperDim: wp.isLight ? 0.04 : 0.08,
                          }))
                        }
                      >
                        <span>{wp.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                className="btn-glass-action primary glass-interactive"
                disabled={!isEditing && themeCooldownLeft > 0}
                onClick={handleSaveTheme}
              >
                {isEditing
                  ? 'Guardar cambios y aplicar'
                  : themeCooldownLeft > 0
                  ? `Espera ${formatCooldownRemaining(themeCooldownLeft)}`
                  : 'Publicar y aplicar tema'}
              </button>
            </div>
          )}

          {/* ============ CREATE / EDIT: FONT PACKS ============ */}
          {showCreate && tab === 'fonts' && (
            <div className="ws-create-card wa-pane-enter">
              <div className="ws-create-head">
                <strong>{isEditing ? `Editando: ${editingItem?.title}` : 'Nuevo paquete de fuente'}</strong>
                <span>Combina tipografías o sube .ttf / .woff2</span>
              </div>

              <div
                className="ws-font-thumb live"
                style={{
                  borderColor: `${fAccent}55`,
                  background: `radial-gradient(circle at 85% 15%, ${fAccent}28 0%, transparent 55%), var(--bg-charcoal)`,
                }}
              >
                <span
                  className="ws-font-specimen-big"
                  style={{ fontFamily: WORKSHOP_FONT_STACKS[fBrand] }}
                >
                  Aa
                </span>
                <div className="ws-font-specimen-copy">
                  <strong style={{ fontFamily: WORKSHOP_FONT_STACKS[fBrand] }}>
                    {fTitle || 'FinoMessage'}
                  </strong>
                  <span
                    style={{
                      fontFamily: fontPreviewFamily,
                      fontSize: `${0.82 * fScale}rem`,
                      letterSpacing: `${fSpacing}em`,
                      fontWeight: fWeight === 'bold' ? 600 : fWeight === 'medium' ? 500 : 400,
                    }}
                  >
                    {fSample || 'Elegancia en cada mensaje.'}
                  </span>
                </div>
              </div>

              <input
                className="glass-input"
                placeholder="Nombre del paquete de fuente"
                maxLength={32}
                value={fTitle}
                onChange={(e) => setFTitle(e.target.value)}
              />
              <input
                className="glass-input"
                placeholder="Descripción corta"
                maxLength={90}
                value={fDesc}
                onChange={(e) => setFDesc(e.target.value)}
              />
              <input
                className="glass-input"
                placeholder="Frase de vista previa"
                maxLength={60}
                value={fSample}
                onChange={(e) => setFSample(e.target.value)}
              />

              <div className="ws-select-row">
                <label>
                  Fuente texto
                  <select
                    className="glass-input"
                    value={fBase}
                    onChange={(e) => setFBase(e.target.value as WorkshopFontId)}
                  >
                    {Object.entries(WORKSHOP_FONT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Fuente título
                  <select
                    className="glass-input"
                    value={fBrand}
                    onChange={(e) => setFBrand(e.target.value as WorkshopFontId)}
                  >
                    {Object.entries(WORKSHOP_FONT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Grosor
                  <select
                    className="glass-input"
                    value={fWeight}
                    onChange={(e) => setFWeight(e.target.value as 'normal' | 'medium' | 'bold')}
                  >
                    <option value="normal">Normal</option>
                    <option value="medium">Medio</option>
                    <option value="bold">Fuerte</option>
                  </select>
                </label>
              </div>

              <div className="ws-select-row">
                <label>
                  Escala ({Math.round(fScale * 100)}%)
                  <input
                    type="range"
                    min={0.9}
                    max={1.12}
                    step={0.02}
                    value={fScale}
                    onChange={(e) => setFScale(Number(e.target.value))}
                  />
                </label>
                <label>
                  Espaciado ({fSpacing.toFixed(2)}em)
                  <input
                    type="range"
                    min={-0.02}
                    max={0.06}
                    step={0.01}
                    value={fSpacing}
                    onChange={(e) => setFSpacing(Number(e.target.value))}
                  />
                </label>
                <ColorFieldChip
                  label="Color card"
                  value={fAccent}
                  active={showFontColorPicker}
                  onToggle={() => setShowFontColorPicker((v) => !v)}
                />
              </div>

              {showFontColorPicker && (
                <HslColorPicker value={fAccent} onChange={setFAccent} />
              )}

              <div className="chip-row">
                <input
                  ref={fontFileInputRef}
                  type="file"
                  accept=".woff2,.woff,.ttf,.otf,font/*"
                  className="hidden"
                  onChange={handleFontFileUpload}
                />
                <button
                  type="button"
                  className="mini-chip active"
                  onClick={() => {
                    if (fontFileInputRef.current) {
                      fontFileInputRef.current.value = '';
                      fontFileInputRef.current.click();
                    }
                  }}
                >
                  {fCustomName ? `Archivo: ${fCustomName}` : '+ Subir .woff2 / .ttf'}
                </button>
                {fCustomData && (
                  <button
                    type="button"
                    className="mini-chip danger"
                    onClick={() => {
                      setFCustomName('');
                      setFCustomData('');
                    }}
                  >
                    Quitar archivo
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn-glass-action primary glass-interactive"
                disabled={!isEditing && fontCooldownLeft > 0}
                onClick={handleSaveFontPack}
              >
                {isEditing
                  ? 'Guardar cambios y aplicar'
                  : fontCooldownLeft > 0
                  ? `Espera ${formatCooldownRemaining(fontCooldownLeft)}`
                  : 'Publicar y aplicar fuente'}
              </button>
            </div>
          )}

          {/* ============ CREATE / EDIT: ICONS ============ */}
          {showCreate && tab === 'icons' && (
            <div className="ws-create-card wa-pane-enter">
              <div className="ws-create-head">
                <strong>{isEditing ? `Editando: ${editingItem?.title}` : 'Nuevo pack de íconos'}</strong>
                <span>Forma, color y emojis o imágenes</span>
              </div>

              <div className="ws-icon-preview-bar">
                {ICON_SLOT_META.map(({ key, label, fallback }) => {
                  const val = iSlots[key];
                  const rad = iShape === 'sharp' ? '8px' : iShape === 'squircle' ? '13px' : '999px';
                  return (
                    <div key={key} className="ws-icon-preview-col">
                      <span
                        className="ws-icon-preview-tile"
                        style={{
                          borderRadius: rad,
                          borderColor: iUseTint ? iTint : undefined,
                          color: iUseTint ? iTint : undefined,
                          boxShadow: iGlow && iUseTint ? `0 0 12px ${iTint}55` : undefined,
                        }}
                      >
                        {val?.startsWith('data:image/') ? (
                          <img src={val} alt={label} className="ws-custom-icon-img" />
                        ) : (
                          <span>{val || fallback}</span>
                        )}
                      </span>
                      <small>{label}</small>
                    </div>
                  );
                })}
              </div>

              <input
                className="glass-input"
                placeholder="Nombre del pack"
                maxLength={32}
                value={iTitle}
                onChange={(e) => setITitle(e.target.value)}
              />
              <input
                className="glass-input"
                placeholder="Descripción corta"
                maxLength={90}
                value={iDesc}
                onChange={(e) => setIDesc(e.target.value)}
              />

              <div className="ws-select-row">
                <label>
                  Forma
                  <select
                    className="glass-input"
                    value={iShape}
                    onChange={(e) => setIShape(e.target.value as WorkshopIconShape)}
                  >
                    <option value="circle">Circular</option>
                    <option value="squircle">Squircle</option>
                    <option value="sharp">Recto</option>
                  </select>
                </label>
                <label>
                  Grosor ({iStroke.toFixed(1)})
                  <input
                    type="range"
                    min={1.1}
                    max={2.8}
                    step={0.1}
                    value={iStroke}
                    onChange={(e) => setIStroke(Number(e.target.value))}
                  />
                </label>
                <ColorFieldChip
                  label="Color acento"
                  value={iTint}
                  active={showIconColorPicker}
                  onToggle={() => setShowIconColorPicker((v) => !v)}
                />
              </div>

              {showIconColorPicker && (
                <HslColorPicker
                  value={iTint}
                  onChange={(hex) => {
                    setITint(hex);
                    setIUseTint(true);
                  }}
                />
              )}

              <div className="chip-row">
                <button
                  type="button"
                  className={`mini-chip${iUseTint ? ' active' : ''}`}
                  onClick={() => setIUseTint((v) => !v)}
                >
                  {iUseTint ? 'Color propio' : 'Color del tema'}
                </button>
                <button
                  type="button"
                  className={`mini-chip${iGlow ? ' active' : ''}`}
                  disabled={!iUseTint}
                  onClick={() => setIGlow((v) => !v)}
                >
                  {iGlow ? 'Brillo ON' : 'Brillo OFF'}
                </button>
              </div>

              <input
                ref={iconImgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleIconSlotImage}
              />

              <div className="ws-icon-slot-grid">
                {ICON_SLOT_META.map(({ key, label, fallback }) => {
                  const val = iSlots[key] || '';
                  const isImg = val.startsWith('data:image/');
                  return (
                    <div key={key} className="ws-icon-slot-row">
                      <span className="ws-icon-slot-label">{label}</span>
                      <input
                        className="glass-input"
                        style={{ height: '32px', padding: '0 8px', fontSize: '0.82rem' }}
                        placeholder={isImg ? 'Imagen lista' : `Emoji (${fallback})`}
                        maxLength={4}
                        value={isImg ? '' : val}
                        onChange={(e) =>
                          setISlots((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="mini-chip"
                        onClick={() => {
                          iconTargetSlotRef.current = key;
                          if (iconImgInputRef.current) {
                            iconImgInputRef.current.value = '';
                            iconImgInputRef.current.click();
                          }
                        }}
                      >
                        Img
                      </button>
                      {val && (
                        <button
                          type="button"
                          className="mini-chip danger"
                          onClick={() =>
                            setISlots((prev) => {
                              const next = { ...prev };
                              delete next[key];
                              return next;
                            })
                          }
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="btn-glass-action primary glass-interactive"
                disabled={!isEditing && iconCooldownLeft > 0}
                onClick={handleSaveIconPack}
              >
                {isEditing
                  ? 'Guardar cambios y aplicar'
                  : iconCooldownLeft > 0
                  ? `Espera ${formatCooldownRemaining(iconCooldownLeft)}`
                  : 'Publicar y aplicar íconos'}
              </button>
            </div>
          )}

          {/* ============ CREATE / EDIT: STICKERS ============ */}
          {showCreate && tab === 'stickers' && (
            <div className="ws-create-card wa-pane-enter">
              <div className="ws-create-head">
                <strong>{isEditing ? `Editando: ${editingItem?.title}` : 'Nuevo pack de stickers'}</strong>
                <span>Hasta 6 stickers con o sin audio</span>
              </div>
              <input
                className="glass-input"
                placeholder="Nombre del paquete"
                maxLength={32}
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
              />
              <input
                className="glass-input"
                placeholder="Descripción corta"
                maxLength={90}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
              />
              <input
                ref={packImgInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleAddPackStickerImg}
              />
              <input
                ref={packAudioInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handlePackAudioFile}
              />
              <button
                type="button"
                className="btn-glass-action glass-interactive"
                disabled={pStickers.length >= 6}
                onClick={() => {
                  if (packImgInputRef.current) {
                    packImgInputRef.current.value = '';
                    packImgInputRef.current.click();
                  }
                }}
              >
                + Agregar imagen ({pStickers.length}/6)
              </button>

              {pStickers.length > 0 && (
                <div className="ws-pack-editor-list">
                  {pStickers.map((st, idx) => (
                    <div key={st.id} className="ws-pack-editor-item">
                      <img src={st.data} alt={`Sticker ${idx + 1}`} />
                      <div className="ws-pack-editor-actions">
                        <button
                          type="button"
                          className={`mini-chip${recStickerIdx === idx ? ' danger' : ''}`}
                          onClick={() => toggleRecordPackAudio(idx)}
                        >
                          {recStickerIdx === idx ? 'Parar' : 'Grabar'}
                        </button>
                        <button
                          type="button"
                          className="mini-chip"
                          onClick={() => {
                            audioTargetIdxRef.current = idx;
                            if (packAudioInputRef.current) {
                              packAudioInputRef.current.value = '';
                              packAudioInputRef.current.click();
                            }
                          }}
                        >
                          Audio
                        </button>
                        {st.audio && (
                          <button
                            type="button"
                            className="mini-chip active"
                            onClick={() => {
                              new Audio(dataUrlToBlobUrl(st.audio!)).play().catch(() => {});
                            }}
                          >
                            ▶
                          </button>
                        )}
                        <button
                          type="button"
                          className="mini-chip danger"
                          onClick={() => setPStickers((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="btn-glass-action primary glass-interactive"
                disabled={!isEditing && packCooldownLeft > 0}
                onClick={handleSavePack}
              >
                {isEditing
                  ? 'Guardar cambios'
                  : packCooldownLeft > 0
                  ? `Espera ${formatCooldownRemaining(packCooldownLeft)}`
                  : 'Publicar paquete'}
              </button>
            </div>
          )}

          {/* ============ CREATE / EDIT: GAMES ============ */}
          {showCreate && tab === 'games' && (
            <div className="ws-create-card wa-pane-enter">
              <div className="ws-create-head">
                <strong>{isEditing ? `Editando: ${editingItem?.title}` : 'Nuevo juego'}</strong>
                <span>Trivia, Verdad o Reto o Palabras</span>
              </div>
              <input
                className="glass-input"
                placeholder="Nombre del juego"
                maxLength={32}
                value={gTitle}
                onChange={(e) => setGTitle(e.target.value)}
              />
              <input
                className="glass-input"
                placeholder="Descripción corta"
                maxLength={95}
                value={gDesc}
                onChange={(e) => setGDesc(e.target.value)}
              />
              <div className="chip-row">
                {([
                  ['trivia', 'Trivia'],
                  ['truth_dare', 'Verdad o Reto'],
                  ['word_guess', 'Adivina Palabra'],
                ] as [WorkshopGameTemplate, string][]).map(([tpl, lbl]) => (
                  <button
                    key={tpl}
                    type="button"
                    className={`mini-chip${gTemplate === tpl ? ' active' : ''}`}
                    onClick={() => setGTemplate(tpl)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {gTemplate === 'trivia' && (
                <div className="ws-builder-sub">
                  <input
                    className="glass-input"
                    placeholder="Pregunta..."
                    value={gTriviaQ}
                    onChange={(e) => setGTriviaQ(e.target.value)}
                  />
                  <div className="ws-opts-grid">
                    {gOpts.map((opt, idx) => (
                      <input
                        key={idx}
                        className="glass-input"
                        placeholder={`Opción ${idx + 1}${gCorrect === idx ? ' (correcta)' : ''}`}
                        value={opt}
                        onChange={(e) => {
                          const next = [...gOpts] as [string, string, string, string];
                          next[idx] = e.target.value;
                          setGOpts(next);
                        }}
                      />
                    ))}
                  </div>
                  <div className="chip-row">
                    {[0, 1, 2, 3].map((i) => (
                      <button
                        key={i}
                        type="button"
                        className={`mini-chip${gCorrect === i ? ' active' : ''}`}
                        onClick={() => setGCorrect(i)}
                      >
                        #{i + 1}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="mini-chip active"
                      onClick={() => {
                        if (!gTriviaQ.trim() || gOpts.some((o) => !o.trim())) {
                          onToast('Completa la pregunta y las 4 opciones');
                          return;
                        }
                        setGTriviaList((p) => [
                          ...p,
                          {
                            q: gTriviaQ.trim(),
                            options: gOpts.map((o) => o.trim()) as [string, string, string, string],
                            correctIdx: gCorrect,
                          },
                        ]);
                        setGTriviaQ('');
                        setGOpts(['', '', '', '']);
                      }}
                    >
                      + Añadir ({gTriviaList.length})
                    </button>
                  </div>
                </div>
              )}

              {gTemplate === 'truth_dare' && (
                <div className="ws-builder-sub">
                  <input
                    className="glass-input"
                    placeholder="Ej. RETO: Manda un audio cantando 3 segundos"
                    value={gPromptText}
                    onChange={(e) => setGPromptText(e.target.value)}
                  />
                  <button
                    type="button"
                    className="mini-chip active"
                    onClick={() => {
                      if (!gPromptText.trim()) return;
                      setGPromptList((p) => [...p, gPromptText.trim()]);
                      setGPromptText('');
                    }}
                  >
                    + Añadir tarjeta ({gPromptList.length})
                  </button>
                </div>
              )}

              {gTemplate === 'word_guess' && (
                <div className="ws-builder-sub">
                  <input
                    className="glass-input"
                    placeholder="Palabra secreta (sin espacios)"
                    value={gWord}
                    onChange={(e) => setGWord(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                  />
                  <input
                    className="glass-input"
                    placeholder="Pista"
                    value={gHint}
                    onChange={(e) => setGHint(e.target.value)}
                  />
                  <button
                    type="button"
                    className="mini-chip active"
                    onClick={() => {
                      if (!gWord.trim() || !gHint.trim()) return;
                      setGWordList((p) => [...p, { word: gWord.trim(), hint: gHint.trim() }]);
                      setGWord('');
                      setGHint('');
                    }}
                  >
                    + Añadir palabra ({gWordList.length})
                  </button>
                </div>
              )}

              <button
                type="button"
                className="btn-glass-action primary glass-interactive"
                disabled={!isEditing && gameCooldownLeft > 0}
                onClick={handleSaveGame}
              >
                {isEditing
                  ? 'Guardar cambios'
                  : gameCooldownLeft > 0
                  ? `Espera ${formatCooldownRemaining(gameCooldownLeft)}`
                  : 'Publicar juego'}
              </button>
            </div>
          )}

          {/* ============ ITEM LISTS ============ */}
          {tab === 'themes' && (
            <div className="ws-grid wa-pane-enter">
              {allThemes.map((t) => {
                const installed = Boolean(t.builtin || downloadedIds.has(t.id) || t.authorId === CLIENT_ID);
                const isActive = activeThemeId === t.id;
                return (
                  <div key={t.id} className={`ws-item-card ws-theme-card${isActive ? ' active' : ''}`}>
                    <ThemeMiniThumbnail config={t.config} title={t.title} isActive={isActive} />
                    <div className="ws-item-body">
                      <strong style={{ fontFamily: WORKSHOP_FONT_STACKS[t.config.font] }}>
                        {t.title}
                      </strong>
                      <p>{t.description}</p>
                      <div className="ws-item-meta">
                        <span>{t.authorName}</span>
                        <span>·</span>
                        <span>
                          {WORKSHOP_FONT_LABELS[t.config.font].split(' ')[0]}
                          {t.config.wallpaper
                            ? isWallpaperImageUrl(t.config.wallpaper)
                              ? ' · Img'
                              : ' · Fondo'
                            : ''}
                          {' · '}
                          {t.config.blurPx}px
                        </span>
                      </div>
                    </div>
                    <div className="ws-item-actions ws-actions-split">
                      {installed ? (
                        <button
                          type="button"
                          className={`btn-glass-action${isActive ? '' : ' primary'} glass-interactive`}
                          onClick={() => onApplyTheme(isActive ? null : t)}
                        >
                          {isActive ? 'Quitar' : 'Aplicar'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-glass-action primary glass-interactive"
                          disabled={!isOnline}
                          onClick={() => onDownloadItem(t)}
                        >
                          Descargar
                        </button>
                      )}
                      {renderOwnerActions(t)}
                    </div>
                  </div>
                );
              })}
              {allThemes.length === 0 && (
                <div className="ws-empty-state">
                  {filterMode === 'mine'
                    ? 'Aún no has creado temas. Toca "+ Crear Tema" para empezar.'
                    : 'No hay temas para mostrar.'}
                </div>
              )}
            </div>
          )}

          {tab === 'fonts' && (
            <div className="ws-grid wa-pane-enter">
              {allFontPacks.map((f) => {
                const installed = Boolean(f.builtin || downloadedIds.has(f.id) || f.authorId === CLIENT_ID);
                const isActive = activeFontPackId === f.id;
                const bodyStack = f.customFontName && f.customFontData
                  ? `"${f.customFontName}", ${WORKSHOP_FONT_STACKS[f.baseFont]}`
                  : WORKSHOP_FONT_STACKS[f.baseFont];
                const brandStack = f.brandFont ? WORKSHOP_FONT_STACKS[f.brandFont] : bodyStack;
                const accent = f.accentColor || '#a78bfa';

                return (
                  <div key={f.id} className={`ws-item-card${isActive ? ' active' : ''}`}>
                    <div
                      className="ws-font-thumb"
                      style={{
                        background: `radial-gradient(circle at 86% 14%, ${accent}2e 0%, transparent 56%), var(--bg-charcoal)`,
                        borderBottomColor: `${accent}33`,
                      }}
                    >
                      <span className="ws-font-specimen-big" style={{ fontFamily: brandStack, color: accent }}>
                        Aa
                      </span>
                      <div className="ws-font-specimen-copy">
                        <strong style={{ fontFamily: brandStack }}>{f.title}</strong>
                        <span
                          style={{
                            fontFamily: bodyStack,
                            letterSpacing: `${f.letterSpacing ?? 0}em`,
                          }}
                        >
                          {f.sampleText || 'Elegancia en cada mensaje.'}
                        </span>
                      </div>
                    </div>
                    <div className="ws-item-body">
                      <p>{f.description}</p>
                      <div className="ws-item-meta">
                        <span>{f.authorName}</span>
                        <span>·</span>
                        <span>
                          {f.customFontName
                            ? f.customFontName
                            : WORKSHOP_FONT_LABELS[f.baseFont].split(' ')[0]}
                        </span>
                      </div>
                    </div>
                    <div className="ws-item-actions ws-actions-split">
                      {installed ? (
                        <button
                          type="button"
                          className={`btn-glass-action${isActive ? '' : ' primary'} glass-interactive`}
                          onClick={() => onApplyFontPack?.(isActive ? null : f)}
                        >
                          {isActive ? 'Quitar' : 'Aplicar'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-glass-action primary glass-interactive"
                          disabled={!isOnline}
                          onClick={() => onDownloadItem(f)}
                        >
                          Descargar
                        </button>
                      )}
                      {renderOwnerActions(f)}
                    </div>
                  </div>
                );
              })}
              {allFontPacks.length === 0 && (
                <div className="ws-empty-state">
                  {filterMode === 'mine'
                    ? 'Aún no has creado fuentes. Toca "+ Crear Fuente" para empezar.'
                    : 'No hay paquetes de fuentes para mostrar.'}
                </div>
              )}
            </div>
          )}

          {tab === 'icons' && (
            <div className="ws-grid wa-pane-enter">
              {allIconPacks.map((p) => {
                const installed = Boolean(p.builtin || downloadedIds.has(p.id) || p.authorId === CLIENT_ID);
                const isActive = activeIconPackId === p.id;
                const rad = p.shape === 'sharp' ? '8px' : p.shape === 'squircle' ? '13px' : '999px';
                return (
                  <div key={p.id} className={`ws-item-card${isActive ? ' active' : ''}`}>
                    <div className="ws-icon-preview-bar" style={{ padding: '14px 10px 8px' }}>
                      {ICON_SLOT_META.map(({ key, fallback }) => {
                        const val = p.customIcons?.[key];
                        return (
                          <span
                            key={key}
                            className="ws-icon-preview-tile sm"
                            style={{
                              borderRadius: rad,
                              borderColor: p.tintColor || undefined,
                              color: p.tintColor || undefined,
                              boxShadow: p.glow && p.tintColor ? `0 0 10px ${p.tintColor}55` : undefined,
                            }}
                          >
                            {val?.startsWith('data:image/') ? (
                              <img src={val} alt="" className="ws-custom-icon-img" />
                            ) : (
                              <span>{val || fallback}</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                    <div className="ws-item-body">
                      <strong>{p.title}</strong>
                      <p>{p.description}</p>
                      <div className="ws-item-meta">
                        <span>{p.authorName}</span>
                        <span>·</span>
                        <span>
                          {p.shape === 'circle'
                            ? 'Circular'
                            : p.shape === 'squircle'
                            ? 'Squircle'
                            : 'Recto'}
                          {' · '}
                          {p.strokeWidth.toFixed(1)}px
                        </span>
                      </div>
                    </div>
                    <div className="ws-item-actions ws-actions-split">
                      {installed ? (
                        <button
                          type="button"
                          className={`btn-glass-action${isActive ? '' : ' primary'} glass-interactive`}
                          onClick={() => onApplyIconPack(isActive ? null : p)}
                        >
                          {isActive ? 'Quitar' : 'Aplicar'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-glass-action primary glass-interactive"
                          disabled={!isOnline}
                          onClick={() => onDownloadItem(p)}
                        >
                          Descargar
                        </button>
                      )}
                      {renderOwnerActions(p)}
                    </div>
                  </div>
                );
              })}
              {allIconPacks.length === 0 && (
                <div className="ws-empty-state">
                  {filterMode === 'mine'
                    ? 'Aún no has creado packs de íconos.'
                    : 'No hay packs de íconos para mostrar.'}
                </div>
              )}
            </div>
          )}

          {tab === 'stickers' && (
            <div className="ws-grid wa-pane-enter">
              {allPacks.map((p) => {
                const installed = Boolean(downloadedIds.has(p.id) || p.authorId === CLIENT_ID);
                return (
                  <div key={p.id} className="ws-item-card">
                    <div className="ws-pack-preview-row">
                      {p.stickers.slice(0, 4).map((st) => (
                        <img key={st.id} src={st.data} alt="" loading="lazy" />
                      ))}
                    </div>
                    <div className="ws-item-body">
                      <strong>
                        {p.title}
                        {p.hasAudio ? ' · Audio' : ''}
                      </strong>
                      <p>{p.description}</p>
                      <div className="ws-item-meta">
                        <span>{p.authorName}</span>
                        <span>·</span>
                        <span>{p.stickers.length} sticker(s)</span>
                      </div>
                    </div>
                    <div className="ws-item-actions ws-actions-split">
                      <button
                        type="button"
                        className={`btn-glass-action${installed ? '' : ' primary'} glass-interactive`}
                        disabled={installed || !isOnline}
                        onClick={() => onDownloadItem(p)}
                      >
                        {installed ? 'Instalado' : 'Descargar'}
                      </button>
                      {renderOwnerActions(p)}
                    </div>
                  </div>
                );
              })}
              {allPacks.length === 0 && (
                <div className="ws-empty-state">
                  {filterMode === 'mine'
                    ? 'Aún no has creado paquetes de stickers.'
                    : 'Aún no hay paquetes de stickers. ¡Crea el primero!'}
                </div>
              )}
            </div>
          )}

          {tab === 'games' && (
            <div className="ws-grid wa-pane-enter">
              {allGames.map((g) => {
                const installed = Boolean(g.builtin || downloadedIds.has(g.id) || g.authorId === CLIENT_ID);
                return (
                  <div key={g.id} className="ws-item-card">
                    <div className="ws-item-body">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span>{g.title}</span>
                        {g.players === '1v1' && <span className="ws-1v1-badge">1v1</span>}
                      </strong>
                      <p>{g.description}</p>
                      <div className="ws-item-meta">
                        <span>{g.authorName}</span>
                        <span>·</span>
                        <span>
                          {g.template === 'duel1v1'
                            ? 'Armas 1v1'
                            : g.template === 'pong1v1'
                            ? 'Pong 1v1'
                            : g.template === 'penalties1v1'
                            ? 'Penaltis 1v1'
                            : g.template === 'trivia'
                            ? 'Trivia'
                            : g.template === 'truth_dare'
                            ? 'Verdad / Reto'
                            : 'Palabras'}
                        </span>
                      </div>
                    </div>
                    <div className="ws-item-actions ws-actions-split">
                      {installed ? (
                        <button
                          type="button"
                          className="btn-glass-action primary glass-interactive"
                          onClick={() => {
                            onClose();
                            onPlayGame(g);
                          }}
                        >
                          Jugar
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-glass-action primary glass-interactive"
                          disabled={!isOnline}
                          onClick={() => onDownloadItem(g)}
                        >
                          Descargar
                        </button>
                      )}
                      {renderOwnerActions(g)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
