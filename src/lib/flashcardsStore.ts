/**
 * Local-First SM-2 Spaced Repetition Flashcard Store (Quantaly v3.1)
 *
 * Strictly personal, non-evaluative self-study storage persisted ONLY on-device
 * in `localStorage` under `quantaly_flashcards_v1_{uid}`.
 * - Never sent to teachers, never generates school grades or risk scores
 *   (excluded from EU AI Act Annex III point 3 high-risk classification).
 */

export type Sm2Rating = 1 | 3 | 4 | 5;

export interface FlashcardRecord {
  id: string;
  front: string;
  back: string;
  hint: string;
  topic: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: string;
  lastRating?: Sm2Rating;
}

export interface FlashcardDeck {
  id: string;
  title: string;
  subject: string;
  createdAt: string;
  updatedAt: string;
  source: string;
  aiNotice: string;
  cards: FlashcardRecord[];
}

export const FLASHCARDS_STORAGE_PREFIX = 'quantaly_flashcards_v1_';

export function getFlashcardsStorageKey(uid: string): string {
  return `${FLASHCARDS_STORAGE_PREFIX}${uid || 'guest'}`;
}

export function loadFlashcardDecks(uid: string): FlashcardDeck[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getFlashcardsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FlashcardDeck[]) : [];
  } catch {
    return [];
  }
}

export function saveFlashcardDecks(uid: string, decks: FlashcardDeck[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep up to 40 decks locally to stay comfortably within localStorage quota
    window.localStorage.setItem(getFlashcardsStorageKey(uid), JSON.stringify(decks.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

export function createDeckFromGeneratedCards(params: {
  title: string;
  subject: string;
  source: string;
  aiNotice: string;
  cards: Array<{ id: string; front: string; back: string; hint: string; topic: string }>;
}): FlashcardDeck {
  const nowIso = new Date().toISOString();
  return {
    id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: params.title.trim() || 'Mazzo di Studio',
    subject: params.subject.trim() || 'Generale',
    createdAt: nowIso,
    updatedAt: nowIso,
    source: params.source,
    aiNotice: params.aiNotice,
    cards: params.cards.map((c, idx) => ({
      id: c.id || `card-${Date.now()}-${idx + 1}`,
      front: c.front,
      back: c.back,
      hint: c.hint,
      topic: c.topic || params.subject,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      nextReviewAt: nowIso,
    })),
  };
}

/**
 * Pure SuperMemo SM-2 personal self-study scheduling algorithm.
 * - rating 1 ("Da ripassare"): resets repetitions to 0, review immediately / within 1 day
 * - rating 3 ("Difficile"): modest interval growth
 * - rating 4 ("Buono"): standard SM-2 spacing
 * - rating 5 ("Padronanza"): expanded SM-2 spacing
 */
export function applySm2Review(card: FlashcardRecord, rating: Sm2Rating): FlashcardRecord {
  const prevEase = Number.isFinite(card.easeFactor) ? card.easeFactor : 2.5;
  let repetitions = card.repetitions || 0;
  let intervalDays = card.intervalDays || 0;

  if (rating < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * prevEase));
    }
    repetitions += 1;
  }

  const nextEase = Math.max(
    1.3,
    Number((prevEase + (0.1 - (5 - rating) * (0.08 + (5 - rating) * 0.02))).toFixed(2))
  );

  const nextReviewMs = Date.now() + intervalDays * 24 * 60 * 60 * 1000;

  return {
    ...card,
    repetitions,
    intervalDays,
    easeFactor: nextEase,
    lastRating: rating,
    nextReviewAt: new Date(nextReviewMs).toISOString(),
  };
}

export function countDueCards(deck: FlashcardDeck): number {
  const now = Date.now();
  return deck.cards.filter((c) => {
    const dueMs = Date.parse(c.nextReviewAt);
    return Number.isNaN(dueMs) || dueMs <= now;
  }).length;
}
