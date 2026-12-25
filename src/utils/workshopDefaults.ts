import type {
  WorkshopFontId,
  WorkshopFontPackItem,
  WorkshopGameItem,
  WorkshopIconPackItem,
  WorkshopThemeConfig,
  WorkshopThemeItem,
} from '../types';

export const THEME_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
export const FONT_PACK_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
export const ICON_PACK_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
export const STICKER_PACK_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours
export const GAME_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours

export const WORKSHOP_FONT_STACKS: Record<WorkshopFontId, string> = {
  inter: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  playfair: "'Playfair Display', Georgia, serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  rounded: "'Nunito', -apple-system, system-ui, sans-serif",
  editorial: "'Merriweather', Georgia, 'Times New Roman', serif",
  space: "'Space Grotesk', 'Inter', system-ui, sans-serif",
};

export const WORKSHOP_FONT_LABELS: Record<WorkshopFontId, string> = {
  inter: 'Inter (Moderna)',
  playfair: 'Playfair (Elegante)',
  mono: 'JetBrains Mono (Código)',
  rounded: 'Nunito (Redondeada)',
  editorial: 'Merriweather (Editorial)',
  space: 'Space Grotesk (Futurista)',
};

export interface WorkshopWallpaperPreset {
  id: string;
  label: string;
  value: string;
  isLight?: boolean;
}

export const WORKSHOP_WALLPAPER_PRESETS: WorkshopWallpaperPreset[] = [
  { id: 'none', label: 'Sin fondo', value: '' },
  {
    id: 'obsidian_mesh',
    label: 'Obsidiana',
    value:
      'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.14) 0%, transparent 40%), radial-gradient(circle at 82% 85%, rgba(120,120,135,0.22) 0%, transparent 48%), linear-gradient(155deg, #101014 0%, #030305 55%, #0b0b0f 100%)',
  },
  {
    id: 'aurora_boreal',
    label: 'Aurora',
    value:
      'radial-gradient(ellipse at 20% 10%, rgba(56,189,248,0.45) 0%, transparent 46%), radial-gradient(ellipse at 85% 32%, rgba(45,212,191,0.34) 0%, transparent 44%), radial-gradient(ellipse at 50% 95%, rgba(14,116,144,0.48) 0%, transparent 55%), linear-gradient(180deg, #041019 0%, #071b2a 55%, #05111a 100%)',
  },
  {
    id: 'gold_velvet',
    label: 'Oro noir',
    value:
      'radial-gradient(circle at 78% 16%, rgba(234,179,8,0.34) 0%, transparent 42%), radial-gradient(circle at 15% 88%, rgba(180,83,9,0.28) 0%, transparent 48%), linear-gradient(145deg, #1c1409 0%, #090705 58%, #161006 100%)',
  },
  {
    id: 'cyber_matrix',
    label: 'Terminal',
    value:
      'linear-gradient(rgba(74,222,128,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(74,222,128,0.08) 1px, transparent 1px), radial-gradient(circle at 50% 18%, rgba(34,197,94,0.28) 0%, transparent 52%), linear-gradient(180deg, #020804 0%, #041108 100%)',
  },
  {
    id: 'sakura_dusk',
    label: 'Rosa dusk',
    value:
      'radial-gradient(circle at 18% 18%, rgba(244,114,182,0.42) 0%, transparent 45%), radial-gradient(circle at 86% 74%, rgba(192,132,252,0.34) 0%, transparent 48%), linear-gradient(160deg, #210a1a 0%, #100610 56%, #1f0d24 100%)',
  },
  {
    id: 'ivory_paper',
    label: 'Marfil',
    isLight: true,
    value:
      'radial-gradient(circle at 15% 12%, rgba(255,255,255,0.95) 0%, transparent 48%), radial-gradient(circle at 85% 82%, rgba(214,205,188,0.55) 0%, transparent 52%), linear-gradient(155deg, #faf8f2 0%, #ebe6da 55%, #f5f2ea 100%)',
  },
  {
    id: 'violet_nebula',
    label: 'Nebulosa',
    value:
      'radial-gradient(circle at 25% 20%, rgba(167,139,250,0.46) 0%, transparent 46%), radial-gradient(circle at 80% 80%, rgba(236,72,153,0.28) 0%, transparent 48%), linear-gradient(150deg, #0f0a21 0%, #070510 55%, #160c2b 100%)',
  },
  {
    id: 'sunset_ember',
    label: 'Atardecer',
    value:
      'radial-gradient(circle at 50% 8%, rgba(251,146,60,0.48) 0%, transparent 46%), radial-gradient(circle at 15% 82%, rgba(244,63,94,0.32) 0%, transparent 48%), linear-gradient(170deg, #23100d 0%, #12080d 55%, #1e0d12 100%)',
  },
];

