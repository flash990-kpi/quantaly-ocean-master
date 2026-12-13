'use client';

import React, { useState } from 'react';
import { Sliders, Sparkles, Save, Check, Type, Eye, Palette } from 'lucide-react';
import type { ContrastMode, NeuroSettings, UserProfile } from '@/types';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import { userService } from '@/services/userService';
import { aiService } from '@/services/aiService';
import { useToast } from '@/context/ToastContext';

interface AccessibilitySettingsViewProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  onRewardTokens: (amount: number, reason: string) => void;
}

const CONTRAST_OPTIONS: Array<{
  id: ContrastMode;
  label: string;
  description: string;
  swatch: string;
}> = [
  {
    id: 'glow-dark',
    label: 'Glow Dark',
    description: 'Tema scuro predefinito a basso abbagliamento',
    swatch: 'bg-slate-950 border-cyan-500/60 text-cyan-300',
  },
  {
    id: 'sepia',
    label: 'Seppia Caldo',
    description: 'Riduce la luce blu per lettura prolungata',
    swatch: 'bg-amber-950/70 border-amber-500/60 text-amber-200',
  },
  {
    id: 'high-contrast',
    label: 'Alto Contrasto',
    description: 'Contrasto estremo per ipovisione e focus',
    swatch: 'bg-black border-yellow-400 text-yellow-300',
  },
  {
    id: 'monochrome',
    label: 'Monocromatico',
    description: 'Scala di grigi anti-distrazione sensoriale',
    swatch: 'bg-neutral-900 border-neutral-500 text-neutral-200',
  },
];

