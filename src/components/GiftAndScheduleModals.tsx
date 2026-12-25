import React, { useEffect, useState } from 'react';
import type { GiftBoxPayload, GiftBoxStyle, ScheduledMessage } from '../types';
import { formatScheduledDateTime } from '../utils/media';

const GIFT_THEMES: { id: GiftBoxStyle; label: string; desc: string }[] = [
  { id: 'gold', label: 'Oro', desc: 'Lujo dorado' },
  { id: 'obsidian', label: 'Obsidiana', desc: 'Minimalista' },
  { id: 'crimson', label: 'Rubí', desc: 'Especial' },
  { id: 'crystal', label: 'Cristal', desc: 'Plateado' },
];

interface GiftComposerModalProps {
  open: boolean;
  onClose: () => void;
  onSendGift: (gift: GiftBoxPayload) => void;
  onScheduleGift: (gift: GiftBoxPayload) => void;
}

export const GiftComposerModal: React.FC<GiftComposerModalProps> = ({
  open,
  onClose,
  onSendGift,
  onScheduleGift,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [style, setStyle] = useState<GiftBoxStyle>('gold');

  useEffect(() => {
    if (open) {
      setTitle('');
      setMessage('');
      setStyle('gold');
    }
  }, [open]);

  if (!open) return null;

  const canSubmit = message.trim().length > 0;
  const payload = (): GiftBoxPayload => ({
    title: title.trim() || 'Una sorpresa para ti',
    message: message.trim(),
    style,
  });

  return (
    <div
      className="overlay-backdrop open"
      role="dialog"
      aria-modal="true"
      aria-label="Enviar caja de regalo"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card" style={{ maxWidth: '420px' }}>
        <div className="sheet-header">
          <h2 className="sheet-title">Caja de regalo</h2>
          <button className="icon-circle-btn glass-interactive" type="button" onClick={onClose} aria-label="Cerrar">
            <svg viewBox="0 0 24 24">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Live miniature wrapped preview */}
        <div className={`gift-preview-stage gift-theme-${style}`}>
          <div className="gift-box-art">
            <div className="gift-box-lid">
              <span className="gift-bow-left" />
              <span className="gift-bow-right" />
            </div>
            <div className="gift-box-body">
              <span className="gift-ribbon-v" />
              <span className="gift-ribbon-h" />
            </div>
          </div>
          <div className="gift-preview-caption">
            <strong>{title.trim() || 'Una sorpresa para ti'}</strong>
            <span>Toca para abrir al recibir</span>
          </div>
        </div>

        <div className="sheet-field">
          <label className="sheet-label">Estilo del envoltorio</label>
          <div className="gift-style-grid">
            {GIFT_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`gift-style-chip${style === t.id ? ' active' : ''}`}
                onClick={() => setStyle(t.id)}
              >
                <span className={`gift-swatch gift-swatch-${t.id}`} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sheet-field">
          <label className="sheet-label">Etiqueta (visible antes de abrir)</label>
          <input
            type="text"
            className="glass-input"
            maxLength={44}
            placeholder="Ej: Ábrelo cuando estés listo"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="sheet-field">
          <label className="sheet-label">Mensaje secreto interior</label>
          <textarea
            className="glass-input"
            rows={3}
            maxLength={320}
            placeholder="Escribe el mensaje que aparecerá al abrir la caja…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>

        <div className="offline-btn-row">
          <button
            type="button"
            className="btn-glass-action glass-interactive"
            disabled={!canSubmit}
            onClick={() => {
              if (!canSubmit) return;
              onScheduleGift(payload());
              onClose();
            }}
          >
            Programar ⏰
          </button>
          <button
            type="button"
            className="btn-glass-action primary glass-interactive"
            disabled={!canSubmit}
            onClick={() => {
              if (!canSubmit) return;
              onSendGift(payload());
              onClose();
            }}
          >
            Enviar regalo
          </button>
        </div>
      </div>
    </div>
  );
};

interface ScheduleMessageModalProps {
  open: boolean;
  roomCode: string;
  roomTitle: string;
  initialText?: string;
  initialGift?: GiftBoxPayload | null;
  pendingList: ScheduledMessage[];
  onClose: () => void;
  onCreateScheduled: (params: { text: string; gift?: GiftBoxPayload | null; sendAt: number }) => void;
  onCancelScheduled: (id: string) => void;
  onSendScheduledNow: (id: string) => void;
}

function toDatetimeLocalValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const ScheduleMessageModal: React.FC<ScheduleMessageModalProps> = ({
  open,
  roomCode,
  roomTitle,
  initialText = '',
  initialGift = null,
  pendingList,
  onClose,
  onCreateScheduled,
  onCancelScheduled,
  onSendScheduledNow,
}) => {
  const [text, setText] = useState(initialText);
  const [gift, setGift] = useState<GiftBoxPayload | null>(initialGift);
  const [dateVal, setDateVal] = useState(toDatetimeLocalValue(Date.now() + 5 * 60000));
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setText(initialText);
      setGift(initialGift);
      setDateVal(toDatetimeLocalValue(Date.now() + 5 * 60000));
      setError('');
    }
  }, [open, initialText, initialGift]);

  if (!open) return null;

  const applyPreset = (offsetMs: number) => {
    setDateVal(toDatetimeLocalValue(Date.now() + offsetMs));
    setError('');
  };

  const applyTomorrowMorning = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    setDateVal(toDatetimeLocalValue(d.getTime()));
    setError('');
  };

  const handleSubmit = () => {
    const ts = new Date(dateVal).getTime();
    if (!Number.isFinite(ts) || ts <= Date.now() + 5000) {
      setError('Elige una fecha y hora al menos 10 segundos en el futuro.');
      return;
    }
    if (!gift && !text.trim()) {
      setError('Escribe un mensaje para programar.');
      return;
    }
    onCreateScheduled({ text: text.trim(), gift, sendAt: ts });
    setText('');
    setGift(null);
    setError('');
  };

  const roomPending = pendingList
    .filter((m) => m.room === roomCode && m.status === 'pending')
    .sort((a, b) => a.sendAt - b.sendAt);

  return (
    <div
      className="overlay-backdrop open"
      role="dialog"
      aria-modal="true"
      aria-label="Mensajes programados"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card" style={{ maxWidth: '440px' }}>
        <div className="sheet-header">
          <h2 className="sheet-title">Mensajes programados</h2>
          <button className="icon-circle-btn glass-interactive" type="button" onClick={onClose} aria-label="Cerrar">
            <svg viewBox="0 0 24 24">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="offline-status-box">
          Destino: <strong>{roomTitle || `#${roomCode}`}</strong> · Se enviará automáticamente cuando llegue la hora (mantén la app abierta o al volver se enviarán los pendientes).
        </div>

        {gift ? (
          <div className="scheduled-gift-chip">
            <span>🎁 Regalo listo: <strong>{gift.title || 'Sorpresa'}</strong></span>
            <button type="button" onClick={() => setGift(null)}>Quitar</button>
          </div>
        ) : (
          <div className="sheet-field">
            <label className="sheet-label">Mensaje</label>
            <textarea
              className="glass-input"
              rows={2}
              maxLength={400}
              placeholder="Escribe el mensaje que se enviará después…"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError('');
              }}
            />
          </div>
        )}

        <div className="sheet-field">
          <label className="sheet-label">¿Cuándo enviarlo?</label>
          <div className="chip-row" style={{ marginBottom: '8px' }}>
            <button type="button" className="mini-chip" onClick={() => applyPreset(60 * 1000)}>+1 min</button>
            <button type="button" className="mini-chip" onClick={() => applyPreset(5 * 60 * 1000)}>+5 min</button>
            <button type="button" className="mini-chip" onClick={() => applyPreset(30 * 60 * 1000)}>+30 min</button>
            <button type="button" className="mini-chip" onClick={() => applyPreset(60 * 60 * 1000)}>+1 hora</button>
            <button type="button" className="mini-chip" onClick={applyTomorrowMorning}>Mañana 9:00</button>
          </div>
          <input
            type="datetime-local"
            className="glass-input"
            value={dateVal}
            onChange={(e) => {
              setDateVal(e.target.value);
              setError('');
            }}
          />
          {error && <p className="inline-form-error">{error}</p>}
        </div>

        <button
          type="button"
          className="btn-glass-action primary glass-interactive"
          style={{ width: '100%' }}
          onClick={handleSubmit}
        >
          Programar envío
        </button>

        {roomPending.length > 0 && (
          <div className="scheduled-queue-section">
            <h4 className="sheet-label">Cola pendiente ({roomPending.length})</h4>
            <div className="scheduled-queue-list">
              {roomPending.map((item) => (
                <div key={item.id} className="scheduled-queue-item">
                  <div className="scheduled-queue-info">
                    <strong>{item.gift ? `🎁 ${item.gift.title || 'Regalo'}` : item.text}</strong>
                    <span>{formatScheduledDateTime(item.sendAt)}</span>
                  </div>
                  <div className="scheduled-queue-btns">
                    <button
                      type="button"
                      className="mini-chip active"
                      onClick={() => onSendScheduledNow(item.id)}
                    >
                      Enviar ya
                    </button>
                    <button
                      type="button"
                      className="mini-chip danger"
                      onClick={() => onCancelScheduled(item.id)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface ChatMenuModalProps {
  open: boolean;
  roomCode: string;
  roomTitle: string;
  isGroup: boolean;
  canUnfriend: boolean;
  friendName?: string;
  scheduledCount: number;
  hidePou?: boolean;
  onToggleHidePou?: () => void;
  onClose: () => void;
  onOpenSchedule: () => void;
  onOpenFavorites: () => void;
  onOpenPeople: () => void;
  onOpenSettings: () => void;
  onDeleteChat: () => void;
  onUnfriend?: () => void;
  onLeaveGroup?: () => void;
  onLeaveChat: () => void;
}

export const ChatMenuModal: React.FC<ChatMenuModalProps> = ({
  open,
  roomCode,
  roomTitle,
  isGroup,
  canUnfriend,
  friendName,
  scheduledCount,
  hidePou = false,
  onToggleHidePou,
  onClose,
  onOpenSchedule,
  onOpenFavorites,
  onOpenPeople,
  onOpenSettings,
  onDeleteChat,
  onUnfriend,
  onLeaveGroup,
  onLeaveChat,
}) => {
  const [confirmAction, setConfirmAction] = useState<'delete' | 'unfriend' | 'leave_group' | 'leave_chat' | null>(null);

  useEffect(() => {
    if (open) setConfirmAction(null);
  }, [open]);

  if (!open) return null;

  const renderConfirm = () => {
    if (!confirmAction) return null;
    const copy: Record<typeof confirmAction, { title: string; desc: string; btn: string; run: () => void }> = {
      delete: {
        title: '¿Borrar historial del chat?',
        desc: 'Se eliminarán todos los mensajes guardados en tu dispositivo para esta conversación.',
        btn: 'Sí, borrar chat',
        run: onDeleteChat,
      },
      unfriend: {
        title: `¿Cancelar amistad con ${friendName || 'este contacto'}?`,
        desc: 'Se quitará de tu lista de amigos y se avisará al contacto si está conectado.',
        btn: 'Cancelar amistad',
        run: () => onUnfriend?.(),
      },
      leave_group: {
        title: `¿Salir de ${roomTitle || 'este grupo'}?`,
        desc: 'Dejarás de pertenecer al grupo y se enviará un aviso de salida.',
        btn: 'Sí, salir del grupo',
        run: () => onLeaveGroup?.(),
      },
      leave_chat: {
        title: '¿Salir y quitar de recientes?',
        desc: `Se cerrará la sala #${roomCode} y se eliminará de tu lista de chats recientes.`,
        btn: 'Salir del chat',
        run: onLeaveChat,
      },
    };
    const info = copy[confirmAction];
    return (
      <div className="confirm-inline-box">
        <h4>{info.title}</h4>
        <p>{info.desc}</p>
        <div className="offline-btn-row">
          <button
            type="button"
            className="btn-glass-action glass-interactive"
            onClick={() => setConfirmAction(null)}
          >
            Volver
          </button>
          <button
            type="button"
            className="btn-glass-action danger-solid glass-interactive"
            onClick={() => {
              info.run();
              setConfirmAction(null);
              onClose();
            }}
          >
            {info.btn}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="overlay-backdrop open"
      role="dialog"
      aria-modal="true"
      aria-label="Opciones del chat"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card" style={{ maxWidth: '400px' }}>
        <div className="sheet-header">
          <h2 className="sheet-title">{roomTitle || `#${roomCode}`}</h2>
          <button className="icon-circle-btn glass-interactive" type="button" onClick={onClose} aria-label="Cerrar">
            <svg viewBox="0 0 24 24">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {confirmAction ? (
          renderConfirm()
        ) : (
          <div className="sticker-action-list">
            <button
              type="button"
              className="sticker-action-btn glass-interactive"
              onClick={() => {
                onClose();
                onOpenSchedule();
              }}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon">⏰</span>
                <span>
                  <span className="sticker-action-title">
                    Mensajes programados {scheduledCount > 0 ? `(${scheduledCount})` : ''}
                  </span>
                  <span className="sticker-action-sub">Programa envíos para más tarde</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>

            <button
              type="button"
              className="sticker-action-btn glass-interactive"
              onClick={() => {
                onClose();
                onOpenFavorites();
              }}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon">★</span>
                <span>
                  <span className="sticker-action-title">Mensajes favoritos</span>
                  <span className="sticker-action-sub">Ver mensajes guardados</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>

            <button
              type="button"
              className="sticker-action-btn glass-interactive"
              onClick={() => {
                onClose();
                onOpenPeople();
              }}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon">👥</span>
                <span>
                  <span className="sticker-action-title">Personas y grupos</span>
                  <span className="sticker-action-sub">Amigos, salas y directorio</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>

            {onToggleHidePou && (
              <button
                type="button"
                className="sticker-action-btn glass-interactive"
                onClick={() => {
                  onToggleHidePou();
                  onClose();
                }}
              >
                <span className="sticker-action-left">
                  <span className="sticker-action-icon">{hidePou ? '👁' : '🙈'}</span>
                  <span>
                    <span className="sticker-action-title">
                      {hidePou ? 'Mostrar a Pou' : 'Ocultar a Pou'}
                    </span>
                    <span className="sticker-action-sub">
                      {hidePou ? 'Volver a mostrar el asistente flotante' : 'Despejar pantalla y ahorrar memoria'}
                    </span>
                  </span>
                </span>
                <span className="sticker-action-arrow">›</span>
              </button>
            )}

            <button
              type="button"
              className="sticker-action-btn glass-interactive"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon">⚙</span>
                <span>
                  <span className="sticker-action-title">Configuración</span>
                  <span className="sticker-action-sub">Fondos, música y optimización</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>

            <div className="menu-divider" />

            <button
              type="button"
              className="sticker-action-btn danger-action glass-interactive"
              onClick={() => setConfirmAction('delete')}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon">🗑</span>
                <span>
                  <span className="sticker-action-title">Borrar historial del chat</span>
                  <span className="sticker-action-sub">Elimina los mensajes locales</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>

            {canUnfriend && onUnfriend && (
              <button
                type="button"
                className="sticker-action-btn danger-action glass-interactive"
                onClick={() => setConfirmAction('unfriend')}
              >
                <span className="sticker-action-left">
                  <span className="sticker-action-icon">✕</span>
                  <span>
                    <span className="sticker-action-title">Cancelar amistad</span>
                    <span className="sticker-action-sub">Quitar a {friendName || 'este amigo'}</span>
                  </span>
                </span>
                <span className="sticker-action-arrow">›</span>
              </button>
            )}

            {isGroup && onLeaveGroup && (
              <button
                type="button"
                className="sticker-action-btn danger-action glass-interactive"
                onClick={() => setConfirmAction('leave_group')}
              >
                <span className="sticker-action-left">
                  <span className="sticker-action-icon">🚪</span>
                  <span>
                    <span className="sticker-action-title">Salir del grupo</span>
                    <span className="sticker-action-sub">Abandonar {roomTitle}</span>
                  </span>
                </span>
                <span className="sticker-action-arrow">›</span>
              </button>
            )}

            <button
              type="button"
              className="sticker-action-btn danger-action glass-interactive"
              onClick={() => setConfirmAction('leave_chat')}
            >
              <span className="sticker-action-left">
                <span className="sticker-action-icon">↩</span>
                <span>
                  <span className="sticker-action-title">Salir del chat</span>
                  <span className="sticker-action-sub">Cerrar sala y quitar de recientes</span>
                </span>
              </span>
              <span className="sticker-action-arrow">›</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
