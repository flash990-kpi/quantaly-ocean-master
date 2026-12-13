'use client';

import React, { useState } from 'react';
import {
  FileDown,
  FileText,
  Code2,
  BookOpen,
  Share2,
  CheckCircle2,
  Loader2,
  X,
  Download,
  ExternalLink,
} from 'lucide-react';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import { useToast } from '@/context/ToastContext';
import { usePwa } from '@/hooks/usePwa';

type PitchType = 'consumer' | 'technical';

interface PitchCardSpec {
  type: PitchType;
  fileName: string;
  edition: string;
  audience: string;
  title: string;
  summary: string;
  chapters: string[];
  ctaLabel: string;
  icon: typeof BookOpen;
}

const PITCH_CARDS: PitchCardSpec[] = [
  {
    type: 'consumer',
    fileName: 'Quantaly_v2.6_Pitch_Consumer.pdf',
    edition: 'Edizione Consumer & Scuole',
    audience: 'Studenti, Docenti, Dirigenti e Famiglie',
    title: 'Presentazione Completa Quantaly',
    summary:
      'Panoramica completa e accessibile di tutte le 13 sezioni dell’app, percorsi d’uso scolastici, Google Workspace 100%, Chat Crittografata E2EE, motore BES/DSA, Aurora Boreale, PWA su smartphone ed economia $QNT.',
    chapters: [
      'Visione EdTech, identità Obsidian & Copper e profili di utilizzo',
      'Guida dettagliata alle 13 sezioni (Dashboard, Hub Studio, Meet, Calendar, Moduli)',
      'Chat Crittografata E2EE e Codice Utente Permanente QNT-XXXXXX',
      'Accessibilità BES/DSA, 4 profili 1-clic, filtri Irlen, TTS e Aurora Boreale',
      'Marketplace appunti PDF, Quiz Globali, Quantaly Awards & The Wall',
      'Esperienza PWA mobile iOS/Android, Privacy GDPR e FAQ complete',
    ],
    ctaLabel: 'Scarica PDF Consumer',
    icon: BookOpen,
  },
  {
    type: 'technical',
    fileName: 'Quantaly_v2.6_Documentazione_Tecnica.pdf',
    edition: 'Edizione Tecnica & Ingegneria',
    audience: 'Sviluppatori, Architetti, Security & DevOps',
    title: 'Documentazione Tecnica & Architettura',
    summary:
      'Manuale ingegneristico ad alta precisione: stack Next.js 15 / React 19, inventario completo dei file, schema Firestore e firestore.rules, 14 scope OAuth Google, crittografia ECDH P-256 + AES-256-GCM, API routes, auth legale serverless-safe e Service Worker.',
    chapters: [
      'Stack tecnologico esatto, configurazione standalone e security headers',
      'Albero completo del repository, App Router e hydration safety',
      'Schema Firestore completo, transazioni atomiche e matrice RBAC firestore.rules',
      'OAuth 2.0 client-side (14 scope), 9 servizi Google REST e fallback Meet 3-tier',
      'Protocollo Web Crypto E2EE (ECDH P-256, HKDF-SHA-256, AES-256-GCM, Safety Fingerprint)',
      'Contratti API /api/*, auth admin scrypt + timingSafeEqual, SW Opt-In e checklist deploy',
    ],
    ctaLabel: 'Scarica PDF Tecnico',
    icon: Code2,
  },
];

interface PreviewPayload {
  type: PitchType;
  fileName: string;
  title: string;
  wordCount: number;
  sections: string[];
  markdown: string;
}

