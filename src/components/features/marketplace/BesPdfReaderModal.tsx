'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Download,
  Sparkles,
  Volume2,
  VolumeX,
  FileText,
  CheckCircle2,
  Loader2,
  SlidersHorizontal,
  RefreshCw,
  Eye,
  Layers,
} from 'lucide-react';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import { useToast } from '@/context/ToastContext';
import { getFirebaseAuthHeaders } from '@/lib/firebase';
import {
  createDeckFromGeneratedCards,
  loadFlashcardDecks,
  saveFlashcardDecks,
} from '@/lib/flashcardsStore';
import { syllabifyItalianWord } from '@/lib/italianSyllabifier';
import { marketplaceService } from '@/services/marketplaceService';
import PlusUpgradeSheet from '@/components/features/plus/PlusUpgradeSheet';
import { FREE_PDF_PAGE_LIMIT } from '@/config/plans';
import type {
  AccessibleFontFamily,
  ContrastMode,
  IrlenOverlayMode,
  MarketplaceItem,
  MarketplaceItemType,
  NeuroSettings,
  UserProfile,
  VaultItemRecord,
} from '@/types';

interface BesPdfReaderModalProps {
  user: UserProfile;
  item: MarketplaceItem;
  vaultRecord?: VaultItemRecord;
  onSaveVaultRecord: (record: VaultItemRecord) => Promise<VaultItemRecord>;
  onClose: () => void;
}

const TYPE_LABELS: Record<MarketplaceItemType, string> = {
  notes: 'Appunti',
  summary: 'Riassunto',
  mindmap: 'Mappa Concettuale',
  cheat_sheet: 'Formulario',
  contrast_theme: 'Tema Contrasto',
  tutoring_slot: 'Tutoring',
};

const READER_SURFACE_STYLES: Record<
  ContrastMode,
  { bg: string; text: string; muted: string; border: string; heading: string }
> = {
  'glow-dark': {
    bg: '#090A0C',
    text: '#E5E7EB',
    muted: '#9A9DA6',
    border: '#222429',
    heading: '#FFFFFF',
  },
  'high-contrast': {
    bg: '#000000',
    text: '#FFFFFF',
    muted: '#D1D5DB',
    border: '#FACC15',
    heading: '#FDE047',
  },
  sepia: {
    bg: '#F4ECD8',
    text: '#3B2F2F',
    muted: '#6E5A49',
    border: '#D6C6A9',
    heading: '#261C15',
  },
  'soft-cream': {
    bg: '#FBF8F1',
    text: '#1F2937',
    muted: '#6B7280',
    border: '#E5DFD2',
    heading: '#111827',
  },
  monochrome: {
    bg: '#121212',
    text: '#E5E5E5',
    muted: '#A3A3A3',
    border: '#3A3A3A',
    heading: '#FFFFFF',
  },
};

const IRLEN_TINT_MAP: Record<IrlenOverlayMode, string> = {
  none: 'transparent',
  'warm-cream': 'rgba(255, 236, 200, 0.16)',
  'soft-yellow': 'rgba(254, 240, 138, 0.16)',
  'calm-blue': 'rgba(56, 189, 248, 0.14)',
  'mint-green': 'rgba(110, 231, 183, 0.14)',
};

const MIRROR_COLOR_MAP: Record<string, string> = {
  b: '#60A5FA',
  d: '#FF6B2B',
  p: '#34D399',
  q: '#FB7185',
};

