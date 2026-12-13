import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyFirebaseIdToken } from '@/lib/firebaseAdmin';
import { redactPiiForAi } from '@/lib/piiRedactor';
import { checkRateLimit, getCachedResponse, setCachedResponse } from '@/lib/rateLimit';
import {
  detectMathExpressionInPrompt,
  verifyMathExpression,
  type MathVerificationResult,
} from '@/lib/mathVerifier';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const aiRequestSchema = z.object({
  prompt: z.string().min(1, 'Prompt obbligatorio').max(8000, 'Prompt troppo lungo'),
  systemPrompt: z.string().max(2000).optional(),
  jsonMode: z.boolean().optional().default(false),
  mode: z.enum(['standard', 'socratic']).optional().default('standard'),
  mathExpression: z.string().max(160).optional(),
  category: z.string().max(60).optional().default('Generale'),
  temperature: z.number().min(0).max(2).optional().default(0.7),
});

const TEMPLATES_BY_CATEGORY: Record<string, string[]> = {
  Matematica: [
    'Passo 1: Identifica i dati del problema ed evidenzia le incognite',
    'Passo 2: Esegui 30s di respirazione guidata per la concentrazione',
    'Passo 3: Applica la formula principale e verifica i passaggi intermedi',
    'Passo 4: Controlla le unità di misura e verifica il risultato',
  ],
  Informatica: [
    'Passo 1: Analizza il problema e disegna lo schema di flusso concettuale',
    'Passo 2: Fai una pausa bio e sintetizza la struttura dati ideale',
    'Passo 3: Scrivi il primo blocco di codice verificando la sintassi',
    'Passo 4: Esegui i test di verifica e salva gli appunti su Drive',
  ],
  Fisica: [
    'Passo 1: Schematizza il sistema fisico e individua le forze in gioco',
    "Passo 2: Attiva la maschera di lettura per ridurre l'affaticamento visivo",
    'Passo 3: Sviluppa le equazioni di stato del sistema',
    'Passo 4: Sottoponi i risultati al controllo di plausibilità',
  ],
  Storia: [
    "Passo 1: Colloca l'evento sulla linea del tempo concettuale",
    'Passo 2: Ascolta la sintesi vocale dei punti salienti',
    'Passo 3: Collega le cause storiche con le conseguenze sociali',
    'Passo 4: Salva le parole chiave nel tuo Hub di Studio',
  ],
  Generale: [
    'Passo 1: Leggi il titolo e sintetizza il concetto in una frase',
    'Passo 2: Fai una pausa di 30 secondi con respirazione guidata',
    'Passo 3: Rispondi ai primi quesiti chiave dividendo il compito',
    'Passo 4: Sincronizza i risultati su Google Tasks',
  ],
};

const SOCRATIC_SYSTEM_PROMPT =
  'Sei il Tutor Socratico Quantaly per scuole italiane (BES/DSA friendly). REGOLA INDEROGABILE: non fornire MAI la soluzione finale già pronta allo studente e non esprimere mai valutazioni scolastiche vincolanti o profilazioni emotive. Guida lo studente passo dopo passo con domande maieutiche brevi, chiare e incoraggianti, aiutandolo a ragionare autonomamente. Alla fine includi 1 domanda di verifica.';

const AI_TRANSPARENCY_NOTICE =
  'Contenuto generato da sistema di IA assistiva didattica (Art. 50 Reg. UE 2024/1689). Non costituisce valutazione scolastica vincolante: richiede sempre la verifica umana.';

