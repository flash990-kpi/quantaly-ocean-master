import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

export type PitchDocType = 'consumer' | 'technical' | 'legal';

export interface PitchDocMeta {
  type: PitchDocType;
  fileName: string;
  sourceFile: string;
  badge: string;
  coverTitle: string;
  coverSubtitle: string;
  audience: string;
  editionLabel: string;
  versionLabel: string;
}

export const PITCH_DOC_META: Record<PitchDocType, PitchDocMeta> = {
  consumer: {
    type: 'consumer',
    fileName: 'Quantaly_v3.1_Presentazione_Consumer_Scuole.pdf',
    sourceFile: 'QUANTALY_PRESENTAZIONE_CONSUMER.md',
    badge: 'PRESENTAZIONE UFFICIALE · EDIZIONE CONSUMER & SCUOLE',
    coverTitle: 'Quantaly',
    coverSubtitle: 'Guida Completa per Famiglie, Scuole, Studenti, Docenti e Referenti BES/DSA',
    audience: 'Studenti, Docenti, Dirigenti Scolastici, Referenti BES/DSA, Famiglie e Partner',
    editionLabel: 'Documentazione Consumer & Scuole',
    versionLabel: 'v3.1',
  },
  technical: {
    type: 'technical',
    fileName: 'Quantaly_v3.1_Documentazione_Tecnica.pdf',
    sourceFile: 'QUANTALY_DOCUMENTAZIONE_TECNICA.md',
    badge: 'DOCUMENTAZIONE DI INGEGNERIA · EDIZIONE TECNICA',
    coverTitle: 'Quantaly',
    coverSubtitle: 'Architettura Software, Sicurezza, Crittografia E2EE & Manuale Sviluppatori',
    audience: 'Software Engineers, Solution Architects, Security Engineer e Team DevOps',
    editionLabel: 'Documentazione Tecnica',
    versionLabel: 'v3.1',
  },
  legal: {
    type: 'legal',
    fileName: 'Quantaly_v3.1_Fascicolo_Legale_Tecnico_Avvocato.pdf',
    sourceFile: 'FASCICOLO_LEGALE_TECNICO_AVVOCATO_QUANTALY_v3.1.md',
    badge: 'FASCICOLO LEGALE-TECNICO MASTER · VALIDAZIONE GDPR, PA & AI ACT',
    coverTitle: 'Quantaly v3.1',
    coverSubtitle: 'Fascicolo di Audit Legale-Tecnico su GDPR, Diritto Scolastico/PA, EU AI Act e ACN',
    audience: 'Avvocati Privacy/PA/AI Act, DPO, Dirigenti Scolastici, DSGA e Auditor ACN',
    editionLabel: 'Fascicolo Legale-Tecnico Master',
    versionLabel: 'v3.1',
  },
};

/**
 * Normalizes Unicode characters to WinAnsi-safe text while preserving all Italian accented characters.
 */
function toWinAnsiSafe(input: string): string {
  const replaced = input
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2260/g, '!=')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[├└]/g, '|--')
    .replace(/[│]/g, '|')
    .replace(/[─]/g, '-')
    .replace(/[┌┐┘┬┴┼]/g, '+');

  // Filter any remaining codepoints unsupported by WinAnsi (keep ASCII + Latin-1 printable + €)
  let out = '';
  for (let i = 0; i < replaced.length; i++) {
    const code = replaced.charCodeAt(i);
    if (
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) ||
      code === 0x20ac
    ) {
      out += replaced[i];
    }
  }
  return out;
}

/**
 * Sanitizes internal audit details (personal founder email, internal Firestore admin rule name,
 * and prototype Firebase projectId) when serving the public in-app edition of the Legal Dossier,
 * while preserving the complete master file on disk for legal counsel audit.
 */