function renderAccessibleWord(
  word: string,
  bionic: boolean,
  highlightMirrors: boolean,
  syllabification: boolean,
  syllableAltColor: string,
  isSpokenNow: boolean,
  keyPrefix: string
): React.ReactNode {
  const wrapKaraoke = (content: React.ReactNode) =>
    isSpokenNow ? (
      <mark
        key={keyPrefix}
        className="rounded px-1 py-0.5 bg-[#FF6B2B] text-white font-semibold transition-colors"
      >
        {content}
      </mark>
    ) : (
      <span key={keyPrefix}>{content}</span>
    );

  if (!bionic && !highlightMirrors && !syllabification) {
    return isSpokenNow ? wrapKaraoke(word) : word;
  }

  let charSyllableAlt: boolean[] | null = null;
  if (syllabification) {
    const syllables = syllabifyItalianWord(word);
    if (syllables.length > 1) {
      charSyllableAlt = [];
      syllables.forEach((s, sIdx) => {
        for (let k = 0; k < s.length; k += 1) {
          charSyllableAlt!.push(sIdx % 2 === 1);
        }
      });
    }
  }

  const splitIdx = bionic ? Math.max(1, Math.ceil(word.length * 0.45)) : 0;

  if (!highlightMirrors && !charSyllableAlt && bionic) {
    return wrapKaraoke(
      <>
        <strong className="font-bold">{word.slice(0, splitIdx)}</strong>
        {word.slice(splitIdx)}
      </>
    );
  }

  return wrapKaraoke(
    word.split('').map((ch, idx) => {
      const mirrorColor = highlightMirrors ? MIRROR_COLOR_MAP[ch.toLowerCase()] : undefined;
      const isAltSyl = charSyllableAlt ? charSyllableAlt[idx] : false;
      const isBold = Boolean(mirrorColor) || (bionic && idx < splitIdx);
      const color = isSpokenNow
        ? undefined
        : mirrorColor || (isAltSyl ? syllableAltColor : undefined);

      if (!color && !isBold) return <React.Fragment key={idx}>{ch}</React.Fragment>;
      return (
        <span
          key={idx}
          style={color ? { color } : undefined}
          className={isBold ? 'font-bold' : undefined}
        >
          {ch}
        </span>
      );
    })
  );
}

function renderAccessibleParagraph(
  paragraph: string,
  bionic: boolean,
  highlightMirrors: boolean,
  syllabification: boolean,
  syllableAltColor: string,
  pIdx: number,
  paragraphCharStart: number,
  activeSpeechCharIndex: number | null
): React.ReactNode {
  if (!bionic && !highlightMirrors && !syllabification && activeSpeechCharIndex === null) {
    return paragraph;
  }
  const parts = paragraph.split(/(\s+)/);
  let runningOffset = paragraphCharStart;

  return parts.map((part, idx) => {
    const start = runningOffset;
    const end = start + part.length;
    runningOffset = end;

    if (/^\s+$/.test(part)) {
      return <React.Fragment key={`${pIdx}-${idx}`}>{part}</React.Fragment>;
    }

    const isSpokenNow =
      activeSpeechCharIndex !== null &&
      activeSpeechCharIndex >= start &&
      activeSpeechCharIndex < end;

    return renderAccessibleWord(
      part,
      bionic,
      highlightMirrors,
      syllabification,
      syllableAltColor,
      isSpokenNow,
      `${pIdx}-${idx}`
    );
  });
}

