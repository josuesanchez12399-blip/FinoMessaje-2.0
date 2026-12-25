import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BannerMode, FramePreset, ProfileData } from '../types';
import { FinoDB } from '../services/finoDb';
import { dataUrlToBlobUrl, readAnimatedOrStaticImage, readFileAsDataUrl } from '../utils/media';
import { ProfileAvatar } from './Avatar';

interface ProfileModalProps {
  open: boolean;
  isOwn: boolean;
  profile: ProfileData;
  myBannerVideoUrl: string;
  myAvatarVideoUrl: string;
  pauseVideos: boolean;
  liteMedia: boolean;
  friendsCount: number;
  isFriend: boolean;
  onClose: () => void;
  onSaveOwnProfile: (updated: ProfileData, bannerVideoUrl?: string, avatarVideoUrl?: string) => void;
  onUpdateActivity: (patch: Partial<ProfileData>, toastMsg?: string) => void;
  onToggleFriend: (profile: ProfileData) => void;
  onOpenDirectChat: (cid: string, name: string) => void;
  onDeleteAccount?: () => void;
  onToast: (msg: string) => void;
}

const FRAME_PRESETS: [FramePreset, string][] = [
  ['none', 'Sin marco'],
  ['silver', 'Plata'],
  ['crystal', 'Cristal'],
  ['gold', 'Oro'],
  ['crown', 'Corona'],
  ['neon', 'Pulso Luz'],
  ['custom', 'Personalizado'],
];

