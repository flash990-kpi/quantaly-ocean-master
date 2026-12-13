import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const wallActionSchema = z.object({
  action: z.enum(['get_stem_question', 'drop_the_wall']),
  userUid: z.string().max(128).optional(),
  squadId: z.string().max(128).optional(),
});

const STEM_QUESTIONS = [
  {
    id: 'stem-1',
    question:
      'In un circuito LC ideale con L = 2mH e C = 5uF, calcola la frequenza di risonanza f0 in Hz.',
    options: ['1591 Hz', '3183 Hz', '5000 Hz', '1000 Hz'],
    correctOption: 0,
  },
  {
    id: 'stem-2',
    question:
      'Un algoritmo di ricerca binaria su un array ordinato di 1024 elementi esegue al massimo quanti confronti?',
    options: ['10 confronti', '1024 confronti', '512 confronti', '20 confronti'],
    correctOption: 0,
  },
  {
    id: 'stem-3',
    question:
      'Qual è la forza di Lorentz agente su una carica q in un campo B alla velocità v perpendicolare?',
    options: ['F = q * v * B', 'F = q * v / B', 'F = m * a^2', 'F = I * L'],
    correctOption: 0,
  },
];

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

    const { action } = parsed.data;

    if (action === 'get_stem_question') {
      const selected = STEM_QUESTIONS[Math.floor(Math.random() * STEM_QUESTIONS.length)];
      return NextResponse.json({ question: selected });
    }

    const slots = [1, 2, 3, 4, 5];
    const multipliers = [500, 1000, 1500, 2500, 5000];

    const spheres = Array.from({ length: 3 }, (_, i) => {
      const slot = slots[Math.floor(Math.random() * slots.length)];
      const multiplier = multipliers[Math.floor(Math.random() * multipliers.length)];
      return { id: i + 1, slot, multiplier };
    });

    const totalBonusTokens = spheres.reduce((sum, s) => sum + s.multiplier, 0);

    return NextResponse.json({
      spheres,
      totalBonusTokens,
      message: 'The Wall Drop calcolato con successo dal server Quantaly!',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Errore calcolo The Wall';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
