import React, { useEffect, useState } from 'react';
import type { ProfileData } from '../types';
import { MiniAvatar } from './Avatar';

interface SendRequestModalProps {
  open: boolean;
  target: Partial<ProfileData> & { clientId: string } | null;
  kind: 'friend_request' | 'dm_request';
  onClose: () => void;
  onSend: (target: Partial<ProfileData> & { clientId: string }, message: string, kind: 'friend_request' | 'dm_request') => void;
}

export const SendRequestModal: React.FC<SendRequestModalProps> = ({
  open,
  target,
  kind,
  onClose,
  onSend,
}) => {
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (open) setMessage('');
  }, [open, target?.clientId]);

  if (!open || !target) return null;

  const isDm = kind === 'dm_request';

  return (
    <div
      className="overlay-backdrop open"
      role="dialog"
      aria-modal="true"
      aria-label={isDm ? 'Solicitar chat' : 'Enviar solicitud'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card" style={{ maxWidth: '390px' }}>
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{isDm ? 'Solicitud para chatear' : 'Enviar solicitud'}</h2>
            <p className="sheet-subtitle">Llegará al correo de la app con Aceptar o Rechazar</p>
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

        <div className="person-card" style={{ cursor: 'default' }}>
          <div className="person-card-left">
            <MiniAvatar profile={target} size={44} />
            <div className="person-card-info">
              <div className="person-card-name">{target.name || 'Usuario'}</div>
              <div className="person-card-sub">ID: {target.clientId}</div>
            </div>
          </div>
        </div>

        <div className="field-group">
          <div className="field-label-row">
            <label htmlFor="reqNoteInput" className="field-label">
              Mensaje opcional ({message.length}/140)
            </label>
          </div>
          <textarea
            id="reqNoteInput"
            className="glass-input"
            rows={3}
            maxLength={140}
            style={{ resize: 'none', lineHeight: 1.4 }}
            placeholder="Ej. ¡Hola! Soy yo, ¿me aceptas para chatear?"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>

        <div className="offline-btn-row">
          <button
            type="button"
            className="btn-glass-action glass-interactive"
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn-glass-action primary glass-interactive"
            onClick={() => {
              onSend(target, message.trim(), kind);
              onClose();
            }}
          >
            Enviar solicitud
          </button>
        </div>
      </div>
    </div>
  );
};
