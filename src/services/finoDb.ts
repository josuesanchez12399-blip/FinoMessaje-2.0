import type { CustomSticker } from '../types';

const DB_NAME = 'FinoMessageOfflineDB';
const DB_VER = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const activeMediaUrls = new Map<string, string>();

function openDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('stickers')) {
        db.createObjectStore('stickers', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return dbPromise;
}

function createMediaUrl(key: string, buffer: ArrayBuffer, type: string): string {
  const prev = activeMediaUrls.get(key);
  if (prev) {
    try {
      URL.revokeObjectURL(prev);
    } catch {
      // ignore revoke errors
    }
  }
  const url = URL.createObjectURL(new Blob([buffer], { type }));
  activeMediaUrls.set(key, url);
  return url;
}

export const FinoDB = {
  async getKV<T = unknown>(key: string): Promise<T | null> {
    const db = await openDB();
    if (!db) {
      try {
        const raw = localStorage.getItem('fino_kv_' + key);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        return null;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('kv', 'readonly');
        const req = tx.objectStore('kv').get(key);
        req.onsuccess = () => resolve((req.result as T) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  },

  async setKV(key: string, val: unknown): Promise<void> {
    const db = await openDB();
    if (!db) {
      try {
        localStorage.setItem('fino_kv_' + key, JSON.stringify(val));
      } catch {
        // ignore quota errors
      }
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async deleteKV(key: string): Promise<void> {
    const db = await openDB();
    if (!db) {
      try {
        localStorage.removeItem('fino_kv_' + key);
      } catch {
        // ignore
      }
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async deleteRoomData(room: string): Promise<void> {
    await Promise.all([
      this.deleteKV(`room_msgs_${room}`),
      this.deleteKV(`room_pin_${room}`),
      this.deleteKV(`room_deleted_${room}`),
    ]);
  },

  async getStickers(): Promise<CustomSticker[]> {
    const db = await openDB();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('stickers', 'readonly');
        const req = tx.objectStore('stickers').getAll();
        req.onsuccess = () => resolve((req.result as CustomSticker[]) || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  },

  async saveSticker(stickerObj: CustomSticker): Promise<void> {
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('stickers', 'readwrite');
        tx.objectStore('stickers').put(stickerObj);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async deleteSticker(id: string): Promise<void> {
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('stickers', 'readwrite');
        tx.objectStore('stickers').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async saveMediaBlob(key: string, file: File | Blob): Promise<string> {
    const buffer = await file.arrayBuffer();
    const mimeType = file.type || 'video/mp4';
    await this.setKV(`media_${key}`, { buffer, type: mimeType });
    return createMediaUrl(key, buffer, mimeType);
  },

  async getMediaUrl(key: string): Promise<string> {
    const existing = activeMediaUrls.get(key);
    if (existing) return existing;
    const rec = (await FinoDB.getKV(`media_${key}`)) as {
      buffer?: ArrayBuffer;
      type?: string;
    } | null;
    if (rec && rec.buffer) {
      return createMediaUrl(key, rec.buffer, rec.type || 'video/mp4');
    }
    return '';
  },

  async deleteMedia(key: string): Promise<void> {
    const prev = activeMediaUrls.get(key);
    if (prev) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        // ignore
      }
      activeMediaUrls.delete(key);
    }
    await this.setKV(`media_${key}`, null);
  },

  async clearAll(): Promise<void> {
    activeMediaUrls.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    });
    activeMediaUrls.clear();

    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('fino_kv_')) toRemove.push(k);
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }

    const db = await openDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const storeNames: string[] = [];
        if (db.objectStoreNames.contains('kv')) storeNames.push('kv');
        if (db.objectStoreNames.contains('stickers')) storeNames.push('stickers');
        if (!storeNames.length) {
          resolve();
          return;
        }
        const tx = db.transaction(storeNames, 'readwrite');
        storeNames.forEach((name) => tx.objectStore(name).clear());
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  },
};
