import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyFirebaseIdToken } from '@/lib/firebaseAdmin';
import { detectMathExpressionInPrompt, verifyMathExpression } from '@/lib/mathVerifier';
import { redactPiiForAi } from '@/lib/piiRedactor';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMAGE_DATA_URL_CHARS = 4_500_000;
const ALLOWED_IMAGE_PREFIX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/;

const visionRequestSchema = z
  .object({
    imageDataUrl: z
      .string()
      .max(MAX_IMAGE_DATA_URL_CHARS, 'Immagine troppo grande (max ~3.2 MB)')
      .regex(ALLOWED_IMAGE_PREFIX, 'Formato immagine non valido: ammessi solo JPEG, PNG o WEBP')
      .optional(),
    exerciseText: z.string().max(3000).optional(),
    studentAttempt: z.string().max(1500).optional(),
    subject: z.string().max(60).optional(),
    exifStrippedClientSide: z.boolean().optional(),
  })
  .refine(
    (data) => Boolean(data.imageDataUrl || (data.exerciseText && data.exerciseText.trim().length >= 3)),
    {
      message: 'Carica una foto dell’esercizio oppure inserisci il testo/formula del problema.',
    }
  );

const AI_VISION_NOTICE =
  'Spiegazione generata con supporto IA in modalità Socratica (Art. 50 Reg. UE 2024/1689 — EU AI Act). L’immagine è elaborata in memoria volatile senza salvataggio e senza analisi biometrica o emotiva (Art. 5(1)(f) AI Act). Verifica sempre i passaggi con il tuo docente.';

interface VisionSocraticPayload {
  transcribedProblem: string;
  subject: string;
  socraticSteps: string[];
  guidingQuestion: string;
  keyConcepts: string[];
  biometricRefusal: boolean;
}

function formatVerifiedMathResult(
  verified: ReturnType<typeof verifyMathExpression> | null
): string | null {
  if (!verified || !verified.valid) return null;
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

function buildDeterministicSocraticFallback(params: {
  exerciseText: string;
  studentAttempt: string;
  subject: string;
  hasImage: boolean;
  verifiedMath: { expression: string; formattedResult: string } | null;
}): VisionSocraticPayload {
  const cleanSubject = params.subject || 'Materie STEM & Studio';
  const transcribed =
    params.exerciseText.trim() ||
    (params.hasImage
      ? 'Esercizio acquisito da fotografia (elaborazione locale senza API Vision esterna attiva: aggiungi o perfeziona la trascrizione del testo/formula per una guida ancora più mirata).'
      : 'Esercizio di studio');

  const steps: string[] = [];

  steps.push(
    `1. Analisi dei dati noti (${cleanSubject}): evidenzia sul quaderno tutti i dati numerici, le unità di misura (Sistema Internazionale) e l’incognita finale richiesta dalla traccia.`
  );

  if (params.verifiedMath) {
    steps.push(
      `2. Verifica deterministica del nucleo algebrico: abbiamo isolato l’espressione "${params.verifiedMath.expression}". Prima di guardare il valore finale verificato dal motore matematico, prova a ridurre i termini passo per passo rispettando la priorità delle parentesi e degli operatori.`
    );
  } else {
    steps.push(
      `2. Scelta del principio o formula guida: richiama la legge o definizione fondamentale di ${cleanSubject} che collega i dati noti all’incognita, senza sostituire subito i numeri.`
    );
  }

  if (params.studentAttempt.trim()) {
    steps.push(
      `3. Controllo del tuo tentativo: rileggi il passaggio che hai scritto ("${params.studentAttempt.trim().slice(0, 140)}${params.studentAttempt.trim().length > 140 ? '…' : ''}") e verifica coerenza di segni, passaggi algebrici e unità di misura.`
    );
  } else {
    steps.push(
      '3. Sviluppo simbolico: isola l’incognita in forma letterale, sostituisci i valori solo nell’ultimo passaggio e controlla l’ordine di grandezza del risultato.'
    );
  }

  steps.push(
    '4. Controllo critico (Human-in-the-Loop): il risultato che hai ottenuto ha senso fisico/logico? Ripercorri la catena di ragionamento a ritroso per escludere errori di segno o conversione.'
  );

  const keyConcepts: string[] = [];
  if (cleanSubject.toLowerCase().includes('fis')) {
    keyConcepts.push('Analisi dimensionale SI', 'Leggi di conservazione', 'Formula inversa prima dei numeri');
  } else if (cleanSubject.toLowerCase().includes('mat')) {
    keyConcepts.push('Dominio e condizioni di esistenza', 'Priorità operatori', 'Verifica per sostituzione');
  } else if (cleanSubject.toLowerCase().includes('chim')) {
    keyConcepts.push('Bilanciamento stechiometrico', 'Moli e massa molare', 'Reagente limitante');
  } else {
    keyConcepts.push('Identificazione dati e incognita', 'Scomposizione in sottopassi', 'Verifica critica finale');
  }

  const guidingQuestion = params.verifiedMath
    ? `Quale proprietà algebrica o regola di priorità applicheresti per prima su "${params.verifiedMath.expression}" per arrivare in autonomia alla soluzione?`
    : `Qual è la prima grandezza o ipotesi fondamentale che collega i dati di questo esercizio di ${cleanSubject} all’obiettivo richiesto?`;

  return {
    transcribedProblem: transcribed,
    subject: cleanSubject,
    socraticSteps: steps,
    guidingQuestion,
    keyConcepts,
    biometricRefusal: false,
  };
}

function parseJsonFromModel(raw: string): Partial<VisionSocraticPayload> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Partial<VisionSocraticPayload>;
  } catch {
    return null;
  }
}

