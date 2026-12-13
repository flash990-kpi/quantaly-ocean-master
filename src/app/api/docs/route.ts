import { NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  PITCH_DOC_META,
  sanitizePublicLegalMarkdown,
  type PitchDocType,
} from '@/lib/pitchPdfGenerator';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractSections(markdown: string): string[] {
  return markdown
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => /^##\s+/.test(line.trim()))
    .map((line) => line.trim().replace(/^##\s+/, ''))
    .filter((title) => !/^indice\b/i.test(title));
}

export async function GET() {
  try {
    const docTypes: PitchDocType[] = ['technical', 'consumer', 'legal'];
    const docs = await Promise.all(
      docTypes.map(async (type) => {
        const meta = PITCH_DOC_META[type];
        const docPath = path.join(process.cwd(), 'docs', meta.sourceFile);
        const rawMarkdown = await readFile(docPath, 'utf-8');
        const markdown = type === 'legal' ? sanitizePublicLegalMarkdown(rawMarkdown) : rawMarkdown;
        const sections = extractSections(markdown);
        const wordCount = markdown.trim().split(/\s+/).length;
        const byteSize = Buffer.byteLength(markdown, 'utf-8');
        const lineCount = markdown.replace(/\r\n/g, '\n').split('\n').length;

        return {
          type,
          meta,
          sections,
          wordCount,
          byteSize,
          lineCount,
          markdown,
        };
      })
    );

    return NextResponse.json(
      {
        updatedAt: new Date().toISOString(),
        documents: docs,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Errore lettura documentazione';
    return NextResponse.json(
      { error: 'Impossibile caricare il catalogo della documentazione.', details: message },
      { status: 500 }
    );
  }
}