export default function AccessibilitySettingsView({
  user,
  onUpdateUser,
  onRewardTokens,
}: AccessibilitySettingsViewProps) {
  const { toast } = useToast();
  const initial = user.neuroSettings ?? DEFAULT_NEURO_SETTINGS;

  const [dyslexicFont, setDyslexicFont] = useState<boolean>(initial.dyslexicFont);
  const [contrastMode, setContrastMode] = useState<ContrastMode>(initial.contrastMode);
  const [letterSpacing, setLetterSpacing] = useState<number>(initial.letterSpacing);
  const [lineHeight, setLineHeight] = useState<number>(initial.lineHeight);
  const [audioPauseDuration, setAudioPauseDuration] = useState<number>(
    initial.audioPauseDuration ?? 30
  );
  const [letterInversionHighlight, setLetterInversionHighlight] = useState<boolean>(
    initial.letterInversionHighlight ?? true
  );
  const [readingLineMask, setReadingLineMask] = useState<boolean>(
    initial.readingLineMask ?? false
  );
  const [aiCustomFont, setAiCustomFont] = useState<string>(
    initial.aiFontName || 'OpenDyslexic Dynamic'
  );

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [generatingAiFont, setGeneratingAiFont] = useState(false);
  const [hasClaimedReward, setHasClaimedReward] = useState(false);

  const handleSaveSettings = async () => {
    setSaving(true);
    const updatedNeuroSettings: NeuroSettings = {
      dyslexicFont,
      contrastMode,
      letterSpacing,
      lineHeight,
      cognitiveFatigueDetection: true,
      audioSynthesis: true,
      audioPauseDuration,
      letterInversionHighlight,
      readingLineMask,
      aiFontName: aiCustomFont,
    };

    const updatedUser: UserProfile = {
      ...user,
      neuroSettings: updatedNeuroSettings,
    };

    onUpdateUser(updatedUser);

    const ok = await userService.updateNeuroSettings(
      user.uid,
      updatedNeuroSettings,
      user.isDemoUser
    );

    setSaving(false);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);

    if (!hasClaimedReward) {
      setHasClaimedReward(true);
      onRewardTokens(15, 'Calibrazione Profilo Accessibilità DSA/BES');
    } else {
      toast({
        title: ok ? 'Accessibilità applicata' : 'Applicata localmente',
        description: ok
          ? 'Le impostazioni DSA/BES sono attive su tutta la piattaforma e sincronizzate.'
          : 'Impostazioni applicate alla sessione corrente (sync Firestore non disponibile).',
        variant: ok ? 'success' : 'info',
      });
    }
  };

  const handleGenerateAiFontProfile = async () => {
    setGeneratingAiFont(true);
    try {
      const fontName = await aiService.generateTypographyProfileName();
      setAiCustomFont(fontName);
      toast({
        title: 'Profilo tipografico generato',
        description: `Nuovo profilo suggerito: ${fontName}`,
        variant: 'info',
      });
    } finally {
      setGeneratingAiFont(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-cyan-400" /> Centro Controllo Accessibilità &amp;
            Profilazione Cognitiva
          </h2>
          <p className="text-xs text-slate-400">
            Calibrazione del rendering DOM client-side per disturbi specifici dell&apos;apprendimento
            (DSA/BES) con salvataggio sul profilo utente.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveSettings}
          disabled={saving}
          className="px-5 py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all shadow-lg shadow-cyan-500/20 flex items-center gap-2 disabled:opacity-60"
        >
          {saveSuccess ? <Check className="w-4 h-4 text-black" /> : <Save className="w-4 h-4" />}
          {saving
            ? 'Salvataggio...'
            : saveSuccess
              ? 'Applicato al DOM!'
              : 'Salva & Applica a Tutto il DOM'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Calibration Controls */}
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
          <span className="font-bold text-xs text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Type className="w-4 h-4 text-cyan-400" /> Geometria Font &amp; Regole Tipografiche
          </span>

          {/* AI Custom Font Profile */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                Profilo Tipografico Custom AI
              </span>
              <button
                type="button"
                onClick={handleGenerateAiFontProfile}
                disabled={generatingAiFont}
                className="px-3 py-1.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[11px] font-bold flex items-center gap-1 hover:bg-purple-500/30 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                {generatingAiFont ? 'Generazione...' : 'Genera con AI'}
              </button>
            </div>
            <p className="text-xs font-mono text-cyan-400">{aiCustomFont}</p>
          </div>

          {/* Contrast Mode Selector */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Palette className="w-3.5 h-3.5 text-cyan-400" /> Modalità di Contrasto Visivo
            </span>
            <div className="grid grid-cols-2 gap-2">
              {CONTRAST_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setContrastMode(option.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    contrastMode === option.id
                      ? 'border-cyan-400 ring-2 ring-cyan-500/30 bg-slate-900'
                      : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{option.label}</span>
                    <span className={`w-3.5 h-3.5 rounded-full border ${option.swatch}`} />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">{option.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Dyslexic Font Toggle */}
          <label className="flex items-center justify-between p-4 rounded-2xl bg-slate-950 border border-slate-800 cursor-pointer">
            <div>
              <span className="text-xs font-bold text-white">
                Font Adattivo per Dislessia (OpenDyslexic)
              </span>
              <p className="text-[10px] text-slate-400">
                Pesi inferiori maggiorati per prevenire rotazione e inversione delle lettere.
              </p>
            </div>
            <input
              type="checkbox"
              checked={dyslexicFont}
              onChange={(e) => setDyslexicFont(e.target.checked)}
              className="w-4 h-4 rounded bg-slate-900 border-slate-700 accent-cyan-500"
            />
          </label>

          {/* Inverted Letter Color Coding Toggle */}
          <label className="flex items-center justify-between p-4 rounded-2xl bg-slate-950 border border-slate-800 cursor-pointer">
            <div>
              <span className="text-xs font-bold text-white">
                Color-Coding Lettere Invertite (b/d, p/q)
              </span>
              <p className="text-[10px] text-slate-400">
                Evidenziazione cromatica automatica sulle lettere speculari.
              </p>
            </div>
            <input
              type="checkbox"
              checked={letterInversionHighlight}
              onChange={(e) => setLetterInversionHighlight(e.target.checked)}
              className="w-4 h-4 rounded bg-slate-900 border-slate-700 accent-cyan-500"
            />
          </label>

          {/* Reading Line Mask Toggle */}
          <label className="flex items-center justify-between p-4 rounded-2xl bg-slate-950 border border-slate-800 cursor-pointer">
            <div>
              <span className="text-xs font-bold text-white">Maschera Riga di Lettura</span>
              <p className="text-[10px] text-slate-400">
                Banda di evidenziazione orizzontale per mantenere il segno durante la lettura.
              </p>
            </div>
            <input
              type="checkbox"
              checked={readingLineMask}
              onChange={(e) => setReadingLineMask(e.target.checked)}
              className="w-4 h-4 rounded bg-slate-900 border-slate-700 accent-cyan-500"
            />
          </label>

          {/* Letter Spacing Slider */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Spaziatura Lettere (Letter Spacing)</span>
              <span className="font-mono text-cyan-400">{letterSpacing} px</span>
            </div>
            <input
              type="range"
              min="0"
              max="6"
              step="0.5"
              value={letterSpacing}
              onChange={(e) => setLetterSpacing(parseFloat(e.target.value))}
              className="w-full accent-cyan-500"
            />
          </div>

          {/* Line Height Slider */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Interlinea (Line Height)</span>
              <span className="font-mono text-cyan-400">{lineHeight} x</span>
            </div>
            <input
              type="range"
              min="1.2"
              max="2.5"
              step="0.1"
              value={lineHeight}
              onChange={(e) => setLineHeight(parseFloat(e.target.value))}
              className="w-full accent-cyan-500"
            />
          </div>

          {/* Audio Pause Duration Slider */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Tempo Pausa Forzata Audio Guida</span>
              <span className="font-mono text-cyan-400">{audioPauseDuration} Secondi</span>
            </div>
            <input
              type="range"
              min="10"
              max="60"
              step="5"
              value={audioPauseDuration}
              onChange={(e) => setAudioPauseDuration(parseInt(e.target.value, 10))}
              className="w-full accent-cyan-500"
            />
          </div>
        </div>

        {/* Right Column: Live Playground */}
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <span className="font-bold text-xs text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Eye className="w-4 h-4 text-cyan-400" /> Ambiente di Prova Live
          </span>

          <div
            className={`p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-4 transition-all ${
              dyslexicFont ? 'font-dyslexic' : ''
            } ${
              contrastMode === 'high-contrast'
                ? 'high-contrast-mode'
                : contrastMode === 'sepia'
                  ? 'sepia-mode'
                  : contrastMode === 'monochrome'
                    ? 'grayscale'
                    : ''
            }`}
            style={{
              letterSpacing: `${letterSpacing}px`,
              lineHeight,
            }}
          >
            <span className="text-[10px] font-mono text-cyan-400 block">
              Testo Campione in Tempo Reale ({contrastMode}):
            </span>

            <p
              className={`text-sm text-slate-100 p-2 rounded-xl ${
                readingLineMask ? 'bg-cyan-500/15 border-l-4 border-cyan-400' : ''
              }`}
            >
              La piattaforma Quantaly adatta la tipografia e il contrasto client-side per garantire
              una lettura confortevole e inclusiva a tutti gli studenti con BES e DSA.
            </p>

            {letterInversionHighlight && (
              <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-800 text-xs text-cyan-200">
                <p className="font-bold text-[10px] uppercase tracking-wider mb-1">
                  Dimostrazione Color-Coding:
                </p>
                <p>
                  <span className="px-1 py-0.5 rounded bg-cyan-500/30 font-black">b</span>ambini,{' '}
                  <span className="px-1 py-0.5 rounded bg-amber-500/30 font-black">d</span>idattica,{' '}
                  <span className="px-1 py-0.5 rounded bg-purple-500/30 font-black">p</span>
                  iattaforma,{' '}
                  <span className="px-1 py-0.5 rounded bg-emerald-500/30 font-black">q</span>
                  uantistica.
                </p>
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400 space-y-1">
            <p className="font-bold text-white">Stato del Profilo Cognitivo:</p>
            <p>
              Cliccando su &ldquo;Salva &amp; Applica&rdquo; i parametri vengono applicati
              istantaneamente su tutte le schermate dell&apos;app e salvati sul tuo profilo
              Firestore.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