function renderSafeMarkdownPreview(markdown: string): React.ReactNode {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let inCode = false;
  let codeBuffer: string[] = [];

  lines.forEach((line, idx) => {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      if (inCode) {
        nodes.push(
          <pre
            key={`code-${idx}`}
            className="my-3 p-3.5 rounded-xl bg-[#050506] border border-[#1E2026] text-[11px] font-mono text-[#CBD5E1] overflow-x-auto leading-relaxed"
          >
            {codeBuffer.join('\n')}
          </pre>
        );
        codeBuffer = [];
        inCode = false;
      } else {
        inCode = true;
      }
      return;
    }

    if (inCode) {
      codeBuffer.push(line);
      return;
    }

    if (!trimmed) return;

    if (/^---+$/.test(trimmed)) {
      nodes.push(<hr key={`hr-${idx}`} className="my-4 border-[#1E2026]" />);
      return;
    }

    if (trimmed.startsWith('# ')) {
      nodes.push(
        <h3 key={`h1-${idx}`} className="font-display text-lg font-bold text-white mt-2 mb-2">
          {trimmed.slice(2)}
        </h3>
      );
      return;
    }

    if (trimmed.startsWith('## ')) {
      nodes.push(
        <h4
          key={`h2-${idx}`}
          className="font-display text-base font-bold text-[#FF6B2B] mt-5 mb-2 pt-2 border-t border-[#1E2026]"
        >
          {trimmed.slice(3)}
        </h4>
      );
      return;
    }

    if (trimmed.startsWith('### ')) {
      nodes.push(
        <h5 key={`h3-${idx}`} className="font-display text-sm font-semibold text-white mt-3.5 mb-1">
          {trimmed.slice(4)}
        </h5>
      );
      return;
    }

    if (trimmed.startsWith('> ')) {
      nodes.push(
        <p
          key={`q-${idx}`}
          className="my-2 px-3.5 py-2.5 rounded-xl bg-[#141518] border border-[#222429] text-xs italic text-[#CBD5E1] leading-relaxed"
        >
          {trimmed.slice(2).replace(/\*\*/g, '')}
        </p>
      );
      return;
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      nodes.push(
        <p key={`li-${idx}`} className="text-xs text-[#CBD5E1] leading-relaxed pl-3 my-1">
          · {trimmed.slice(2).replace(/\*\*/g, '')}
        </p>
      );
      return;
    }

    if (trimmed.startsWith('|')) {
      if (/^\|[\s:|-]+\|?$/.test(trimmed)) return;
      nodes.push(
        <p
          key={`tbl-${idx}`}
          className="text-[11px] font-mono text-[#9A9DA6] bg-[#0A0B0D] px-2.5 py-1 rounded my-0.5 overflow-x-auto whitespace-nowrap"
        >
          {trimmed.replace(/\*\*/g, '')}
        </p>
      );
      return;
    }

    nodes.push(
      <p key={`p-${idx}`} className="text-xs text-[#CBD5E1] leading-relaxed my-1.5">
        {trimmed.replace(/\*\*/g, '')}
      </p>
    );
  });

  return nodes;
}

