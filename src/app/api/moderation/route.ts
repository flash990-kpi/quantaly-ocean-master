import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const moderationSchema = z.object({
  senderUid: z.string().min(1).max(128),
  recipientUid: z.string().min(1).max(128).optional().default('global'),
  text: z.string().min(1, 'Messaggio vuoto').max(2000, 'Messaggio troppo lungo'),
  encryptedPayload: z.string().max(4000).optional(),
});

const LOCAL_TOXICITY_REGEX =
  /\b(bullismo|insulto|inappropriato|offensivo|idiota|stupido|cretino|scemo|odio)\b/i;

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = moderationSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dati messaggio non validi', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { senderUid, recipientUid, text, encryptedPayload } = parsed.data;
    const nvidiaApiKey = process.env.NVIDIA_API_KEY;

    let isToxic = false;
    let reason = '';

    if (nvidiaApiKey) {
      try {
        const aiRes = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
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
                  'Sei il filtro di moderazione HITL per la piattaforma scolastica Quantaly. Valuta se il testo contiene cyberbullismo, insulti o contenuti inappropriati. Rispondi TASSATIVAMENTE solo in JSON valido: {"isToxic": true/false, "reason": "motivo"}',
              },
              { role: 'user', content: text },
            ],
            temperature: 0.1,
            max_tokens: 256,
          }),
        });

        if (aiRes.ok) {
          const aiData = await aiRes.json();
          const raw = aiData?.choices?.[0]?.message?.content || '';
          const parsedAi = JSON.parse(raw.replace(/```json|```/g, '').trim());
          if (typeof parsedAi.isToxic === 'boolean') {
            isToxic = parsedAi.isToxic;
            reason = typeof parsedAi.reason === 'string' ? parsedAi.reason : '';
          }
        }
      } catch {
        isToxic = LOCAL_TOXICITY_REGEX.test(text);
      }
    } else {
      isToxic = LOCAL_TOXICITY_REGEX.test(text);
    }

    const status = isToxic ? 'pending_hitl_moderator' : 'published';
    const flaggedReason =
      reason || (isToxic ? 'Rilevato linguaggio non idoneo al contesto scolastico' : '');
    const encodedPayload =
      encryptedPayload || `B64-PAYLOAD-${Buffer.from(text, 'utf8').toString('base64')}`;

    const messageData = {
      senderUid,
      recipientUid,
      text: isToxic ? '[MESSAGGIO IN ATTESA DI APPROVAZIONE HITL MODERATORE]' : text,
      encryptedPayload: encodedPayload,
      status,
      flaggedReason,
      timestamp: new Date().toISOString(),
    };

    return NextResponse.json({
      id: `msg-${Date.now()}`,
      status,
      isToxic,
      flaggedReason,
      message: messageData,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Errore interno di moderazione';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
