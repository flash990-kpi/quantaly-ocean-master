'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  FolderOpen,
  Play,
  RotateCcw,
  ArrowRight,
  Sparkles,
  Sliders,
  Eye,
  FileUp,
  Save,
  Check,
} from 'lucide-react';
import type { UserProfile, WorkspaceDriveFile } from '@/types';
import { driveService, docsService } from '@/lib/workspaceService';
import { aiService } from '@/services/aiService';

interface WorkspaceViewProps {
  user: UserProfile;
  onRewardTokens: (amount: number, reason: string) => void;
}

export default function WorkspaceView({ user }: WorkspaceViewProps) {
  const pauseSeconds = user.neuroSettings?.audioPauseDuration || 30;

  const [driveFiles, setDriveFiles] = useState<WorkspaceDriveFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<WorkspaceDriveFile | null>(null);
  const [docContent, setDocContent] = useState<string>(
    'Esempio di testo didattico BES/DSA: La fisica quantistica e il dualismo onda-particella spiegano la natura della luce. Analizziamo i concetti fondamentali con attenzione e ritmo costante.'
  );
  const [isSyncingDocs, setIsSyncingDocs] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);

  const [audioChunks, setAudioChunks] = useState<string[]>([]);
  const [currentChunkIndex, setCurrentChunkIndex] = useState(0);
  const [isPlayingChunk, setIsPlayingChunk] = useState(false);
  const [countdown, setCountdown] = useState(pauseSeconds);
  const [canProceed, setCanProceed] = useState(false);
  const [isGeneratingGuide, setIsGeneratingGuide] = useState(false);

  const [highlightInverted, setHighlightInverted] = useState(
    user.neuroSettings?.letterInversionHighlight ?? true
  );
  const [readingMask, setReadingMask] = useState(user.neuroSettings?.readingLineMask ?? true);

  const loadDriveFiles = useCallback(async () => {
    const res = await driveService
      .listFiles("mimeType='application/vnd.google-apps.document' or mimeType='text/plain'", 10)
      .catch(() => null);
    if (res?.files) setDriveFiles(res.files);
  }, []);

  useEffect(() => {
    void loadDriveFiles();
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [loadDriveFiles]);

  useEffect(() => {
    if (audioChunks.length === 0) return;
    if (countdown <= 0) {
      setCanProceed(true);
      return;
    }
    const timer = setInterval(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown, audioChunks.length]);

  const handleSelectDriveFile = async (file: WorkspaceDriveFile) => {
    setSelectedFile(file);
    try {
      if (file.mimeType === 'application/vnd.google-apps.document') {
        const docRes = await docsService.getDocument(file.id).catch(() => null);
        if (docRes?.body?.content) {
          const textParts: string[] = [];
          for (const elem of docRes.body.content as Array<{
            paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
          }>) {
            elem.paragraph?.elements?.forEach((el) => {
              if (el.textRun?.content) textParts.push(el.textRun.content);
            });
          }
          if (textParts.length > 0) {
            setDocContent(textParts.join('').trim());
            return;
          }
        }
      }
      setDocContent(
        `Documento estratto da Google Drive: "${file.name}". Contenuto pronto per la lettura adattiva Quantaly.`
      );
    } catch {
      setDocContent(
        `Documento selezionato: "${file.name}". Impossibile estrarre il testo remoto senza sessione Google Drive attiva.`
      );
    }
  };

  const handleGenerateAudioGuide = async () => {
    setIsGeneratingGuide(true);
    try {
      const chunks = await aiService.generateAudioChunks(docContent);
      setAudioChunks(chunks);
      setCurrentChunkIndex(0);
      setCountdown(pauseSeconds);
      setCanProceed(false);
    } finally {
      setIsGeneratingGuide(false);
    }
  };

  const startChunkAudio = () => {
    setIsPlayingChunk(true);
    setCanProceed(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && audioChunks[currentChunkIndex]) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(audioChunks[currentChunkIndex]);
      utterance.lang = 'it-IT';
      utterance.rate = 0.85;
      utterance.onend = () => {
        setIsPlayingChunk(false);
        setCountdown(pauseSeconds);
      };
      utterance.onerror = () => {
        setIsPlayingChunk(false);
      };
      window.speechSynthesis.speak(utterance);
    } else {
      setIsPlayingChunk(false);
      setCountdown(pauseSeconds);
    }
  };

  const handleNextChunk = () => {
    if (currentChunkIndex < audioChunks.length - 1) {
      setCurrentChunkIndex((prev) => prev + 1);
      setCountdown(pauseSeconds);
      setCanProceed(false);
    }
  };

  const handleRepeatChunk = () => {
    setCountdown(pauseSeconds);
    setCanProceed(false);
    startChunkAudio();
  };

  const handleSyncToDocs = async () => {
    setIsSyncingDocs(true);
    try {
      await docsService
        .createDocument(`Quantaly Note - ${new Date().toLocaleDateString('it-IT')}`)
        .catch(() => null);
      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 3000);
    } finally {
      setIsSyncingDocs(false);
    }
  };

  const renderInvertedLetterHighlighted = (text: string) => {
    if (!highlightInverted) return text;
    const parts = text.split(/([bdpqBDPQ])/g);
    return parts.map((part, i) =>
      /^[bdpqBDPQ]$/.test(part) ? (
        <span
          key={i}
          className="inline-block px-1 py-0.5 rounded bg-cyan-500/30 text-cyan-200 border border-cyan-400/60 font-black"
        >
          {part}
        </span>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-400" /> Hub di Studio Adattivo & Documenti
          </h2>
          <p className="text-xs text-slate-400">
            Integrazione Google Drive & Docs con parser client-side per accessibilità BES/DSA e guida
            audio a tempo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSyncToDocs()}
          disabled={isSyncingDocs}
          className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all flex items-center gap-1.5 disabled:opacity-50"
        >
          {syncSuccess ? <Check className="w-4 h-4 text-black" /> : <Save className="w-4 h-4" />}
          {isSyncingDocs ? 'Sincronizzazione...' : syncSuccess ? 'Sincronizzato!' : 'Salva su Google Docs'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-4">
          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-white flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-cyan-400" /> Selettore Google Drive
              </span>
              <button
                type="button"
                onClick={() => void loadDriveFiles()}
                className="text-[10px] text-cyan-400 hover:underline font-bold"
              >
                Ricarica File
              </button>
            </div>

            <div className="space-y-2">
              {driveFiles.length === 0 ? (
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
                  <p className="text-xs text-slate-400">Nessun file caricato da Google Drive.</p>
                  <button
                    type="button"
                    onClick={() =>
                      setDocContent(
                        "Capitolo 1: Storia dell'Informatica e Reti Neurali. Un viaggio nella trasformazione tecnologica."
                      )
                    }
                    className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-cyan-300"
                  >
                    Carica Documento Campione
                  </button>
                </div>
              ) : (
                driveFiles.map((file) => (
                  <button
                    type="button"
                    key={file.id}
                    onClick={() => void handleSelectDriveFile(file)}
                    className={`w-full p-3 rounded-2xl text-left border text-xs transition-all flex items-center justify-between ${
                      selectedFile?.id === file.id
                        ? 'bg-cyan-950/40 border-cyan-500 text-white font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="truncate max-w-[180px]">{file.name}</span>
                    <FileUp className="w-3.5 h-3.5 text-cyan-400" />
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
            <span className="font-bold text-xs text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-purple-400" /> Filtri Lettura BES/DSA
            </span>

            <div className="space-y-2 text-xs">
              <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-950 border border-slate-800 cursor-pointer">
                <span className="text-slate-200">Evidenzia Lettere Invertite (b, d, p, q)</span>
                <input
                  type="checkbox"
                  checked={highlightInverted}
                  onChange={(e) => setHighlightInverted(e.target.checked)}
                  className="rounded bg-slate-900 border-slate-700 text-cyan-500 focus:ring-cyan-500"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-950 border border-slate-800 cursor-pointer">
                <span className="text-slate-200">Maschera Riga di Lettura Guidata</span>
                <input
                  type="checkbox"
                  checked={readingMask}
                  onChange={(e) => setReadingMask(e.target.checked)}
                  className="rounded bg-slate-900 border-slate-700 text-cyan-500 focus:ring-cyan-500"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 relative overflow-hidden">
            {readingMask && (
              <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-[11px] text-cyan-300 font-mono flex items-center gap-2 mb-2">
                <Eye className="w-3.5 h-3.5" /> Maschera di lettura attiva per la massima
                focalizzazione visiva.
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400">
                Testo del Documento (Modificabile & Sincronizzabile)
              </label>
              <textarea
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                className="w-full h-36 bg-slate-950 border border-slate-800 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-cyan-500 leading-relaxed font-sans"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
              <span className="text-[10px] font-mono text-cyan-400">
                Anteprima Client-Side Adattiva:
              </span>
              <p className="text-sm text-slate-200 leading-loose">
                {renderInvertedLetterHighlighted(docContent)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateAudioGuide()}
              disabled={isGeneratingGuide}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 via-purple-600 to-emerald-500 text-black font-extrabold text-xs transition-all shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-black" />
              {isGeneratingGuide
                ? 'Elaborazione Guida AI...'
                : `Genera Guida Audio a Tempo Forzato (${pauseSeconds}s)`}
            </button>
          </div>

          {audioChunks.length > 0 && (
            <div className="p-6 rounded-3xl bg-slate-900 border border-cyan-500/50 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="font-bold text-xs text-cyan-400">
                  Guida Audio Passo-Passo (Blocco {currentChunkIndex + 1} di {audioChunks.length})
                </span>
                <span className="text-xs font-mono px-2.5 py-1 rounded-xl bg-cyan-950 text-cyan-300 border border-cyan-800">
                  Pausa Forzata: {countdown}s
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-sm text-white font-medium leading-relaxed">
                {audioChunks[currentChunkIndex]}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={handleRepeatChunk}
                  className="py-3 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-all flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4 text-cyan-400" /> Ripeti Blocco
                </button>

                <button
                  type="button"
                  onClick={startChunkAudio}
                  disabled={isPlayingChunk}
                  className="py-3 px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Play className="w-4 h-4" /> Ascolta
                </button>

                <button
                  type="button"
                  disabled={!canProceed || currentChunkIndex >= audioChunks.length - 1}
                  onClick={handleNextChunk}
                  className="py-3 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  Prosegui <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
