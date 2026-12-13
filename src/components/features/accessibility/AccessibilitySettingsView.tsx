'use client';

import React, { useEffect, useState } from 'react';
import {
  Sliders,
  Volume2,
  Save,
  Check,
  Sparkles,
  Eye,
  RotateCcw,
  Type,
  Palette,
  Sun,
  Moon,
  LayoutGrid,
  Maximize2,
} from 'lucide-react';
import { userService } from '@/services/userService';
import { AURORA_PRESETS, DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import { useToast } from '@/context/ToastContext';
import AuroraBackdrop, {
  extractAuroraConfig,
  loadLocalAuroraConfig,
  saveLocalAuroraConfig,
} from '@/components/ui/AuroraBackdrop';
import { useThemeAppearance } from '@/lib/theme';
import { syllabifyItalianWord } from '@/lib/italianSyllabifier';
import type {
  AccessibleFontFamily,
  AuroraPresetId,
  AuroraScope,
  ContrastMode,
  IrlenOverlayMode,
  NeuroSettings,
  NeutralVisualProfileId,
  UserProfile,
} from '@/types';

interface AccessibilitySettingsViewProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
}

interface BesPreset {
  id: NeutralVisualProfileId;
  label: string;
  summary: string;
  values: NeuroSettings;
}

const BES_PRESETS: BesPreset[] = [
  {
    id: 'standard',
    label: 'Profilo Standard',
    summary: 'Impostazioni visive predefinite bilanciate',
    values: { ...DEFAULT_NEURO_SETTINGS, visualProfileId: 'standard' },
  },
  {
    id: 'high-readability',
    label: 'Alta Leggibilità',
    summary: 'OpenDyslexic, lettere speculari b/d/p/q, sillabazione e spaziatura ampia',
    values: {
      ...DEFAULT_NEURO_SETTINGS,
      visualProfileId: 'high-readability',
      dyslexicFont: true,
      fontFamily: 'dyslexic',
      fontScale: 112,
      letterSpacing: 0.08,
      wordSpacing: 0.18,
      lineHeight: 1.9,
      contrastMode: 'sepia',
      colorOverlay: 'warm-cream',
      letterInversionHighlight: true,
      bionicReading: false,
      syllabification: true,
      readingLineMask: true,
      ttsRate: 0.85,
      ttsPitch: 1.0,
      focusHighlight: true,
    },
  },
  {
    id: 'focus-assist',
    label: 'Focus & Concentrazione',
    summary: 'Lexend, Bionic Reading, righello di lettura e animazioni ridotte',
    values: {
      ...DEFAULT_NEURO_SETTINGS,
      visualProfileId: 'focus-assist',
      dyslexicFont: false,
      fontFamily: 'lexend',
      fontScale: 106,
      letterSpacing: 0.04,
      wordSpacing: 0.1,
      lineHeight: 1.75,
      contrastMode: 'glow-dark',
      colorOverlay: 'calm-blue',
      readingLineMask: true,
      bionicReading: true,
      reducedMotion: true,
      focusHighlight: true,
      ttsRate: 1.0,
      ttsPitch: 1.0,
    },
  },
  {
    id: 'high-contrast',
    label: 'Alto Contrasto & Ingrandimento',
    summary: 'Atkinson Hyperlegible, scala 130%, alto contrasto WCAG AA',
    values: {
      ...DEFAULT_NEURO_SETTINGS,
      visualProfileId: 'high-contrast',
      dyslexicFont: false,
      fontFamily: 'atkinson',
      fontScale: 130,
      letterSpacing: 0.06,
      wordSpacing: 0.14,
      lineHeight: 1.9,
      contrastMode: 'high-contrast',
      colorOverlay: 'none',
      focusHighlight: true,
      reducedMotion: true,
      ttsRate: 0.9,
      ttsPitch: 1.0,
    },
  },
];

const FONT_OPTIONS: Array<{ id: AccessibleFontFamily; label: string; hint: string }> = [
  { id: 'default', label: 'Standard', hint: 'Plus Jakarta Sans' },
  { id: 'dyslexic', label: 'OpenDyslexic', hint: 'Alta leggibilità DSA' },
  { id: 'lexend', label: 'Lexend', hint: 'Fluidità lettura' },
  { id: 'atkinson', label: 'Atkinson', hint: 'Caratteri distinti' },
];

