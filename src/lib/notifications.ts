import { APP_LOGO_PATH } from '@/config/defaults';
import type { AppTabId } from '@/types';

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export interface NativeNotificationOptions {
  title: string;
  body: string;
  tag?: string;
  icon?: string;
  targetTab?: AppTabId;
  onClick?: () => void;
  silent?: boolean;
}

const SOUND_PREF_KEY = 'quantaly_notif_sound_v1';

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isNotificationSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(SOUND_PREF_KEY);
    return val !== '0';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/**
 * Plays a gentle, low-volume two-tone confirmation chime using Web Audio API.
 * Respects user preference and silently no-ops if browser autoplay policy blocks audio.
 */
export function playNotificationChime(): void {
  if (typeof window === 'undefined' || !isNotificationSoundEnabled()) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.11); // A5

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
    osc.onended = () => {
      void ctx.close().catch(() => undefined);
    };
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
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

/**
 * Dispatches an OS / PWA native notification branded with the official Quantaly app logo (/pwa-192.png).
 * Uses Service Worker `showNotification` when available (required on Android/iOS PWA),
 * falling back cleanly to the standard `Notification` constructor on desktop browsers.
 */
export async function dispatchNativeNotification({
  title,
  body,
  tag,
  icon = APP_LOGO_PATH,
  targetTab,
  onClick,
  silent = false,
}: NativeNotificationOptions): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  if (Notification.permission !== 'granted') {
    return false;
  }

  const notifTag = tag || `quantaly-${Date.now()}`;
  const targetUrl = targetTab ? `/?tab=${encodeURIComponent(targetTab)}` : '/';

  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon,
          badge: icon,
          tag: notifTag,
          silent,
          data: {
            url: targetUrl,
            tab: targetTab || 'dashboard',
            date: Date.now(),
          },
        });
        return true;
      }
    } catch {
      // Fallback to standard Notification constructor below
    }
  }

  try {
    const notif = new Notification(title, {
      body,
      icon,
      badge: icon,
      tag: notifTag,
      silent,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus error inside sandboxed iframe
      }
      notif.close();
      if (onClick) {
        onClick();
      }
    };
    return true;
  } catch {
    return false;
  }
}

export function registerPwaServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('/sw.js')
    .catch((err) => {
      console.warn('[Quantaly PWA] Service Worker registration notice:', err);
    });
}