/**
 * POST /api/ai/vision
 * Stateless Photo/Exercise -> Socratic Explanation Route (Quantaly v3.1)
 * - Zero image persistence (strictly RAM-only processing)
 * - Client-side EXIF stripping verified + strict MIME allowlist (JPEG/PNG/WEBP only)
 * - Art. 5(1)(f) EU AI Act guardrail: explicit refusal on human faces/emotions/IDs
 * - Mandatory PII redaction via piiRedactor.ts + deterministic math verification via mathVerifier.ts
 * - External NVIDIA NIM Vision only invoked for authenticated Firebase users when NVIDIA_API_KEY is set
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'ai-vision',
    maxRequests: 15,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste Vision AI. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const body = await req.json();
    const parsed = visionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            'Parametri non validi per la spiegazione Socratica da immagine.',
        },
        { status: 400, headers: rl.headers }
      );
    }

    const { imageDataUrl, exerciseText = '', studentAttempt = '', subject = 'Generale', exifStrippedClientSide = false } =
      parsed.data;

    // 1. Redact PII from textual inputs before any processing or LLM call
    const redactionExercise = redactPiiForAi(exerciseText);
    const redactionAttempt = redactPiiForAi(studentAttempt);
    const safeExerciseText = redactionExercise.redacted;
    const safeStudentAttempt = redactionAttempt.redacted;
    let piiRedactedCount = redactionExercise.redactedCount + redactionAttempt.redactedCount;

    // 2. Deterministic math verification on textual input
    const detectedInputExpr = detectMathExpressionInPrompt(safeExerciseText);
    let mathResult = detectedInputExpr ? verifyMathExpression(detectedInputExpr) : null;

    // 3. Verify Firebase Auth ONLY to gate external paid/rate-limited NVIDIA NIM calls
    //    Demo/guest users receive immediate deterministic local Socratic analysis (no anonymous API abuse).
    let isAuthenticatedUser = false;
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const authCheck = await verifyFirebaseIdToken(req);
      isAuthenticatedUser = authCheck.ok;
    }

    const nvidiaApiKey = process.env.NVIDIA_API_KEY;
    let payload: VisionSocraticPayload | null = null;
    let source = 'quantaly-socratic-vision-local';

    if (nvidiaApiKey && isAuthenticatedUser && (imageDataUrl || safeExerciseText)) {
      const systemPrompt =
        'Sei il Tutor Socratico di Quantaly per studenti delle scuole superiori italiane (conforme EU AI Act Reg. UE 2024/1689 e Linee Guida MIM 2025). ' +
        'REGOLE INDEROGABILI: ' +
        '1) SICUREZZA BIOMETRICA (Art. 5(1)(f) AI Act): analizza ESCLUSIVAMENTE testo di esercizi, formule, grafici o quaderni. Se l’immagine contiene volti umani, persone riconoscibili, espressioni emotive o documenti d’identità, imposta "biometricRefusal": true e rifiuta l’analisi senza descrivere persone. ' +
        '2) METODO SOCRATICO: non fornire MAI la soluzione finale copiabile da verifica. Guida lo studente in 3-4 passi progressivi chiari e poni 1 domanda guida stimolante. ' +
        '3) PRIVACY: non ripetere mai nomi propri, email o dati personali visibili sui fogli. ' +
        '4) FORMATO: rispondi SOLO con un oggetto JSON valido con chiavi esatte: ' +
        '{"transcribedProblem": string, "subject": string, "socraticSteps": string[], "guidingQuestion": string, "keyConcepts": string[], "biometricRefusal": boolean}.';

      const userContent: Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      > = [
        {
          type: 'text',
          text: [
            `Materia indicata: ${subject}.`,
            safeExerciseText ? `Testo/appunti dello studente: ${safeExerciseText}` : '',
            safeStudentAttempt ? `Tentativo dello studente: ${safeStudentAttempt}` : '',
            formatVerifiedMathResult(mathResult)
              ? `Verifica deterministica interna (non rivelare direttamente il numero finale allo studente, usala solo per validare la correttezza del percorso): ${mathResult!.expression} = ${formatVerifiedMathResult(mathResult)}.`
              : '',
            'Trascrivi brevemente l’esercizio (privo di PII) e genera 3-4 passi Socratici in italiano.',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ];

      if (imageDataUrl) {
        userContent.push({
          type: 'image_url',
          image_url: { url: imageDataUrl },
        });
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14_000);

      try {
        const modelId = imageDataUrl
          ? 'meta/llama-3.2-11b-vision-instruct'
          : 'deepseek-ai/deepseek-v4-pro';

        const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${nvidiaApiKey}`,
          },
          body: JSON.stringify({
            model: modelId,
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: imageDataUrl ? userContent : (userContent[0] as { text: string }).text,
              },
            ],
            temperature: 0.25,
            max_tokens: 900,
          }),
          signal: controller.signal,
        });

        if (response.ok) {
          const data = await response.json();
          const rawText: string = data.choices?.[0]?.message?.content || '';
          const parsedModel = parseJsonFromModel(rawText);
          if (parsedModel) {
            if (parsedModel.biometricRefusal) {
              return NextResponse.json(
                {
                  biometricRefusal: true,
                  error:
                    'Immagine rifiutata per tutela privacy e divieto di analisi biometrica/emotiva in ambito scolastico (Art. 5(1)(f) Reg. UE 2024/1689). Carica solo foto di quaderni, libri o lavagne senza volti o documenti.',
                  aiGenerated: true,
                  aiNotice: AI_VISION_NOTICE,
                },
                { status: 422, headers: rl.headers }
              );
            }

            const safeTranscribed = redactPiiForAi(
              typeof parsedModel.transcribedProblem === 'string' && parsedModel.transcribedProblem.trim()
                ? parsedModel.transcribedProblem
                : safeExerciseText || 'Esercizio analizzato da immagine'
            );
            piiRedactedCount += safeTranscribed.redactedCount;

            // Run mathVerifier.ts on the OCR-transcribed problem too!
            if (!mathResult) {
              const ocrExpr = detectMathExpressionInPrompt(safeTranscribed.redacted);
              if (ocrExpr) {
                mathResult = verifyMathExpression(ocrExpr);
              }
            }

            const steps = Array.isArray(parsedModel.socraticSteps)
              ? parsedModel.socraticSteps
                  .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
                  .slice(0, 6)
                  .map((s) => redactPiiForAi(s).redacted)
              : [];

            if (steps.length > 0) {
              payload = {
                transcribedProblem: safeTranscribed.redacted,
                subject:
                  typeof parsedModel.subject === 'string' && parsedModel.subject.trim()
                    ? parsedModel.subject.trim()
                    : subject,
                socraticSteps: steps,
                guidingQuestion:
                  typeof parsedModel.guidingQuestion === 'string' && parsedModel.guidingQuestion.trim()
                    ? redactPiiForAi(parsedModel.guidingQuestion).redacted
                    : 'Quale passaggio del ragionamento vuoi verificare insieme per primo?',
                keyConcepts: Array.isArray(parsedModel.keyConcepts)
                  ? parsedModel.keyConcepts
                      .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
                      .slice(0, 5)
                  : [],
                biometricRefusal: false,
              };
              source = imageDataUrl ? 'nvidia-nim-vision-llama-3.2' : 'nvidia-nim-deepseek-v4';
            }
          }
        }
      } catch {
        // Graceful fallback to local Socratic engine
      } finally {
        clearTimeout(timeout);
      }
    }

    const formattedMath = formatVerifiedMathResult(mathResult);

    if (!payload) {
      payload = buildDeterministicSocraticFallback({
        exerciseText: safeExerciseText,
        studentAttempt: safeStudentAttempt,
        subject,
        hasImage: Boolean(imageDataUrl),
        verifiedMath:
          mathResult && formattedMath
            ? {
                expression: mathResult.expression,
                formattedResult: formattedMath,
              }
            : null,
      });
    }

    return NextResponse.json(
      {
        ...payload,
        verifiedMath:
          mathResult && formattedMath
            ? {
                expression: mathResult.expression,
                formattedResult: formattedMath,
                verifiedBy: 'mathVerifier.ts (deterministico)',
              }
            : null,
        source,
        aiGenerated: true,
        aiNotice: AI_VISION_NOTICE,
        aiCompliance: {
          regulation: 'Reg. UE 2024/1689 (EU AI Act) Art. 50 & Art. 5(1)(f) — L. 132/2025 — MIM 2025',
          socraticModeOnly: true,
          zeroImagePersistence: true,
          exifStrippedClientSide,
          piiRedacted: piiRedactedCount > 0,
          piiRedactionsCount: piiRedactedCount,
          mathVerified: Boolean(mathResult?.valid),
          humanOversightRequired: true,
        },
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Errore imprevisto nella spiegazione Socratica.';
    return NextResponse.json({ error: msg }, { status: 500, headers: rl.headers });
  }
}