export function sanitizePublicLegalMarkdown(markdown: string): string {
  return markdown
    .replace(
      /\(riferimento operativo di governance in `firestore\.rules` e `legalService\.ts`: `quantalyarchitect@gmail\.com`\)/g,
      '(contatto operativo di governance privacy: `privacy@quantaly.it`)'
    )
    .replace(
      /`isPrimaryLegalOwner\(\)` \(`quantalyarchitect@gmail\.com`\)/g,
      'amministratore legale primario autorizzato (controllo server-side)'
    )
    .replace(/`isPrimaryLegalOwner\(\)`/g, 'amministratore legale autorizzato')
    .replace(/quantalyarchitect@gmail\.com/g, 'privacy@quantaly.it')
    .replace(
      /`projectId: "gen-lang-client-0255772272"`/g,
      '`projectId: "[riservato — comunicato in sede di audit B2G]"`'
    )
    .replace(
      /gen-lang-client-0255772272/g,
      '[ID progetto infrastrutturale riservato]'
    )
    .replace(
      /ai-studio-quantaly-6932ce6a-8b96-4b1b-99f9-fe2a8e62d264/g,
      '[ID database Firestore riservato]'
    )
    .replace(
      /project-6fb4d50b-98b8-4d18-b45/g,
      '[ID progetto legacy riservato]'
    );
}

/**
 * Strips inline Markdown syntax into clean readable prose for PDF rendering.
 */
function stripInlineMarkdown(text: string): string {
  return toWinAnsiSafe(
    text
      .replace(/\\\|/g, ' / ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Splits a single oversized technical token (file path, Firestore collection path, camelCase identifier)
 * cleanly along natural delimiters ('/', '_', '.', '-', ':') before falling back to character chunks.
 */
function splitLongToken(
  token: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  if (font.widthOfTextAtSize(token, fontSize) <= maxWidth) return [token];

  // Segment along natural path/identifier delimiters keeping the delimiter attached to the left part
  const segments = token.match(/[^/_.:-]+(?:[/_.:-]+|$)/g) || [token];
  const out: string[] = [];
  let buf = '';

  const pushHardChunks = (piece: string) => {
    // Prefer camelCase boundary splits if available, else exact width fit
    const camelParts = piece.match(/[A-Z]?[a-z0-9{}()[\]]+|[A-Z]+(?![a-z])|./g) || [piece];
    let local = '';
    for (const part of camelParts) {
      const next = local + part;
      if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
        local = next;
      } else {
        if (local) out.push(local);
        if (font.widthOfTextAtSize(part, fontSize) <= maxWidth) {
          local = part;
        } else {
          let chBuf = '';
          for (const ch of part) {
            const nextCh = chBuf + ch;
            if (font.widthOfTextAtSize(nextCh, fontSize) <= maxWidth) {
              chBuf = nextCh;
            } else {
              if (chBuf) out.push(chBuf);
              chBuf = ch;
            }
          }
          local = chBuf;
        }
      }
    }
    if (local) out.push(local);
  };

  for (const seg of segments) {
    const candidate = buf + seg;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      buf = candidate;
    } else {
      if (buf) out.push(buf);
      if (font.widthOfTextAtSize(seg, fontSize) <= maxWidth) {
        buf = seg;
      } else {
        pushHardChunks(seg);
        buf = '';
      }
    }
  }
  if (buf) out.push(buf);
  return out;
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = toWinAnsiSafe(text);
  if (!safe.trim()) return [];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        const parts = splitLongToken(word, font, fontSize, maxWidth);
        if (parts.length > 1) {
          lines.push(...parts.slice(0, -1));
          current = parts[parts.length - 1];
        } else {
          current = parts[0] || '';
        }
      }
    }
  }

  if (current) lines.push(current);
  return lines;
}

function wrapCodeLine(line: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = toWinAnsiSafe(line);
  if (!safe) return [''];
  if (font.widthOfTextAtSize(safe, fontSize) <= maxWidth) return [safe];

  const out: string[] = [];
  let chunk = '';
  for (const ch of safe) {
    const next = chunk + ch;
    if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
      chunk = next;
    } else {
      if (chunk) out.push(chunk);
      chunk = ch;
    }
  }
  if (chunk) out.push(chunk);
  return out;
}

