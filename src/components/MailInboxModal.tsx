import React, { useState } from 'react';
import type { AppMailRequest, SentMailRequest } from '../types';
import { formatChatTimeShort } from '../utils/media';
import { MiniAvatar } from './Avatar';

interface MailInboxModalProps {
  open: boolean;
  incoming: AppMailRequest[];
  sent: SentMailRequest[];
  isOnline: boolean;
  onClose: () => void;
  onAccept: (req: AppMailRequest) => void;
  onReject: (req: AppMailRequest) => void;
  onCancelSent: (req: SentMailRequest) => void;
}

const KIND_LABELS: Record<AppMailRequest['kind'], string> = {
  friend_request: 'Solicitud de amistad',
  dm_request: 'Solicitud para chatear',
  group_invite: 'Invitación a grupo',
};

export const MailInboxModal: React.FC<MailInboxModalProps> = ({
  open,
  incoming,
  sent,
  isOnline,
  onClose,
  onAccept,
  onReject,
  onCancelSent,
}) => {
  const [tab, setTab] = useState<'inbox' | 'sent'>('inbox');

  if (!open) return null;

  const pendingIncoming = incoming.filter((r) => r.status === 'pending');

  return (
    <div
      className="overlay-backdrop open"
      role="dialog"
      aria-modal="true"
      aria-label="Correo de la app"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card" style={{ maxWidth: '460px' }}>
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">Correo</h2>
            <p className="sheet-subtitle">
              {isOnline ? 'Solicitudes recibidas en tiempo real' : 'Sin Wi-Fi · Mostrando solicitudes guardadas'}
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

        <div className="social-tabs-row" role="tablist">
          <button
            type="button"
            className={`social-tab-btn${tab === 'inbox' ? ' active' : ''}`}
            onClick={() => setTab('inbox')}
          >
            Recibidas {pendingIncoming.length > 0 ? `(${pendingIncoming.length})` : ''}
          </button>
          <button
            type="button"
            className={`social-tab-btn${tab === 'sent' ? ' active' : ''}`}
            onClick={() => setTab('sent')}
          >
            Enviadas {sent.length > 0 ? `(${sent.length})` : ''}
          </button>
        </div>

        <div className="mail-list-scroll">
          {tab === 'inbox' ? (
            pendingIncoming.length === 0 ? (
              <div className="ws-empty-state">
                No tienes solicitudes pendientes en tu correo.
              </div>
            ) : (
              pendingIncoming.map((req) => (
                <div key={req.id} className="mail-card">
                  <div className="mail-card-head">
                    <MiniAvatar
                      profile={{
                        clientId: req.fromId,
                        name: req.fromName,
                        avatarData: req.fromAvatar || req.profile?.avatarData || '',
                        framePreset: req.fromFrame || req.profile?.framePreset || 'none',
                      }}
                      size={44}
                    />
                    <div className="mail-card-meta">
                      <div className="mail-card-top">
                        <strong>{req.fromName || 'Usuario'}</strong>
                        <span>{formatChatTimeShort(req.ts)}</span>
                      </div>
                      <span className="mail-kind-tag">{KIND_LABELS[req.kind]}</span>
                      {req.kind === 'group_invite' && req.groupName && (
                        <span className="mail-sub-detail">Grupo: {req.groupName}</span>
                      )}
                    </div>
                  </div>

                  {req.message && (
                    <div className="mail-note-bubble">“{req.message}”</div>
                  )}

                  <div className="mail-card-actions">
                    <button
                      type="button"
                      className="btn-glass-action primary glass-interactive"
                      onClick={() => onAccept(req)}
                    >
                      Aceptar
                    </button>
                    <button
                      type="button"
                      className="btn-glass-action danger-ghost glass-interactive"
                      onClick={() => onReject(req)}
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ))
            )
          ) : sent.length === 0 ? (
            <div className="ws-empty-state">
              No has enviado solicitudes todavía.
            </div>
          ) : (
            sent.map((req) => (
              <div key={req.id} className="mail-card">
                <div className="mail-card-head">
                  <div className="mail-card-meta">
                    <div className="mail-card-top">
                      <strong>Para: {req.toName || req.toId}</strong>
                      <span>{formatChatTimeShort(req.ts)}</span>
                    </div>
                    <span className="mail-kind-tag">
                      {req.kind === 'dm_request' ? 'Solicitud de chat' : 'Solicitud de amistad'} · Pendiente
                    </span>
                  </div>
                </div>
                {req.message && (
                  <div className="mail-note-bubble">“{req.message}”</div>
                )}
                <div className="mail-card-actions">
                  <button
                    type="button"
                    className="btn-glass-action glass-interactive"
                    onClick={() => onCancelSent(req)}
                  >
                    Cancelar solicitud
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
