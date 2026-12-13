'use client';

import React, { useEffect, useState } from 'react';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import type { NeuroSettings } from '@/types';

export interface AuroraConfig {
  enabled: boolean;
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

export function saveLocalAuroraConfig(config: AuroraConfig): void {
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
      primaryColor: parsed.primaryColor || '#FF6B2B',
      secondaryColor: parsed.secondaryColor || '#38BDF8',
      scale: Math.max(60, Math.min(160, Number(parsed.scale) || 100)),
      intensity: Math.max(10, Math.min(100, Number(parsed.intensity) || 48)),
    };
  } catch {
    return extractAuroraConfig(DEFAULT_NEURO_SETTINGS);
  }
}

interface AuroraBackdropProps {
  variant?: 'hero' | 'header' | 'card' | 'preview';
  overrideConfig?: Partial<AuroraConfig>;
  className?: string;
}

/**
 * Calm, localized Aurora Borealis backdrop for focal headers, hero cards, and key panels.
 * Respects user toggle, color customization, scale, intensity, and prefers-reduced-motion.
 */
export default function AuroraBackdrop({
  variant = 'header',
  overrideConfig,
  className = '',
}: AuroraBackdropProps) {
  const [mounted, setMounted] = useState(false);
  const [stored, setStored] = useState<AuroraConfig>(() =>
    extractAuroraConfig(DEFAULT_NEURO_SETTINGS)
  );

  useEffect(() => {
    setStored(loadLocalAuroraConfig());
    setMounted(true);
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<AuroraConfig>;
      if (custom.detail) {
        setStored(custom.detail);
      } else {
        setStored(loadLocalAuroraConfig());
      }
    };
    window.addEventListener('quantaly-aurora-change', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('quantaly-aurora-change', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const enabled = overrideConfig?.enabled ?? stored.enabled;
  if (!mounted || !enabled) return null;

  const primary = overrideConfig?.primaryColor ?? stored.primaryColor;
  const secondary = overrideConfig?.secondaryColor ?? stored.secondaryColor;
  const scalePct = Math.max(60, Math.min(160, overrideConfig?.scale ?? stored.scale));
  const intensityPct = Math.max(10, Math.min(100, overrideConfig?.intensity ?? stored.intensity));

  const scaleFactor = scalePct / 100;
  // Keep opacity calm and never distracting over dark obsidian surfaces
  const baseOpacity =
    variant === 'preview'
      ? Math.min(0.85, (intensityPct / 100) * 0.85)
      : variant === 'hero'
        ? Math.min(0.68, (intensityPct / 100) * 0.62)
        : Math.min(0.55, (intensityPct / 100) * 0.5);

  return (
    <div
      aria-hidden="true"
      className={`aurora-backdrop-root pointer-events-none absolute inset-0 overflow-hidden select-none z-0 ${className}`}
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
        className="aurora-blob-a absolute -top-1/2 -left-1/4 w-[82%] h-[165%] rounded-full blur-3xl"
        style={{
          background: `radial-gradient(ellipse at 40% 45%, ${primary} 0%, transparent 68%)`,
        }}
      />

      {/* Secondary cool/complementary drift ribbon */}
      <div
        className="aurora-blob-b absolute -bottom-1/2 -right-1/4 w-[78%] h-[160%] rounded-full blur-3xl"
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
