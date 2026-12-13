import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { extractText } from 'unpdf';
import { verifyFirebaseIdToken } from '@/lib/firebaseAdmin';
import { detectMathExpressionInPrompt, verifyMathExpression } from '@/lib/mathVerifier';
import { redactPiiForAi } from '@/lib/piiRedactor';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_PDF_DATA_URL_CHARS = 5_500_000;
const PDF_DATA_URL_REGEX = /^data:application\/pdf;base64,[A-Za-z0-9+/=\s]+$/;

const flashcardsRequestSchema = z
  .object({
    title: z.string().min(2).max(140).default('Mazzo di Studio'),
    subject: z.string().min(2).max(60).default('Generale'),
    sourceText: z.string().max(18_000).optional(),
    pdfDataUrl: z
      .string()
      .max(MAX_PDF_DATA_URL_CHARS, 'PDF troppo grande (max ~4 MB)')
      .regex(PDF_DATA_URL_REGEX, 'Allegato non valido: caricare un file PDF valido.')
      .optional(),
    count: z.number().int().min(4).max(12).optional().default(8),
  })
  .refine(
    (data) => Boolean(data.pdfDataUrl || (data.sourceText && data.sourceText.trim().length >= 30)),
    {
      message: 'Inserisci almeno 30 caratteri di appunti oppure carica un file PDF.',
    }
  );

export interface GeneratedFlashcardItem {
  id: string;
  front: string;
  back: string;
  hint: string;
  topic: string;
}

const AI_FLASHCARD_NOTICE =
  'Flashcard generate automaticamente per autovalutazione personale (Art. 50 Reg. UE 2024/1689 — EU AI Act). Strumento di ripasso non valutativo: nessun voto scolastico né profilazione predittiva (escluso alto rischio All. III punto 3 AI Act).';

function formatVerifiedMathResult(verified: ReturnType<typeof verifyMathExpression>): string | null {
  if (!verified.valid) return null;
  if (verified.equationCheck) {
    const { lhs, rhs, isTrue } = verified.equationCheck;
    return isTrue
      ? `Uguaglianza verificata (${lhs} = ${rhs})`
      : `Discrepanza rilevata (${lhs} ≠ ${rhs})`;
  }
  if (typeof verified.computedValue === 'number' && Number.isFinite(verified.computedValue)) {
    return String(verified.computedValue);
  }
  return null;
}

function extractMathVerifications(text: string): Array<{ expression: string; result: string }> {
  const results: Array<{ expression: string; result: string }> = [];
  const seen = new Set<string>();
  const lines = text.split(/\n+/);
  for (const line of lines) {
    const expr = detectMathExpressionInPrompt(line);
    if (!expr || seen.has(expr)) continue;
    const verified = verifyMathExpression(expr);
    const formatted = formatVerifiedMathResult(verified);
    if (formatted) {
      seen.add(expr);
      results.push({ expression: verified.expression, result: formatted });
      if (results.length >= 4) break;
    }
  }
  return results;
}

