/* FinoMessage Service Worker — Background Notifications & Click Routing */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetRoom = data.room || '';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if (targetRoom) {
            client.postMessage({ type: 'fino_open_room', room: targetRoom });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        const url = targetRoom ? `/?room=${encodeURIComponent(targetRoom)}` : '/';
        return self.clients.openWindow(url);
      }
      return undefined;
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = { title: 'FinoMessage', body: 'Tienes un nuevo mensaje', room: '' };
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png',
      badge: '/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png',
      tag: payload.room ? `fino_msg_${payload.room}` : 'fino_push',
      renotify: true,
      vibrate: [120, 60, 120],
      data: { room: payload.room },
    })
  );
});
