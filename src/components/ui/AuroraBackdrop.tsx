'use client';

import React, { useEffect, useState } from 'react';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import type { AuroraScope, NeuroSettings } from '@/types';

export interface AuroraConfig {
  enabled: boolean;
  scope: AuroraScope;
  primaryColor: string;
  secondaryColor: string;
  scale: number; // 60 - 160 (%)
  intensity: number; // 10 - 100 (%)
}

const AURORA_STORAGE_KEY = 'quantaly_aurora_prefs';

export function extractAuroraConfig(settings?: Partial<NeuroSettings> | null): AuroraConfig {
  const s = settings ?? DEFAULT_NEURO_SETTINGS;
  return {
    enabled: s.auroraEnabled !== false && !s.reducedMotion,
    scope: s.auroraScope === 'full-site' ? 'full-site' : 'cards',
    primaryColor: s.auroraPrimaryColor || DEFAULT_NEURO_SETTINGS.auroraPrimaryColor || '#FF6B2B',
    secondaryColor:
      s.auroraSecondaryColor || DEFAULT_NEURO_SETTINGS.auroraSecondaryColor || '#38BDF8',
    scale: Math.max(60, Math.min(160, s.auroraScale ?? DEFAULT_NEURO_SETTINGS.auroraScale ?? 100)),
    intensity: Math.max(
      10,
      Math.min(100, s.auroraIntensity ?? DEFAULT_NEURO_SETTINGS.auroraIntensity ?? 48)
    ),
  };
}

function syncAuroraScopeAttr(config: AuroraConfig): void {
  if (typeof document === 'undefined') return;
  const activeFull = config.enabled && config.scope === 'full-site';
  document.documentElement.setAttribute('data-aurora-scope', activeFull ? 'full-site' : 'cards');
}

