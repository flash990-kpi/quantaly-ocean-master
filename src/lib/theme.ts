'use client';

import { useEffect, useState, useCallback } from 'react';
import type { ThemeAppearance } from '@/types';

const THEME_STORAGE_KEY = 'quantaly_theme_appearance_v1';
const THEME_EVENT_NAME = 'quantaly-theme-change';

export function getStoredThemeAppearance(): ThemeAppearance {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'daylight' || saved === 'dark') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function applyThemeAppearance(mode: ThemeAppearance): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'daylight') {
    root.classList.remove('dark');
    root.classList.add('daylight');
    root.setAttribute('data-theme', 'daylight');
  } else {
    root.classList.remove('daylight');
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
  }

  // Keep mobile browser status bar color aligned with canvas
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'daylight' ? '#FBFBFD' : '#000000');
  }
}

export function setThemeAppearance(mode: ThemeAppearance): void {
  applyThemeAppearance(mode);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    window.dispatchEvent(new CustomEvent(THEME_EVENT_NAME, { detail: mode }));
  } catch {
    // ignore storage errors
  }
}

export function useThemeAppearance() {
  const [theme, setTheme] = useState<ThemeAppearance>('dark');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initial = getStoredThemeAppearance();
    setTheme(initial);
    applyThemeAppearance(initial);
    setMounted(true);

    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<ThemeAppearance>;
      const next = custom.detail === 'daylight' || custom.detail === 'dark'
        ? custom.detail
        : getStoredThemeAppearance();
      setTheme(next);
      applyThemeAppearance(next);
    };

    window.addEventListener(THEME_EVENT_NAME, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(THEME_EVENT_NAME, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeAppearance = theme === 'dark' ? 'daylight' : 'dark';
    setTheme(next);
    setThemeAppearance(next);
  }, [theme]);

  const updateTheme = useCallback((next: ThemeAppearance) => {
    setTheme(next);
    setThemeAppearance(next);
  }, []);

  return {
    theme,
    isDaylight: mounted && theme === 'daylight',
    mounted,
    toggleTheme,
    setTheme: updateTheme,
  };
}