type MdBlock =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'h4'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'blockquote'; text: string }
  | { type: 'bullet'; text: string; indent: number }
  | { type: 'numbered'; marker: string; text: string }
  | { type: 'code'; lines: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' };

function parseMarkdownBlocks(markdown: string): { blocks: MdBlock[]; tocHeadings: string[] } {
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  const tocHeadings: string[] = [];

  let i = 0;
  let skippingToc = false;

  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < rawLines.length && !rawLines[i].trim().startsWith('```')) {
        codeLines.push(rawLines[i]);
        i++;
      }
      if (i < rawLines.length) i++;
      blocks.push({ type: 'code', lines: codeLines });
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      if (skippingToc) {
        skippingToc = false;
      }
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = stripInlineMarkdown(headingMatch[2]);

      if (level === 2 && /^indice\b/i.test(text)) {
        skippingToc = true;
        i++;
        continue;
      }

      if (skippingToc && level <= 2) {
        skippingToc = false;
      }

      if (level === 2) {
        tocHeadings.push(text);
      }

      if (!skippingToc) {
        blocks.push({
          type: level === 1 ? 'h1' : level === 2 ? 'h2' : level === 3 ? 'h3' : 'h4',
          text,
        });
      }
      i++;
      continue;
    }

    // Skip markdown anchor TOC entries since cover page renders a clean executive TOC
    if (skippingToc) {
      i++;
      continue;
    }

    // Markdown table (preserving escaped pipes \| inside cells)
    if (trimmed.startsWith('|') && i + 1 < rawLines.length && /^\|[\s:|-]+\|?$/.test(rawLines[i + 1].trim())) {
      const PIPE_SENTINEL = '__QNT_ESCAPED_PIPE__';
      const parseRow = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/\\\|/g, PIPE_SENTINEL)
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => stripInlineMarkdown(cell.replace(new RegExp(PIPE_SENTINEL, 'g'), ' / ')));

      const headers = parseRow(trimmed);
      i += 2; // Skip header and separator row
      const rows: string[][] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('|')) {
        rows.push(parseRow(rawLines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteParts: string[] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('>')) {
        quoteParts.push(rawLines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', text: stripInlineMarkdown(quoteParts.join(' ')) });
      continue;
    }

    // Bullet item
    const bulletMatch = /^(\s*)[-*]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      const indent = bulletMatch[1].length >= 2 ? 1 : 0;
      blocks.push({ type: 'bullet', text: stripInlineMarkdown(bulletMatch[2]), indent });
      i++;
      continue;
    }

    // Numbered item
    const numMatch = /^\s*(\d+\.)\s+(.+)$/.exec(line);
    if (numMatch) {
      blocks.push({
        type: 'numbered',
        marker: numMatch[1],
        text: stripInlineMarkdown(numMatch[2]),
      });
      i++;
      continue;
    }

    // Standard paragraph (join consecutive non-special lines)
    const paraParts: string[] = [trimmed];
    i++;
    while (i < rawLines.length) {
      const nextLine = rawLines[i];
      const nextTrim = nextLine.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('#') ||
        nextTrim.startsWith('>') ||
        nextTrim.startsWith('```') ||
        nextTrim.startsWith('|') ||
        /^-{3,}$/.test(nextTrim) ||
        /^(\s*)[-*]\s+/.test(nextLine) ||
        /^\s*\d+\.\s+/.test(nextLine)
      ) {
        break;
      }
      paraParts.push(nextTrim);
      i++;
    }
    blocks.push({ type: 'paragraph', text: stripInlineMarkdown(paraParts.join(' ')) });
  }

  return { blocks, tocHeadings };
}

/**
 * Generates an executive, print-ready, multi-page A4 PDF from a Quantaly Markdown document.
 */
