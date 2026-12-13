import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  generatePitchPdfBuffer,
  PITCH_DOC_META,
  sanitizePublicLegalMarkdown,
  type PitchDocType,
} from '@/lib/pitchPdfGenerator';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isValidType(value: string | null): value is PitchDocType {
  return value === 'consumer' || value === 'technical' || value === 'legal';
}

function extractSections(markdown: string): string[] {
  return markdown
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => /^##\s+/.test(line.trim()))
    .map((line) => line.trim().replace(/^##\s+/, ''))
    .filter((title) => !/^indice\b/i.test(title));
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const typeParam = searchParams.get('type');
    const formatParam = searchParams.get('format');
    const dispositionParam = searchParams.get('disposition');

    if (!isValidType(typeParam)) {
      return NextResponse.json(
        { error: 'Parametro type non valido. Usa "consumer", "technical" oppure "legal".' },
        { status: 400 }
      );
    }

    const meta = PITCH_DOC_META[typeParam];
    const docPath = path.join(process.cwd(), 'docs', meta.sourceFile);
    const rawMarkdown = await readFile(docPath, 'utf-8');
    const markdown =
      typeParam === 'legal' ? sanitizePublicLegalMarkdown(rawMarkdown) : rawMarkdown;

    // Direct Markdown download mode
    if (formatParam === 'md') {
      const mdBytes = Buffer.from(markdown, 'utf-8');
      const disposition = dispositionParam === 'inline' ? 'inline' : 'attachment';
      return new NextResponse(mdBytes, {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `${disposition}; filename="${meta.sourceFile}"`,
          'Content-Length': String(mdBytes.byteLength),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    // JSON metadata & source preview mode for the in-app online reader
    if (formatParam === 'json') {
      const sections = extractSections(markdown);
      const wordCount = markdown.trim().split(/\s+/).length;
      const byteSize = Buffer.byteLength(markdown, 'utf-8');
      return NextResponse.json(
        {
          meta,
          sections,
          wordCount,
          byteSize,
          markdown,
        },
        {
          headers: {
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    // Real multi-page binary PDF generation & direct device download
    const pdfBytes = await generatePitchPdfBuffer(markdown, meta);
    const disposition = dispositionParam === 'inline' ? 'inline' : 'attachment';

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${disposition}; filename="${meta.fileName}"`,
        'Content-Length': String(pdfBytes.byteLength),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Errore generazione documento';
    return NextResponse.json(
      { error: 'Impossibile generare il documento richiesto.', details: message },
      { status: 500 }
    );
  }
}