function buildDeterministicFlashcards(params: {
  title: string;
  subject: string;
  text: string;
  count: number;
  verifiedMath: Array<{ expression: string; result: string }>;
}): GeneratedFlashcardItem[] {
  const { title, subject, text, count, verifiedMath } = params;
  const cards: GeneratedFlashcardItem[] = [];
  const seenFronts = new Set<string>();

  const pushCard = (front: string, back: string, hint: string, topic: string) => {
    const cleanFront = front.replace(/\s+/g, ' ').trim();
    const cleanBack = back.replace(/\s+/g, ' ').trim();
    if (!cleanFront || !cleanBack || cleanBack.length < 10) return;
    const key = cleanFront.toLowerCase().slice(0, 60);
    if (seenFronts.has(key)) return;
    seenFronts.add(key);
    cards.push({
      id: `fc-${Date.now()}-${cards.length + 1}`,
      front: cleanFront.slice(0, 220),
      back: cleanBack.slice(0, 460),
      hint: hint.replace(/\s+/g, ' ').trim().slice(0, 140),
      topic: topic.slice(0, 60),
    });
  };

  // 1. Add deterministic math formula verification cards first (if detected)
  for (const m of verifiedMath) {
    pushCard(
      `Calcola e verifica passo-passo: ${m.expression}`,
      `Risultato verificato deterministicamente: ${m.result}. Ripassa la priorità degli operatori e controlla ogni passaggio intermedio.`,
      'Applica prima le parentesi, poi potenze, moltiplicazioni/divisioni e infine somme/differenze.',
      `${subject} · Calcolo`
    );
  }

  // 2. Extract structured "Concetto: Spiegazione" or bullet lines
  const rawLines = text
    .split(/\n+/)
    .map((l) => l.replace(/^[\s•\-*–\d.)]+/, '').trim())
    .filter((l) => l.length >= 24);

  for (const line of rawLines) {
    if (cards.length >= count) break;

    const colonIdx = line.indexOf(':');
    if (colonIdx >= 4 && colonIdx <= 75) {
      const term = line.slice(0, colonIdx).replace(/^#+\s*/, '').trim();
      const explanation = line.slice(colonIdx + 1).trim();
      if (term.length >= 3 && explanation.length >= 16) {
        const words = explanation.split(/\s+/);
        pushCard(
          `Che cos’è / come si definisce "${term}"?`,
          explanation,
          `Indizio: inizia con "${words.slice(0, 4).join(' ')}…"`,
          subject
        );
        continue;
      }
    }

    // Extract "X è ..." / "X rappresenta ..." / "X indica ..."
    const defMatch = line.match(
      /^([A-ZÀ-Ü][^.,;]{3,65}?)\s+(è|sono|indica|rappresenta|definisce|consiste|stabilisce|afferma)\s+(.{18,})$/
    );
    if (defMatch) {
      const [, concept, verb, rest] = defMatch;
      pushCard(
        `Qual è il significato o il principio di "${concept.trim()}"?`,
        `${concept.trim()} ${verb} ${rest.trim()}`,
        `Richiama il verbo chiave "${verb}" nel contesto di ${subject}.`,
        subject
      );
    }
  }

  // 3. Extract sentence-level active-recall cards from remaining prose
  if (cards.length < count) {
    const sentences = text
      .replace(/\s+/g, ' ')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 45 && s.length <= 360);

    for (let i = 0; i < sentences.length && cards.length < count; i += 1) {
      const s = sentences[i];
      // Look for years/dates or formulas or capitalized key terms
      const yearMatch = s.match(/\b(1[4-9]\d{2}|20[0-2]\d)\b/);
      if (yearMatch) {
        pushCard(
          `Quale evento o snodo chiave si collega all’anno ${yearMatch[1]} in "${title}"?`,
          s,
          `Contesto storico/tematico: ${subject}.`,
          `${subject} · Cronologia`
        );
        continue;
      }

      const eqMatch = s.match(/([A-Za-z][A-Za-z0-9_']*\s*=\s*[^.,;]{3,40})/);
      if (eqMatch) {
        pushCard(
          `Spiega la relazione "${eqMatch[1].trim()}" e il suo significato in ${subject}.`,
          s,
          'Ricorda il significato di ciascuna grandezza e le sue unità di misura.',
          `${subject} · Formula`
        );
        continue;
      }

      const words = s.split(' ');
      const cue = words.slice(0, Math.min(7, words.length)).join(' ');
      pushCard(
        `Spiega e completa il concetto chiave di ${title}: "${cue}…"`,
        s,
        `Punto ${i + 1} degli appunti di ${subject}.`,
        subject
      );
    }
  }

  // 4. Guarantee at least 4 useful study cards
  const fallbackTemplates: Array<{ front: string; back: string; hint: string }> = [
    {
      front: `Qual è l’idea centrale sintetizzata in "${title}"?`,
      back: text.replace(/\s+/g, ' ').trim().slice(0, 320),
      hint: `Riformula a voce alta i concetti principali di ${subject}.`,
    },
    {
      front: `Quali collegamenti interdisciplinari puoi fare a partire da "${title}"?`,
      back: `Collega le definizioni e i principi studiati in ${subject} con esercizi pratici, esempi reali o verifiche precedenti.`,
      hint: 'Pensa a un esempio concreto o a un caso limite.',
    },
    {
      front: `Quali errori frequenti bisogna evitare studiando "${title}"?`,
      back: 'Verificare sempre ipotesi, definizioni esatte, segni/unità di misura e non confondere concetti affini.',
      hint: 'Rileggi i passaggi critici nei tuoi appunti.',
    },
    {
      front: `Come spiegheresti "${title}" a un compagno in 60 secondi?`,
      back: 'Tecnica di Feynman: parti dalla definizione semplice, aggiungi la regola/formula chiave e chiudi con un esempio applicativo.',
      hint: 'Usa parole semplici e verifica dove incontri incertezze.',
    },
  ];

  let idx = 0;
  while (cards.length < Math.min(4, count) && idx < fallbackTemplates.length) {
    const tpl = fallbackTemplates[idx++];
    pushCard(tpl.front, tpl.back, tpl.hint, subject);
  }

  return cards.slice(0, count);
}

function parseFlashcardsJson(raw: string): Array<{ front: string; back: string; hint?: string; topic?: string }> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1)) as {
      cards?: Array<{ front?: unknown; back?: unknown; hint?: unknown; topic?: unknown }>;
    };
    if (!Array.isArray(parsed.cards)) return null;
    const valid = parsed.cards
      .filter(
        (c) =>
          typeof c.front === 'string' &&
          c.front.trim().length > 4 &&
          typeof c.back === 'string' &&
          c.back.trim().length > 4
      )
      .map((c) => ({
        front: String(c.front).trim(),
        back: String(c.back).trim(),
        hint: typeof c.hint === 'string' ? c.hint.trim() : '',
        topic: typeof c.topic === 'string' ? c.topic.trim() : '',
      }));
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