function downloadDataUrl(dataUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function BesPdfReaderModal({
  user,
  item,
  vaultRecord,
  onSaveVaultRecord,
  onClose,
}: BesPdfReaderModalProps) {
  const { toast } = useToast();

  const initialNeuro: NeuroSettings = useMemo(
    () => ({
      ...DEFAULT_NEURO_SETTINGS,
      ...(user.neuroSettings || {}),
    }),
    [user.neuroSettings]
  );

  // Live reader settings (defaults to user's active BES/DSA preferences, tweakable live before baking)
  const [liveNeuro, setLiveNeuro] = useState<NeuroSettings>(initialNeuro);
  const [readerTab, setReaderTab] = useState<'bes-live' | 'converted-pdf' | 'original-pdf'>(
    'bes-live'
  );
  const [resolvedPdfDataUrl, setResolvedPdfDataUrl] = useState<string | undefined>(
    item.pdfDataUrl
  );
  const [extractedText, setExtractedText] = useState<string>(
    vaultRecord?.extractedText || item.extractedText || item.previewText || ''
  );
  const [extracting, setExtracting] = useState(false);
  const [extractedFromRealPdf, setExtractedFromRealPdf] = useState<boolean>(
    Boolean(vaultRecord?.extractedText || item.extractedText)
  );
  const [converting, setConverting] = useState(false);
  const [generatingFlashcards, setGeneratingFlashcards] = useState(false);
  const [showPdfPlusBanner, setShowPdfPlusBanner] = useState(
    Boolean(vaultRecord?.convertedPageCount && vaultRecord.convertedPageCount > FREE_PDF_PAGE_LIMIT)
  );
  const [showPdfPlusSheet, setShowPdfPlusSheet] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeSpeechCharIndex, setActiveSpeechCharIndex] = useState<number | null>(null);

  // 1. Hydrate paywall-gated private PDF/text from marketplace_contents/{itemId} (with IndexedDB cache)
  useEffect(() => {
    let active = true;
    const needsPrivateFetch =
      !resolvedPdfDataUrl && !(vaultRecord?.extractedText || item.extractedText);
    if (!needsPrivateFetch && resolvedPdfDataUrl) return;

    void marketplaceService.fetchUnlockedContent(item.id, user.isDemoUser).then((priv) => {
      if (!active || !priv) return;
      if (priv.pdfDataUrl) setResolvedPdfDataUrl(priv.pdfDataUrl);
      if (priv.extractedText) {
        setExtractedText(priv.extractedText);
        setExtractedFromRealPdf(true);
      }
    });

    return () => {
      active = false;
    };
  }, [item.id, item.extractedText, resolvedPdfDataUrl, user.isDemoUser, vaultRecord?.extractedText]);

  // 2. Auto-extract real text from unlocked PDF if not yet extracted
  useEffect(() => {
    let active = true;
    const alreadyHasExtracted = Boolean(
      vaultRecord?.extractedText || item.extractedText || extractedFromRealPdf
    );
    if (alreadyHasExtracted || !resolvedPdfDataUrl) return;

    const runExtraction = async () => {
      setExtracting(true);
      try {
        const res = await fetch('/api/marketplace/extract-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pdfDataUrl: resolvedPdfDataUrl,
            fallbackText: item.previewText || item.description,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          extractedText?: string;
          extractedFromPdf?: boolean;
        };
        if (active && data.extractedText) {
          setExtractedText(data.extractedText);
          setExtractedFromRealPdf(Boolean(data.extractedFromPdf));
          await onSaveVaultRecord({
            ...(vaultRecord || {
              itemId: item.id,
              title: item.title,
              subject: item.subject,
              type: item.type,
              author: item.author,
              priceQnt: item.priceQnt,
              purchasedAt: new Date().toISOString(),
            }),
            extractedText: data.extractedText,
          });
        }
      } catch {
        // Keep previewText fallback silently
      } finally {
        if (active) setExtracting(false);
      }
    };

    void runExtraction();
    return () => {
      active = false;
    };
  }, [item, vaultRecord, onSaveVaultRecord, resolvedPdfDataUrl, extractedFromRealPdf]);

  // Stop speech synthesis on modal unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const paragraphs = useMemo(() => {
    const combined = extractedText.trim() || item.previewText || item.description;
    return combined
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [extractedText, item.previewText, item.description]);

  // Precompute paragraph character offsets for Karaoke Word-by-Word TTS highlighting
  const paragraphOffsets = useMemo(() => {
    const offsets: number[] = [];
    let cursor = 0;
    for (const p of paragraphs) {
      offsets.push(cursor);
      cursor += p.length + 2; // matches "\n\n" join
    }
    return offsets;
  }, [paragraphs]);

  const handleToggleTts = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast({
        title: 'Sintesi vocale non supportata',
        description: 'Il browser corrente non supporta Web Speech Synthesis.',
        variant: 'warning',
      });
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setActiveSpeechCharIndex(null);
      return;
    }

    const fullSpeech = paragraphs.join('\n\n').slice(0, 12_000);
    const utterance = new SpeechSynthesisUtterance(fullSpeech);
    utterance.lang = 'it-IT';
    utterance.rate = liveNeuro.ttsRate ?? 1.0;
    utterance.pitch = liveNeuro.ttsPitch ?? 1.0;
    utterance.onboundary = (event) => {
      if (typeof event.charIndex === 'number') {
        setActiveSpeechCharIndex(event.charIndex);
      }
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      setActiveSpeechCharIndex(null);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setActiveSpeechCharIndex(null);
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
    setActiveSpeechCharIndex(0);
  };

  const handlePermanentConvert = async (autoDownload = false) => {
    setConverting(true);
    try {
      const res = await fetch('/api/marketplace/convert-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: item.title,
          subject: item.subject,
          author: item.author,
          school: item.school,
          typeLabel: TYPE_LABELS[item.type] || 'Appunti',
          description: item.description,
          text: extractedText || undefined,
          pdfDataUrl: resolvedPdfDataUrl || undefined,
          neuroSettings: liveNeuro,
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Errore nella conversione PDF BES/DSA.');
      }

      const data = (await res.json()) as {
        pdfDataUrl: string;
        fileName: string;
        extractedText: string;
        pageCount: number;
        profileSummary: string;
        convertedAt: string;
      };

      const saved = await onSaveVaultRecord({
        ...(vaultRecord || {
          itemId: item.id,
          title: item.title,
          subject: item.subject,
          type: item.type,
          author: item.author,
          priceQnt: item.priceQnt,
          purchasedAt: new Date().toISOString(),
        }),
        extractedText: data.extractedText,
        convertedAt: data.convertedAt,
        convertedProfileSummary: data.profileSummary,
        convertedPdfFileName: data.fileName,
        convertedPdfDataUrl: data.pdfDataUrl,
        convertedPageCount: data.pageCount,
        convertedSettings: liveNeuro,
      });

      setExtractedText(data.extractedText);
      setReaderTab('converted-pdf');
      if (data.pageCount > FREE_PDF_PAGE_LIMIT) {
        setShowPdfPlusBanner(true);
      }

      if (autoDownload && saved.convertedPdfDataUrl) {
        downloadDataUrl(saved.convertedPdfDataUrl, data.fileName);
      }

      toast({
        title: 'PDF riconvertito definitivamente',
        description: `Salvato nel Vault (${data.pageCount} pag.) · ${data.profileSummary}`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Conversione non riuscita.';
      toast({
        title: 'Errore conversione BES/DSA',
        description: msg,
        variant: 'error',
      });
    } finally {
      setConverting(false);
    }
  };

  const handleGenerateFlashcards = async () => {
    setGeneratingFlashcards(true);
    try {
      const authHeaders = user.isDemoUser ? {} : await getFirebaseAuthHeaders();
      const res = await fetch('/api/ai/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          title: item.title,
          subject: item.subject,
          sourceText: (extractedText || item.previewText || item.description).slice(0, 14_000),
          pdfDataUrl: !extractedText && resolvedPdfDataUrl ? resolvedPdfDataUrl : undefined,
          count: 8,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Impossibile generare Flashcard da questo documento.');
      }
      const newDeck = createDeckFromGeneratedCards({
        title: data.deckTitle || item.title,
        subject: data.subject || item.subject,
        source: data.source || 'quantaly-flashcard-nlp-local',
        aiNotice: data.aiNotice || '',
        cards: data.cards || [],
      });
      const existing = loadFlashcardDecks(user.uid);
      saveFlashcardDecks(user.uid, [newDeck, ...existing]);
      toast({
        title: 'Mazzo Flashcard AI salvato',
        description: `${newDeck.cards.length} flashcard pronte in Hub Studio AI → Flashcard SM-2.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore generazione Flashcard AI.';
      toast({ title: 'Errore Flashcard AI', description: msg, variant: 'error' });
    } finally {
      setGeneratingFlashcards(false);
    }
  };

  const surface = READER_SURFACE_STYLES[liveNeuro.contrastMode || 'glow-dark'];
  const irlenBg = IRLEN_TINT_MAP[liveNeuro.colorOverlay || 'none'];

  const activeFontClass =
    liveNeuro.fontFamily === 'dyslexic' || liveNeuro.dyslexicFont
      ? 'font-dyslexic'
      : liveNeuro.fontFamily === 'lexend'
        ? 'font-lexend-mode'
        : liveNeuro.fontFamily === 'atkinson'
          ? 'font-atkinson-mode'
          : 'font-sans';

  const syllableAltColor =
    liveNeuro.contrastMode === 'sepia' || liveNeuro.contrastMode === 'soft-cream'
      ? '#1D4ED8'
      : '#38BDF8';

  const hasConvertedPdf = Boolean(vaultRecord?.convertedPdfDataUrl);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Lettore BES/DSA: ${item.title}`}
    >
      <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#1E2026] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#9A9DA6] truncate">
              <span className="text-[#FF6B2B] font-medium">{item.subject}</span>
              <span aria-hidden="true"> · </span>
              <span>{TYPE_LABELS[item.type] || 'Appunti'}</span>
              <span aria-hidden="true"> · </span>
              <span>{item.author}</span>
            </p>
            <h3 className="font-display text-base sm:text-lg font-bold text-white truncate mt-0.5">
              {item.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => void handleGenerateFlashcards()}
              disabled={generatingFlashcards || extracting}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {generatingFlashcards ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B2B]" />
              ) : (
                <Layers className="w-3.5 h-3.5 text-[#FF6B2B]" />
              )}
              <span>{generatingFlashcards ? 'Creazione...' : 'Crea Flashcard AI'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePermanentConvert(false)}
              disabled={converting || extracting}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {converting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : hasConvertedPdf ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {converting
                  ? 'Riconversione...'
                  : hasConvertedPdf
                    ? 'Riconverti con impostazioni attuali'
                    : 'Riconverti PDF definitivamente'}
              </span>
            </button>

            {hasConvertedPdf && vaultRecord?.convertedPdfDataUrl && (
              <button
                type="button"
                onClick={() =>
                  downloadDataUrl(
                    vaultRecord.convertedPdfDataUrl!,
                    vaultRecord.convertedPdfFileName || `${item.title.replace(/\s+/g, '_')}_BES.pdf`
                  )
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Scarica PDF BES/DSA</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#9A9DA6] hover:text-white flex items-center justify-center transition-colors"
              aria-label="Chiudi lettore"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Switch + Live BES/DSA Quick Controls */}
        <div className="px-4 sm:px-6 py-3 bg-[#050506] border-b border-[#1E2026] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* 3-Tab Segmented View Switch */}
          <div className="flex items-center gap-1 p-1 bg-[#0D0E10] border border-[#1E2026] rounded-xl overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setReaderTab('bes-live')}
              className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                readerTab === 'bes-live'
                  ? 'bg-white text-[#050506] font-semibold'
                  : 'text-[#9A9DA6] hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Lettore BES/DSA Live</span>
            </button>

            <button
              type="button"
              onClick={() => setReaderTab('converted-pdf')}
              className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                readerTab === 'converted-pdf'
                  ? 'bg-white text-[#050506] font-semibold'
                  : 'text-[#9A9DA6] hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                PDF Definitivo {hasConvertedPdf ? `(${vaultRecord?.convertedPageCount || 1}p)` : ''}
              </span>
            </button>

            {resolvedPdfDataUrl && (
              <button
                type="button"
                onClick={() => setReaderTab('original-pdf')}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  readerTab === 'original-pdf'
                    ? 'bg-white text-[#050506] font-semibold'
                    : 'text-[#9A9DA6] hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>PDF Originale</span>
              </button>
            )}
          </div>

          {/* Instant Live BES/DSA Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Font accessibile"
              value={liveNeuro.dyslexicFont ? 'dyslexic' : liveNeuro.fontFamily || 'default'}
              onChange={(e) => {
                const val = e.target.value as AccessibleFontFamily;
                setLiveNeuro((prev) => ({
                  ...prev,
                  fontFamily: val,
                  dyslexicFont: val === 'dyslexic',
                }));
              }}
              className="min-h-[34px] bg-[#0D0E10] border border-[#222429] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
            >
              <option value="default">Font: Standard</option>
              <option value="dyslexic">Font: OpenDyslexic</option>
              <option value="lexend">Font: Lexend</option>
              <option value="atkinson">Font: Atkinson</option>
            </select>

            <select
              aria-label="Tema contrasto"
              value={liveNeuro.contrastMode}
              onChange={(e) =>
                setLiveNeuro((prev) => ({
                  ...prev,
                  contrastMode: e.target.value as ContrastMode,
                }))
              }
              className="min-h-[34px] bg-[#0D0E10] border border-[#222429] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
            >
              <option value="glow-dark">Obsidian Dark</option>
              <option value="sepia">Seppia</option>
              <option value="soft-cream">Crema Morbida</option>
              <option value="high-contrast">Alto Contrasto</option>
              <option value="monochrome">Monocromatico</option>
            </select>

            <button
              type="button"
              onClick={() =>
                setLiveNeuro((prev) => ({ ...prev, bionicReading: !prev.bionicReading }))
              }
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                liveNeuro.bionicReading
                  ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                  : 'bg-[#0D0E10] border-[#222429] text-[#9A9DA6] hover:text-white'
              }`}
            >
              Bionic
            </button>

            <button
              type="button"
              onClick={() =>
                setLiveNeuro((prev) => ({
                  ...prev,
                  letterInversionHighlight: !prev.letterInversionHighlight,
                }))
              }
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                liveNeuro.letterInversionHighlight
                  ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                  : 'bg-[#0D0E10] border-[#222429] text-[#9A9DA6] hover:text-white'
              }`}
            >
              b/d/p/q
            </button>

            <button
              type="button"
              onClick={() =>
                setLiveNeuro((prev) => ({
                  ...prev,
                  syllabification: !prev.syllabification,
                }))
              }
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                liveNeuro.syllabification
                  ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                  : 'bg-[#0D0E10] border-[#222429] text-[#9A9DA6] hover:text-white'
              }`}
              title="Sillabazione algoritmica italiana a colori alternati per dislessia"
            >
              Sillabe
            </button>

            <button
              type="button"
              onClick={handleToggleTts}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isSpeaking
                  ? 'bg-[#FF6B2B] border-[#FF6B2B] text-white'
                  : 'bg-[#0D0E10] border-[#222429] text-[#CBD5E1] hover:text-white'
              }`}
              title="Sintesi vocale Karaoke sincronizzata parola per parola"
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isSpeaking ? 'Stop Karaoke' : 'Ascolta Karaoke'}</span>
            </button>
          </div>
        </div>

        {/* Main Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {readerTab === 'bes-live' && (
            <div className="space-y-4">
              {extracting && (
                <div className="p-4 rounded-xl bg-[#141518] border border-[#222429] flex items-center gap-3 text-xs text-[#CBD5E1]">
                  <Loader2 className="w-4 h-4 text-[#FF6B2B] animate-spin flex-shrink-0" />
                  <span>
                    Estrazione del testo reale dal PDF in corso per applicare il motore BES/DSA...
                  </span>
                </div>
              )}

              {/* Live Extracted & Adapted Reading Surface */}
              <div
                className={`relative rounded-2xl border p-6 sm:p-8 overflow-hidden transition-colors ${activeFontClass}`}
                style={{
                  backgroundColor: surface.bg,
                  color: surface.text,
                  borderColor: surface.border,
                }}
              >
                {liveNeuro.colorOverlay && liveNeuro.colorOverlay !== 'none' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: irlenBg }}
                  />
                )}

                <div className="relative z-10 max-w-3xl mx-auto space-y-5">
                  <div
                    className="pb-4 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{ borderColor: surface.border, color: surface.muted }}
                  >
                    <span>
                      {extractedFromRealPdf
                        ? 'Testo estratto in tempo reale dal PDF originale'
                        : 'Testo strutturato degli appunti'}
                    </span>
                    <span className="tabular-nums">
                      Scala {liveNeuro.fontScale ?? 100}% · Interlinea{' '}
                      {(liveNeuro.lineHeight ?? 1.5).toFixed(1)}
                    </span>
                  </div>

                  {liveNeuro.letterInversionHighlight && (
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span style={{ color: surface.muted }}>Lettere speculari attive:</span>
                      <span className="font-bold" style={{ color: MIRROR_COLOR_MAP.b }}>
                        b (blu)
                      </span>
                      <span className="font-bold" style={{ color: MIRROR_COLOR_MAP.d }}>
                        d (rame)
                      </span>
                      <span className="font-bold" style={{ color: MIRROR_COLOR_MAP.p }}>
                        p (smeraldo)
                      </span>
                      <span className="font-bold" style={{ color: MIRROR_COLOR_MAP.q }}>
                        q (rosa)
                      </span>
                    </div>
                  )}

                  <h4
                    className="font-display font-bold leading-snug"
                    style={{
                      color: surface.heading,
                      fontSize: `${((liveNeuro.fontScale ?? 100) / 100) * 1.45}rem`,
                      letterSpacing: `${liveNeuro.letterSpacing ?? 0}em`,
                      wordSpacing: `${liveNeuro.wordSpacing ?? 0}em`,
                    }}
                  >
                    {renderAccessibleParagraph(
                      item.title,
                      Boolean(liveNeuro.bionicReading),
                      Boolean(liveNeuro.letterInversionHighlight),
                      Boolean(liveNeuro.syllabification),
                      syllableAltColor,
                      -1,
                      -1000,
                      null
                    )}
                  </h4>

                  <div
                    className="space-y-4"
                    style={{
                      fontSize: `${((liveNeuro.fontScale ?? 100) / 100) * 1.02}rem`,
                      letterSpacing: `${liveNeuro.letterSpacing ?? 0}em`,
                      wordSpacing: `${liveNeuro.wordSpacing ?? 0}em`,
                      lineHeight: liveNeuro.lineHeight ?? 1.65,
                    }}
                  >
                    {paragraphs.map((para, pIdx) => (
                      <p key={pIdx} className="whitespace-pre-wrap">
                        {renderAccessibleParagraph(
                          para,
                          Boolean(liveNeuro.bionicReading),
                          Boolean(liveNeuro.letterInversionHighlight),
                          Boolean(liveNeuro.syllabification),
                          syllableAltColor,
                          pIdx,
                          paragraphOffsets[pIdx] ?? 0,
                          activeSpeechCharIndex
                        )}
                      </p>
                    ))}
                  </div>
                </div>
              </div>

              {/* Permanent Conversion Callout */}
              <div className="bg-[#141518] border border-[#222429] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-white">
                    Vuoi salvare questo PDF già convertito con queste esatte impostazioni?
                  </p>
                  <p className="text-xs text-[#9A9DA6]">
                    Quantaly ricrea il file PDF A4 applicando definitivamente colori, spaziature,
                    Bionic Reading e lettere b/d/p/q, salvandolo nel tuo Vault.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handlePermanentConvert(true)}
                  disabled={converting || extracting}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {converting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Converti e Scarica PDF</span>
                </button>
              </div>
            </div>
          )}

          {readerTab === 'converted-pdf' && (
            <div className="space-y-4">
              {hasConvertedPdf && vaultRecord?.convertedPdfDataUrl ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#141518] border border-[#222429]">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>Versione definitiva BES/DSA salvata nel tuo Vault</span>
                      </p>
                      <p className="text-xs text-[#9A9DA6] truncate">
                        {vaultRecord.convertedProfileSummary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(
                          vaultRecord.convertedPdfDataUrl!,
                          vaultRecord.convertedPdfFileName ||
                            `${item.title.replace(/\s+/g, '_')}_BES.pdf`
                        )
                      }
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Scarica PDF Riconvertito</span>
                    </button>
                  </div>

                  <iframe
                    title={`${item.title} - Versione BES/DSA`}
                    src={vaultRecord.convertedPdfDataUrl}
                    className="w-full h-[540px] rounded-xl border border-[#222429] bg-[#050506]"
                  />
                </>
              ) : (
                <div className="bg-[#141518] border border-[#222429] rounded-2xl p-8 text-center space-y-4">
                  <FileText className="w-8 h-8 text-[#FF6B2B] mx-auto" />
                  <div className="space-y-1 max-w-md mx-auto">
                    <h4 className="font-display text-base font-bold text-white">
                      Nessuna conversione definitiva salvata ancora
                    </h4>
                    <p className="text-xs text-[#9A9DA6] leading-relaxed">
                      Clicca il pulsante qui sotto per ricreare questo documento in PDF definitivo
                      con le tue impostazioni BES/DSA attive. Resterà sempre pronto nel tuo Vault.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handlePermanentConvert(false)}
                    disabled={converting || extracting}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {converting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>Riconverti ora in PDF BES/DSA</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {readerTab === 'original-pdf' && resolvedPdfDataUrl && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 text-xs text-[#9A9DA6]">
                <span>File PDF originale caricato dall’autore ({item.pdfFileName || 'PDF'})</span>
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrl(
                      resolvedPdfDataUrl,
                      item.pdfFileName || `${item.title.replace(/\s+/g, '_')}.pdf`
                    )
                  }
                  className="text-white hover:text-[#FF6B2B] font-medium flex items-center gap-1 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Scarica originale</span>
                </button>
              </div>
              <iframe
                title={`${item.title} - PDF Originale`}
                src={resolvedPdfDataUrl}
                className="w-full h-[540px] rounded-xl border border-[#222429] bg-[#050506]"
              />
            </div>
          )}
          {showPdfPlusBanner && (
            <div className="mt-4 p-4 rounded-2xl bg-[#141518] border border-[#FF6B2B]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-[#CBD5E1]">
                Questo documento supera le {FREE_PDF_PAGE_LIMIT} pagine: con Quantaly Plus converti
                libri e dispense complete con Lettura Chiara nella tua Libreria Privata.
              </span>
              <button
                type="button"
                onClick={() => setShowPdfPlusSheet(true)}
                className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white font-semibold shrink-0 transition-colors"
              >
                Scopri Quantaly Plus
              </button>
            </div>
          )}
        </div>
      </div>

      <PlusUpgradeSheet
        open={showPdfPlusSheet}
        trigger="pdf_full_book"
        firstName={user.displayName.split(' ')[0]}
        schoolName={user.schoolName}
        onClose={() => setShowPdfPlusSheet(false)}
      />
    </div>
  );
}
