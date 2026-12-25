export type SinglePermStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export interface AppPermissionsState {
  notifications: SinglePermStatus;
  microphone: SinglePermStatus;
  camera: SinglePermStatus;
  nearby: SinglePermStatus;
}

export const STORAGE_PERMS_PROMPTED = 'finomessage_perms_prompted_v1';
export const STORAGE_NEARBY_GRANTED = 'finomessage_nearby_perm_v1';

let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerFinoServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (swRegistration) return swRegistration;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    swRegistration = reg;
    return reg;
  } catch {
    return null;
  }
}

export async function queryPermissionsStatus(): Promise<AppPermissionsState> {
  const result: AppPermissionsState = {
    notifications: 'unsupported',
    microphone: 'default',
    camera: 'default',
    nearby: 'default',
  };

  if (typeof window === 'undefined') return result;

  // Notifications
  if ('Notification' in window) {
    result.notifications = Notification.permission as SinglePermStatus;
  } else {
    result.notifications = 'unsupported';
  }

  // Microphone & Camera via Permissions API when supported
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    result.microphone = 'unsupported';
    result.camera = 'unsupported';
  } else if (navigator.permissions && navigator.permissions.query) {
    try {
      const mic = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      result.microphone = mic.state === 'prompt' ? 'default' : (mic.state as SinglePermStatus);
    } catch {
      result.microphone = 'default';
    }
    try {
      const cam = await navigator.permissions.query({ name: 'camera' as PermissionName });
      result.camera = cam.state === 'prompt' ? 'default' : (cam.state as SinglePermStatus);
    } catch {
      result.camera = 'default';
    }
  }

  // Nearby devices (Bluetooth / Hotspot local discovery)
  try {
    if (localStorage.getItem(STORAGE_NEARBY_GRANTED) === '1') {
      result.nearby = 'granted';
    } else if (typeof navigator !== 'undefined') {
      result.nearby = 'default';
    }
  } catch {
    result.nearby = 'default';
  }

  return result;
}

export async function requestNotificationPermission(): Promise<SinglePermStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    await registerFinoServiceWorker();
    const res = await Notification.requestPermission();
    return res as SinglePermStatus;
  } catch {
    return Notification.permission as SinglePermStatus;
  }
}

export async function requestMicPermission(): Promise<SinglePermStatus> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'unsupported';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    stream.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    return name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'denied' : 'default';
  }
}

export async function requestCameraPermission(): Promise<SinglePermStatus> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'unsupported';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    });
    stream.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    return name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'denied' : 'default';
  }
}

export async function requestMicAndCameraPermission(): Promise<{
  microphone: SinglePermStatus;
  camera: SinglePermStatus;
}> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { microphone: 'unsupported', camera: 'unsupported' };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    });
    const hasAudio = stream.getAudioTracks().length > 0;
    const hasVideo = stream.getVideoTracks().length > 0;
    stream.getTracks().forEach((t) => t.stop());
    return {
      microphone: hasAudio ? 'granted' : 'denied',
      camera: hasVideo ? 'granted' : 'denied',
    };
  } catch {
    // Try individually in case only one device exists or one permission was blocked
    const mic = await requestMicPermission();
    const cam = await requestCameraPermission();
    return { microphone: mic, camera: cam };
  }
}

export async function requestNearbyPermission(openBluetoothPicker = false): Promise<SinglePermStatus> {
  try {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice?: (opts: { acceptAllDevices: boolean }) => Promise<unknown>;
        getAvailability?: () => Promise<boolean>;
      };
    };
    if (openBluetoothPicker && nav.bluetooth?.requestDevice) {
      try {
        await nav.bluetooth.requestDevice({ acceptAllDevices: true });
      } catch (err) {
        const msg = err instanceof Error ? err.name : '';
        if (msg === 'SecurityError') {
          return 'denied';
        }
        // User cancelling device picker still means browser supports Bluetooth; keep local discovery enabled
      }
    }
    localStorage.setItem(STORAGE_NEARBY_GRANTED, '1');
    return 'granted';
  } catch {
    return 'default';
  }
}

export interface BackgroundNotificationOptions {
  title: string;
  body: string;
  tag?: string;
  room?: string;
  icon?: string;
  force?: boolean;
}

export async function showBackgroundNotification(opts: BackgroundNotificationOptions): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const isAppHidden = document.hidden || !document.hasFocus();
  if (!opts.force && !isAppHidden) return false;

  const notifOptions: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body: opts.body,
    icon: opts.icon || '/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png',
    badge: '/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png',
    tag: opts.tag || (opts.room ? `fino_msg_${opts.room}` : 'fino_msg'),
    renotify: true,
    vibrate: [120, 60, 120],
    data: { room: opts.room || '' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration('/')) || (await navigator.serviceWorker.ready);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(opts.title, notifOptions);
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    const n = new Notification(opts.title, notifOptions);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
