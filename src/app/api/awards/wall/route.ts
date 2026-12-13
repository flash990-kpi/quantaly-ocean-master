import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const wallActionSchema = z.object({
  action: z.enum(['get_stem_question', 'get_stem_pack', 'drop_the_wall']),
  userUid: z.string().max(128).optional(),
  squadId: z.string().max(128).optional(),
  correctCount: z.number().int().min(0).max(10).optional(),
  totalQuestions: z.number().int().min(1).max(10).optional(),
  violations: z.number().int().min(0).max(20).optional(),
});

const STEM_QUESTIONS = [
  {
    id: 'stem-1',
    category: 'Elettronica',
    question:
      'In un circuito LC ideale con L = 2 mH e C = 5 uF, qual è la frequenza di risonanza f0 approssimata?',
    options: ['1591 Hz', '3183 Hz', '5000 Hz', '1000 Hz'],
    correctOption: 0,
  },
  {
    id: 'stem-2',
    category: 'Informatica',
    question:
      'Un algoritmo di ricerca binaria su un array ordinato di 1024 elementi esegue al massimo quanti confronti?',
    options: ['10 confronti', '1024 confronti', '512 confronti', '20 confronti'],
    correctOption: 0,
  },
  {
    id: 'stem-3',
    category: 'Fisica',
    question:
      'Qual è il modulo della forza di Lorentz agente su una carica q che si muove a velocità v perpendicolare a un campo magnetico B?',
    options: ['F = q * v * B', 'F = q * v / B', 'F = m * a^2', 'F = I * L'],
    correctOption: 0,
  },
  {
    id: 'stem-4',
    category: 'Matematica',
    question: 'Qual è la derivata prima della funzione f(x) = ln(3x^2 + 1)?',
    options: ['6x / (3x^2 + 1)', '1 / (3x^2 + 1)', '3x / (3x^2 + 1)', '6x * ln(3x^2 + 1)'],
    correctOption: 0,
  },
  {
    id: 'stem-5',
    category: 'Logica & Sistemi',
    question:
      'In algebra booleana, secondo le leggi di De Morgan, a cosa equivale NOT (A AND B)?',
    options: ['(NOT A) OR (NOT B)', '(NOT A) AND (NOT B)', 'A XOR B', 'A OR (NOT B)'],
    correctOption: 0,
  },
  {
    id: 'stem-6',
    category: 'Chimica',
    question:
      'Qual è il pH di una soluzione acquosa di acido cloridrico (acido forte) a concentrazione 0.001 M?',
    options: ['pH 3', 'pH 1', 'pH 11', 'pH 7'],
    correctOption: 0,
  },
  {
    id: 'stem-7',
    category: 'Algoritmi',
    question:
      'Qual è la complessità temporale nel caso peggiore dell’algoritmo Merge Sort su n elementi?',
    options: ['O(n log n)', 'O(n^2)', 'O(log n)', 'O(n)'],
    correctOption: 0,
  },
];

function shuffleOptions<T extends { options: string[]; correctOption: number }>(q: T): T {
  const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctOption }));
  for (let i = indexed.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }
  return {
    ...q,
    options: indexed.map((item) => item.text),
    correctOption: indexed.findIndex((item) => item.isCorrect),
  };
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = wallActionSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Azione non valida', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { action, correctCount = 3, totalQuestions = 5, violations = 0 } = parsed.data;

    if (action === 'get_stem_question') {
      const selected = STEM_QUESTIONS[Math.floor(Math.random() * STEM_QUESTIONS.length)];
      return NextResponse.json({ question: shuffleOptions(selected) });
    }

    if (action === 'get_stem_pack') {
      const pool = [...STEM_QUESTIONS];
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const pack = pool.slice(0, 5).map(shuffleOptions);
      return NextResponse.json({ questions: pack });
    }

    // drop_the_wall: number of spheres scales with correct answers (1 to 5 spheres)
    const sphereCount = Math.max(1, Math.min(5, correctCount));
    const slotMultipliers = [150, 300, 500, 300, 150];
    const penaltyFactor = violations > 0 ? Math.max(0.4, 1 - violations * 0.25) : 1;

    const spheres = Array.from({ length: sphereCount }, (_, i) => {
      const slot = Math.floor(Math.random() * 5) + 1;
      const base = slotMultipliers[slot - 1];
      const multiplier = Math.round(base * penaltyFactor);
      return { id: i + 1, slot, multiplier };
    });

    const accuracy = Math.round((correctCount / Math.max(1, totalQuestions)) * 100);
    const totalBonusTokens = spheres.reduce((sum, s) => sum + s.multiplier, 0);

    return NextResponse.json({
      spheres,
      accuracy,
      totalBonusTokens,
      message:
        violations > 0
          ? `The Wall completato con penalità anti-cheat (${violations} segnalazioni).`
          : 'The Wall calcolato e verificato dal server Quantaly.',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Errore calcolo The Wall';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