const CONTRAST_OPTIONS: Array<{ id: ContrastMode; label: string }> = [
  { id: 'glow-dark', label: 'Ossidiana' },
  { id: 'high-contrast', label: 'Alto contrasto' },
  { id: 'sepia', label: 'Seppia' },
  { id: 'soft-cream', label: 'Crema tenue' },
  { id: 'monochrome', label: 'Monocromatico' },
];

const IRLEN_OPTIONS: Array<{ id: IrlenOverlayMode; label: string; swatch: string }> = [
  { id: 'none', label: 'Nessuno', swatch: 'bg-[#141518]' },
  { id: 'warm-cream', label: 'Crema', swatch: 'bg-[#FFECC8]' },
  { id: 'soft-yellow', label: 'Giallo tenue', swatch: 'bg-[#FEF08A]' },
  { id: 'calm-blue', label: 'Azzurro calmo', swatch: 'bg-[#38BDF8]' },
  { id: 'mint-green', label: 'Menta', swatch: 'bg-[#6EE7B7]' },
];

function renderPreviewText(
  text: string,
  bionicReading: boolean,
  highlightSpecular: boolean,
  syllabification: boolean
): React.ReactNode {
  const colorMap: Record<string, string> = {
    b: 'text-[#38BDF8] font-bold',
    d: 'text-[#FF6B2B] font-bold',
    p: 'text-emerald-400 font-bold',
    q: 'text-rose-400 font-bold',
  };

  if (syllabification) {
    return text.split(/(\s+)/).map((token, idx) => {
      if (!token.trim()) return <React.Fragment key={idx}>{token}</React.Fragment>;
      const syllables = syllabifyItalianWord(token);
      return (
        <React.Fragment key={idx}>
          {syllables.map((syl, sIdx) => (
            <span
              key={sIdx}
              className={sIdx % 2 === 0 ? 'text-white font-semibold' : 'text-[#38BDF8]'}
            >
              {syl}
            </span>
          ))}
        </React.Fragment>
      );
    });
  }

  if (bionicReading) {
    return text.split(/(\s+)/).map((token, idx) => {
      if (!token.trim()) return <React.Fragment key={idx}>{token}</React.Fragment>;
      const splitPoint = Math.max(1, Math.ceil(token.length * 0.45));
      return (
        <React.Fragment key={idx}>
          <strong className="font-bold text-white">{token.slice(0, splitPoint)}</strong>
          <span className="text-[#CBD5E1]">{token.slice(splitPoint)}</span>
        </React.Fragment>
      );
    });
  }

  if (highlightSpecular) {
    return text.split('').map((ch, idx) => {
      const cls = colorMap[ch.toLowerCase()];
      return cls ? (
        <span key={idx} className={cls}>
          {ch}
        </span>
      ) : (
        <React.Fragment key={idx}>{ch}</React.Fragment>
      );
    });
  }

  return text;
}