/**
 * POST /api/ai/flashcards
 * PDF / Notes -> Structured Active-Recall Flashcards (Quantaly v3.1)
 * - Extracts PDF text in RAM via `unpdf` (zero file persistence)
 * - Redacts PII via `piiRedactor.ts` before any LLM call
 * - Deterministic math verification via `mathVerifier.ts`
 * - Strictly non-evaluative self-study aid (excluded from AI Act Annex III point 3)
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'ai-flashcards',
    maxRequests: 20,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste Flashcard AI. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const rawBody = await req.json();
    const parsed = flashcardsRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            'Parametri non validi per la generazione delle Flashcard.',
        },
        { status: 400, headers: rl.headers }
      );
    }

    const { title, subject, sourceText = '', pdfDataUrl, count } = parsed.data;
    let combinedText = sourceText.trim();
    let extractedFromPdf = false;

    if (pdfDataUrl) {
      try {
        const base64Part = pdfDataUrl.split(',')[1] || '';
        const pdfBytes = new Uint8Array(Buffer.from(base64Part, 'base64'));
        const extracted = await extractText(pdfBytes, { mergePages: true });
        const pdfText = (Array.isArray(extracted.text) ? extracted.text.join('\n') : extracted.text || '').trim();
        if (pdfText.length >= 20) {
          combinedText = combinedText ? `${combinedText}\n\n${pdfText}` : pdfText;
          extractedFromPdf = true;
        }
      } catch {
        if (!combinedText) {
          return NextResponse.json(
            {
              error:
                'Impossibile estrarre testo selezionabile da questo PDF (potrebbe essere una scansione immagine). Usa "Foto → Tutor Socratico" oppure incolla il testo.',
            },
            { status: 422, headers: rl.headers }
          );
        }
      }
    }

    const boundedText = combinedText.slice(0, 14_000);
    const redaction = redactPiiForAi(boundedText);
    const safeText = redaction.redacted;
    const verifiedMath = extractMathVerifications(safeText);

    // Gate external NVIDIA NIM behind verified Firebase ID token
    let isAuthenticatedUser = false;
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const authCheck = await verifyFirebaseIdToken(req);
      isAuthenticatedUser = authCheck.ok;
    }

    const nvidiaApiKey = process.env.NVIDIA_API_KEY;
    let cards: GeneratedFlashcardItem[] = [];
    let source = 'quantaly-flashcard-nlp-local';

    if (nvidiaApiKey && isAuthenticatedUser) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14_000);
      try {
        const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${nvidiaApiKey}`,
          },
          body: JSON.stringify({
            model: 'deepseek-ai/deepseek-v4-pro',
            messages: [
              {
                role: 'system',
                content:
                  'Sei un progettista didattico italiano per studenti delle superiori (conforme EU AI Act Art. 50 e Linee Guida MIM 2025). ' +
                  'Genera flashcard di ripasso attivo (active recall) chiare, accessibili anche a studenti BES/DSA (frasi concise, zero muri di testo), prive di PII e non valutative. ' +
                  'Rispondi ESCLUSIVAMENTE con JSON valido nel formato: {"cards": [{"front": "domanda sintetica", "back": "risposta chiara e precisa", "hint": "breve indizio", "topic": "sottoargomento"}]}.',
              },
              {
                role: 'user',
                content: `Titolo: ${title}\nMateria: ${subject}\nNumero esatto di flashcard richieste: ${count}\n\nTesto di studio (già redatto da PII):\n${safeText.slice(0, 8000)}`,
              },
            ],
            temperature: 0.3,
            max_tokens: 1400,
          }),
          signal: controller.signal,
        });

        if (response.ok) {
          const data = await response.json();
          const rawContent: string = data.choices?.[0]?.message?.content || '';
          const parsedCards = parseFlashcardsJson(rawContent);
          if (parsedCards && parsedCards.length > 0) {
            cards = parsedCards.slice(0, count).map((c, idx) => ({
              id: `fc-ai-${Date.now()}-${idx + 1}`,
              front: redactPiiForAi(c.front).redacted.slice(0, 220),
              back: redactPiiForAi(c.back).redacted.slice(0, 460),
              hint: redactPiiForAi(c.hint || `Ripassa il concetto chiave di ${subject}.`).redacted.slice(0, 140),
              topic: c.topic || subject,
            }));
            source = 'nvidia-nim-deepseek-v4';
          }
        }
      } catch {
        // Fallback deterministico sotto
      } finally {
        clearTimeout(timeout);
      }
    }

    if (cards.length === 0) {
      cards = buildDeterministicFlashcards({
        title,
        subject,
        text: safeText,
        count,
        verifiedMath,
      });
    }

    return NextResponse.json(
      {
        deckTitle: title,
        subject,
        cards,
        verifiedMathItems: verifiedMath,
        extractedFromPdf,
        extractedChars: safeText.length,
        source,
        aiGenerated: true,
        aiNotice: AI_FLASHCARD_NOTICE,
        aiCompliance: {
          regulation: 'Reg. UE 2024/1689 (EU AI Act) Art. 50 — All. III punto 3 (escluso: autovalutazione locale non valutativa)',
          nonEvaluativeSelfStudy: true,
          zeroPdfPersistence: true,
          piiRedacted: redaction.redactedCount > 0,
          piiRedactionsCount: redaction.redactedCount,
          mathVerifiedCount: verifiedMath.length,
          humanOversightRequired: true,
        },
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Errore imprevisto nella generazione Flashcard.';
    return NextResponse.json({ error: msg }, { status: 500, headers: rl.headers });
  }
}
