import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  decodePdfDataUrl,
  extractTextFromPdfBytes,
  generateBesAccessiblePdf,
} from '@/lib/besPdfConverter';
import { checkRateLimit } from '@/lib/rateLimit';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import type { NeuroSettings } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NeuroSettingsSchema = z.object({
  dyslexicFont: z.boolean().optional(),
  fontFamily: z.enum(['default', 'dyslexic', 'lexend', 'atkinson']).optional(),
  contrastMode: z
    .enum(['glow-dark', 'sepia', 'high-contrast', 'monochrome', 'soft-cream'])
    .optional(),
  fontScale: z.number().min(90).max(135).optional(),
  letterSpacing: z.number().min(0).max(0.25).optional(),
  wordSpacing: z.number().min(0).max(0.45).optional(),
  lineHeight: z.number().min(1.2).max(2.5).optional(),
  letterInversionHighlight: z.boolean().optional(),
  bionicReading: z.boolean().optional(),
  syllabification: z.boolean().optional(),
  colorOverlay: z
    .enum(['none', 'warm-cream', 'soft-yellow', 'calm-blue', 'mint-green'])
    .optional(),
});

const ConvertSchema = z.object({
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(80),
  author: z.string().min(1).max(120),
  school: z.string().min(1).max(140),
  typeLabel: z.string().min(1).max(60),
  description: z.string().max(4000).default(''),
  text: z.string().max(200_000).optional(),
  pdfDataUrl: z.string().max(8_000_000).optional(),
  neuroSettings: NeuroSettingsSchema.optional(),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'marketplace-convert-pdf',
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe conversioni PDF. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const body = await req.json();
    const parsed = ConvertSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri di conversione BES/DSA non validi.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let resolvedText = (data.text || '').trim();

    // If an original PDF is supplied and text hasn't been extracted yet, extract it automatically
    if (!resolvedText && data.pdfDataUrl) {
      try {
        const bytes = decodePdfDataUrl(data.pdfDataUrl);
        const extracted = await extractTextFromPdfBytes(bytes);
        if (extracted.text.trim()) {
          resolvedText = extracted.text.trim();
        }
      } catch {
        // Fallback to description below
      }
    }

    if (!resolvedText) {
      resolvedText = data.description || data.title;
    }

    const mergedNeuro: NeuroSettings = {
      ...DEFAULT_NEURO_SETTINGS,
      ...(data.neuroSettings || {}),
    };

    const converted = await generateBesAccessiblePdf({
      title: data.title,
      subject: data.subject,
      author: data.author,
      school: data.school,
      typeLabel: data.typeLabel,
      description: data.description,
      extractedText: resolvedText,
      neuroSettings: mergedNeuro,
    });

    const convertedPdfDataUrl = `data:application/pdf;base64,${Buffer.from(
      converted.pdfBytes
    ).toString('base64')}`;

    return NextResponse.json({
      success: true,
      pdfDataUrl: convertedPdfDataUrl,
      fileName: converted.fileName,
      extractedText: resolvedText,
      pageCount: converted.pageCount,
      profileSummary: converted.profileSummary,
      convertedAt: new Date().toISOString(),
      byteLength: converted.pdfBytes.byteLength,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Errore riconversione PDF BES/DSA';
    return NextResponse.json(
      { error: 'Impossibile riconvertire il documento con le impostazioni BES/DSA.', details: message },
      { status: 500 }
    );
  }
}