export default function AccessibilitySettingsView({
  user,
  onUpdateUser,
}: AccessibilitySettingsViewProps) {
  const { toast } = useToast();
  const { theme, setTheme } = useThemeAppearance();
  const [settings, setSettings] = useState<NeuroSettings>({
    ...DEFAULT_NEURO_SETTINGS,
    ...(user.neuroSettings || {}),
  });
  const [saving, setSaving] = useState(false);

  // Keep Aurora scope synced when toggled from the top bar switcher
  useEffect(() => {
    const handleAuroraSync = () => {
      const local = loadLocalAuroraConfig();
      setSettings((prev) =>
        prev.auroraScope === local.scope && (prev.auroraEnabled !== false) === local.enabled
          ? prev
          : { ...prev, auroraScope: local.scope, auroraEnabled: local.enabled }
      );
    };
    window.addEventListener('quantaly-aurora-change', handleAuroraSync);
    return () => window.removeEventListener('quantaly-aurora-change', handleAuroraSync);
  }, []);

  // Apply every change immediately across the entire app for zero-friction BES/DSA tuning
  const applyPatch = (patch: Partial<NeuroSettings>) => {
    const next: NeuroSettings = {
      ...settings,
      ...patch,
    };
    if (patch.fontFamily) {
      next.dyslexicFont = patch.fontFamily === 'dyslexic';
    }
    setSettings(next);
    saveLocalAuroraConfig(extractAuroraConfig(next));
    onUpdateUser({ ...user, neuroSettings: next });
  };

  const applyPreset = (preset: BesPreset) => {
    setSettings(preset.values);
    saveLocalAuroraConfig(extractAuroraConfig(preset.values));
    onUpdateUser({ ...user, neuroSettings: preset.values });
    toast({
      title: `Profilo "${preset.label}" applicato`,
      description: 'Le modifiche sono già attive dal vivo. Premi Salva per conservarle sul cloud.',
      variant: 'info',
    });
  };

  const handleReset = () => {
    const base = { ...DEFAULT_NEURO_SETTINGS };
    setSettings(base);
    saveLocalAuroraConfig(extractAuroraConfig(base));
    onUpdateUser({ ...user, neuroSettings: base });
    toast({
      title: 'Impostazioni ripristinate',
      description: 'Tutti i parametri BES/DSA e Aurora sono tornati ai valori standard.',
      variant: 'info',
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const ok = await userService.updateNeuroSettings(user.uid, settings, user.isDemoUser);
      onUpdateUser({ ...user, neuroSettings: settings });
      toast({
        title: ok ? 'Profilo BES/DSA salvato su cloud' : 'Salvato nella sessione locale',
        description: 'Le tue preferenze saranno applicate automaticamente ad ogni accesso.',
        variant: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  const testVoice = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(
        'Sintesi vocale Quantaly calibrata. Velocità e tono regolati per facilitare lo studio quotidiano.'
      );
      u.lang = 'it-IT';
      u.rate = settings.ttsRate ?? 0.95;
      u.pitch = settings.ttsPitch ?? 1.0;
      window.speechSynthesis.speak(u);
    }
  };

  const previewFontClass =
    settings.fontFamily === 'dyslexic' || settings.dyslexicFont
      ? 'font-dyslexic'
      : settings.fontFamily === 'lexend'
        ? 'font-lexend-mode'
        : settings.fontFamily === 'atkinson'
          ? 'font-atkinson-mode'
          : '';

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="q-card-elevated relative overflow-hidden rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <AuroraBackdrop variant="header" overrideConfig={extractAuroraConfig(settings)} />
        <div className="relative z-10 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
            Motore Adattivo BES / DSA
          </p>
          <h2 className="font-display text-2xl font-bold text-[#F5F5F7] mt-1">
            Personalizzazione Interfaccia &amp; Accessibilità
          </h2>
          <p className="text-sm text-[#C7C7CC] mt-1">
            Ogni parametro modifica l’intera piattaforma in tempo reale per adattarsi al tuo stile
            visivo, cognitivo e di lettura.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[42px] px-3.5 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Ripristina</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Salvataggio...' : 'Salva nel profilo'}</span>
          </button>
        </div>
      </div>

      {/* Art. 9 GDPR & Art. 3 L. 170/2010 Privacy & Non-Diagnostic Safeguard */}
      <div className="p-4 rounded-2xl bg-[#0D0E10] border border-[#222429] text-xs text-[#CBD5E1] leading-relaxed">
        <strong className="text-white">Tutela dati particolari (Art. 9 GDPR) &amp; Legge 170/2010:</strong>{' '}
        Quantaly salva esclusivamente preferenze tipografiche e visive tecniche neutre (es.{' '}
        <span className="font-mono text-[#FF6B2B]">high-readability</span>,{' '}
        <span className="font-mono text-[#FF6B2B]">focus-assist</span>) senza mai registrare
        diagnosi cliniche o certificazioni sanitarie. Gli strumenti compensativi digitali supportano
        lo studio quotidiano (Art. 5 L. 170/2010 e Dir. MIUR 27/12/2012) e non sostituiscono la
        valutazione clinica riservata al SSN/ASL (Art. 3 L. 170/2010).
      </div>

      {/* One-Click Neutral Visual Presets */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#FF6B2B]" />
          <h3 className="font-display text-sm font-bold text-white">
            Profili Rapidi di Leggibilità e Comfort Visivo
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BES_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`text-left p-4 rounded-2xl bg-[#0D0E10] hover:bg-[#141518] border transition-colors space-y-1 ${
                settings.visualProfileId === preset.id
                  ? 'border-[#FF6B2B]'
                  : 'border-[#222429] hover:border-[#FF6B2B]/60'
              }`}
            >
              <p className="font-display text-sm font-bold text-white">{preset.label}</p>
              <p className="text-xs text-[#9A9DA6] leading-snug">{preset.summary}</p>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Typography & Spacing */}
        <section className="lg:col-span-6 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1E2026]">
            <Type className="w-4 h-4 text-[#FF6B2B]" />
            <h3 className="font-display text-base font-bold text-white">
              Tipografia & Spaziatura
            </h3>
          </div>

          {/* Font family */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#CBD5E1]">Famiglia di caratteri</p>
            <div className="grid grid-cols-2 gap-2">
              {FONT_OPTIONS.map((font) => {
                const active = (settings.fontFamily || 'default') === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => applyPatch({ fontFamily: font.id })}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                        : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{font.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#FF6B2B]" />}
                    </div>
                    <p className="text-[11px] text-[#6B6E77] mt-0.5">{font.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Typography Sliders */}
          <div className="space-y-4 pt-2 border-t border-[#1E2026]">
            <div>
              <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                <span>Dimensione globale testo</span>
                <span className="text-[#FF6B2B] font-semibold">{settings.fontScale ?? 100}%</span>
              </div>
              <input
                type="range"
                min={90}
                max={135}
                step={2}
                value={settings.fontScale ?? 100}
                onChange={(e) => applyPatch({ fontScale: Number(e.target.value) })}
                className="w-full accent-[#FF6B2B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                <span>Spaziatura lettere (tracking)</span>
                <span className="text-[#FF6B2B] font-semibold">
                  {settings.letterSpacing.toFixed(2)} em
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.2}
                step={0.01}
                value={settings.letterSpacing}
                onChange={(e) => applyPatch({ letterSpacing: Number(e.target.value) })}
                className="w-full accent-[#FF6B2B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                <span>Spaziatura tra parole</span>
                <span className="text-[#FF6B2B] font-semibold">
                  {(settings.wordSpacing ?? 0).toFixed(2)} em
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.4}
                step={0.02}
                value={settings.wordSpacing ?? 0}
                onChange={(e) => applyPatch({ wordSpacing: Number(e.target.value) })}
                className="w-full accent-[#FF6B2B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                <span>Interlinea</span>
                <span className="text-[#FF6B2B] font-semibold">
                  {settings.lineHeight.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={1.3}
                max={2.4}
                step={0.05}
                value={settings.lineHeight}
                onChange={(e) => applyPatch({ lineHeight: Number(e.target.value) })}
                className="w-full accent-[#FF6B2B]"
              />
            </div>
          </div>
        </section>

        {/* Column 2: Contrast, Irlen Overlays & Cognitive Aids */}
        <section className="lg:col-span-6 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1E2026]">
            <Palette className="w-4 h-4 text-[#FF6B2B]" />
            <h3 className="font-display text-base font-bold text-[#F5F5F7]">
              Tema, Contrasto, Filtri Irlen &amp; Supporto Cognitivo
            </h3>
          </div>

          {/* 1-Click Daylight / Carta vs Obsidian Dark Theme Switcher */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#CBD5E1]">
              Aspetto interfaccia (1 clic)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                  theme === 'dark'
                    ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                    : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Moon className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0" />
                    <span className="text-xs font-semibold text-white truncate">Obsidian Dark</span>
                  </div>
                  <p className="text-[11px] text-[#6B6E77] mt-0.5 truncate">Studio serale e focus</p>
                </div>
                {theme === 'dark' && <Check className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => setTheme('daylight')}
                className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                  theme === 'daylight'
                    ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                    : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0" />
                    <span className="text-xs font-semibold text-white truncate">Daylight / Carta</span>
                  </div>
                  <p className="text-[11px] text-[#6B6E77] mt-0.5 truncate">Luce diurna e classe</p>
                </div>
                {theme === 'daylight' && <Check className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0" />}
              </button>
            </div>
          </div>

          {/* Contrast mode */}
          <div className="space-y-2 pt-2 border-t border-[#1E2026]">
            <p className="text-xs font-medium text-[#CBD5E1]">Modalità cromatica</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CONTRAST_OPTIONS.map((mode) => {
                const active = settings.contrastMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => applyPatch({ contrastMode: mode.id })}
                    className={`py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                        : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Irlen Visual Stress Color Overlay */}
          <div className="space-y-2 pt-2 border-t border-[#1E2026]">
            <p className="text-xs font-medium text-[#CBD5E1]">
              Filtro cromatico Irlen (riduce lo stress visivo)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {IRLEN_OPTIONS.map((opt) => {
                const active = (settings.colorOverlay || 'none') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyPatch({ colorOverlay: opt.id })}
                    className={`p-2 rounded-xl border text-[11px] font-medium flex flex-col items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                        : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full border border-white/25 ${opt.swatch}`}
                    />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-3 pt-2 border-t border-[#1E2026]">
            {(
              [
                {
                  key: 'readingLineMask',
                  title: 'Righello di lettura segui-cursore',
                  desc: 'Oscura le righe fuori fuoco mantenendo illuminata la fascia attiva.',
                },
                {
                  key: 'letterInversionHighlight',
                  title: 'Evidenziazione lettere speculari (b / d / p / q)',
                  desc: 'Assegna colori distinti alle lettere facilmente confondibili.',
                },
                {
                  key: 'bionicReading',
                  title: 'Modalità Bionic Reading',
                  desc: 'Evidenzia in grassetto la parte iniziale delle parole per guidare lo sguardo.',
                },
                {
                  key: 'syllabification',
                  title: 'Sillabazione algoritmica italiana (Colori alternati)',
                  desc: 'Divide le parole in sillabe fonetiche bicolori nel lettore BES/DSA e nei PDF riconvertiti.',
                },
                {
                  key: 'focusHighlight',
                  title: 'Contorni focus ad alta visibilità',
                  desc: 'Evidenzia in rame acceso gli elementi selezionati da tastiera.',
                },
                {
                  key: 'reducedMotion',
                  title: 'Riduci tutte le animazioni',
                  desc: 'Elimina transizioni e movimenti per ridurre sovraccarico sensoriale.',
                },
              ] as Array<{ key: keyof NeuroSettings; title: string; desc: string }>
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-4 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-semibold text-white">{item.title}</p>
                  <p className="text-[11px] text-[#6B6E77] mt-0.5">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings[item.key])}
                  onChange={(e) => applyPatch({ [item.key]: e.target.checked })}
                  className="w-4 h-4 mt-0.5 accent-[#FF6B2B] shrink-0"
                />
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* Calm Aurora Borealis Customization (Cards or Full-Site) */}
      <section className="q-card-elevated rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E2026]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#FF6B2B]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                Aurora Boreale Calma (Card o Tutto lo Sfondo)
              </h3>
              <p className="text-xs text-[#C7C7CC]">
                Scegli se mantenere l’aurora solo dentro intestazioni e card oppure estenderla in
                modo continuo su tutto lo sfondo del sito.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer self-start sm:self-auto">
            <span className="text-xs font-semibold text-white">
              {settings.auroraEnabled !== false && !settings.reducedMotion ? 'Attiva' : 'Disattivata'}
            </span>
            <input
              type="checkbox"
              checked={settings.auroraEnabled !== false}
              onChange={(e) => applyPatch({ auroraEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#FF6B2B]"
            />
          </label>
        </div>

        {settings.reducedMotion && (
          <p className="text-xs text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-xl px-3.5 py-2.5">
            L’opzione &ldquo;Riduci tutte le animazioni&rdquo; è attiva: l’Aurora Boreale rimane
            automaticamente spenta per tutelare il comfort sensoriale.
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Controls */}
          <div className="lg:col-span-7 space-y-4">
            {/* Aurora Scope Selector: Cards-only vs Full-Site Background */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#CBD5E1]">Estensione dell’Aurora Boreale</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    {
                      id: 'cards' as AuroraScope,
                      label: 'Solo card e intestazioni',
                      desc: 'Sfondo pulito, aurora localizzata nei moduli principali',
                      Icon: LayoutGrid,
                    },
                    {
                      id: 'full-site' as AuroraScope,
                      label: 'Su tutto lo sfondo del sito',
                      desc: 'Bagliore continuo dietro l’intera piattaforma',
                      Icon: Maximize2,
                    },
                  ] as const
                ).map((option) => {
                  const active = (settings.auroraScope || 'cards') === option.id;
                  const Icon = option.Icon;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() =>
                        applyPatch({
                          auroraScope: option.id,
                          auroraEnabled: true,
                        })
                      }
                      className={`p-3 rounded-xl border text-left transition-colors flex items-start justify-between gap-2.5 ${
                        active
                          ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                          : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0" />
                          <span className="text-xs font-semibold text-white">{option.label}</span>
                        </div>
                        <p className="text-[11px] text-[#6B6E77] mt-0.5 leading-snug">
                          {option.desc}
                        </p>
                      </div>
                      {active && <Check className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#1E2026]">
              <p className="text-xs font-medium text-[#CBD5E1]">Preset cromatici rilassanti</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {AURORA_PRESETS.map((preset) => {
                  const active = (settings.auroraPreset || 'obsidian-copper') === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        applyPatch({
                          auroraPreset: preset.id as AuroraPresetId,
                          auroraPrimaryColor: preset.primary,
                          auroraSecondaryColor: preset.secondary,
                        })
                      }
                      className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                          : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{preset.label}</p>
                        <p className="text-[11px] text-[#6B6E77] truncate mt-0.5">
                          {preset.description}
                        </p>
                      </div>
                      <div className="flex items-center -space-x-1.5 flex-shrink-0">
                        <span
                          className="w-4 h-4 rounded-full border border-white/25"
                          style={{ backgroundColor: preset.primary }}
                        />
                        <span
                          className="w-4 h-4 rounded-full border border-white/25"
                          style={{ backgroundColor: preset.secondary }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dual Custom Color Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1E2026]">
              <label className="flex items-center justify-between gap-3 bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 cursor-pointer">
                <div>
                  <p className="text-xs font-medium text-white">Colore primario</p>
                  <p className="text-[11px] font-mono text-[#6B6E77]">
                    {settings.auroraPrimaryColor || '#FF6B2B'}
                  </p>
                </div>
                <input
                  type="color"
                  value={settings.auroraPrimaryColor || '#FF6B2B'}
                  onChange={(e) =>
                    applyPatch({
                      auroraPreset: 'custom',
                      auroraPrimaryColor: e.target.value,
                    })
                  }
                  className="w-8 h-8 rounded-lg bg-transparent border-0 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 cursor-pointer">
                <div>
                  <p className="text-xs font-medium text-white">Colore secondario</p>
                  <p className="text-[11px] font-mono text-[#6B6E77]">
                    {settings.auroraSecondaryColor || '#38BDF8'}
                  </p>
                </div>
                <input
                  type="color"
                  value={settings.auroraSecondaryColor || '#38BDF8'}
                  onChange={(e) =>
                    applyPatch({
                      auroraPreset: 'custom',
                      auroraSecondaryColor: e.target.value,
                    })
                  }
                  className="w-8 h-8 rounded-lg bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            {/* Scale & Intensity Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#1E2026]">
              <div>
                <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                  <span>Grandezza onde aurora</span>
                  <span className="text-[#FF6B2B] font-semibold">
                    {settings.auroraScale ?? 100}%
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={160}
                  step={5}
                  value={settings.auroraScale ?? 100}
                  onChange={(e) => applyPatch({ auroraScale: Number(e.target.value) })}
                  className="w-full accent-[#FF6B2B]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                  <span>Intensità luminosa</span>
                  <span className="text-[#FF6B2B] font-semibold">
                    {settings.auroraIntensity ?? 48}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={2}
                  value={settings.auroraIntensity ?? 48}
                  onChange={(e) => applyPatch({ auroraIntensity: Number(e.target.value) })}
                  className="w-full accent-[#FF6B2B]"
                />
              </div>
            </div>
          </div>

          {/* Live Aurora Preview Panel */}
          <div className="lg:col-span-5 relative overflow-hidden rounded-2xl border border-[#222429] bg-[#050506] p-5 min-h-[210px] flex flex-col justify-between">
            <AuroraBackdrop variant="preview" overrideConfig={extractAuroraConfig(settings)} />
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
                Anteprima dal vivo ·{' '}
                {settings.auroraScope === 'full-site' ? 'Tutto lo sfondo' : 'Solo card'}
              </p>
              <h4 className="font-display text-lg font-bold text-[#F5F5F7] mt-1">
                {settings.auroraScope === 'full-site'
                  ? 'Aurora estesa su tutto il sito'
                  : 'Intestazione Quantaly'}
              </h4>
              <p className="text-xs text-[#C7C7CC] mt-1 leading-relaxed">
                {settings.auroraScope === 'full-site'
                  ? 'L’aurora avvolge l’intero sfondo dell’app in modo soffuso e continuo, mantenendo le card rialzate ben leggibili.'
                  : 'L’aurora scorre dolcemente solo dietro intestazioni e hero, lasciando testi, tabelle e chat su sfondo neutro.'}
              </p>
            </div>
            <div className="relative z-10 pt-4 flex items-center justify-between text-[11px] text-[#9A9DA6] tabular-nums">
              <span>Scala {settings.auroraScale ?? 100}%</span>
              <span>Intensità {settings.auroraIntensity ?? 48}%</span>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom: TTS Calibration & Live Interactive Reading Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-5 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#1E2026]">
              <Sliders className="w-4 h-4 text-[#FF6B2B]" />
              <h3 className="font-display text-base font-bold text-white">
                Sintesi Vocale (TTS Italiano)
              </h3>
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                <span>Velocità lettura</span>
                <span className="text-[#FF6B2B] font-semibold">
                  {(settings.ttsRate ?? 0.95).toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.05}
                value={settings.ttsRate ?? 0.95}
                onChange={(e) => applyPatch({ ttsRate: Number(e.target.value) })}
                className="w-full accent-[#FF6B2B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#CBD5E1] mb-1 tabular-nums">
                <span>Tono voce</span>
                <span className="text-[#FF6B2B] font-semibold">
                  {(settings.ttsPitch ?? 1.0).toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.2}
                step={0.05}
                value={settings.ttsPitch ?? 1.0}
                onChange={(e) => applyPatch({ ttsPitch: Number(e.target.value) })}
                className="w-full accent-[#FF6B2B]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={testVoice}
            className="w-full py-2.5 px-4 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Volume2 className="w-4 h-4 text-[#FF6B2B]" />
            <span>Ascolta anteprima voce calibrata</span>
          </button>
        </section>

        <section className="lg:col-span-7 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1E2026]">
            <Eye className="w-4 h-4 text-[#FF6B2B]" />
            <h3 className="font-display text-base font-bold text-white">
              Anteprima di lettura dal vivo
            </h3>
          </div>
          <div
            className={`p-5 rounded-xl bg-[#050506] border border-[#1E2026] text-sm text-[#E5E7EB] ${previewFontClass}`}
            style={{
              fontSize: `${settings.fontScale ?? 100}%`,
              letterSpacing: `${settings.letterSpacing}em`,
              wordSpacing: `${settings.wordSpacing ?? 0}em`,
              lineHeight: settings.lineHeight,
            }}
          >
            {renderPreviewText(
              'Quando caratteri, spaziatura tra parole, interlinea e filtri cromatici sono calibrati sulle esigenze BES e DSA, leggere appunti complessi di fisica, matematica o storia diventa fluido e meno faticoso.',
              Boolean(settings.bionicReading),
              Boolean(settings.letterInversionHighlight),
              Boolean(settings.syllabification)
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
