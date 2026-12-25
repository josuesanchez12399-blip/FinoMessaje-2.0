import React, { useState } from 'react';
import type {
  ChatMessage,
  FavoriteMessage,
  FriendEntry,
  GroupEntry,
  PinnedMsgInfo,
  TransportMode,
} from '../types';
import {
  computeDmRoomCode,
  getMessagePreviewLabel,
  myKnownIds,
  sanitizeRoom,
} from '../utils/media';
import { MiniAvatar } from './Avatar';

/* ---------- MESSAGE ACTIONS MODAL ---------- */
interface MsgActionsModalProps {
  open: boolean;
  msg: ChatMessage | null;
  isFavorited: boolean;
  pinnedMsg: PinnedMsgInfo | null;
  onClose: () => void;
  onReply: (msg: ChatMessage) => void;
  onForward: (msg: ChatMessage) => void;
  onToggleFavorite: (msg: ChatMessage) => void;
  onTogglePin: (msg: ChatMessage) => void;
  onDeleteForMe: (msgId: string) => void;
  onDeleteForAll: (msg: ChatMessage) => void;
}

export const MsgActionsModal: React.FC<MsgActionsModalProps> = ({
  open,
  msg,
  isFavorited,
  pinnedMsg,
  onClose,
  onReply,
  onForward,
  onToggleFavorite,
  onTogglePin,
  onDeleteForMe,
  onDeleteForAll,
}) => {
  const isMine = msg ? myKnownIds.has(String(msg.senderId || '')) : false;
  const isDel = Boolean(msg?.deletedForAll);
  const isPin = Boolean(msg && pinnedMsg && pinnedMsg.id === msg.id);

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Opciones del mensaje"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card">
        <div className="sheet-header">
          <h2 className="sheet-title">Mensaje</h2>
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

        <div className="offline-status-box" style={{ maxHeight: '78px', overflow: 'hidden' }}>
          {msg
            ? `${isMine ? 'Tú' : msg.senderName || 'Participante'}: ${getMessagePreviewLabel(msg).slice(0, 120)}`
            : ''}
        </div>

        <div className="sticker-action-list">
          {!isDel && msg && (
            <>
              <button
                type="button"
                className="sticker-action-btn primary-action glass-interactive"
                onClick={() => {
                  onClose();
                  onReply(msg);
                }}
              >
                <span className="sticker-action-left">
                  <span className="sticker-action-icon">
                    <svg viewBox="0 0 24 24">
                      <polyline points="9 17 4 12 9 7" />
                      <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                    </svg>
                  </span>
                  <span>
                    <span className="sticker-action-title">Responder</span>
                    <span className="sticker-action-sub">Citar este mensaje en tu respuesta</span>
                  </span>
                </span>
                <span className="sticker-action-arrow">›</span>
              </button>

              <button
                type="button"
                className="sticker-action-btn glass-interactive"
                onClick={() => {
                  onClose();
                  onForward(msg);
                }}
              >
                <span className="sticker-action-left">
                  <span className="sticker-action-icon">
                    <svg viewBox="0 0 24 24">
                      <polyline points="15 17 20 12 15 7" />
                      <path d="M4 18v-2a4 4 0 0 1 4-4h12" />
                    </svg>
                  </span>
                  <span>
                    <span className="sticker-action-title">Reenviar</span>
                    <span className="sticker-action-sub">Enviar a un amigo, grupo o sala</span>
                  </span>
                </span>
                <span className="sticker-action-arrow">›</span>
              </button>

              <button
                type="button"
                className="sticker-action-btn glass-interactive"
                onClick={() => {
                  onClose();
                  onToggleFavorite(msg);
                }}
              >
                <span className="sticker-action-left">
                  <span className="sticker-action-icon">
                    <svg viewBox="0 0 24 24">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  </span>
                  <span>
                    <span className="sticker-action-title">
                      {isFavorited ? 'Quitar de favoritos' : 'Favorito'}
                    </span>
                    <span className="sticker-action-sub">
                      {isFavorited ? 'Ya está en tus destacados ★' : 'Guardar en mensajes destacados'}
                    </span>
                  </span>
                </span>
                <span className="sticker-action-arrow">›</span>
              </button>

              <button
                type="button"
                className="sticker-action-btn glass-interactive"
                onClick={() => {
                  onClose();
                  onTogglePin(msg);
                }}
              >
                <span className="sticker-action-left">
                  <span className="sticker-action-icon">
                    <svg viewBox="0 0 24 24">
                      <path d="M12 17v5" />
                      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
                    </svg>
                  </span>
                  <span>
                    <span className="sticker-action-title">{isPin ? 'Desfijar' : 'Fijar'}</span>
                    <span className="sticker-action-sub">
                      {isPin ? 'Quitar del encabezado del chat' : 'Anclar arriba en este chat'}
                    </span>
                  </span>
                </span>
                <span className="sticker-action-arrow">›</span>
              </button>
            </>
          )}

          {isMine && msg && (
            <button
              type="button"
              className="sticker-action-btn glass-interactive"
              onClick={() => {
                onClose();
                onDeleteForMe(msg.id);
              }}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon">
                  <svg viewBox="0 0 24 24">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
                </span>
                <span>
                  <span className="sticker-action-title">Eliminar para mí</span>
                  <span className="sticker-action-sub">Solo se borrará de tu dispositivo</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>
          )}

          {isMine && !isDel && msg && (
            <button
              type="button"
              className="sticker-action-btn glass-interactive"
              style={{ borderColor: 'rgba(244,63,94,0.45)' }}
              onClick={() => {
                onClose();
                onDeleteForAll(msg);
              }}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon" style={{ color: '#fb7185' }}>
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                </span>
                <span>
                  <span className="sticker-action-title" style={{ color: '#fda4af' }}>
                    Eliminar para todos
                  </span>
                  <span className="sticker-action-sub">Borrar este mensaje para toda la sala</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- FORWARD MODAL ---------- */
interface ForwardModalProps {
  open: boolean;
  sourceMsg: Partial<ChatMessage> | null;
  currentRoom: string;
  friendsList: FriendEntry[];
  groupsList: GroupEntry[];
  onClose: () => void;
  onForwardToRoom: (targetRoom: string, label: string, sourceMsg: Partial<ChatMessage>) => void;
  onToast: (msg: string) => void;
}

export const ForwardModal: React.FC<ForwardModalProps> = ({
  open,
  sourceMsg,
  currentRoom,
  friendsList,
  groupsList,
  onClose,
  onForwardToRoom,
  onToast,
}) => {
  const [customRoom, setCustomRoom] = useState('');

  const targets: { room: string; title: string; sub: string; obj?: FriendEntry }[] = [];
  if (currentRoom) {
    targets.push({ room: currentRoom, title: `Esta sala (#${currentRoom})`, sub: 'Reenviar aquí ahora' });
  }
  friendsList.forEach((f) => {
    targets.push({ room: computeDmRoomCode(f.id), title: f.name || 'Amigo', sub: 'Chat directo', obj: f });
  });
  groupsList.forEach((g) => {
    targets.push({ room: g.roomCode, title: g.name || 'Grupo', sub: `Grupo · #${g.roomCode}` });
  });

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Reenviar mensaje"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card">
        <div className="sheet-header">
          <h2 className="sheet-title">Reenviar a…</h2>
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

        <div className="inline-input-row">
          <input
            className="glass-input-sm"
            type="text"
            maxLength={32}
            placeholder="Código de otra sala (ej. sala99)…"
            value={customRoom}
            onChange={(e) => setCustomRoom(e.target.value)}
          />
          <button
            type="button"
            className="mini-pill-btn primary"
            onClick={() => {
              const r = sanitizeRoom(customRoom);
              if (!r || !sourceMsg) {
                onToast('Escribe un código de sala válido');
                return;
              }
              setCustomRoom('');
              onForwardToRoom(r, `#${r}`, sourceMsg);
              onClose();
            }}
          >
            Enviar
          </button>
        </div>

        <div className="social-list">
          {!targets.length ? (
            <div className="offline-status-box">
              No tienes amigos ni grupos todavía. Escribe un código de sala arriba para reenviar.
            </div>
          ) : (
            targets.map((t) => (
              <div key={t.room} className="person-card">
                <div
                  className="person-card-left"
                  onClick={() => {
                    if (!sourceMsg) return;
                    onForwardToRoom(t.room, t.title, sourceMsg);
                    onClose();
                  }}
                >
                  {t.obj && <MiniAvatar profile={t.obj} size={38} />}
                  <div className="person-card-info">
                    <div className="person-card-name">{t.title}</div>
                    <div className="person-card-sub">{t.sub}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="mini-pill-btn primary"
                  onClick={() => {
                    if (!sourceMsg) return;
                    onForwardToRoom(t.room, t.title, sourceMsg);
                    onClose();
                  }}
                >
                  Enviar
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- FAVORITES MODAL ---------- */
interface FavoritesModalProps {
  open: boolean;
  favorites: FavoriteMessage[];
  onClose: () => void;
  onForward: (fav: FavoriteMessage) => void;
  onRemoveFavorite: (id: string) => void;
}

export const FavoritesModal: React.FC<FavoritesModalProps> = ({
  open,
  favorites,
  onClose,
  onForward,
  onRemoveFavorite,
}) => (
  <div
    className={`overlay-backdrop${open ? ' open' : ''}`}
    role="dialog"
    aria-modal="true"
    aria-label="Mensajes Favoritos"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div className="glass-sheet-card">
      <div className="sheet-header">
        <h2 className="sheet-title">Favoritos ★</h2>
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

      <div className="social-list">
        {!favorites.length ? (
          <div className="offline-status-box">
            No tienes mensajes favoritos todavía. Mantén pulsado cualquier mensaje y elige <strong>Favorito</strong>.
          </div>
        ) : (
          favorites.map((fav) => (
            <div key={fav.id} className="person-card">
              <div className="person-card-left">
                <div className="person-card-info">
                  <div className="person-card-name">
                    {fav.senderName || 'Usuario'}{' '}
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                      · #{fav.room || ''}
                    </span>
                  </div>
                  <div className="person-card-sub">{getMessagePreviewLabel(fav)}</div>
                </div>
              </div>
              <div className="person-card-actions">
                <button
                  type="button"
                  className="mini-pill-btn primary"
                  onClick={() => {
                    onClose();
                    onForward(fav);
                  }}
                >
                  Reenviar
                </button>
                <button
                  type="button"
                  className="mini-pill-btn"
                  aria-label="Quitar favorito"
                  onClick={() => onRemoveFavorite(fav.id)}
                >
                  ×
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  </div>
);

/* ---------- LIGHTBOX ---------- */
export const LightboxModal: React.FC<{
  open: boolean;
  src: string;
  onClose: () => void;
}> = ({ open, src, onClose }) => (
  <div
    className={`lightbox-overlay${open ? ' open' : ''}`}
    role="dialog"
    aria-modal="true"
    aria-label="Vista previa"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <button
      className="icon-circle-btn glass-interactive lightbox-close"
      type="button"
      aria-label="Cerrar"
      onClick={onClose}
    >
      <svg viewBox="0 0 24 24">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
    {src && <img className="lightbox-img" src={src} alt="Vista previa" />}
  </div>
);

/* ---------- CREDITS MODAL ---------- */
export const CreditsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}> = ({ open, onClose, onToast }) => {
  const copyHandle = async (handle: string, label: string) => {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(handle);
      onToast(`Copiado: ${handle}`);
    } catch {
      onToast(`TikTok: ${label}`);
    }
  };

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Créditos"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card">
        <div className="sheet-header">
          <h2 className="sheet-title">Créditos</h2>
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

        <div className="credits-hero">
          <span className="credits-badge">Creado por: Pou_Fino_BS</span>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            FinoMessage · Comunicación con y sin Wi-Fi
          </p>
        </div>

        <div className="credits-story">
          {`Creado por: Pou_Fino_BS

Es un proyecto más que todo con el fin de hacer una app que sirva como un WhatsApp pero sin Wi-Fi, porque pues soy de Venezuela y se va mucho la luz.

Si te gusta la app podrías seguirme en TikTok, me ayudaría mucho. Me encuentro como: Pou_Fino_BS

Muchas gracias por descargar mi app.`}
        </div>

        <div className="offline-btn-row">
          <button
            type="button"
            className="btn-glass-action glass-interactive"
            onClick={() => copyHandle('Pou_Fino_BS', 'Pou_Fino_BS')}
          >
            Copiar @Pou_Fino_BS
          </button>
          <a
            href="https://www.tiktok.com/@Pou_Fino_BS"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-glass-action primary glass-interactive"
          >
            Seguir en TikTok
          </a>
        </div>

        <div className="credits-contributor-card">
          <div className="credits-contributor-head">
            <span className="credits-contributor-name">TikTok: @r3d_eye2</span>
            <span className="credits-contributor-role">Contribuidor · Pruebas</span>
          </div>
          <p className="credits-contributor-desc">
            Se agradece especialmente a <strong>r3d_eye2</strong> por su valiosa contribución en las pruebas de FinoMessage.
          </p>
          <div className="offline-btn-row">
            <button
              type="button"
              className="btn-glass-action glass-interactive"
              onClick={() => copyHandle('r3d_eye2', '@r3d_eye2')}
            >
              Copiar @r3d_eye2
            </button>
            <a
              href="https://www.tiktok.com/@r3d_eye2"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-glass-action primary glass-interactive"
            >
              TikTok @r3d_eye2
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------- TUTORIAL MODAL ---------- */
const TUTORIAL_STEPS = [
  {
    title: 'Salas Online o por Hotspot',
    body: 'Chatea con el mismo código de sala usando Modo Online (Internet), Bluetooth o Hotspot entre celulares.',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M5 12.55a11 11 0 0 1 14.08 0" />
        <circle cx="12" cy="20" r="1" />
      </svg>
    ),
  },
  {
    title: 'Stickers y Perfil Offline',
    body: 'Crea tus propios stickers como en WhatsApp y personaliza tu perfil con banner y foto estática o animada.',
    icon: (
      <svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path d="M8.5 14.5a4 4 0 0 0 7 0" />
      </svg>
    ),
  },
  {
    title: 'Temas y Modo Gama Baja',
    body: 'En Configuración cambia entre tema claro/oscuro, fondos de chat y optimiza los gráficos para celulares lentos.',
    icon: (
      <svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33" />
      </svg>
    ),
  },
];

export const TutorialModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const step = TUTORIAL_STEPS[stepIdx] || TUTORIAL_STEPS[0];

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorialTitle"
    >
      <div className="tutorial-card">
        <div className="tutorial-top-row">
          <span className="tutorial-badge">Paso {stepIdx + 1} de 3</span>
          <div className="tutorial-dots" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`tutorial-dot${i === stepIdx ? ' active' : ''}`} />
            ))}
          </div>
        </div>
        <div className="tutorial-icon-wrap">{step.icon}</div>
        <h2 id="tutorialTitle" className="tutorial-title">
          {step.title}
        </h2>
        <p className="tutorial-body">{step.body}</p>
        <div className="tutorial-actions">
          <button
            className="btn-glass-secondary glass-interactive"
            type="button"
            onClick={() => {
              setStepIdx(0);
              onClose();
            }}
          >
            Omitir
          </button>
          <button
            className="btn-glass-next glass-interactive"
            type="button"
            onClick={() => {
              if (stepIdx < 2) setStepIdx(stepIdx + 1);
              else {
                setStepIdx(0);
                onClose();
              }
            }}
          >
            {stepIdx === 2 ? 'Comenzar' : 'Siguiente'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- OFFLINE HUB MODAL ---------- */
export const OfflineModal: React.FC<{
  open: boolean;
  mode: TransportMode;
  room: string;
  peerCount: number;
  onClose: () => void;
  onToast: (msg: string) => void;
}> = ({ open, mode, room, peerCount, onClose, onToast }) => (
  <div
    className={`overlay-backdrop${open ? ' open' : ''}`}
    role="dialog"
    aria-modal="true"
    aria-label="Conexión sin internet"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div className="glass-sheet-card">
      <div className="sheet-header">
        <h2 className="sheet-title">
          {mode === 'bluetooth' ? 'Enlace Bluetooth' : 'Enlace por Hotspot'}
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

      <div className="offline-status-box">
        {mode === 'hotspot' ? (
          <>
            En modo <strong>Hotspot</strong>, conecta ambos celulares al mismo Hotspot compartido y entra con el mismo código de sala (<strong>#{room}</strong>). {peerCount > 0 ? `${peerCount} dispositivo(s) conectados en sala.` : 'Esperando que el otro celular entre a la misma sala.'}
          </>
        ) : (
          <>
            En navegador web, el modo Bluetooth conecta pestañas locales en el mismo dispositivo mediante <strong>BroadcastChannel</strong> (sala <strong>#{room}</strong>). {peerCount > 0 ? `${peerCount} enlace(s) locales activos.` : 'Abre otra pestaña en el mismo código o usa Hotspot / Online Global entre celulares.'}
          </>
        )}
      </div>

      {mode === 'bluetooth' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="offline-btn-row">
            <button
              type="button"
              className="btn-glass-action primary glass-interactive"
              onClick={() => onToast('Puente local activo entre pestañas en la sala #' + room)}
            >
              Buscar Bluetooth
            </button>
            <button
              type="button"
              className="btn-glass-action glass-interactive"
              onClick={() => onToast('Visible en red local del navegador')}
            >
              Hacer visible
            </button>
          </div>
          <div className="device-list">
            <div className="offline-status-box">
              {peerCount > 0
                ? `${peerCount} dispositivo/pestaña enlazado en #${room}`
                : 'Esperando enlace local en #' + room}
            </div>
          </div>
        </div>
      )}

      {mode === 'hotspot' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="offline-btn-row">
            <button
              type="button"
              className="btn-glass-action primary glass-interactive"
              onClick={() => onToast(`Hotspot listo en sala #${room}`)}
            >
              Activar Hotspot
            </button>
            <button
              type="button"
              className="btn-glass-action glass-interactive"
              onClick={() => onToast(`Buscando pares en Hotspot #${room}…`)}
            >
              Conectar Hotspot
            </button>
          </div>
          <div className="device-list">
            <div className="offline-status-box">
              {peerCount > 0
                ? `${peerCount} celular(es) conectados por Hotspot en #${room}`
                : `Conecta ambos celulares al mismo Hotspot y abre la sala #${room}.`}
            </div>
          </div>
        </div>
      )}
    </div>
  </div>
);
