import React, { useEffect, useState } from 'react';
import {
  type AppPermissionsState,
  queryPermissionsStatus,
  requestCameraPermission,
  requestMicAndCameraPermission,
  requestMicPermission,
  requestNearbyPermission,
  requestNotificationPermission,
  type SinglePermStatus,
} from '../services/permissions';

interface PermissionsPromptModalProps {
  open: boolean;
  onFinish: (state: AppPermissionsState) => void;
  onToast: (msg: string) => void;
}

const STATUS_LABEL: Record<SinglePermStatus, string> = {
  granted: 'Permitido',
  denied: 'Bloqueado',
  default: 'Pendiente',
  unsupported: 'No compatible',
};

export const PermissionsPromptModal: React.FC<PermissionsPromptModalProps> = ({
  open,
  onFinish,
  onToast,
}) => {
  const [perms, setPerms] = useState<AppPermissionsState>({
    notifications: 'default',
    microphone: 'default',
    camera: 'default',
    nearby: 'default',
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    queryPermissionsStatus().then(setPerms).catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleAllowAll = async () => {
    setBusy(true);
    try {
      const notif = await requestNotificationPermission();
      const { microphone, camera } = await requestMicAndCameraPermission();
      const nearby = await requestNearbyPermission(false);
      const next: AppPermissionsState = {
        notifications: notif,
        microphone,
        camera,
        nearby,
      };
      setPerms(next);

      const deniedAny =
        notif === 'denied' || microphone === 'denied' || camera === 'denied';
      if (deniedAny) {
        onToast('Algunos permisos fueron bloqueados. Puedes activarlos en ajustes del navegador.');
      } else {
        onToast('Permisos listos para llamadas y notificaciones');
      }
      onFinish(next);
    } finally {
      setBusy(false);
    }
  };

  const handleSingle = async (key: keyof AppPermissionsState) => {
    setBusy(true);
    try {
      let res: SinglePermStatus = 'default';
      if (key === 'notifications') res = await requestNotificationPermission();
      else if (key === 'microphone') res = await requestMicPermission();
      else if (key === 'camera') res = await requestCameraPermission();
      else if (key === 'nearby') res = await requestNearbyPermission(true);

      setPerms((prev) => ({ ...prev, [key]: res }));
      if (res === 'granted') onToast('Permiso activado');
      else if (res === 'denied') onToast('Permiso bloqueado por el navegador');
    } finally {
      setBusy(false);
    }
  };

  const allReady =
    (perms.notifications === 'granted' || perms.notifications === 'unsupported') &&
    (perms.microphone === 'granted' || perms.microphone === 'unsupported') &&
    (perms.camera === 'granted' || perms.camera === 'unsupported') &&
    perms.nearby === 'granted';

  const rows: {
    key: keyof AppPermissionsState;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: 'notifications',
      title: 'Notificaciones',
      desc: 'Avisos de mensajes y llamadas en la barra de tu celular.',
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      ),
    },
    {
      key: 'nearby',
      title: 'Dispositivos cercanos',
      desc: 'Bluetooth y Hotspot para conectarte sin internet.',
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <polyline points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5" />
        </svg>
      ),
    },
    {
      key: 'microphone',
      title: 'Micrófono',
      desc: 'Llamadas de voz y grabación de notas de audio.',
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
        </svg>
      ),
    },
    {
      key: 'camera',
      title: 'Video / Cámara',
      desc: 'Videollamadas con filtros y pantalla verde en vivo.',
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <polygon points="23 7 16 12 23 17 23 7" />
          <rect x="1" y="5" width="15" height="14" rx="3" ry="3" />
        </svg>
      ),
    },
  ];

  return (
    <div
      className="overlay-backdrop open onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Permisos de FinoMessage"
    >
      <div className="fino-perms-card">
        <div className="fino-perms-head">
          <div className="fino-perms-mark fino-app-icon-box" aria-hidden="true">
            <img
              src="/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png"
              alt=""
              className="fino-app-icon-img"
            />
          </div>
          <h2>Activar permisos</h2>
          <p>
            Necesarios para recibir notificaciones, encontrar dispositivos cercanos y hacer llamadas y videollamadas.
          </p>
        </div>

        <div className="fino-perms-list">
          {rows.map((row) => {
            const st = perms[row.key];
            return (
              <div key={row.key} className="fino-perm-row">
                <div className="fino-perm-icon">{row.icon}</div>
                <div className="fino-perm-info">
                  <h4>{row.title}</h4>
                  <p>{row.desc}</p>
                </div>
                <button
                  type="button"
                  disabled={busy || st === 'granted' || st === 'unsupported'}
                  className={`fino-perm-btn${st === 'granted' ? ' granted' : ''}${st === 'denied' ? ' denied' : ''}`}
                  onClick={() => handleSingle(row.key)}
                >
                  {st === 'granted' ? 'Listo' : st === 'default' ? 'Permitir' : STATUS_LABEL[st]}
                </button>
              </div>
            );
          })}
        </div>

        <div className="fino-perms-actions">
          <button
            type="button"
            disabled={busy}
            className="btn-primary-glass glass-interactive"
            onClick={allReady ? () => onFinish(perms) : handleAllowAll}
          >
            {busy ? 'Solicitando…' : allReady ? 'Continuar' : 'Permitir todo'}
          </button>
          <button
            type="button"
            disabled={busy}
            className="fino-perms-skip"
            onClick={() => onFinish(perms)}
          >
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
};
