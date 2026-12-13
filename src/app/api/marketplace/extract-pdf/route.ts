import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { decodePdfDataUrl, extractTextFromPdfBytes } from '@/lib/besPdfConverter';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ExtractSchema = z.object({
  pdfDataUrl: z.string().min(20).max(8_000_000),
  fallbackText: z.string().max(100_000).optional(),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'marketplace-extract-pdf',
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe estrazioni PDF. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const body = await req.json();
    const parsed = ExtractSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Payload PDF non valido.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const bytes = decodePdfDataUrl(parsed.data.pdfDataUrl);
    const { text, totalPages } = await extractTextFromPdfBytes(bytes);

    const finalText = text.trim() || parsed.data.fallbackText?.trim() || '';

    return NextResponse.json({
      success: true,
      extractedText: finalText,
      totalPages,
      extractedFromPdf: text.trim().length > 0,
      charCount: finalText.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Errore estrazione testo dal PDF';
    return NextResponse.json(
      { error: 'Impossibile estrarre il testo dal PDF caricato.', details: message },
      { status: 500 }
    );
  }
}