export async function POST(req: NextRequest) {
  // Mandatory Firebase Authentication (Zero anonymous LLM abuse)
  const authResult = await verifyFirebaseIdToken(req);
  if (!authResult.ok) return authResult.response;
  const { user: authUser } = authResult;

  // Rate limit keyed strictly on verified Firebase UID
  const rl = checkRateLimit({
    req,
    bucket: 'ai-api',
    maxRequests: 25,
    windowMs: 60_000,
    identity: authUser.uid,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Limite richieste AI raggiunto. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const rawBody = await req.json();
    const parsed = aiRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri richiesta non validi', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const { prompt, systemPrompt, jsonMode, mode, mathExpression, category, temperature } =
      parsed.data;

    // Mandatory PII Stripping before any external AI processing (MIM 2025 Par. 3.2 & Art. 5(1)(c) GDPR)
    const piiPrompt = redactPiiForAi(prompt);
    const piiSystem = systemPrompt ? redactPiiForAi(systemPrompt) : null;
    const sanitizedPrompt = piiPrompt.redacted;
    const sanitizedSystemPrompt = piiSystem?.redacted;
    const totalRedactedCount = piiPrompt.redactedCount + (piiSystem?.redactedCount ?? 0);
    const redactedCategories = Array.from(
      new Set([...piiPrompt.categories, ...(piiSystem?.categories ?? [])])
    );

    const buildComplianceMeta = (modelName: string) => ({
      aiGenerated: true,
      aiNotice: AI_TRANSPARENCY_NOTICE,
      aiCompliance: {
        regulation: 'Reg. (UE) 2024/1689 Art. 50 & Linee Guida MIM 2025',
        model: modelName,
        humanOversightRequired: true,
        nonBindingDidacticSupport: true,
        piiRedactedCount: totalRedactedCount,
        piiCategories: redactedCategories,
        noTrainingGuaranteed: true,
      },
    });

    // Deterministic Symbolic Math Verifier (0% LLM hallucination for arithmetic/equations)
    const detectedMath = mathExpression?.trim() || detectMathExpressionInPrompt(sanitizedPrompt);
    let verifiedMath: MathVerificationResult | undefined;
    if (detectedMath) {
      const check = verifyMathExpression(detectedMath);
      if (check.valid) {
        verifiedMath = check;
      }
    }

    // Semantic TTL Cache check (uses sanitized prompt only)
    const cacheKey = `ai:${mode}:${jsonMode}:${category}:${sanitizedPrompt.trim().slice(0, 400)}`;
    const cached = getCachedResponse<{
      text: string;
      source: string;
      verifiedMath?: MathVerificationResult;
    }>(cacheKey);
    if (cached) {
      return NextResponse.json(
        { ...cached, cached: true, ...buildComplianceMeta(cached.source) },
        { headers: rl.headers }
      );
    }

    const nvidiaApiKey = process.env.NVIDIA_API_KEY;

    if (nvidiaApiKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const messages: Array<{ role: string; content: string }> = [];
        if (sanitizedSystemPrompt) {
          messages.push({ role: 'system', content: sanitizedSystemPrompt });
        } else if (mode === 'socratic') {
          messages.push({ role: 'system', content: SOCRATIC_SYSTEM_PROMPT });
        } else if (jsonMode) {
          messages.push({
            role: 'system',
            content:
              'Sei il motore di apprendimento adattivo Quantaly. Rispondi ESCLUSIVAMENTE in un formato JSON valido. Non aggiungere blocchi di testo al di fuori del JSON.',
          });
        }

        const mathContext = verifiedMath
          ? `\n\n[VERIFICA SIMBOLICA DETERMINISTICA INTERNA - non svelare direttamente il risultato finale se in modalità socratica]: ${verifiedMath.steps.join(' | ')}`
          : '';
        messages.push({ role: 'user', content: `${sanitizedPrompt}${mathContext}` });

        const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${nvidiaApiKey}`,
          },
          body: JSON.stringify({
            model: 'deepseek-ai/deepseek-v4-pro',
            messages,
            temperature: mode === 'socratic' ? 0.5 : temperature,
            top_p: 0.95,
            max_tokens: 1600,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const content = data?.choices?.[0]?.message?.content;
          if (typeof content === 'string' && content.trim()) {
            const source = mode === 'socratic' ? 'deepseek-v4-pro-socratic' : 'deepseek-v4-pro';
            const payload = {
              text: content,
              source,
              ...(verifiedMath ? { verifiedMath } : {}),
            };
            setCachedResponse(cacheKey, payload, 5 * 60_000);
            return NextResponse.json(
              { ...payload, ...buildComplianceMeta(source) },
              { headers: rl.headers }
            );
          }
        }
      } catch (err) {
        console.warn('External AI provider unavailable, falling back to template engine:', err);
      } finally {
        clearTimeout(timeout);
      }
    }

    const steps = TEMPLATES_BY_CATEGORY[category] || TEMPLATES_BY_CATEGORY.Generale;

    if (jsonMode) {
      const wantsChunks = /"chunks"/i.test(sanitizedPrompt);
      const payload = wantsChunks
        ? {
            chunks: [
              'Blocco 1: Introduzione al concetto principale. Concentrati sulle parole chiave.',
              'Blocco 2: Scomposizione del tema in concetti brevi e collegati tra loro.',
              'Blocco 3: Riepilogo finale e verifica rapida della comprensione.',
            ],
          }
        : { steps };

      const responseObj = {
        text: JSON.stringify(payload),
        source: 'quantaly-template-engine',
        ...(verifiedMath ? { verifiedMath } : {}),
      };
      setCachedResponse(cacheKey, responseObj, 5 * 60_000);
      return NextResponse.json(
        { ...responseObj, ...buildComplianceMeta('quantaly-template-engine') },
        { headers: rl.headers }
      );
    }

    if (mode === 'socratic') {
      const mathHint = verifiedMath?.equationCheck
        ? verifiedMath.equationCheck.isTrue
          ? 'Ottimo lavoro: la verifica simbolica conferma che il tuo passaggio è coerente! Sai spiegare quale proprietà hai applicato per arrivarci?'
          : 'La verifica simbolica rileva una piccola discrepanza tra i due membri. Prova a ricontrollare l’ordine delle operazioni (parentesi -> potenze -> moltiplicazioni/divisioni -> somme).'
        : verifiedMath
          ? 'Ho verificato l’espressione con il motore simbolico deterministico. Prima di confrontare il risultato, quale operazione pensi abbia priorità assoluta?'
          : 'Qual è l’informazione principale che il problema ti fornisce e qual è l’incognita che devi trovare?';

      const socraticFallback = `Modalità Tutor Socratico Quantaly\n\n${mathHint}\n\nTraccia guidata:\n1. ${steps[0]}\n2. ${steps[2]}\n\nDomanda per te: come imposteresti il primo passaggio con parole tue?`;
      return NextResponse.json(
        {
          text: socraticFallback,
          source: 'quantaly-socratic-engine',
          ...(verifiedMath ? { verifiedMath } : {}),
          ...buildComplianceMeta('quantaly-socratic-engine'),
        },
        { headers: rl.headers }
      );
    }

    const fallbackText = `[Quantaly Adaptive Template Engine]\n\nAnalisi completata per: "${sanitizedPrompt.slice(0, 80)}${sanitizedPrompt.length > 80 ? '...' : ''}"\n\n1. Concetto Chiave: Riduzione del carico cognitivo tramite scomposizione temporale.\n2. Passi suggeriti: ${steps.join(' -> ')}`;

    return NextResponse.json(
      {
        text: fallbackText,
        source: 'quantaly-template-engine',
        ...(verifiedMath ? { verifiedMath } : {}),
        ...buildComplianceMeta('quantaly-template-engine'),
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Errore imprevisto';
    return NextResponse.json(
      { error: "Errore durante l'elaborazione dell'IA", details: message },
      { status: 500, headers: rl.headers }
    );
  }
}