export default function PitchDownloadsView() {
  const { toast } = useToast();
  const { shareNative } = usePwa();

  const [downloading, setDownloading] = useState<PitchType | 'both' | null>(null);
  const [downloadedTypes, setDownloadedTypes] = useState<Record<PitchType, boolean>>({
    consumer: false,
    technical: false,
  });
  const [loadingPreview, setLoadingPreview] = useState<PitchType | null>(null);
  const [preview, setPreview] = useState<PreviewPayload | null>(null);

  const triggerPdfDownload = async (type: PitchType, silent = false) => {
    const spec = PITCH_CARDS.find((c) => c.type === type)!;
    if (!silent) setDownloading(type);

    try {
      const response = await fetch(`/api/pitch/pdf?type=${type}`, {
        method: 'GET',
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error('Generazione PDF non riuscita sul server.');
      }

      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = spec.fileName;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 5000);

      setDownloadedTypes((prev) => ({ ...prev, [type]: true }));
      if (!silent) {
        toast({
          title: 'PDF scaricato sul dispositivo',
          description: `${spec.fileName} salvato correttamente.`,
          variant: 'success',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore durante il download del PDF.';
      toast({
        title: 'Download non riuscito',
        description: msg,
        variant: 'error',
      });
    } finally {
      if (!silent) setDownloading(null);
    }
  };

  const handleDownloadBoth = async () => {
    setDownloading('both');
    try {
      await triggerPdfDownload('consumer', true);
      await new Promise((r) => window.setTimeout(r, 450));
      await triggerPdfDownload('technical', true);
      toast({
        title: 'Entrambi i PDF scaricati',
        description: 'Pitch Consumer e Documentazione Tecnica salvati sul dispositivo.',
        variant: 'success',
      });
    } finally {
      setDownloading(null);
    }
  };

  const handleOpenPreview = async (type: PitchType) => {
    const spec = PITCH_CARDS.find((c) => c.type === type)!;
    setLoadingPreview(type);
    try {
      const res = await fetch(`/api/pitch/pdf?type=${type}&format=json`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Impossibile caricare l’anteprima.');
      const data = (await res.json()) as {
        wordCount: number;
        sections: string[];
        markdown: string;
      };
      setPreview({
        type,
        fileName: spec.fileName,
        title: spec.title,
        wordCount: data.wordCount,
        sections: data.sections,
        markdown: data.markdown,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Anteprima non disponibile.';
      toast({
        title: 'Errore caricamento anteprima',
        description: msg,
        variant: 'error',
      });
    } finally {
      setLoadingPreview(null);
    }
  };

  const handleSharePitchPage = async () => {
    const url =
      typeof window !== 'undefined' ? `${window.location.origin}/pitch` : '/pitch';
    const shared = await shareNative({
      title: 'Quantaly v2.6 — Pitch & Documentazione PDF',
      text: 'Scarica la presentazione Consumer e la Documentazione Tecnica completa di Quantaly v2.6 in PDF.',
      url,
    });
    if (!shared && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      toast({
        title: 'Link copiato negli appunti',
        description: 'Puoi condividere direttamente la pagina pubblica /pitch.',
        variant: 'info',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Focal Header with Localized Calm Aurora */}
      <div className="relative overflow-hidden bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <AuroraBackdrop variant="header" />

        <div className="relative z-10 min-w-0 space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#FF6B2B]">
            Quantaly v2.6 · Materiali Ufficiali PDF · Consumer & Ingegneria
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
            Pitch & Documentazione PDF
          </h2>
          <p className="text-sm text-[#9A9DA6] leading-relaxed">
            Scarica direttamente sul tuo dispositivo i due documenti ufficiali in formato PDF A4
            pronto per la stampa e la condivisione: la presentazione completa per scuole e famiglie
            e il manuale tecnico-architetturale per sviluppatori.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadBoth()}
            disabled={downloading !== null}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {downloading === 'both' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Scarica entrambi i PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSharePitchPage()}
            className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Share2 className="w-4 h-4 text-[#FF6B2B]" />
            <span>Condividi pagina</span>
          </button>
        </div>
      </div>

      {/* Dual Executive Download Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {PITCH_CARDS.map((card) => {
          const Icon = card.icon;
          const isBusy = downloading === card.type || downloading === 'both';
          const isDone = downloadedTypes[card.type];
          const isPreviewBusy = loadingPreview === card.type;

          return (
            <section
              key={card.type}
              className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs text-[#9A9DA6]">
                      <span className="text-[#FF6B2B] font-medium">{card.edition}</span>
                      <span aria-hidden="true"> · </span>
                      <span>PDF A4 Multipagina</span>
                    </p>
                    <h3 className="font-display text-xl font-bold text-white leading-snug">
                      {card.title}
                    </h3>
                    <p className="text-xs text-[#6B6E77]">{card.audience}</p>
                  </div>

                  <div className="w-11 h-11 rounded-xl bg-[#141518] border border-[#222429] flex items-center justify-center text-[#FF6B2B] flex-shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                </div>

                <p className="text-sm text-[#CBD5E1] leading-relaxed">{card.summary}</p>

                <div className="pt-4 border-t border-[#1E2026] space-y-2">
                  <p className="text-xs font-semibold text-white">Contenuti inclusi nel PDF</p>
                  <ul className="space-y-2">
                    {card.chapters.map((chapter) => (
                      <li
                        key={chapter}
                        className="text-xs text-[#9A9DA6] leading-relaxed flex items-start gap-2"
                      >
                        <span className="text-[#FF6B2B] font-bold leading-relaxed" aria-hidden="true">
                          ·
                        </span>
                        <span>{chapter}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-[#1E2026] space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6B6E77] font-mono">
                  <span className="truncate">{card.fileName}</span>
                  {isDone && (
                    <span className="text-emerald-400 flex items-center gap-1 flex-shrink-0 font-sans font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Scaricato</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void triggerPdfDownload(card.type)}
                    disabled={downloading !== null}
                    className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap ${
                      card.type === 'consumer'
                        ? 'bg-[#FF6B2B] hover:bg-[#FF7E45] text-white'
                        : 'bg-white hover:bg-[#E5E7EB] text-[#050506]'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileDown className="w-4 h-4" />
                    )}
                    <span>{isBusy ? 'Generazione PDF...' : card.ctaLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleOpenPreview(card.type)}
                    disabled={isPreviewBusy}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    {isPreviewBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B2B]" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[#FF6B2B]" />
                    )}
                    <span>Anteprima</span>
                  </button>

                  <a
                    href={`/api/pitch/pdf?type=${card.type}&disposition=inline`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#9A9DA6] hover:text-white flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    title="Apri PDF in una nuova scheda del browser"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="sm:hidden">Apri PDF</span>
                  </a>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Inline Full Document Reader when user opens Preview */}
      {preview && (
        <section className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E2026]">
            <div className="min-w-0">
              <p className="text-xs text-[#9A9DA6] tabular-nums">
                Anteprima Documento · {preview.sections.length} capitoli · ~
                {preview.wordCount.toLocaleString('it-IT')} parole
              </p>
              <h3 className="font-display text-lg font-bold text-white truncate mt-0.5">
                {preview.title}
              </h3>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => void triggerPdfDownload(preview.type)}
                disabled={downloading !== null}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Scarica PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setPreview(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#9A9DA6] hover:text-white flex items-center justify-center transition-colors"
                aria-label="Chiudi anteprima"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-[540px] overflow-y-auto pr-2 space-y-1">
            {renderSafeMarkdownPreview(preview.markdown)}
          </div>
        </section>
      )}
    </div>
  );
}