export async function generatePitchPdfBuffer(
  markdown: string,
  meta: PitchDocMeta
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${meta.coverTitle} - ${meta.editionLabel}`);
  pdfDoc.setAuthor('Quantaly EdTech');
  pdfDoc.setSubject(meta.coverSubtitle);
  pdfDoc.setCreator('Quantaly PDF Engine v2.6');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  // A4 dimensions in points (595.28 x 841.89)
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN_X = 48;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const TOP_Y = PAGE_H - 64;
  const BOTTOM_Y = 56;

  // Brand colors
  const cObsidian = rgb(0.02, 0.02, 0.024); // #050506
  const cCardDark = rgb(0.055, 0.059, 0.067); // #0E0F11
  const cBorderDark = rgb(0.14, 0.15, 0.18);
  const cCopper = rgb(1.0, 0.42, 0.17); // #FF6B2B
  const cWhite = rgb(1, 1, 1);
  const cMutedDark = rgb(0.64, 0.66, 0.71);

  const cInk = rgb(0.09, 0.11, 0.15);
  const cBody = rgb(0.18, 0.21, 0.27);
  const cMuted = rgb(0.42, 0.46, 0.53);
  const cSoftSurface = rgb(0.96, 0.965, 0.975);
  const cCodeBg = rgb(0.95, 0.955, 0.965);
  const cLine = rgb(0.86, 0.88, 0.91);

  const { blocks, tocHeadings } = parseMarkdownBlocks(markdown);

  // =========================================================================
  // PAGE 1: OBSIDIAN & COPPER EXECUTIVE COVER PAGE
  // =========================================================================
  const cover = pdfDoc.addPage([PAGE_W, PAGE_H]);
  cover.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: cObsidian });
  // Top & bottom Copper signature rules
  cover.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: cCopper });
  cover.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: 4, color: cCopper });

  // Cover badge
  cover.drawText(toWinAnsiSafe(meta.badge), {
    x: MARGIN_X,
    y: PAGE_H - 86,
    size: 9.5,
    font: fontBold,
    color: cCopper,
  });

  // Cover main title
  cover.drawText(toWinAnsiSafe(meta.coverTitle), {
    x: MARGIN_X,
    y: PAGE_H - 142,
    size: 38,
    font: fontBold,
    color: cWhite,
  });

  // Cover subtitle wrapped
  const subtitleLines = wrapText(meta.coverSubtitle, fontRegular, 16, CONTENT_W);
  let coverY = PAGE_H - 178;
  for (const sLine of subtitleLines) {
    cover.drawText(sLine, {
      x: MARGIN_X,
      y: coverY,
      size: 16,
      font: fontRegular,
      color: cMutedDark,
    });
    coverY -= 24;
  }

  // Copper divider line
  coverY -= 12;
  cover.drawRectangle({ x: MARGIN_X, y: coverY, width: 72, height: 3, color: cCopper });

  // Metadata panel on cover
  coverY -= 110;
  cover.drawRectangle({
    x: MARGIN_X,
    y: coverY,
    width: CONTENT_W,
    height: 88,
    color: cCardDark,
    borderColor: cBorderDark,
    borderWidth: 1,
  });

  const metaItems = [
    ['Edizione:', meta.editionLabel],
    ['Destinatari:', meta.audience],
    ['Versione:', `Quantaly ${meta.versionLabel} · Firestore v3.1 · E2EE · BES/DSA · AI Act`],
  ];

  let metaRowY = coverY + 64;
  for (const [label, value] of metaItems) {
    cover.drawText(toWinAnsiSafe(label), {
      x: MARGIN_X + 16,
      y: metaRowY,
      size: 9,
      font: fontBold,
      color: cCopper,
    });
    const valLines = wrapText(value, fontRegular, 9, CONTENT_W - 140);
    cover.drawText(valLines[0] || '', {
      x: MARGIN_X + 128,
      y: metaRowY,
      size: 9,
      font: fontRegular,
      color: cWhite,
    });
    metaRowY -= 22;
  }

  // Executive Table of Contents on cover
  let tocY = coverY - 36;
  cover.drawText('INDICE DEI CONTENUTI', {
    x: MARGIN_X,
    y: tocY,
    size: 9.5,
    font: fontBold,
    color: cCopper,
  });
  tocY -= 20;

  const maxTocItems = Math.min(tocHeadings.length, 15);
  for (let idx = 0; idx < maxTocItems; idx++) {
    const heading = toWinAnsiSafe(tocHeadings[idx]);
    const clipped = heading.length > 78 ? `${heading.slice(0, 75)}...` : heading;
    cover.drawText(clipped, {
      x: MARGIN_X + 6,
      y: tocY,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.84, 0.86, 0.9),
    });
    tocY -= 16;
    if (tocY < 96) break;
  }

  // Cover footer
  cover.drawLine({
    start: { x: MARGIN_X, y: 58 },
    end: { x: PAGE_W - MARGIN_X, y: 58 },
    thickness: 0.75,
    color: cBorderDark,
  });
  cover.drawText('Quantaly EdTech · Documento Ufficiale Esportato in PDF', {
    x: MARGIN_X,
    y: 40,
    size: 8.5,
    font: fontRegular,
    color: cMutedDark,
  });
  cover.drawText(toWinAnsiSafe(meta.versionLabel), {
    x: PAGE_W - MARGIN_X - 28,
    y: 40,
    size: 8.5,
    font: fontBold,
    color: cCopper,
  });

  // =========================================================================
  // BODY PAGES: CRISP PRINT-READY EDITORIAL LAYOUT
  // =========================================================================
  const bodyPages: PDFPage[] = [];
  let page: PDFPage = pdfDoc.addPage([PAGE_W, PAGE_H]);
  bodyPages.push(page);
  let y = TOP_Y;

  const newBodyPage = () => {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    bodyPages.push(page);
    y = TOP_Y;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < BOTTOM_Y) {
      newBodyPage();
    }
  };

  // Skip the first H1 on body pages if it duplicates the cover title
  let skippedFirstH1 = false;

  for (const block of blocks) {
    if (block.type === 'h1' && !skippedFirstH1) {
      skippedFirstH1 = true;
      continue;
    }

    switch (block.type) {
      case 'hr': {
        ensureSpace(16);
        y -= 6;
        page.drawLine({
          start: { x: MARGIN_X, y },
          end: { x: PAGE_W - MARGIN_X, y },
          thickness: 0.75,
          color: cLine,
        });
        y -= 10;
        break;
      }

      case 'h1': {
        const lines = wrapText(block.text, fontBold, 17, CONTENT_W);
        ensureSpace(lines.length * 22 + 18);
        y -= 8;
        for (const l of lines) {
          page.drawText(l, { x: MARGIN_X, y, size: 17, font: fontBold, color: cInk });
          y -= 22;
        }
        y -= 4;
        break;
      }

      case 'h2': {
        const lines = wrapText(block.text, fontBold, 13.5, CONTENT_W);
        ensureSpace(lines.length * 18 + 26);
        y -= 12;
        page.drawRectangle({ x: MARGIN_X, y: y + 14, width: 28, height: 2.5, color: cCopper });
        for (const l of lines) {
          page.drawText(l, { x: MARGIN_X, y, size: 13.5, font: fontBold, color: cInk });
          y -= 18;
        }
        page.drawLine({
          start: { x: MARGIN_X, y: y + 8 },
          end: { x: PAGE_W - MARGIN_X, y: y + 8 },
          thickness: 0.5,
          color: cLine,
        });
        y -= 4;
        break;
      }

      case 'h3': {
        const lines = wrapText(block.text, fontBold, 11.2, CONTENT_W);
        ensureSpace(lines.length * 15 + 14);
        y -= 8;
        for (const l of lines) {
          page.drawText(l, { x: MARGIN_X, y, size: 11.2, font: fontBold, color: cInk });
          y -= 15;
        }
        y -= 2;
        break;
      }

      case 'h4': {
        const lines = wrapText(block.text, fontBold, 10, CONTENT_W);
        ensureSpace(lines.length * 14 + 10);
        y -= 5;
        for (const l of lines) {
          page.drawText(l, { x: MARGIN_X, y, size: 10, font: fontBold, color: cCopper });
          y -= 14;
        }
        y -= 2;
        break;
      }

      case 'paragraph': {
        const lines = wrapText(block.text, fontRegular, 9.6, CONTENT_W);
        for (const l of lines) {
          ensureSpace(14);
          page.drawText(l, { x: MARGIN_X, y, size: 9.6, font: fontRegular, color: cBody });
          y -= 13.8;
        }
        y -= 5;
        break;
      }

      case 'blockquote': {
        const lines = wrapText(block.text, fontItalic, 9.5, CONTENT_W - 24);
        const boxH = lines.length * 14 + 16;
        ensureSpace(boxH + 8);
        page.drawRectangle({
          x: MARGIN_X,
          y: y - boxH + 10,
          width: CONTENT_W,
          height: boxH,
          color: cSoftSurface,
          borderColor: cLine,
          borderWidth: 0.75,
        });
        let qy = y - 4;
        for (const l of lines) {
          page.drawText(l, { x: MARGIN_X + 12, y: qy, size: 9.5, font: fontItalic, color: cInk });
          qy -= 14;
        }
        y -= boxH + 8;
        break;
      }

      case 'bullet': {
        const leftPad = block.indent > 0 ? 22 : 10;
        const lines = wrapText(block.text, fontRegular, 9.5, CONTENT_W - leftPad - 10);
        for (let idx = 0; idx < lines.length; idx++) {
          ensureSpace(14);
          if (idx === 0) {
            page.drawCircle({
              x: MARGIN_X + leftPad - 4,
              y: y + 3.2,
              size: 1.8,
              color: cCopper,
            });
          }
          page.drawText(lines[idx], {
            x: MARGIN_X + leftPad + 4,
            y,
            size: 9.5,
            font: fontRegular,
            color: cBody,
          });
          y -= 13.5;
        }
        y -= 2.5;
        break;
      }

      case 'numbered': {
        const lines = wrapText(block.text, fontRegular, 9.5, CONTENT_W - 24);
        for (let idx = 0; idx < lines.length; idx++) {
          ensureSpace(14);
          if (idx === 0) {
            page.drawText(toWinAnsiSafe(block.marker), {
              x: MARGIN_X + 2,
              y,
              size: 9.5,
              font: fontBold,
              color: cCopper,
            });
          }
          page.drawText(lines[idx], {
            x: MARGIN_X + 22,
            y,
            size: 9.5,
            font: fontRegular,
            color: cBody,
          });
          y -= 13.5;
        }
        y -= 2.5;
        break;
      }

      case 'code': {
        const wrappedCode: string[] = [];
        for (const rawCodeLine of block.lines) {
          const split = wrapCodeLine(rawCodeLine, fontMono, 7.8, CONTENT_W - 20);
          wrappedCode.push(...split);
        }
        if (wrappedCode.length === 0) break;

        // Render code block cleanly across pages if long
        let idx = 0;
        while (idx < wrappedCode.length) {
          const availLines = Math.max(1, Math.floor((y - BOTTOM_Y - 18) / 10.8));
          if (availLines < 3 && y < TOP_Y - 40) {
            newBodyPage();
            continue;
          }
          const slice = wrappedCode.slice(idx, idx + availLines);
          const boxH = slice.length * 10.8 + 14;
          page.drawRectangle({
            x: MARGIN_X,
            y: y - boxH + 10,
            width: CONTENT_W,
            height: boxH,
            color: cCodeBg,
            borderColor: cLine,
            borderWidth: 0.6,
          });
          let cy = y - 2;
          for (const cl of slice) {
            page.drawText(cl, { x: MARGIN_X + 10, y: cy, size: 7.8, font: fontMono, color: cInk });
            cy -= 10.8;
          }
          y -= boxH + 8;
          idx += slice.length;
          if (idx < wrappedCode.length) newBodyPage();
        }
        break;
      }

      case 'table': {
        const colCount = Math.max(1, block.headers.length);
        const tableMarginX = colCount >= 6 ? 28 : MARGIN_X;
        const tableWidth = PAGE_W - tableMarginX * 2;

        // Content-weighted proportional column widths so dense technical columns get generous room
        let colWidths: number[];
        if (colCount === 2) {
          colWidths = [tableWidth * 0.3, tableWidth * 0.7];
        } else if (colCount === 3) {
          colWidths = [tableWidth * 0.24, tableWidth * 0.32, tableWidth * 0.44];
        } else {
          const weights = Array.from({ length: colCount }, (_, ci) => {
            const headerLen = (block.headers[ci] ?? '').length;
            const cellLens = block.rows.map((r) => (r[ci] ?? '').length);
            const avgLen =
              cellLens.length > 0
                ? cellLens.reduce((acc, n) => acc + n, 0) / cellLens.length
                : headerLen;
            const score = Math.max(headerLen * 0.8, avgLen);
            return Math.max(10, Math.min(140, Math.sqrt(score) * 8));
          });
          const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
          colWidths = weights.map((w) => (w / totalWeight) * tableWidth);
        }

        const drawTableRow = (cells: string[], isHeader: boolean, zebra: boolean) => {
          const cellFont = isHeader ? fontBold : fontRegular;
          const cellSize =
            colCount >= 7
              ? isHeader
                ? 6.6
                : 6.4
              : colCount >= 5
                ? isHeader
                  ? 7.3
                  : 7.1
                : isHeader
                  ? 8.3
                  : 8.2;
          const lineH = colCount >= 7 ? 8.8 : colCount >= 5 ? 9.8 : 11.2;
          const hPad = colCount >= 6 ? 4 : 6;

          const wrappedCells = colWidths.map((w, ci) =>
            wrapText(cells[ci] ?? '', cellFont, cellSize, Math.max(22, w - hPad * 2))
          );
          const maxLines = Math.max(1, ...wrappedCells.map((wc) => wc.length));
          const rowH = maxLines * lineH + 9;

          if (y - rowH < BOTTOM_Y) {
            newBodyPage();
          }

          const rowBottomY = y - rowH + 8;
          page.drawRectangle({
            x: tableMarginX,
            y: rowBottomY,
            width: tableWidth,
            height: rowH,
            color: isHeader ? cCardDark : zebra ? cSoftSurface : cWhite,
            borderColor: isHeader ? cCardDark : cLine,
            borderWidth: 0.5,
          });

          let xCursor = tableMarginX;
          for (let ci = 0; ci < colCount; ci++) {
            const cellLines = wrappedCells[ci];
            let textY = y - 2;
            for (const cl of cellLines) {
              page.drawText(cl, {
                x: xCursor + hPad,
                y: textY,
                size: cellSize,
                font: cellFont,
                color: isHeader ? cWhite : cBody,
              });
              textY -= lineH;
            }
            xCursor += colWidths[ci];
          }

          y -= rowH;
        };

        ensureSpace(46);
        drawTableRow(block.headers, true, false);
        block.rows.forEach((row, rIdx) => {
          drawTableRow(row, false, rIdx % 2 === 1);
        });
        y -= 10;
        break;
      }
    }
  }

  // Add running headers & page numbers across all body pages
  const totalPages = bodyPages.length + 1; // +1 for cover
  bodyPages.forEach((bPage, index) => {
    const pageNum = index + 2;

    // Running Header
    bPage.drawText(
      toWinAnsiSafe(`QUANTALY ${meta.versionLabel}  ·  ${meta.editionLabel.toUpperCase()}`),
      {
        x: MARGIN_X,
        y: PAGE_H - 34,
        size: 7.5,
        font: fontBold,
        color: cMuted,
      }
    );
    bPage.drawLine({
      start: { x: MARGIN_X, y: PAGE_H - 42 },
      end: { x: PAGE_W - MARGIN_X, y: PAGE_H - 42 },
      thickness: 0.5,
      color: cLine,
    });

    // Running Footer
    bPage.drawLine({
      start: { x: MARGIN_X, y: 40 },
      end: { x: PAGE_W - MARGIN_X, y: 40 },
      thickness: 0.5,
      color: cLine,
    });
    bPage.drawText('Quantaly EdTech · Piattaforma Adattiva Google Workspace, E2EE & BES/DSA', {
      x: MARGIN_X,
      y: 26,
      size: 7.5,
      font: fontRegular,
      color: cMuted,
    });
    const pageLabel = `Pagina ${pageNum} di ${totalPages}`;
    const labelW = fontBold.widthOfTextAtSize(pageLabel, 7.8);
    bPage.drawText(pageLabel, {
      x: PAGE_W - MARGIN_X - labelW,
      y: 26,
      size: 7.8,
      font: fontBold,
      color: cInk,
    });
  });

  return pdfDoc.save();
}
