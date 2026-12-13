'use client';

import React, { useState } from 'react';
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
} from 'lucide-react';
import { userService } from '@/services/userService';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import { useToast } from '@/context/ToastContext';
import type {
  AccessibleFontFamily,
  ContrastMode,
  IrlenOverlayMode,
  NeuroSettings,
  UserProfile,
} from '@/types';

interface AccessibilitySettingsViewProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
}

interface BesPreset {
  id: string;
  label: string;
  summary: string;
  values: NeuroSettings;
}

const BES_PRESETS: BesPreset[] = [
  {
    id: 'standard',
    label: 'Standard',
    summary: 'Impostazioni predefinite bilanciate',
    values: { ...DEFAULT_NEURO_SETTINGS },
  },
  {
    id: 'dislessia',
    label: 'Dislessia',
    summary: 'OpenDyslexic, lettere b/d/p/q, spaziatura ampia',
    values: {
      ...DEFAULT_NEURO_SETTINGS,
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
      readingLineMask: true,
      ttsRate: 0.85,
      ttsPitch: 1.0,
      focusHighlight: true,
    },
  },
  {
    id: 'adhd',
    label: 'ADHD / Focus',
    summary: 'Lexend, Bionic Reading, righello e moto ridotto',
    values: {
      ...DEFAULT_NEURO_SETTINGS,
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
    id: 'ipovisione',
    label: 'Ipovisione',
    summary: 'Atkinson Hyperlegible, 130%, alto contrasto',
    values: {
      ...DEFAULT_NEURO_SETTINGS,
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
  highlightSpecular: boolean
): React.ReactNode {
  const colorMap: Record<string, string> = {
    b: 'text-[#38BDF8] font-bold',
    d: 'text-[#FF6B2B] font-bold',
    p: 'text-emerald-400 font-bold',
    q: 'text-rose-400 font-bold',
  };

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
  const [settings, setSettings] = useState<NeuroSettings>({
    ...DEFAULT_NEURO_SETTINGS,
    ...(user.neuroSettings || {}),
  });
  const [saving, setSaving] = useState(false);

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
    onUpdateUser({ ...user, neuroSettings: next });
  };

  const applyPreset = (preset: BesPreset) => {
    setSettings(preset.values);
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
    onUpdateUser({ ...user, neuroSettings: base });
    toast({
      title: 'Impostazioni ripristinate',
      description: 'Tutti i parametri BES/DSA sono tornati ai valori standard.',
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#1E2026]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
            Motore Adattivo BES / DSA
          </p>
          <h2 className="font-display text-2xl font-bold text-white mt-1">
            Personalizzazione Interfaccia & Accessibilità
          </h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            Ogni parametro modifica l’intera piattaforma in tempo reale per adattarsi al tuo stile
            visivo, cognitivo e di lettura.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Ripristina</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Salvataggio...' : 'Salva nel profilo'}</span>
          </button>
        </div>
      </div>

      {/* One-Click BES/DSA Presets */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#FF6B2B]" />
          <h3 className="font-display text-sm font-bold text-white">Profili Rapidi BES / DSA</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BES_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="text-left p-4 rounded-2xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] hover:border-[#FF6B2B]/60 transition-colors space-y-1"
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
            <h3 className="font-display text-base font-bold text-white">
              Contrasto, Filtri Irlen & Supporto Cognitivo
            </h3>
          </div>

          {/* Contrast mode */}
          <div className="space-y-2">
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
              Boolean(settings.letterInversionHighlight)
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
