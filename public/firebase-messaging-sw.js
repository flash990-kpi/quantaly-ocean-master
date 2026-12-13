// Quantaly PWA Service Worker for background notifications
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Nuova Notifica Quantaly',
    body: 'Hai un nuovo aggiornamento sulla piattaforma.',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: parsed?.notification?.title || parsed?.title || payload.title,
        body: parsed?.notification?.body || parsed?.body || payload.body,
      };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/unnamed_edited (1).png',
      badge: '/unnamed_edited (1).png',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0 && 'focus' in clients[0]) {
        return clients[0].focus();
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});
