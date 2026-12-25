import React, { useRef, useState } from 'react';
import type { ProfileData } from '../types';
import { readAnimatedOrStaticImage } from '../utils/media';

interface CreateProfileOnboardingProps {
  open: boolean;
  initialProfile: ProfileData;
  liteMedia: boolean;
  onComplete: (updated: ProfileData) => void;
  onToast: (msg: string) => void;
}

export const CreateProfileOnboarding: React.FC<CreateProfileOnboardingProps> = ({
  open,
  initialProfile,
  liteMedia,
  onComplete,
  onToast,
}) => {
  const [name, setName] = useState(
    initialProfile.name && initialProfile.name.toLowerCase() !== 'usuario'
      ? initialProfile.name
      : ''
  );
  const [bio, setBio] = useState(
    initialProfile.bio && initialProfile.bio !== 'Disponible en FinoMessage'
      ? initialProfile.bio
      : ''
  );
  const [avatarData, setAvatarData] = useState(initialProfile.avatarData || '');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const trimmedName = name.trim();
  const isReserved =
    trimmedName.toLowerCase() === 'usuario' || trimmedName.toLowerCase() === 'user';
  const isValid = trimmedName.length >= 2 && !isReserved;

  const handleAvatarPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type && file.type.startsWith('video/')) {
      onToast('Para crear tu perfil rápido usa una imagen (puedes subir video luego en Mi Perfil)');
      return;
    }
    try {
      const data = await readAnimatedOrStaticImage(file, liteMedia ? 240 : 380, 0.75, 160000);
      setAvatarData(data);
    } catch {
      onToast('No se pudo cargar la foto');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmedName.length < 2) {
      setError('Escribe tu nombre o apodo (mínimo 2 caracteres).');
      return;
    }
    if (isReserved) {
      setError('Elige un nombre personal distinto de "Usuario".');
      return;
    }
    setError('');
    onComplete({
      ...initialProfile,
      name: trimmedName.slice(0, 28),
      bio: bio.trim().slice(0, 120) || 'Disponible en FinoMessage',
      avatarData,
      avatarIsVideo: false,
      profileCompleted: true,
      ts: Date.now(),
    });
  };

  return (
    <div
      className="overlay-backdrop open onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crear perfil en FinoMessage"
    >
      <form className="glass-sheet-card onboard-card" onSubmit={handleSubmit}>
        <div className="onboard-head">
          <div className="onboard-badge fino-app-icon-box" aria-hidden="true">
            <img
              src="/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png"
              alt=""
              className="fino-app-icon-img"
            />
          </div>
          <h2 className="onboard-title">Crea tu perfil</h2>
          <p className="onboard-sub">
            Tu usuario solo se crea y aparece en FinoMessage cuando completas tu perfil correctamente.
          </p>
        </div>

        <div className="onboard-avatar-row">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAvatarPick}
          />
          <button
            type="button"
            className="onboard-avatar-btn"
            onClick={() => {
              if (fileRef.current) {
                fileRef.current.value = '';
                fileRef.current.click();
              }
            }}
            aria-label="Elegir foto de perfil"
          >
            {avatarData ? (
              <img src={avatarData} alt="Vista previa" className="onboard-avatar-img" />
            ) : (
              <span className="onboard-avatar-placeholder">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </span>
            )}
          </button>
          <div className="onboard-avatar-meta">
            <strong>Foto de perfil (opcional)</strong>
            <span>Toca el círculo para elegir una imagen</span>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="onboardNameInput">
            Nombre o apodo *
          </label>
          <input
            id="onboardNameInput"
            className="glass-input"
            type="text"
            placeholder="Ej. Valeria, Mateo, Nova…"
            maxLength={28}
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="onboardBioInput">
            Estado o biografía corta (opcional)
          </label>
          <input
            id="onboardBioInput"
            className="glass-input"
            type="text"
            placeholder="Ej. Escuchando música y listo para chatear"
            maxLength={120}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </div>

        {error && <p className="onboard-error">{error}</p>}

        <button
          type="submit"
          className="btn-primary-glass glass-interactive onboard-submit"
          disabled={!isValid}
        >
          Crear mi perfil
        </button>
      </form>
    </div>
  );
};
