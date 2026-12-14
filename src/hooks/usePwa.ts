'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PwaPlatform =
  | 'ios'
  | 'android'
  | 'desktop-chromium'
  | 'desktop-safari'
  | 'desktop-other';

export type PwaInstallState = 'idle' | 'prompting' | 'installed' | 'dismissed';

export interface UsePwaResult {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  platform: PwaPlatform;
  platformLabel: string;
  installState: PwaInstallState;
  isOnline: boolean;
  updateAvailable: boolean;
  promptInstall: () => Promise<boolean>;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  clearOfflineCache: () => Promise<void>;
  shareNative: (payload: { title: string; text: string; url?: string }) => Promise<boolean>;
}

// Module-level shared store so navigating between tabs/pages never loses the captured install prompt
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedInstalled = false;
let globalListenersBound = false;
const promptSubscribers = new Set<() => void>();

function notifyPromptSubscribers() {
  promptSubscribers.forEach((fn) => fn());
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
  );
}

function detectPlatform(): { platform: PwaPlatform; label: string; isIOS: boolean } {
  if (typeof window === 'undefined') {
    return { platform: 'desktop-other', label: 'Desktop', isIOS: false };
  }
  const ua = window.navigator.userAgent || '';
  const isTouchMac =
    /Macintosh/i.test(ua) &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  const isIOS = (/iPad|iPhone|iPod/i.test(ua) && !('MSStream' in window)) || isTouchMac;

  if (isIOS) {
    return { platform: 'ios', label: 'iPhone / iPad', isIOS: true };
  }
  if (/Android/i.test(ua)) {
    return { platform: 'android', label: 'Android', isIOS: false };
  }
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Brave/i.test(ua);
  if (isSafari) {
    return { platform: 'desktop-safari', label: 'Mac Safari', isIOS: false };
  }
  if (/Chrome|Chromium|Edg|OPR|Brave/i.test(ua)) {
    return { platform: 'desktop-chromium', label: 'Desktop', isIOS: false };
  }
  return { platform: 'desktop-other', label: 'Browser Desktop', isIOS: false };
}

function ensureGlobalPwaListeners() {
  if (typeof window === 'undefined' || globalListenersBound) return;
  globalListenersBound = true;
  sharedInstalled = detectStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptSubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedInstalled = true;
    sharedDeferredPrompt = null;
    notifyPromptSubscribers();
  });

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', (ev) => {
      if (ev.matches) {
        sharedInstalled = true;
        sharedDeferredPrompt = null;
        notifyPromptSubscribers();
      }
    });
  }
}

export function usePwa(): UsePwaResult {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => sharedInstalled);
  const [platformInfo, setPlatformInfo] = useState<{
    platform: PwaPlatform;
    label: string;
    isIOS: boolean;
  }>({ platform: 'desktop-other', label: 'Desktop', isIOS: false });
  const [installState, setInstallState] = useState<PwaInstallState>('idle');
  const [isOnline, setIsOnline] = useState(true);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const userApprovedReloadRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    ensureGlobalPwaListeners();

    const syncFromShared = () => {
      const standaloneNow = sharedInstalled || detectStandalone();
      setIsInstalled(standaloneNow);
      setDeferredPrompt(sharedDeferredPrompt);
      if (standaloneNow) {
        setInstallState('installed');
      }
    };

    syncFromShared();
    promptSubscribers.add(syncFromShared);

    setPlatformInfo(detectPlatform());
    setIsOnline(window.navigator.onLine);

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // Register unified Service Worker with safe, opt-in update flow
    let onControllerChange: (() => void) | null = null;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          if (registration.waiting) {
            waitingWorkerRef.current = registration.waiting;
            setUpdateAvailable(true);
          }

          registration.addEventListener('updatefound', () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                waitingWorkerRef.current = installing;
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch(() => {
          // Ignore SW registration errors in restricted iframe sandboxes
        });

      onControllerChange = () => {
        if (userApprovedReloadRef.current) {
          userApprovedReloadRef.current = false;
          window.location.reload();
        }
      };
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    return () => {
      promptSubscribers.delete(syncFromShared);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (onControllerChange && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    const activePrompt = sharedDeferredPrompt || deferredPrompt;
    if (!activePrompt) return false;
    try {
      setInstallState('prompting');
      await activePrompt.prompt();
      const choice = await activePrompt.userChoice;
      sharedDeferredPrompt = null;
      setDeferredPrompt(null);
      notifyPromptSubscribers();
      if (choice.outcome === 'accepted') {
        sharedInstalled = true;
        setIsInstalled(true);
        setInstallState('installed');
        notifyPromptSubscribers();
        return true;
      }
      setInstallState('dismissed');
      return false;
    } catch {
      setInstallState('idle');
      return false;
    }
  }, [deferredPrompt]);

  const applyUpdate = useCallback(() => {
    const waiting = waitingWorkerRef.current;
    if (waiting) {
      userApprovedReloadRef.current = true;
      waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  const clearOfflineCache = useCallback(async () => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHE' });
    }
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  }, []);

  const shareNative = useCallback(
    async (payload: { title: string; text: string; url?: string }): Promise<boolean> => {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share(payload);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    },
    []
  );

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS: platformInfo.isIOS,
    platform: platformInfo.platform,
    platformLabel: platformInfo.label,
    installState,
    isOnline,
    updateAvailable,
    promptInstall,
    applyUpdate,
    dismissUpdate,
    clearOfflineCache,
    shareNative,
  };
}