export function isWallpaperImageUrl(wallpaper?: string): boolean {
  if (!wallpaper) return false;
  const trimmed = wallpaper.trim();
  return /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed) || /^https?:\/\//i.test(trimmed);
}

export function resolveWallpaperCssValue(wallpaper?: string): string {
  if (!wallpaper) return 'none';
  const trimmed = wallpaper.trim();
  if (!trimmed) return 'none';
  if (isWallpaperImageUrl(trimmed)) {
    const safe = trimmed.replace(/"/g, '%22');
    return `url("${safe}")`;
  }
  return trimmed;
}

export function formatCooldownRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  if (totalSec <= 0) return '';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export function applyWorkshopThemeToDocument(theme: WorkshopThemeItem | null) {
  const root = document.documentElement;
  const body = document.body;
  const vars = [
    '--bg-pure',
    '--glass-bg',
    '--glass-bg-solid',
    '--glass-bg-elevated',
    '--glass-border',
    '--glass-border-soft',
    '--bubble-their-bg',
    '--bubble-their-border',
    '--bubble-their-text',
    '--accent-solid',
    '--accent-contrast',
    '--text-primary',
    '--text-secondary',
    '--text-muted',
    '--blur-glass',
    '--blur-heavy',
    '--ws-blur',
    '--font-sans',
    '--font-serif',
    '--ws-radius-scale',
    '--ws-wallpaper-bg',
    '--ws-wallpaper-size',
    '--ws-wallpaper-blur',
    '--ws-wallpaper-dim',
    '--ws-glass-sat',
    '--ws-glass-highlight',
    '--ws-glass-shadow',
    '--ws-anim-duration',
  ];
  if (!theme) {
    vars.forEach((v) => root.style.removeProperty(v));
    body.removeAttribute('data-ws-icons');
    body.removeAttribute('data-ws-anim');
    body.removeAttribute('data-ws-theme');
    body.removeAttribute('data-ws-wallpaper');
    body.removeAttribute('data-ws-light');
    return;
  }
  const c: WorkshopThemeConfig = theme.config;
  const blurVal = Math.max(4, Math.min(32, c.blurPx || 18));
  const satVal = Math.max(100, Math.min(220, c.glassSat ?? 165));
  const hlVal = Math.max(0, Math.min(0.6, c.glassHighlight ?? (c.isLight ? 0.52 : 0.28)));
  const depthShadow =
    c.glassDepth === 'flat'
      ? 'none'
      : c.glassDepth === 'deep'
      ? `inset 0 1px 1px rgba(255,255,255,${hlVal}), inset 0 -1px 0 rgba(255,255,255,${Math.max(0.05, hlVal * 0.25)}), 0 18px 42px rgba(0,0,0,0.46)`
      : `inset 0 1px 1px rgba(255,255,255,${hlVal}), 0 10px 26px rgba(0,0,0,0.28)`;
  const animDur =
    c.animSpeed === 'instant'
      ? '0.06s'
      : c.animSpeed === 'snappy'
      ? '0.18s'
      : c.animSpeed === 'relaxed'
      ? '0.44s'
      : '0.30s';
  const fontStack = WORKSHOP_FONT_STACKS[c.font] || WORKSHOP_FONT_STACKS.inter;
  const isLight = Boolean(c.isLight);

  root.style.setProperty('--bg-pure', c.bgPure);
  root.style.setProperty('--glass-bg', c.glassBg);
  root.style.setProperty('--glass-bg-solid', isLight ? 'rgba(250, 248, 242, 0.94)' : 'rgba(14, 16, 22, 0.92)');
  root.style.setProperty(
    '--glass-bg-elevated',
    isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(255, 255, 255, 0.11)'
  );
  root.style.setProperty('--glass-border', c.glassBorder);
  root.style.setProperty('--glass-border-soft', isLight ? 'rgba(24, 24, 27, 0.10)' : 'rgba(255, 255, 255, 0.11)');
  root.style.setProperty('--bubble-their-bg', c.glassBg);
  root.style.setProperty('--bubble-their-border', c.glassBorder);
  root.style.setProperty('--bubble-their-text', c.textPrimary);
  root.style.setProperty('--accent-solid', c.accentSolid);
  root.style.setProperty('--accent-contrast', c.accentContrast);
  root.style.setProperty('--text-primary', c.textPrimary);
  root.style.setProperty('--text-secondary', c.textSecondary);
  root.style.setProperty('--text-muted', isLight ? 'rgba(24, 24, 27, 0.56)' : 'rgba(248, 250, 252, 0.52)');
  root.style.setProperty('--ws-blur', `${blurVal}px`);
  root.style.setProperty('--ws-glass-sat', `${satVal}%`);
  root.style.setProperty('--ws-glass-highlight', `rgba(255, 255, 255, ${hlVal})`);
  root.style.setProperty('--ws-glass-shadow', depthShadow);
  root.style.setProperty('--ws-anim-duration', animDur);
  root.style.setProperty('--blur-glass', `blur(${blurVal}px) saturate(${satVal}%)`);
  root.style.setProperty('--blur-heavy', `blur(${Math.min(36, blurVal + 8)}px) saturate(${Math.min(230, satVal + 15)}%)`);
  // Override BOTH sans & serif variables so headings, titles, buttons, and messages all switch font
  root.style.setProperty('--font-sans', fontStack);
  root.style.setProperty('--font-serif', fontStack);
  root.style.setProperty('--ws-radius-scale', String(c.radiusScale || 1));

  const hasWallpaper = Boolean(c.wallpaper && c.wallpaper.trim());
  if (hasWallpaper) {
    const wpCss = resolveWallpaperCssValue(c.wallpaper);
    const isGrid = c.wallpaper!.includes('linear-gradient(') && c.wallpaper!.includes('1px');
    const isImg = isWallpaperImageUrl(c.wallpaper);
    const wpBlur = Math.max(0, Math.min(18, c.wallpaperBlur ?? (isImg ? 2 : 0)));
    const wpDim = Math.max(0, Math.min(0.78, c.wallpaperDim ?? (isImg ? 0.34 : 0.08)));
    root.style.setProperty('--ws-wallpaper-bg', wpCss);
    root.style.setProperty(
      '--ws-wallpaper-size',
      isGrid ? '28px 28px, 28px 28px, cover, cover' : isImg ? 'cover' : 'cover'
    );
    root.style.setProperty('--ws-wallpaper-blur', `${wpBlur}px`);
    root.style.setProperty(
      '--ws-wallpaper-dim',
      isLight ? `rgba(255, 252, 245, ${wpDim})` : `rgba(4, 6, 10, ${wpDim})`
    );
    body.setAttribute('data-ws-wallpaper', '1');
  } else {
    root.style.removeProperty('--ws-wallpaper-bg');
    root.style.removeProperty('--ws-wallpaper-size');
    root.style.removeProperty('--ws-wallpaper-blur');
    root.style.removeProperty('--ws-wallpaper-dim');
    body.removeAttribute('data-ws-wallpaper');
  }

  body.setAttribute('data-ws-icons', c.iconStyle || 'outline');
  body.setAttribute('data-ws-anim', c.animStyle || 'spring');
  body.setAttribute('data-ws-theme', theme.id);
  if (isLight) {
    body.setAttribute('data-ws-light', '1');
  } else {
    body.removeAttribute('data-ws-light');
  }
}

export function applyWorkshopIconPackToDocument(pack: WorkshopIconPackItem | null) {
  const root = document.documentElement;
  const body = document.body;
  const vars = [
    '--ws-icon-radius',
    '--ws-icon-stroke',
    '--ws-icon-tint',
    '--ws-icon-glow',
  ];
  if (!pack) {
    vars.forEach((v) => root.style.removeProperty(v));
    body.removeAttribute('data-ws-iconpack');
    body.removeAttribute('data-ws-icon-shape');
    return;
  }
  const radius =
    pack.shape === 'sharp' ? '8px' : pack.shape === 'squircle' ? '13px' : '999px';
  root.style.setProperty('--ws-icon-radius', radius);
  root.style.setProperty('--ws-icon-stroke', String(Math.max(1.1, Math.min(3, pack.strokeWidth || 1.8))));
  if (pack.tintColor) {
    root.style.setProperty('--ws-icon-tint', pack.tintColor);
  } else {
    root.style.removeProperty('--ws-icon-tint');
  }
  root.style.setProperty(
    '--ws-icon-glow',
    pack.glow && pack.tintColor ? `0 0 12px ${pack.tintColor}55` : 'none'
  );
  body.setAttribute('data-ws-iconpack', pack.id);
  body.setAttribute('data-ws-icon-shape', pack.shape);
}

const CUSTOM_FONT_STYLE_ID = 'fino-ws-custom-font-style';

export function registerCustomFontFace(familyName: string, dataUrl: string): boolean {
  if (!familyName || !dataUrl || !/^data:(font\/|application\/(x-font|font|octet-stream))/i.test(dataUrl)) {
    return false;
  }
  const safeFamily = familyName.replace(/[^a-zA-Z0-9 _-]/g, '').trim();
  if (!safeFamily) return false;
  const safeUrl = dataUrl.replace(/"/g, '%22');
  let styleEl = document.getElementById(CUSTOM_FONT_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = CUSTOM_FONT_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  const rule = `@font-face { font-family: "${safeFamily}"; src: url("${safeUrl}"); font-display: swap; }`;
  if (!styleEl.textContent?.includes(`"${safeFamily}"`)) {
    styleEl.textContent = `${styleEl.textContent || ''}\n${rule}`;
  }
  return true;
}

export function applyWorkshopFontPackToDocument(
  pack: WorkshopFontPackItem | null,
  activeThemeFallback?: WorkshopThemeItem | null
) {
  const root = document.documentElement;
  const body = document.body;
  if (!pack) {
    root.style.removeProperty('--ws-font-scale');
    root.style.removeProperty('--ws-letter-spacing');
    root.style.removeProperty('--ws-font-weight-body');
    body.removeAttribute('data-ws-fontpack');
    if (activeThemeFallback) {
      const tStack = WORKSHOP_FONT_STACKS[activeThemeFallback.config.font] || WORKSHOP_FONT_STACKS.inter;
      root.style.setProperty('--font-sans', tStack);
      root.style.setProperty('--font-serif', tStack);
      root.style.setProperty('--font-brand', tStack);
    } else {
      root.style.removeProperty('--font-sans');
      root.style.removeProperty('--font-serif');
      root.style.removeProperty('--font-brand');
    }
    return;
  }

  let primaryStack = WORKSHOP_FONT_STACKS[pack.baseFont] || WORKSHOP_FONT_STACKS.inter;
  if (pack.customFontName && pack.customFontData && registerCustomFontFace(pack.customFontName, pack.customFontData)) {
    const safeName = pack.customFontName.replace(/[^a-zA-Z0-9 _-]/g, '').trim();
    primaryStack = `"${safeName}", ${primaryStack}`;
  }
  const brandStack = pack.brandFont
    ? WORKSHOP_FONT_STACKS[pack.brandFont] || primaryStack
    : pack.customFontName && pack.customFontData
    ? primaryStack
    : WORKSHOP_FONT_STACKS[pack.baseFont] || primaryStack;

  const scale = Math.max(0.88, Math.min(1.16, pack.fontScale ?? 1));
  const spacing = Math.max(-0.03, Math.min(0.08, pack.letterSpacing ?? 0));
  const weight = pack.weightBias === 'bold' ? '600' : pack.weightBias === 'medium' ? '500' : '400';

  root.style.setProperty('--font-sans', primaryStack);
  root.style.setProperty('--font-serif', brandStack);
  root.style.setProperty('--font-brand', brandStack);
  root.style.setProperty('--ws-font-scale', String(scale));
  root.style.setProperty('--ws-letter-spacing', `${spacing}em`);
  root.style.setProperty('--ws-font-weight-body', weight);
  body.setAttribute('data-ws-fontpack', pack.id);
}

export const BUILTIN_WORKSHOP_FONT_PACKS: WorkshopFontPackItem[] = [
  {
    id: 'ws_font_editorial_noir',
    kind: 'font_pack',
    title: 'Editorial Noir',
    description: 'La firma original de FinoMessage: Playfair Display elegante y Plus Jakarta Sans limpia.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000031000,
    builtin: true,
    baseFont: 'inter',
    brandFont: 'playfair',
    accentColor: '#e2e8f0',
    fontScale: 1,
    letterSpacing: 0,
    weightBias: 'normal',
    sampleText: 'Elegancia en cada mensaje.',
  },
  {
    id: 'ws_font_cyber_mono',
    kind: 'font_pack',
    title: 'Terminal Mono',
    description: 'Tipografía monoespaciada de precisión con aire futurista para código y notas.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000032000,
    builtin: true,
    baseFont: 'mono',
    brandFont: 'mono',
    accentColor: '#34d399',
    fontScale: 0.96,
    letterSpacing: -0.01,
    weightBias: 'medium',
    sampleText: '01:42 · Conexión cifrada',
  },
  {
    id: 'ws_font_velvet_serif',
    kind: 'font_pack',
    title: 'Revista Velvet',
    description: 'Merriweather editorial para una lectura cálida, pausada y sofisticada.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000033000,
    builtin: true,
    baseFont: 'editorial',
    brandFont: 'playfair',
    accentColor: '#f59e0b',
    fontScale: 0.98,
    letterSpacing: 0.01,
    weightBias: 'normal',
    sampleText: 'Crónicas de medianoche.',
  },
  {
    id: 'ws_font_soft_rounded',
    kind: 'font_pack',
    title: 'Nube Redonda',
    description: 'Nunito amigable y legible con esquinas suaves para chats relajados.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000034000,
    builtin: true,
    baseFont: 'rounded',
    brandFont: 'rounded',
    accentColor: '#38bdf8',
    fontScale: 1.02,
    letterSpacing: 0.01,
    weightBias: 'medium',
    sampleText: 'Hola, ¿cómo vas hoy?',
  },
  {
    id: 'ws_font_neon_grotesk',
    kind: 'font_pack',
    title: 'Futuro Grotesk',
    description: 'Space Grotesk geométrica con carácter urbano y gran presencia visual.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000035000,
    builtin: true,
    baseFont: 'space',
    brandFont: 'space',
    accentColor: '#a78bfa',
    fontScale: 1,
    letterSpacing: -0.01,
    weightBias: 'medium',
    sampleText: 'Siguiente nivel de chat.',
  },
];

export const BUILTIN_WORKSHOP_ICON_PACKS: WorkshopIconPackItem[] = [
  {
    id: 'ws_icons_liquid',
    kind: 'icon_pack',
    title: 'Liquid Clásico',
    description: 'Íconos circulares translúcidos con trazo equilibrado y reflejo de cristal.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000021000,
    builtin: true,
    shape: 'circle',
    strokeWidth: 1.8,
    glow: false,
  },
  {
    id: 'ws_icons_neon',
    kind: 'icon_pack',
    title: 'Cristal Neón',
    description: 'Forma squircle con brillo cian suave y contornos futuristas.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000022000,
    builtin: true,
    shape: 'squircle',
    strokeWidth: 2.0,
    tintColor: '#38bdf8',
    glow: true,
    customIcons: {
      music: '🎧',
      mail: '💌',
      mods: '✨',
      settings: '🎛️',
      tutorial: '💡',
    },
  },
  {
    id: 'ws_icons_minimal',
    kind: 'icon_pack',
    title: 'Minimal Editorial',
    description: 'Trazo ultradelgado en marcos rectos sobrios estilo galería.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000023000,
    builtin: true,
    shape: 'sharp',
    strokeWidth: 1.35,
    glow: false,
  },
  {
    id: 'ws_icons_pop',
    kind: 'icon_pack',
    title: 'Bold Pop',
    description: 'Íconos expresivos con emojis vibrantes, trazo grueso y esquinas suaves.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000024000,
    builtin: true,
    shape: 'squircle',
    strokeWidth: 2.4,
    tintColor: '#f472b6',
    glow: true,
    customIcons: {
      music: '🎵',
      mail: '📬',
      mods: '🧩',
      settings: '⚙️',
      tutorial: '❓',
    },
  },
];

export const BUILTIN_WORKSHOP_THEMES: WorkshopThemeItem[] = [
  {
    id: 'ws_theme_obsidian',
    kind: 'theme',
    title: 'Obsidiana Pura',
    description: 'Negro profundo con fondo carbonado, fuente Inter y cristal ahumado.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000001000,
    builtin: true,
    config: {
      bgPure: '#030305',
      glassBg: 'rgba(18, 18, 22, 0.62)',
      glassBorder: 'rgba(255, 255, 255, 0.14)',
      accentSolid: '#f4f4f5',
      accentContrast: '#09090b',
      textPrimary: '#f8fafc',
      textSecondary: 'rgba(248, 250, 252, 0.68)',
      blurPx: 18,
      font: 'inter',
      iconStyle: 'minimal',
      animStyle: 'spring',
      radiusScale: 1,
      isLight: false,
      wallpaper: WORKSHOP_WALLPAPER_PRESETS[1].value,
      wallpaperBlur: 0,
      wallpaperDim: 0.08,
    },
  },
  {
    id: 'ws_theme_aurora',
    kind: 'theme',
    title: 'Aurora Cristal',
    description: 'Fondo aurora boreal, tipografía Nunito redondeada y blur suave.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000002000,
    builtin: true,
    config: {
      bgPure: '#07131e',
      glassBg: 'rgba(14, 38, 56, 0.54)',
      glassBorder: 'rgba(125, 211, 252, 0.28)',
      accentSolid: '#38bdf8',
      accentContrast: '#04121d',
      textPrimary: '#f0f9ff',
      textSecondary: 'rgba(186, 230, 253, 0.80)',
      blurPx: 22,
      font: 'rounded',
      iconStyle: 'rounded',
      animStyle: 'float',
      radiusScale: 1.15,
      isLight: false,
      wallpaper: WORKSHOP_WALLPAPER_PRESETS[2].value,
      wallpaperBlur: 0,
      wallpaperDim: 0.06,
    },
  },
  {
    id: 'ws_theme_gold_noir',
    kind: 'theme',
    title: 'Oro Nocturno',
    description: 'Fondo dorado velvet con fuente Playfair elegante y acentos ámbar.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000003000,
    builtin: true,
    config: {
      bgPure: '#0d0b08',
      glassBg: 'rgba(29, 23, 15, 0.62)',
      glassBorder: 'rgba(234, 179, 8, 0.30)',
      accentSolid: '#eab308',
      accentContrast: '#1a1204',
      textPrimary: '#fefce8',
      textSecondary: 'rgba(254, 240, 138, 0.74)',
      blurPx: 16,
      font: 'playfair',
      iconStyle: 'bold',
      animStyle: 'spring',
      radiusScale: 0.95,
      isLight: false,
      wallpaper: WORKSHOP_WALLPAPER_PRESETS[3].value,
      wallpaperBlur: 0,
      wallpaperDim: 0.1,
    },
  },
  {
    id: 'ws_theme_cyber_mono',
    kind: 'theme',
    title: 'Terminal Verde',
    description: 'Cuadrícula matrix esmeralda, fuente JetBrains Mono y respuesta veloz.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000004000,
    builtin: true,
    config: {
      bgPure: '#050b07',
      glassBg: 'rgba(10, 26, 16, 0.68)',
      glassBorder: 'rgba(74, 222, 128, 0.30)',
      accentSolid: '#4ade80',
      accentContrast: '#052010',
      textPrimary: '#ecfdf5',
      textSecondary: 'rgba(134, 239, 172, 0.76)',
      blurPx: 10,
      font: 'mono',
      iconStyle: 'outline',
      animStyle: 'snappy',
      radiusScale: 0.75,
      isLight: false,
      wallpaper: WORKSHOP_WALLPAPER_PRESETS[4].value,
      wallpaperBlur: 0,
      wallpaperDim: 0.08,
    },
  },
  {
    id: 'ws_theme_sakura',
    kind: 'theme',
    title: 'Rosa Velvet',
    description: 'Fondo atardecer cereza, fuente Space Grotesk y animaciones fluidas.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000005000,
    builtin: true,
    config: {
      bgPure: '#160912',
      glassBg: 'rgba(42, 16, 33, 0.56)',
      glassBorder: 'rgba(244, 114, 182, 0.30)',
      accentSolid: '#f472b6',
      accentContrast: '#2a081b',
      textPrimary: '#fdf2f8',
      textSecondary: 'rgba(251, 207, 232, 0.80)',
      blurPx: 20,
      font: 'space',
      iconStyle: 'rounded',
      animStyle: 'float',
      radiusScale: 1.18,
      isLight: false,
      wallpaper: WORKSHOP_WALLPAPER_PRESETS[5].value,
      wallpaperBlur: 0,
      wallpaperDim: 0.06,
    },
  },
  {
    id: 'ws_theme_ivory',
    kind: 'theme',
    title: 'Editorial Marfil',
    description: 'Fondo papel marfil claro con tipografía Merriweather estilo revista.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000006000,
    builtin: true,
    config: {
      bgPure: '#f2f1ec',
      glassBg: 'rgba(255, 255, 255, 0.68)',
      glassBorder: 'rgba(24, 24, 27, 0.16)',
      accentSolid: '#18181b',
      accentContrast: '#fafaf9',
      textPrimary: '#18181b',
      textSecondary: 'rgba(24, 24, 27, 0.68)',
      blurPx: 18,
      font: 'editorial',
      iconStyle: 'outline',
      animStyle: 'spring',
      radiusScale: 1,
      isLight: true,
      wallpaper: WORKSHOP_WALLPAPER_PRESETS[6].value,
      wallpaperBlur: 0,
      wallpaperDim: 0.04,
    },
  },
];

export const BUILTIN_WORKSHOP_GAMES: WorkshopGameItem[] = [
  {
    id: 'ws_game_trivia_fast',
    kind: 'game',
    title: 'Trivia Express',
    description: 'Preguntas rápidas de cultura general, ciencia y videojuegos para tus chats.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000010000,
    builtin: true,
    template: 'trivia',
    triviaQuestions: [
      {
        q: '¿Cuál es el planeta más grande del sistema solar?',
        options: ['Saturno', 'Júpiter', 'Neptuno', 'Marte'],
        correctIdx: 1,
      },
      {
        q: '¿Cuántos lados tiene un hexágono?',
        options: ['5', '6', '7', '8'],
        correctIdx: 1,
      },
      {
        q: '¿Qué videojuego popularizó las carreras con caparazones?',
        options: ['Need for Speed', 'Mario Kart', 'Gran Turismo', 'F-Zero'],
        correctIdx: 1,
      },
      {
        q: '¿Cuál es el océano más grande de la Tierra?',
        options: ['Atlántico', 'Índico', 'Pacífico', 'Ártico'],
        correctIdx: 2,
      },
      {
        q: '¿Qué gas necesitan los humanos para respirar?',
        options: ['Helio', 'Oxígeno', 'Nitrógeno', 'Neón'],
        correctIdx: 1,
      },
    ],
  },
  {
    id: 'ws_game_truth_dare',
    kind: 'game',
    title: 'Verdad o Reto Nocturno',
    description: 'Mazo de retos y preguntas divertidas para romper el hielo en grupos o DMs.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000011000,
    builtin: true,
    template: 'truth_dare',
    prompts: [
      'VERDAD: ¿Cuál fue tu último emoji usado y por qué?',
      'RETO: Manda un sticker sonoro haciendo un sonido gracioso.',
      'VERDAD: ¿Cuál es la canción que nunca te cansas de escuchar?',
      'RETO: Escribe tu próximo mensaje usando solo mayúsculas y 3 emojis.',
      'VERDAD: ¿Qué superpoder elegirías por un día?',
      'RETO: Manda una caja de regalo sorpresa a alguien del chat.',
    ],
  },
  {
    id: 'ws_game_words',
    kind: 'game',
    title: 'Adivina la Palabra',
    description: 'Descubre la palabra secreta usando la pista antes de quedarte sin intentos.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000012000,
    builtin: true,
    template: 'word_guess',
    words: [
      { word: 'TURBO', hint: 'Aceleración extra en una carrera de karts' },
      { word: 'REGALO', hint: 'Viene envuelto en una caja con moño' },
      { word: 'MUSICA', hint: 'Suena en tus audífonos o de fondo en la app' },
      { word: 'CRISTAL', hint: 'Transparente, brillante y con efecto blur' },
    ],
  },
  {
    id: 'ws_game_duel_1v1',
    kind: 'game',
    title: 'Armas 1v1 Arena',
    description: 'Duelo táctico con Pistola Láser, Escopeta Plasma y Francotirador. ¡2P local o vs Bot!',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000015000,
    builtin: true,
    players: '1v1',
    template: 'duel1v1',
  },
  {
    id: 'ws_game_pong_1v1',
    kind: 'game',
    title: 'Pong Neon 1v1',
    description: 'Clásico duelo ultrarrápido de paletas para 2 jugadores o contra la CPU.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000014000,
    builtin: true,
    players: '1v1',
    template: 'pong1v1',
  },
  {
    id: 'ws_game_penalties_1v1',
    kind: 'game',
    title: 'Penaltis 1v1',
    description: 'Turnos de tiro y portero en tanda de penaltis para retar a tu amigo.',
    authorId: 'finomessage_team',
    authorName: 'FinoMessage',
    createdAt: 1700000013000,
    builtin: true,
    players: '1v1',
    template: 'penalties1v1',
  },
];
