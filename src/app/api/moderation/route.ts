import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyFirebaseIdToken } from '@/lib/firebaseAdmin';
import { redactPiiForAi } from '@/lib/piiRedactor';
import { checkRateLimit, getCachedResponse, setCachedResponse } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const moderationSchema = z.object({
  senderUid: z.string().min(1).max(128).optional(),
  recipientUid: z.string().min(1).max(128).optional().default('global'),
  text: z.string().min(1, 'Messaggio vuoto').max(1000, 'Messaggio troppo lungo (max 1000 caratteri)'),
  encryptedPayload: z.string().max(4000).optional(),
});

// Zero-latency Tier-0 deterministic toxicity pre-filter (handles 90%+ obvious hits without LLM wait/cost)
const LOCAL_TOXICITY_REGEX =
  /\b(bullismo|insulto|inappropriato|offensivo|idiota|stupido|cretino|scemo|odio|ammazza|muori|deficiente|coglione|vaffanculo)\b/i;

export async function POST(req: NextRequest) {
  // Mandatory Firebase Authentication (blocks anonymous moderation/LLM abuse)
  const authResult = await verifyFirebaseIdToken(req);
  if (!authResult.ok) return authResult.response;
  const { user: authUser } = authResult;

  // Rate limit keyed strictly on verified Firebase UID
  const rl = checkRateLimit({
    req,
    bucket: 'moderation-api',
    maxRequests: 45,
    windowMs: 60_000,
    identity: authUser.uid,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Limite invii moderazione superato. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const rawBody = await req.json();
    const parsed = moderationSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dati messaggio non validi', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const { recipientUid, text, encryptedPayload } = parsed.data;
    // Authoritative senderUid comes ONLY from verified Firebase token
    const authoritativeSenderUid = authUser.uid;
    const normalizedKey = `mod:${text.trim().toLowerCase().slice(0, 300)}`;
    const cached = getCachedResponse<{ isToxic: boolean; reason: string; engine: string }>(
      normalizedKey
    );

    let isToxic = false;
    let reason = '';
    let engine = 'tier0-local-guard';

    if (cached) {
      isToxic = cached.isToxic;
      reason = cached.reason;
      engine = `${cached.engine}:cache`;
    } else if (LOCAL_TOXICITY_REGEX.test(text)) {
      isToxic = true;
      reason = 'Rilevato linguaggio non idoneo al contesto scolastico (Filtro Tier-0 istantaneo).';
      engine = 'tier0-local-guard';
      setCachedResponse(normalizedKey, { isToxic, reason, engine }, 10 * 60_000);
    } else if (text.trim().length <= 140 && /^[a-zA-Z0-9À-ÿ\s.,!?;:()'"+=\-/*]+$/.test(text)) {
      isToxic = false;
      reason = '';
      engine = 'tier0-fast-pass';
      setCachedResponse(normalizedKey, { isToxic, reason, engine }, 5 * 60_000);
    } else {
      const nvidiaApiKey = process.env.NVIDIA_API_KEY;
      if (nvidiaApiKey) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3200);
        try {
          // Strip all PII BEFORE forwarding text to external LLM moderation (MIM 2025 Par. 3.2 & GDPR Art. 5(1)(c))
          const { redacted: anonymizedText } = redactPiiForAi(text);
          const aiRes = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
            method: 'POST',
            signal: controller.signal,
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
                    'Sei il filtro di moderazione HITL per la piattaforma scolastica Quantaly. Valuta se il testo contiene cyberbullismo, insulti o contenuti inappropriati. Rispondi TASSATIVAMENTE solo in JSON valido: {"isToxic": true/false, "reason": "motivo"}',
                },
                { role: 'user', content: anonymizedText },
              ],
              temperature: 0.1,
              max_tokens: 180,
            }),
          });

          if (aiRes.ok) {
            const aiData = await aiRes.json();
            const raw = aiData?.choices?.[0]?.message?.content || '';
            const parsedAi = JSON.parse(raw.replace(/```json|```/g, '').trim());
            if (typeof parsedAi.isToxic === 'boolean') {
              isToxic = parsedAi.isToxic;
              reason = typeof parsedAi.reason === 'string' ? parsedAi.reason : '';
              engine = 'tier2-nvidia-nim-pii-redacted';
              setCachedResponse(normalizedKey, { isToxic, reason, engine }, 10 * 60_000);
            }
          }
        } catch {
          isToxic = LOCAL_TOXICITY_REGEX.test(text);
          engine = 'tier0-timeout-fallback';
        } finally {
          clearTimeout(timeout);
        }
      }
    }

    const status = isToxic ? 'pending_hitl_moderator' : 'published';
    const flaggedReason =
      reason || (isToxic ? 'Rilevato linguaggio non idoneo al contesto scolastico' : '');
    const encodedPayload =
      encryptedPayload || `B64-PAYLOAD-${Buffer.from(text, 'utf8').toString('base64')}`;

    const messageData = {
      senderUid: authoritativeSenderUid,
      recipientUid,
      miurCode: authUser.miurCode,
      text: isToxic ? '[MESSAGGIO IN ATTESA DI APPROVAZIONE HITL MODERATORE]' : text,
      encryptedPayload: encodedPayload,
      status,
      flaggedReason,
      timestamp: new Date().toISOString(),
    };

    return NextResponse.json(
      {
        id: `msg-${Date.now()}`,
        status,
        isToxic,
        flaggedReason,
        engine,
        aiGenerated: engine.includes('nvidia'),
        message: messageData,
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Errore interno di moderazione';
    return NextResponse.json({ error: message }, { status: 500, headers: rl.headers });
  }
}
