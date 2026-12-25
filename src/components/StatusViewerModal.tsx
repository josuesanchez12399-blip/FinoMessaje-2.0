import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { UserStatusItem } from '../types';
import { CLIENT_ID, dataUrlToBlobUrl, formatChatTimeShort } from '../utils/media';
import { MiniAvatar } from './Avatar';

interface StatusViewerModalProps {
  open: boolean;
  items: UserStatusItem[];
  startIndex: number;
  onClose: () => void;
  onEditStatus: (status: UserStatusItem) => void;
  onDeleteStatus: (statusId: string) => void;
  onReplyAuthor: (authorId: string, authorName: string) => void;
}

function formatExpiry(expiresAt: number): string {
  const diff = expiresAt - Date.now();
  if (diff <= 0) return 'Expira pronto';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (hrs >= 24) return `Expira en ${Math.ceil(hrs / 24)}d`;
  if (hrs > 0) return `Expira en ${hrs}h`;
  return `Expira en ${Math.max(1, mins)}m`;
}

export const StatusViewerModal: React.FC<StatusViewerModalProps> = ({
  open,
  items,
  startIndex,
  onClose,
  onEditStatus,
  onDeleteStatus,
  onReplyAuthor,
}) => {
  const [idx, setIdx] = useState(startIndex);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const elapsedRef = useRef(0);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open) {
      setIdx(Math.min(Math.max(0, startIndex), Math.max(0, items.length - 1)));
      setProgress(0);
      elapsedRef.current = 0;
      setPaused(false);
      setConfirmDelete(false);
    }
  }, [open, startIndex, items.length]);

  const current = items[idx] || null;
  const currentVideoUrl = useMemo(
    () => (current?.kind === 'video' && current.mediaData ? dataUrlToBlobUrl(current.mediaData) : ''),
    [current?.kind, current?.mediaData]
  );

  // Audio playback bound strictly to current status id
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (!open || !current?.music?.previewUrl) return;
    const src = current.music.previewUrl.startsWith('data:')
      ? dataUrlToBlobUrl(current.music.previewUrl)
      : current.music.previewUrl;
    const a = new Audio(src);
    a.loop = true;
    a.muted = muted;
    a.volume = 0.72;
    audioRef.current = a;
    a.play().catch(() => {});
    return () => {
      a.pause();
      if (audioRef.current === a) audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, current?.id]);

  // Progress bar timer supporting pause-on-hold and never restarting due to parent rerenders
  useEffect(() => {
    if (!open || !current) return;
    elapsedRef.current = 0;
    setProgress(0);
    setConfirmDelete(false);
  }, [open, current?.id]);

  useEffect(() => {
    if (!open || !current || paused || confirmDelete) return;
    const durationMs = current.music
      ? 15000
      : current.kind === 'video'
      ? Math.max(5000, Math.min(30000, (current.mediaDuration || 10) * 1000))
      : 7500;
    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      elapsedRef.current += now - lastTick;
      lastTick = now;
      const pct = Math.min(100, (elapsedRef.current / durationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (idx < items.length - 1) {
          setIdx((p) => p + 1);
        } else {
          onCloseRef.current();
        }
      }
    }, 60);
    return () => window.clearInterval(timer);
  }, [open, current?.id, idx, items.length, paused, confirmDelete]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
      if (paused || confirmDelete) audioRef.current.pause();
      else audioRef.current.play().catch(() => {});
    }
    if (videoRef.current) {
      videoRef.current.muted = current?.music ? true : muted;
      if (paused || confirmDelete) videoRef.current.pause();
      else videoRef.current.play().catch(() => {});
    }
  }, [muted, paused, confirmDelete, current?.music]);

  if (!open || !current) return null;

  const isMine = current.authorId === CLIENT_ID;

  return (
    <div
      className="status-viewer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Estado de ${current.authorName}`}
    >
      <div
        className="status-viewer-card"
        style={{
          background: current.kind === 'image' || current.kind === 'video' ? '#040406' : current.bgStyle,
          color: current.textColor || '#ffffff',
        }}
      >
        {current.kind === 'image' && current.mediaData && (
          <img src={current.mediaData} alt="" className="status-viewer-img" />
        )}
        {current.kind === 'video' && currentVideoUrl && (
          <video
            ref={videoRef}
            src={currentVideoUrl}
            className="status-viewer-img"
            autoPlay
            loop
            playsInline
            muted={current.music ? true : muted}
          />
        )}
        <div className="status-viewer-scrim" />

        {/* Progress Bars */}
        <div className="status-progress-row">
          {items.map((it, i) => (
            <div key={it.id} className="status-progress-track">
              <div
                className="status-progress-fill"
                style={{
                  width: i < idx ? '100%' : i === idx ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="status-viewer-head">
          <div className="status-viewer-author">
            <MiniAvatar
              profile={{
                clientId: current.authorId,
                name: current.authorName,
                avatarData: current.authorAvatar || '',
                framePreset: current.authorFrame || 'none',
              }}
              size={38}
            />
            <div>
              <strong>{isMine ? 'Tu Estado' : current.authorName}</strong>
              <span>
                {formatChatTimeShort(current.createdAt)} · {formatExpiry(current.expiresAt)}
                {isMine &&
                  ` · ${
                    current.privacy === 'all'
                      ? 'Todos'
                      : current.privacy === 'selected'
                      ? `Solo ${current.targetIds.length}`
                      : `Excepto ${current.targetIds.length}`
                  }`}
              </span>
            </div>
          </div>
          <div className="chip-row">
            {(current.music || current.kind === 'video') && (
              <button
                type="button"
                className="status-ctrl-btn"
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                onClick={() => setMuted((m) => !m)}
              >
                {muted ? '🔇' : '🔊'}
              </button>
            )}
            <button
              type="button"
              className="status-ctrl-btn"
              aria-label="Cerrar"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>

        {/* Tap zones with press-and-hold pause */}
        <div
          className="status-tap-zones"
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerCancel={() => setPaused(false)}
          onPointerLeave={() => setPaused(false)}
        >
          <button
            type="button"
            className="status-tap-prev"
            aria-label="Anterior"
            onClick={() => setIdx((p) => Math.max(0, p - 1))}
          />
          <button
            type="button"
            className="status-tap-next"
            aria-label="Siguiente"
            onClick={() => {
              if (idx < items.length - 1) setIdx((p) => p + 1);
              else onClose();
            }}
          />
        </div>

        {/* Text & Music Content */}
        <div className="status-viewer-content">
          {current.text && (
            <p
              className={
                current.kind === 'image' || current.kind === 'video'
                  ? 'status-caption'
                  : 'status-big-text'
              }
            >
              {current.text}
            </p>
          )}
          {current.music && (
            <div className="status-music-chip viewer">
              {current.music.artworkUrl && (
                <img src={current.music.artworkUrl} alt="" />
              )}
              <span>
                🎵 {current.music.title} · {current.music.artist}
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="status-viewer-footer">
          {isMine ? (
            confirmDelete ? (
              <>
                <button
                  type="button"
                  className="status-footer-btn"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="status-footer-btn danger"
                  onClick={() => {
                    const nextLen = items.length - 1;
                    onDeleteStatus(current.id);
                    setConfirmDelete(false);
                    if (nextLen <= 0) onClose();
                    else if (idx >= nextLen) setIdx(Math.max(0, nextLen - 1));
                  }}
                >
                  Sí, eliminar
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="status-footer-btn"
                  onClick={() => {
                    onClose();
                    onEditStatus(current);
                  }}
                >
                  ✎ Editar / Privacidad
                </button>
                <button
                  type="button"
                  className="status-footer-btn danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  🗑 Eliminar
                </button>
              </>
            )
          ) : (
            <button
              type="button"
              className="status-footer-btn"
              onClick={() => {
                onClose();
                onReplyAuthor(current.authorId, current.authorName);
              }}
            >
              💬 Responder al Estado
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
