import React from 'react';
import type { ChatMessage, CustomSticker } from '../types';
import { FinoDB } from '../services/finoDb';
import { convertStickerToPngDataUrl, myKnownIds } from '../utils/media';

interface StickerActionsModalProps {
  open: boolean;
  msg: ChatMessage | null;
  customStickers: CustomSticker[];
  onClose: () => void;
  onAddCustomSticker: (st: CustomSticker) => void;
  onRemoveCustomSticker: (id: string) => void;
  onResendSticker: (src: string) => void;
  onEditInStudio: (src: string) => void;
  onOpenLightbox: (src: string) => void;
  onToast: (msg: string) => void;
}

export const StickerActionsModal: React.FC<StickerActionsModalProps> = ({
  open,
  msg,
  customStickers,
  onClose,
  onAddCustomSticker,
  onRemoveCustomSticker,
  onResendSticker,
  onEditInStudio,
  onOpenLightbox,
  onToast,
}) => {
  const stickerSrc = msg?.sticker || '';
  const isMine = msg ? myKnownIds.has(String(msg.senderId || '')) : false;
  const existing = stickerSrc ? customStickers.find((s) => s.data === stickerSrc) || null : null;

  const handleTogglePack = async () => {
    if (!stickerSrc) return;
    if (existing) {
      await FinoDB.deleteSticker(existing.id);
      onRemoveCustomSticker(existing.id);
      onToast('Sticker quitado de tu paquete');
      return;
    }
    const obj: CustomSticker = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      data: stickerSrc,
      ts: Date.now(),
    };
    await FinoDB.saveSticker(obj);
    onAddCustomSticker(obj);
    onToast('Añadido a tu paquete de stickers');
  };

  const handleDownloadPng = async () => {
    if (!stickerSrc) return;
    const pngDataUrl = await convertStickerToPngDataUrl(stickerSrc);
    if (!pngDataUrl) {
      onToast('No se pudo preparar la imagen');
      return;
    }
    const fileName = `FinoMessage_Sticker_${Date.now()}.png`;
    const a = document.createElement('a');
    a.href = pngDataUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    onClose();
    onToast('Sticker descargado');
  };

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Opciones del Sticker"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card">
        <div className="sheet-header">
          <h2 className="sheet-title">Opciones de Sticker</h2>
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

        <div className="sticker-action-stage">
          <div className="sticker-action-preview-box">
            {stickerSrc && <img src={stickerSrc} alt="Vista previa del sticker" />}
          </div>
          <div className="sticker-action-meta">
            <span>
              {isMine ? 'Enviado por ti' : `De ${msg?.senderName || 'Participante'}`}
            </span>
            <span className={`sticker-action-badge${existing ? ' saved' : ''}`}>
              {existing ? 'En tu paquete' : 'Sticker disponible'}
            </span>
          </div>
        </div>

        <div className="sticker-action-list">
          <button
            type="button"
            className={`sticker-action-btn${existing ? '' : ' primary-action'} glass-interactive`}
            onClick={handleTogglePack}
          >
            <span className="sticker-action-left">
              <span className="sticker-action-icon">
                <svg viewBox="0 0 24 24">
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
              </span>
              <span>
                <span className="sticker-action-title">
                  {existing ? 'Quitar de mi paquete' : 'Añadir al paquete de stickers'}
                </span>
                <span className="sticker-action-sub">
                  {existing
                    ? 'Ya guardado · Toca si deseas eliminarlo'
                    : 'Guárdalo en tu bandeja offline y online'}
                </span>
              </span>
            </span>
            <span className="sticker-action-arrow">›</span>
          </button>

          <button
            type="button"
            className="sticker-action-btn glass-interactive"
            onClick={handleDownloadPng}
          >
            <span className="sticker-action-left">
              <span className="sticker-action-icon">
                <svg viewBox="0 0 24 24">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </span>
              <span>
                <span className="sticker-action-title">Guardar imagen en galería</span>
                <span className="sticker-action-sub">Descargar como PNG en tu dispositivo</span>
              </span>
            </span>
            <span className="sticker-action-arrow">›</span>
          </button>

          <button
            type="button"
            className="sticker-action-btn glass-interactive"
            onClick={() => {
              if (!stickerSrc) return;
              onClose();
              onResendSticker(stickerSrc);
              onToast('Sticker reenviado');
            }}
          >
            <span className="sticker-action-left">
              <span className="sticker-action-icon">
                <svg viewBox="0 0 24 24">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </span>
              <span>
                <span className="sticker-action-title">Enviar de nuevo al chat</span>
                <span className="sticker-action-sub">Reenviar este sticker al instante</span>
              </span>
            </span>
            <span className="sticker-action-arrow">›</span>
          </button>

          <button
            type="button"
            className="sticker-action-btn glass-interactive"
            onClick={() => {
              if (!stickerSrc) return;
              onClose();
              onEditInStudio(stickerSrc);
            }}
          >
            <span className="sticker-action-left">
              <span className="sticker-action-icon">
                <svg viewBox="0 0 24 24">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </span>
              <span>
                <span className="sticker-action-title">Editar en Estudio de Stickers</span>
                <span className="sticker-action-sub">Añadir texto, borde o recortar forma</span>
              </span>
            </span>
            <span className="sticker-action-arrow">›</span>
          </button>

          <button
            type="button"
            className="sticker-action-btn glass-interactive"
            onClick={() => {
              if (!stickerSrc) return;
              onClose();
              onOpenLightbox(stickerSrc);
            }}
          >
            <span className="sticker-action-left">
              <span className="sticker-action-icon">
                <svg viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  <line x1="11" y1="8" x2="11" y2="14" />
                  <line x1="8" y1="11" x2="14" y2="11" />
                </svg>
              </span>
              <span>
                <span className="sticker-action-title">Ver en pantalla completa</span>
                <span className="sticker-action-sub">Ampliar vista previa sin distracciones</span>
              </span>
            </span>
            <span className="sticker-action-arrow">›</span>
          </button>
        </div>
      </div>
    </div>
  );
};
