importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSy_YOUR_API_KEY_PLACEHOLDER",
  projectId: "ai-studio-quantaly-6932ce6a-8b96-4b1b-99f9-fe2a8e62d264",
  messagingSenderId: "9876543210"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  
  const notificationTitle = payload.notification?.title || 'Nuova Notifica Quantaly';
  const notificationOptions = {
    body: payload.notification?.body || 'Hai un nuovo aggiornamento sulla piattaforma.',
    icon: '/icons/quantaly-192.png',
    badge: '/icons/quantaly-badge.png',
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
