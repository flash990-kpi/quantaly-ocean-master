'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Layers,
  Sparkles,
  FileUp,
  RotateCw,
  Volume2,
  Square,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ShieldCheck,
  BookOpen,
  Lightbulb,
} from 'lucide-react';
import { getFirebaseAuthHeaders } from '@/lib/firebase';
import {
  applySm2Review,
  countDueCards,
  createDeckFromGeneratedCards,
  loadFlashcardDecks,
  saveFlashcardDecks,
  type FlashcardDeck,
  type Sm2Rating,
} from '@/lib/flashcardsStore';
import { useToast } from '@/context/ToastContext';
import PlusUpgradeSheet from '@/components/features/plus/PlusUpgradeSheet';
import type { UserProfile } from '@/types';

interface FlashcardStudioPanelProps {
  user: UserProfile;
  initialTitle?: string;
  initialSubject?: string;
  initialSourceText?: string;
}

const FLASHCARD_SUBJECTS = [
  'Matematica',
  'Fisica',
  'Informatica',
  'Storia',
  'Inglese',
  'Chimica',
  'Letteratura',
  'Generale',
];

export default function FlashcardStudioPanel({
  user,
  initialTitle = '',
  initialSubject = 'Generale',
  initialSourceText = '',
}: FlashcardStudioPanelProps) {
  const { toast } = useToast();
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Generator form state
  const [title, setTitle] = useState(initialTitle || 'Appunti di Studio');
  const [subject, setSubject] = useState(initialSubject || 'Generale');
  const [sourceText, setSourceText] = useState(initialSourceText || '');
  const [cardCount, setCardCount] = useState(8);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfDataUrl, setPdfDataUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [showExamPlusSheet, setShowExamPlusSheet] = useState(false);

  // Hydrate local decks after mount (SSR hydration safe)
  useEffect(() => {
    const stored = loadFlashcardDecks(user.uid);
    setDecks(stored);
    if (stored.length > 0) {
      setActiveDeckId((prev) => prev || stored[0].id);
    }
  }, [user.uid]);

  // Sync handoff props when user clicks "Trasforma in Flashcard" from Drive or Vision panel
  useEffect(() => {
    if (initialTitle) setTitle(initialTitle);
    if (initialSubject) setSubject(initialSubject);
    if (initialSourceText) setSourceText(initialSourceText);
  }, [initialTitle, initialSubject, initialSourceText]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) || decks[0] || null,
    [decks, activeDeckId]
  );

  const currentCard = activeDeck?.cards[cardIndex] || null;

  const handleSelectPdf = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      toast({
        title: 'File non valido',
        description: 'Seleziona un documento PDF.',
        variant: 'error',
      });
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast({
        title: 'PDF troppo grande',
        description: 'Il limite per estrazione istantanea è 4 MB.',
        variant: 'error',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPdfDataUrl(reader.result);
        setPdfFileName(file.name);
        if (!title || title === 'Appunti di Studio') {
          setTitle(file.name.replace(/\.pdf$/i, ''));
        }
        toast({
          title: 'PDF pronto',
          description: `"${file.name}" caricato per la generazione Flashcard.`,
          variant: 'success',
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfDataUrl && sourceText.trim().length < 30) {
      toast({
        title: 'Contenuto insufficiente',
        description: 'Incolla almeno 30 caratteri di appunti oppure carica un file PDF.',
        variant: 'warning',
      });
      return;
    }

    setGenerating(true);
    try {
      const authHeaders = user.isDemoUser ? {} : await getFirebaseAuthHeaders();
      const res = await fetch('/api/ai/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          title: title.trim() || 'Mazzo di Studio',
          subject,
          sourceText: sourceText.trim() || undefined,
          pdfDataUrl: pdfDataUrl || undefined,
          count: cardCount,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({
          title: 'Generazione non riuscita',
          description: data.error || 'Impossibile generare le Flashcard.',
          variant: 'error',
        });
        return;
      }

      const newDeck = createDeckFromGeneratedCards({
        title: data.deckTitle || title,
        subject: data.subject || subject,
        source: data.source || 'quantaly-flashcard-nlp-local',
        aiNotice: data.aiNotice || '',
        cards: data.cards || [],
      });

      const updated = [newDeck, ...decks];
      setDecks(updated);
      saveFlashcardDecks(user.uid, updated);
      setActiveDeckId(newDeck.id);
      setCardIndex(0);
      setFlipped(false);
      setShowHint(false);
      setPdfDataUrl(null);
      setPdfFileName(null);
      if (pdfInputRef.current) pdfInputRef.current.value = '';

      toast({
        title: 'Mazzo Flashcard creato',
        description: `${newDeck.cards.length} schede salvate localmente con Spaced Repetition SM-2.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore di rete nella generazione Flashcard.';
      toast({ title: 'Errore Flashcard AI', description: msg, variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handleRateCard = (rating: Sm2Rating) => {
    if (!activeDeck || !currentCard) return;
    const updatedCard = applySm2Review(currentCard, rating);
    const updatedDecks = decks.map((deck) =>
      deck.id === activeDeck.id
        ? {
            ...deck,
            updatedAt: new Date().toISOString(),
            cards: deck.cards.map((c) => (c.id === currentCard.id ? updatedCard : c)),
          }
        : deck
    );
    setDecks(updatedDecks);
    saveFlashcardDecks(user.uid, updatedDecks);

    const nextIdx = cardIndex + 1 < activeDeck.cards.length ? cardIndex + 1 : 0;
    setCardIndex(nextIdx);
    setFlipped(false);
    setShowHint(false);
  };

  const handleDeleteDeck = (deckId: string) => {
    const remaining = decks.filter((d) => d.id !== deckId);
    setDecks(remaining);
    saveFlashcardDecks(user.uid, remaining);
    if (activeDeckId === deckId) {
      setActiveDeckId(remaining[0]?.id || null);
      setCardIndex(0);
      setFlipped(false);
    }
  };

  const handleToggleTts = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !currentCard) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const spokenText = flipped ? currentCard.back : currentCard.front;
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = 'it-IT';
    utterance.rate = user.neuroSettings?.ttsRate ?? 0.95;
    utterance.pitch = user.neuroSettings?.ttsPitch ?? 1.0;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Generator + Saved Local Decks */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleGenerate}
            className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#FF6B2B]" />
                <h3 className="font-display text-base font-bold text-white">
                  PDF / Appunti → Flashcard AI (SM-2)
                </h3>
              </div>
              <p className="text-xs text-[#9A9DA6] leading-relaxed">
                Trasforma appunti, Google Docs o PDF in mazzi di ripasso attivo con algoritmo di
                ripetizione dilazionata salvato solo sul tuo dispositivo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  Titolo mazzo
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Es. Termodinamica Cap. 4"
                  className="w-full min-h-[40px] bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Materia</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full min-h-[40px] bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  {FLASHCARD_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional PDF Upload */}
            <div>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                onChange={(e) => handleSelectPdf(e.target.files?.[0])}
                className="hidden"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <FileUp className="w-3.5 h-3.5 text-[#FF6B2B]" />
                  <span>{pdfFileName ? 'Cambia PDF' : 'Carica un PDF (max 4 MB)'}</span>
                </button>
                {pdfFileName && (
                  <span className="text-[11px] text-emerald-400 truncate flex-1">{pdfFileName}</span>
                )}
                <select
                  aria-label="Numero di flashcard"
                  value={cardCount}
                  onChange={(e) => setCardCount(Number(e.target.value))}
                  className="min-h-[38px] bg-[#050506] border border-[#222429] rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B] tabular-nums"
                >
                  <option value={6}>6 schede</option>
                  <option value={8}>8 schede</option>
                  <option value={10}>10 schede</option>
                  <option value={12}>12 schede</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                Appunti o testo sorgente (redatto da PII prima dell’analisi)
              </label>
              <textarea
                rows={5}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Incolla qui i tuoi appunti, una pagina di storia, definizioni di chimica o un riassunto di fisica..."
                className="w-full bg-[#050506] border border-[#222429] rounded-xl p-3 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{generating ? 'Estrazione Flashcard AI...' : 'Genera Mazzo Flashcard AI'}</span>
            </button>

            <div className="p-3 rounded-xl bg-[#141518] border border-[#222429] flex items-start gap-2 text-[11px] text-[#9A9DA6]">
              <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>
                Autovalutazione personale locale (chiave <code className="text-[#CBD5E1]">quantaly_flashcards_v1</code>):
                nessun voto scolastico né invio ai docenti (escluso alto rischio All. III punto 3 AI Act).
              </span>
            </div>
          </form>

          {/* Saved Local Decks */}
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E2026] flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-white">
                I tuoi mazzi locali ({decks.length})
              </h4>
              <span className="text-[11px] text-[#6B6E77]">Spaced Repetition SM-2</span>
            </div>
            <div className="divide-y divide-[#1E2026] max-h-[260px] overflow-y-auto">
              {decks.length === 0 ? (
                <p className="p-4 text-xs text-[#9A9DA6]">
                  Nessun mazzo salvato ancora. Genera il tuo primo mazzo qui sopra oppure da un PDF
                  del Marketplace!
                </p>
              ) : (
                decks.map((deck) => {
                  const due = countDueCards(deck);
                  const isSelected = activeDeck?.id === deck.id;
                  return (
                    <div
                      key={deck.id}
                      className={`px-4 py-3 flex items-center justify-between gap-2 transition-colors ${
                        isSelected ? 'bg-[#1A120E]' : 'hover:bg-[#141518]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDeckId(deck.id);
                          setCardIndex(0);
                          setFlipped(false);
                          setShowHint(false);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="text-xs font-semibold text-white truncate">{deck.title}</p>
                        <p className="text-[11px] text-[#9A9DA6] tabular-nums">
                          {deck.subject} · {deck.cards.length} schede · {due} da ripassare oggi
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDeck(deck.id)}
                        className="p-1.5 rounded-lg text-[#6B6E77] hover:text-rose-400 transition-colors"
                        aria-label={`Elimina mazzo ${deck.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Interactive Flip Card + SM-2 Review Stage */}
        <section className="lg:col-span-7 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 space-y-5 min-h-[500px] flex flex-col">
          {!activeDeck || !currentCard ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-12">
              <div className="w-12 h-12 rounded-2xl bg-[#141518] border border-[#222429] flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-[#FF6B2B]" />
              </div>
              <h4 className="font-display text-lg font-bold text-white">
                Studio attivo con Ripetizione Dilazionata
              </h4>
              <p className="text-xs text-[#9A9DA6] leading-relaxed">
                Carica un PDF o incolla i tuoi appunti a sinistra per creare subito flashcard
                ottimizzate anche per studenti BES/DSA con sintesi vocale italiana e pianificazione
                SM-2.
              </p>
            </div>
          ) : (
            <>
              {/* Deck Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E2026]">
                <div className="min-w-0">
                  <p className="text-xs text-[#FF6B2B] font-semibold truncate">
                    {activeDeck.subject} · {currentCard.topic}
                  </p>
                  <h4 className="font-display text-lg font-bold text-white truncate">
                    {activeDeck.title}
                  </h4>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-medium text-[#CBD5E1] tabular-nums">
                    Scheda {cardIndex + 1} / {activeDeck.cards.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleTts}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      isSpeaking
                        ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                        : 'bg-[#141518] border-[#262930] text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    {isSpeaking ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isSpeaking ? 'Ferma' : 'Ascolta'}</span>
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-1.5 rounded-sm bg-[#141518] overflow-hidden">
                <div
                  className="h-full bg-[#FF6B2B] transition-all duration-300"
                  style={{ width: `${((cardIndex + 1) / activeDeck.cards.length) * 100}%` }}
                />
              </div>

              {/* Interactive Card Surface */}
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="flex-1 min-h-[240px] w-full text-left rounded-2xl bg-[#050506] border border-[#262930] hover:border-[#FF6B2B]/60 p-6 sm:p-8 flex flex-col justify-between gap-4 transition-colors focus:outline-none focus:ring-2 focus:ring-[#FF6B2B]"
                aria-label={flipped ? 'Mostra domanda' : 'Mostra risposta'}
              >
                <div className="flex items-center justify-between text-xs text-[#9A9DA6]">
                  <span className="font-semibold uppercase tracking-wider text-[#FF6B2B]">
                    {flipped ? 'Risposta & Spiegazione' : 'Domanda (Active Recall)'}
                  </span>
                  <span className="flex items-center gap-1 text-[#CBD5E1]">
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Tocca per girare</span>
                  </span>
                </div>

                <div
                  style={{
                    letterSpacing: `${user.neuroSettings?.letterSpacing ?? 0.01}em`,
                    wordSpacing: `${user.neuroSettings?.wordSpacing ?? 0}em`,
                    lineHeight: user.neuroSettings?.lineHeight ?? 1.65,
                  }}
                  className="text-base sm:text-lg font-medium text-white max-w-[60ch]"
                >
                  {flipped ? currentCard.back : currentCard.front}
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#6B6E77] tabular-nums pt-2 border-t border-[#16181D]">
                  <span>
                    Ripetizioni: {currentCard.repetitions} · Intervallo attuale:{' '}
                    {currentCard.intervalDays}g · Fattore SM-2: {currentCard.easeFactor.toFixed(2)}
                  </span>
                  <span>
                    Prossimo ripasso:{' '}
                    {new Date(currentCard.nextReviewAt).toLocaleDateString('it-IT', {
                      timeZone: 'Europe/Rome',
                    })}
                  </span>
                </div>
              </button>

              {/* Hint + Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#141518] border border-[#222429] text-xs text-[#CBD5E1] hover:text-white flex items-center gap-1.5 transition-colors"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  <span>{showHint ? 'Nascondi indizio' : 'Mostra indizio'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCardIndex((idx) =>
                        idx === 0 ? activeDeck.cards.length - 1 : idx - 1
                      );
                      setFlipped(false);
                      setShowHint(false);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs text-white flex items-center gap-1 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prec.</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardIndex((idx) => (idx + 1) % activeDeck.cards.length);
                      setFlipped(false);
                      setShowHint(false);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs text-white flex items-center gap-1 transition-colors"
                  >
                    <span>Succ.</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {showHint && currentCard.hint && (
                <div className="p-3 rounded-xl bg-[#141518] border border-amber-500/30 text-xs text-amber-200">
                  Indizio: {currentCard.hint}
                </div>
              )}

              {/* SM-2 Self-Assessment Rating Controls */}
              <div className="space-y-2 pt-2 border-t border-[#1E2026]">
                <p className="text-xs font-medium text-[#9A9DA6]">
                  Come ti sei sentito su questa scheda? (Calcola il prossimo ripasso SM-2):
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleRateCard(1)}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-950 border border-rose-500/35 text-xs font-semibold text-rose-200 transition-colors"
                  >
                    Da ripassare (1g)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateCard(3)}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-amber-950/40 hover:bg-amber-950 border border-amber-500/35 text-xs font-semibold text-amber-200 transition-colors"
                  >
                    Difficile
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateCard(4)}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-sky-950/40 hover:bg-sky-950 border border-sky-500/35 text-xs font-semibold text-sky-200 transition-colors"
                  >
                    Buono
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateCard(5)}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-950/50 hover:bg-emerald-950 border border-emerald-500/35 text-xs font-semibold text-emerald-200 transition-colors"
                  >
                    Padronanza
                  </button>
                </div>
              </div>

              {activeDeck.aiNotice && (
                <p className="text-[11px] text-[#6B6E77] leading-relaxed">{activeDeck.aiNotice}</p>
              )}

              <div className="pt-3 border-t border-[#1E2026] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#8E8E93]">
                  Vuoi allenarti su simulazioni complete di verifica o Maturità?
                </span>
                <button
                  type="button"
                  onClick={() => setShowExamPlusSheet(true)}
                  className="text-[#FF6B2B] hover:text-[#FF7E45] font-semibold transition-colors"
                >
                  Sblocca con Quantaly Plus
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      <PlusUpgradeSheet
        open={showExamPlusSheet}
        trigger="exam_sim"
        firstName={user.displayName.split(' ')[0]}
        schoolName={user.schoolName}
        onClose={() => setShowExamPlusSheet(false)}
      />
    </div>
  );
}