export function saveLocalAuroraConfig(config: AuroraConfig): void {
  syncAuroraScopeAttr(config);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AURORA_STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent('quantaly-aurora-change', { detail: config }));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalAuroraConfig(): AuroraConfig {
  if (typeof window === 'undefined') {
    return extractAuroraConfig(DEFAULT_NEURO_SETTINGS);
  }
  try {
    const raw = window.localStorage.getItem(AURORA_STORAGE_KEY);
    if (!raw) return extractAuroraConfig(DEFAULT_NEURO_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<AuroraConfig>;
    return {
      enabled: parsed.enabled !== false,
      scope: parsed.scope === 'full-site' ? 'full-site' : 'cards',
      primaryColor: parsed.primaryColor || '#FF6B2B',
      secondaryColor: parsed.secondaryColor || '#38BDF8',
      scale: Math.max(60, Math.min(160, Number(parsed.scale) || 100)),
      intensity: Math.max(10, Math.min(100, Number(parsed.intensity) || 48)),
    };
  } catch {
    return extractAuroraConfig(DEFAULT_NEURO_SETTINGS);
  }
}

export function useAuroraConfig() {
  const [mounted, setMounted] = useState(false);
  const [config, setConfig] = useState<AuroraConfig>(() =>
    extractAuroraConfig(DEFAULT_NEURO_SETTINGS)
  );

  useEffect(() => {
    const initial = loadLocalAuroraConfig();
    setConfig(initial);
    syncAuroraScopeAttr(initial);
    setMounted(true);
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<AuroraConfig>;
      const next = custom.detail || loadLocalAuroraConfig();
      setConfig(next);
      syncAuroraScopeAttr(next);
    };
    window.addEventListener('quantaly-aurora-change', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('quantaly-aurora-change', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const toggleScope = () => {
    const current = loadLocalAuroraConfig();
    const nextScope: AuroraScope = current.scope === 'full-site' ? 'cards' : 'full-site';
    const next: AuroraConfig = {
      ...current,
      enabled: true,
      scope: nextScope,
    };
    setConfig(next);
    saveLocalAuroraConfig(next);
    return nextScope;
  };

  return { config, mounted, toggleScope };
}

interface AuroraBackdropProps {
  variant?: 'hero' | 'header' | 'card' | 'preview' | 'fullscreen';
  overrideConfig?: Partial<AuroraConfig>;
  className?: string;
}

/**
 * Calm Aurora Borealis backdrop for focal headers, hero cards, key panels, or the entire site canvas.
 * Respects user toggle, scope ('cards' vs 'full-site'), colors, scale, intensity, and prefers-reduced-motion.
 */
export default function AuroraBackdrop({
  variant = 'header',
  overrideConfig,
  className = '',
}: AuroraBackdropProps) {
  const { config: stored, mounted } = useAuroraConfig();

  const enabled = overrideConfig?.enabled ?? stored.enabled;
  if (!mounted || !enabled) return null;

  const primary = overrideConfig?.primaryColor ?? stored.primaryColor;
  const secondary = overrideConfig?.secondaryColor ?? stored.secondaryColor;
  const scalePct = Math.max(60, Math.min(160, overrideConfig?.scale ?? stored.scale));
  const intensityPct = Math.max(10, Math.min(100, overrideConfig?.intensity ?? stored.intensity));

  const scaleFactor = scalePct / 100;
  const baseOpacity =
    variant === 'fullscreen'
      ? Math.min(0.42, (intensityPct / 100) * 0.44)
      : variant === 'preview'
        ? Math.min(0.85, (intensityPct / 100) * 0.85)
        : variant === 'hero'
          ? Math.min(0.68, (intensityPct / 100) * 0.62)
          : Math.min(0.55, (intensityPct / 100) * 0.5);

  const positioning =
    variant === 'fullscreen'
      ? 'fixed inset-0 z-0'
      : 'absolute inset-0 z-0';

  return (
    <div
      aria-hidden="true"
      className={`aurora-backdrop-root ${variant === 'fullscreen' ? 'aurora-fullscreen-root' : ''} pointer-events-none ${positioning} overflow-hidden select-none ${className}`}
      style={
        {
          '--aurora-primary': primary,
          '--aurora-secondary': secondary,
          '--aurora-scale': String(scaleFactor),
          opacity: baseOpacity,
        } as React.CSSProperties
      }
    >
      {/* Primary soft radial ribbon */}
      <div
        className={`aurora-blob-a absolute rounded-full blur-3xl ${
          variant === 'fullscreen'
            ? '-top-[20%] -left-[15%] w-[75vw] h-[75vh]'
            : '-top-1/2 -left-1/4 w-[82%] h-[165%]'
        }`}
        style={{
          background: `radial-gradient(ellipse at 40% 45%, ${primary} 0%, transparent 68%)`,
        }}
      />

      {/* Secondary cool/complementary drift ribbon */}
      <div
        className={`aurora-blob-b absolute rounded-full blur-3xl ${
          variant === 'fullscreen'
            ? '-bottom-[22%] -right-[12%] w-[72vw] h-[72vh]'
            : '-bottom-1/2 -right-1/4 w-[78%] h-[160%]'
        }`}
        style={{
          background: `radial-gradient(ellipse at 60% 55%, ${secondary} 0%, transparent 68%)`,
        }}
      />

      {/* Subtle central veil tying both tones together */}
      <div
        className="aurora-veil absolute inset-0 opacity-45 blur-2xl"
        style={{
          background: `linear-gradient(115deg, transparent 10%, ${primary}44 42%, ${secondary}44 68%, transparent 92%)`,
        }}
      />
    </div>
  );
}

/**
 * Mounts the full-viewport ambient Aurora Borealis canvas when the user opts into
 * 'full-site' scope (via header toggle or Accessibility Settings).
 */
export function GlobalAuroraCanvas() {
  const { config, mounted } = useAuroraConfig();
  if (!mounted || !config.enabled || config.scope !== 'full-site') return null;
  return <AuroraBackdrop variant="fullscreen" />;
}
