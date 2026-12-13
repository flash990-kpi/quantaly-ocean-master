import { APP_LOGO_PATH } from '@/config/defaults';

export interface NativeNotificationOptions {
  title: string;
  body: string;
  tag?: string;
  icon?: string;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'default') {
    try {
      return await Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }
  return Notification.permission;
}

export async function dispatchNativeNotification({
  title,
  body,
  tag,
  icon = APP_LOGO_PATH,
}: NativeNotificationOptions): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return false;
    }
  }

  if (permission !== 'granted') {
    return false;
  }

  const notifTag = tag || `quantaly-${Date.now()}`;

  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body,
        icon,
        badge: icon,
        tag: notifTag,
        data: { date: Date.now() },
      });
      return true;
    } catch {
      // Fallback to standard Notification constructor below
    }
  }

  try {
    new Notification(title, { body, icon, badge: icon, tag: notifTag });
    return true;
  } catch {
    return false;
  }
}

export function registerPwaServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('/firebase-messaging-sw.js')
    .catch((err) => {
      console.warn('[Quantaly PWA] Service Worker registration notice:', err);
    });
}