const CUSTOM_COLORS = ['#f5f5f7', '#a1a1aa', '#eab308', '#38bdf8', '#f43f5e'];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  isOwn,
  profile,
  myBannerVideoUrl,
  myAvatarVideoUrl,
  pauseVideos,
  liteMedia,
  friendsCount,
  isFriend,
  onClose,
  onSaveOwnProfile,
  onUpdateActivity,
  onToggleFriend,
  onOpenDirectChat,
  onDeleteAccount,
  onToast,
}) => {
  const [draft, setDraft] = useState<ProfileData>(profile);
  const [draftBannerVideoUrl, setDraftBannerVideoUrl] = useState(myBannerVideoUrl);
  const [draftAvatarVideoUrl, setDraftAvatarVideoUrl] = useState(myAvatarVideoUrl);
  const [manualSong, setManualSong] = useState('');
  const [manualGame, setManualGame] = useState('');
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const frameImgFileRef = useRef<HTMLInputElement | null>(null);
  const bannerVidElRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(profile);
      setDraftBannerVideoUrl(myBannerVideoUrl);
      setDraftAvatarVideoUrl(myAvatarVideoUrl);
      setManualSong(profile.music?.title || '');
      setManualGame(profile.game?.name || '');
      setConfirmDeleteAccount(false);
    } else {
      setConfirmDeleteAccount(false);
    }
  }, [open, profile, myBannerVideoUrl, myAvatarVideoUrl]);

  const activeProfile = isOwn ? draft : profile;
  const remoteBannerIsVideo = Boolean(
    activeProfile.bannerData && activeProfile.bannerData.startsWith('data:video/')
  );
  const resolvedBannerVideoUrl = useMemo(() => {
    if (isOwn && draft.bannerIsVideo && draftBannerVideoUrl) return draftBannerVideoUrl;
    if (remoteBannerIsVideo && activeProfile.bannerData) {
      return dataUrlToBlobUrl(activeProfile.bannerData);
    }
    return '';
  }, [activeProfile.bannerData, draft.bannerIsVideo, draftBannerVideoUrl, isOwn, remoteBannerIsVideo]);

  const activeBannerIsVideo = Boolean(resolvedBannerVideoUrl);

  const remoteAvatarIsVideo = Boolean(
    activeProfile.avatarData && activeProfile.avatarData.startsWith('data:video/')
  );
  const resolvedAvatarVideoUrl = useMemo(() => {
    if (isOwn && draft.avatarIsVideo && draftAvatarVideoUrl) return draftAvatarVideoUrl;
    if (remoteAvatarIsVideo && activeProfile.avatarData) {
      return dataUrlToBlobUrl(activeProfile.avatarData);
    }
    return '';
  }, [activeProfile.avatarData, draft.avatarIsVideo, draftAvatarVideoUrl, isOwn, remoteAvatarIsVideo]);

  useEffect(() => {
    const v = bannerVidElRef.current;
    if (!v || !activeBannerIsVideo) return;
    if (pauseVideos) {
      try {
        v.pause();
      } catch {
        // ignore
      }
    } else {
      v.play().catch(() => {});
    }
  }, [pauseVideos, activeBannerIsVideo, resolvedBannerVideoUrl]);

  const handleBannerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.type && file.type.startsWith('video/')) {
        if (file.size > 35000000) {
          onToast('Usa un video menor a 35 MB');
          return;
        }
        onToast('Guardando video de banner…');
        const url = await FinoDB.saveMediaBlob('banner_video', file);
        setDraftBannerVideoUrl(url);
        let syncData = '';
        if (file.size <= 2200000) {
          try {
            syncData = await readFileAsDataUrl(file);
          } catch {
            syncData = '';
          }
        } else {
          onToast('Banner guardado local (usa ≤ 2 MB para que otros lo vean animado)');
        }
        setDraft((prev) => ({
          ...prev,
          bannerMode: 'custom',
          bannerIsVideo: true,
          bannerData: syncData,
        }));
      } else {
        const maxDim = liteMedia ? 640 : 900;
        const data = await readAnimatedOrStaticImage(file, maxDim, 0.72, 320000);
        await FinoDB.deleteMedia('banner_video');
        setDraftBannerVideoUrl('');
        setDraft((prev) => ({
          ...prev,
          bannerMode: 'custom',
          bannerIsVideo: false,
          bannerData: data,
        }));
      }
    } catch {
      onToast('No se pudo cargar el banner');
    }
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.type && file.type.startsWith('video/')) {
        if (file.size > 25000000) {
          onToast('Usa un video menor a 25 MB');
          return;
        }
        onToast('Guardando video de avatar…');
        const url = await FinoDB.saveMediaBlob('avatar_video', file);
        setDraftAvatarVideoUrl(url);
        let syncData = '';
        if (file.size <= 2000000) {
          try {
            syncData = await readFileAsDataUrl(file);
          } catch {
            syncData = '';
          }
        } else {
          onToast('Avatar guardado local (usa ≤ 2 MB para que otros lo vean animado)');
        }
        setDraft((prev) => ({
          ...prev,
          avatarIsVideo: true,
          avatarData: syncData,
        }));
      } else {
        const maxDim = liteMedia ? 240 : 380;
        const data = await readAnimatedOrStaticImage(file, maxDim, 0.75, 160000);
        await FinoDB.deleteMedia('avatar_video');
        setDraftAvatarVideoUrl('');
        setDraft((prev) => ({
          ...prev,
          avatarIsVideo: false,
          avatarData: data,
        }));
      }
    } catch {
      onToast('No se pudo cargar la foto');
    }
  };

  const handleFrameImgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({
          ...prev,
          framePreset: 'custom',
          customFrameImg: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const bMode = activeProfile.bannerMode || 'anim-aurora';

  let bannerClass = 'profile-banner-area';
  let bannerStyle: React.CSSProperties = {};
  if (activeBannerIsVideo) {
    bannerStyle = {};
  } else if (bMode === 'custom' && activeProfile.bannerData) {
    bannerStyle = { backgroundImage: `url("${activeProfile.bannerData}")` };
  } else if (bMode === 'anim-silver') {
    bannerClass += ' anim-banner-silver';
  } else if (bMode === 'static-dark') {
    bannerStyle = { background: 'linear-gradient(135deg, #27272a, #09090b)' };
  } else {
    bannerClass += ' anim-banner-aurora';
  }

  const hasMusic = Boolean(activeProfile.music?.title);
  const hasGame = Boolean(activeProfile.game?.name);
  const peerCid = String(profile.clientId || profile.id || '');

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Perfil Offline"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card">
        <div className="sheet-header">
          <h2 className="sheet-title">
            {isOwn ? 'Mi Perfil (Offline)' : `Perfil de ${profile.name || 'Usuario'}`}
          </h2>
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

        {/* Profile Preview Box */}
        <div className="profile-preview-box">
          <div className={bannerClass} style={bannerStyle}>
            {activeBannerIsVideo && (
              <video
                ref={bannerVidElRef}
                src={resolvedBannerVideoUrl}
                autoPlay
                loop
                muted
                playsInline
              />
            )}
          </div>
          <div className="profile-info-body">
            <ProfileAvatar
              profile={activeProfile}
              videoUrl={resolvedAvatarVideoUrl}
              pauseVideos={pauseVideos}
            />
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.2rem' }}>
              {activeProfile.name || 'Usuario'}
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              {activeProfile.bio || 'Disponible en FinoMessage'}
            </p>
          </div>
        </div>

        {/* Peer Actions */}
        {!isOwn && (
          <div className="chip-row">
            <button
              type="button"
              className="btn-glass-action primary"
              style={{ flex: 1 }}
              onClick={() => onToggleFriend(profile)}
            >
              {isFriend ? 'Amigo ✓ (Quitar)' : 'Agregar a Amigos'}
            </button>
            <button
              type="button"
              className="btn-glass-action"
              style={{ flex: 1 }}
              onClick={() => onOpenDirectChat(peerCid, profile.name || 'Amigo')}
            >
              Chat Privado
            </button>
            <button
              type="button"
              className="btn-glass-action"
              onClick={async () => {
                try {
                  if (navigator.clipboard) await navigator.clipboard.writeText(peerCid);
                } catch {
                  // ignore
                }
                onToast(`ID copiado: ${peerCid}`);
              }}
            >
              ID
            </button>
          </div>
        )}

        {/* Stats + Music + Game */}
        <div className="section-card">
          <div className="field-label">Estadísticas de Perfil</div>
          <div className="profile-stats-grid">
            <div className="stat-tile">
              <span className="stat-tile-val">{activeProfile.stats?.messages || 0}</span>
              <span className="stat-tile-lbl">Mensajes</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-val">{activeProfile.stats?.stickers || 0}</span>
              <span className="stat-tile-lbl">Stickers</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-val">
                {isOwn ? friendsCount : activeProfile.stats?.friends || 0}
              </span>
              <span className="stat-tile-lbl">Amigos</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-val">{activeProfile.stats?.rooms || 0}</span>
              <span className="stat-tile-lbl">Salas</span>
            </div>
          </div>

          <div className="activity-box">
            <div className="activity-header-row">
              <span className="activity-kicker">
                <span
                  className={`activity-live-dot${
                    hasMusic && activeProfile.music?.isPlaying !== false ? ' active' : ''
                  }`}
                />
                Música en vivo
              </span>
              <span
                className="mini-pill-btn"
                style={{ height: '24px', lineHeight: '22px', padding: '0 8px', pointerEvents: 'none' }}
              >
                {hasMusic ? activeProfile.music?.player || 'Música' : 'Sin música'}
              </span>
            </div>
            <div className="activity-main-title">
              {hasMusic ? activeProfile.music?.title : 'Nada reproduciéndose'}
            </div>
            <div className="activity-sub-text">
              {hasMusic
                ? `${activeProfile.music?.artist || 'Artista'} · ${activeProfile.music?.player || 'Reproductor'}`
                : isOwn
                ? 'Escribe qué canción escuchas para mostrarla en tu perfil y en la comunidad.'
                : 'Sin música detectada.'}
            </div>

            {isOwn && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div className="inline-input-row">
                  <input
                    className="glass-input-sm"
                    type="text"
                    maxLength={55}
                    placeholder="Escribe canción actual..."
                    value={manualSong}
                    onChange={(e) => setManualSong(e.target.value)}
                  />
                  <button
                    type="button"
                    className="mini-pill-btn primary"
                    onClick={() => {
                      const song = manualSong.trim();
                      if (!song) {
                        onToast('Escribe el nombre de una canción');
                        return;
                      }
                      const nextMusic = {
                        title: song,
                        artist: 'Estado de música',
                        player: draft.music?.player || 'Música',
                        playerPackage: draft.music?.playerPackage || '',
                        isPlaying: true,
                        manual: true,
                      };
                      setDraft((prev) => ({ ...prev, music: nextMusic }));
                      onUpdateActivity({ music: nextMusic }, 'Canción actualizada en tu perfil');
                    }}
                  >
                    Fijar
                  </button>
                  {hasMusic && (
                    <button
                      type="button"
                      className="mini-pill-btn"
                      onClick={() => {
                        setManualSong('');
                        const cleared = {
                          title: '',
                          artist: '',
                          player: '',
                          playerPackage: '',
                          isPlaying: false,
                          manual: false,
                        };
                        setDraft((prev) => ({ ...prev, music: cleared }));
                        onUpdateActivity({ music: cleared });
                      }}
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="activity-box">
            <div className="activity-header-row">
              <span className="activity-kicker">
                <span className={`activity-live-dot${hasGame ? ' active' : ''}`} />
                Jugando ahora
              </span>
            </div>
            <div className="activity-main-title">
              {hasGame ? activeProfile.game?.name : 'Sin juego activo'}
            </div>
            <div className="activity-sub-text">
              {hasGame
                ? activeProfile.game?.manual
                  ? 'Juego fijado en perfil'
                  : 'Jugando ahora'
                : 'Ningún juego seleccionado todavía.'}
            </div>
            {isOwn && (
              <div className="inline-input-row">
                <input
                  className="glass-input-sm"
                  type="text"
                  maxLength={40}
                  placeholder="Ej. Free Fire, Minecraft, Genshin..."
                  value={manualGame}
                  onChange={(e) => setManualGame(e.target.value)}
                />
                <button
                  type="button"
                  className="mini-pill-btn primary"
                  onClick={() => {
                    const gname = manualGame.trim();
                    if (!gname) {
                      onToast('Escribe el nombre del juego');
                      return;
                    }
                    const nextGame = {
                      name: gname,
                      packageName: '',
                      autoDetected: false,
                      manual: true,
                    };
                    setDraft((prev) => ({ ...prev, game: nextGame }));
                    onUpdateActivity({ game: nextGame }, `Mostrando: ${gname}`);
                  }}
                >
                  Poner
                </button>
                <button
                  type="button"
                  className="mini-pill-btn"
                  onClick={() => {
                    setManualGame('');
                    const cleared = {
                      name: '',
                      packageName: '',
                      autoDetected: false,
                      manual: false,
                    };
                    setDraft((prev) => ({ ...prev, game: cleared }));
                    onUpdateActivity({ game: cleared });
                  }}
                >
                  Quitar
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Own Profile Editor Controls */}
        {isOwn && (
          <div className="section-card">
            <input
              ref={bannerFileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={handleBannerFile}
            />
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={handleAvatarFile}
            />
            <input
              ref={frameImgFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFrameImgFile}
            />

            <div className="field-group">
              <label className="field-label" htmlFor="profileNameInput">
                Nombre visible
              </label>
              <input
                id="profileNameInput"
                className="glass-input"
                type="text"
                maxLength={28}
                placeholder="Tu nombre"
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="profileBioInput">
                Descripción / Estado
              </label>
              <input
                id="profileBioInput"
                className="glass-input"
                type="text"
                maxLength={90}
                placeholder="Ej. Conectado sin internet…"
                value={draft.bio}
                onChange={(e) => setDraft((prev) => ({ ...prev, bio: e.target.value }))}
              />
            </div>

            <div className="field-group">
              <span className="field-label">Banner (Foto, GIF, Video o Preset)</span>
              <div className="chip-row">
                <button
                  type="button"
                  className="mini-chip"
                  onClick={() => {
                    if (bannerFileRef.current) {
                      bannerFileRef.current.value = '';
                      bannerFileRef.current.click();
                    }
                  }}
                >
                  + Foto / GIF / Video
                </button>
                {(
                  [
                    ['anim-aurora', 'Animado Aurora'],
                    ['anim-silver', 'Animado Plata'],
                    ['static-dark', 'Estático Oscuro'],
                  ] as [BannerMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`mini-chip${draft.bannerMode === mode ? ' active' : ''}`}
                    onClick={async () => {
                      await FinoDB.deleteMedia('banner_video');
                      setDraftBannerVideoUrl('');
                      setDraft((prev) => ({
                        ...prev,
                        bannerMode: mode,
                        bannerIsVideo: false,
                        bannerData: '',
                      }));
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Foto de Perfil (Foto, GIF, Video o Pulso)</span>
              <div className="chip-row">
                <button
                  type="button"
                  className="mini-chip"
                  onClick={() => {
                    if (avatarFileRef.current) {
                      avatarFileRef.current.value = '';
                      avatarFileRef.current.click();
                    }
                  }}
                >
                  + Foto / GIF / Video
                </button>
                <button
                  type="button"
                  className={`mini-chip${draft.avatarPulse ? ' active' : ''}`}
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, avatarPulse: !prev.avatarPulse }))
                  }
                >
                  Pulso Animado: {draft.avatarPulse ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  className="mini-chip"
                  onClick={async () => {
                    await FinoDB.deleteMedia('avatar_video');
                    setDraftAvatarVideoUrl('');
                    setDraft((prev) => ({
                      ...prev,
                      avatarData: '',
                      avatarIsVideo: false,
                    }));
                  }}
                >
                  Quitar
                </button>
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">
                Marco de Perfil (Predeterminado o Personalizado)
              </span>
              <div className="chip-row">
                {FRAME_PRESETS.map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    className={`mini-chip${(draft.framePreset || 'none') === preset ? ' active' : ''}`}
                    onClick={() => setDraft((prev) => ({ ...prev, framePreset: preset }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {draft.framePreset === 'custom' && (
              <div className="section-card" style={{ padding: '10px', gap: '8px' }}>
                <div className="field-group">
                  <span className="field-label">Color del Marco</span>
                  <div className="color-dot-row">
                    {CUSTOM_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        className={`color-dot${draft.customFrameColor === col ? ' active' : ''}`}
                        style={{ background: col }}
                        aria-label={col}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            customFrameColor: col,
                            customFrameImg: '',
                          }))
                        }
                      />
                    ))}
                    <input
                      type="color"
                      value={draft.customFrameColor || '#f5f5f7'}
                      style={{
                        width: '32px',
                        height: '28px',
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                      aria-label="Selector de color"
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          customFrameColor: e.target.value,
                          customFrameImg: '',
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="field-group">
                  <span className="field-label">Estilo y Grosor</span>
                  <div className="chip-row">
                    {(
                      [
                        ['solid', 'Sólido'],
                        ['double', 'Doble'],
                        ['dashed', 'Punteado'],
                      ] as const
                    ).map(([st, label]) => (
                      <button
                        key={st}
                        type="button"
                        className={`mini-chip${draft.customFrameStyle === st ? ' active' : ''}`}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            customFrameStyle: st,
                            customFrameImg: '',
                          }))
                        }
                      >
                        {label}
                      </button>
                    ))}
                    {(
                      [
                        ['3px', 'Fino'],
                        ['5px', 'Medio'],
                        ['7px', 'Grueso'],
                      ] as const
                    ).map(([w, label]) => (
                      <button
                        key={w}
                        type="button"
                        className={`mini-chip${draft.customFrameWidth === w ? ' active' : ''}`}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            customFrameWidth: w,
                            customFrameImg: '',
                          }))
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field-group">
                  <span className="field-label">Imagen de Marco Propia (Opcional PNG)</span>
                  <div className="chip-row">
                    <button
                      type="button"
                      className="mini-chip"
                      onClick={() => {
                        if (frameImgFileRef.current) {
                          frameImgFileRef.current.value = '';
                          frameImgFileRef.current.click();
                        }
                      }}
                    >
                      + Subir Imagen
                    </button>
                    <button
                      type="button"
                      className="mini-chip"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, customFrameImg: '' }))
                      }
                    >
                      Quitar Imagen
                    </button>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn-primary-glass glass-interactive"
              onClick={() => {
                const cleanName = draft.name.trim();
                const lower = cleanName.toLowerCase();
                if (cleanName.length < 2 || lower === 'usuario' || lower === 'user') {
                  onToast('Escribe un nombre válido (mín. 2 letras, distinto de "Usuario")');
                  return;
                }
                onSaveOwnProfile(
                  {
                    ...draft,
                    name: cleanName.slice(0, 28),
                    bio: draft.bio.trim().slice(0, 120) || 'Disponible en FinoMessage',
                    profileCompleted: true,
                    ts: Date.now(),
                  },
                  draftBannerVideoUrl,
                  draftAvatarVideoUrl
                );
              }}
            >
              Guardar Perfil
            </button>

            {onDeleteAccount && (
              <div className="fino-danger-card">
                <div className="fino-danger-text">
                  <h4>Eliminar cuenta</h4>
                  <p>
                    {confirmDeleteAccount
                      ? '¿Eliminar tu cuenta y todos tus datos?'
                      : 'Borra tu perfil, estados, chats y archivos guardados en este dispositivo.'}
                  </p>
                </div>
                {!confirmDeleteAccount ? (
                  <button
                    type="button"
                    className="fino-danger-btn"
                    onClick={() => setConfirmDeleteAccount(true)}
                  >
                    Borrar cuenta
                  </button>
                ) : (
                  <div className="fino-danger-confirm">
                    <button
                      type="button"
                      className="fino-danger-cancel"
                      onClick={() => setConfirmDeleteAccount(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="fino-danger-btn solid"
                      onClick={() => {
                        setConfirmDeleteAccount(false);
                        onDeleteAccount();
                      }}
                    >
                      Sí, borrar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
