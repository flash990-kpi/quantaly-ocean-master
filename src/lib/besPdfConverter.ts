import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { extractText } from 'unpdf';
import { inflateSync } from 'node:zlib';
import { syllabifyItalianWord } from '@/lib/italianSyllabifier';
import type { ContrastMode, IrlenOverlayMode, NeuroSettings } from '@/types';

export interface BesPdfConversionInput {
  title: string;
  subject: string;
  author: string;
  school: string;
  typeLabel: string;
  description: string;
  extractedText: string;
  neuroSettings: NeuroSettings;
}

export interface BesPdfConversionOutput {
  pdfBytes: Uint8Array;
  pageCount: number;
  profileSummary: string;
  fileName: string;
}

/**
 * Decodes a data:application/pdf;base64,... string into a Uint8Array.
 */
export function decodePdfDataUrl(pdfDataUrl: string): Uint8Array {
  const commaIdx = pdfDataUrl.indexOf(',');
  const base64Part = commaIdx >= 0 ? pdfDataUrl.slice(commaIdx + 1) : pdfDataUrl;
  const buf = Buffer.from(base64Part.trim(), 'base64');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

/**
 * Lightweight fallback PDF text extractor for simple/uncompressed PDF streams
 * if unpdf fails on a non-standard PDF.
 */
function fallbackExtractPdfText(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString('latin1');
  const chunks: string[] = [];

  const extractOperators = (content: string) => {
    // Match parenthesized PDF strings before Tj / TJ / '
    const literalRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let m: RegExpExecArray | null;
    while ((m = literalRegex.exec(content)) !== null) {
      const cleaned = m[1]
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '')
        .replace(/\\t/g, ' ')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
        .trim();
      if (cleaned.length >= 2 && /[A-Za-zÀ-ÿ0-9]/.test(cleaned)) {
        chunks.push(cleaned);
      }
    }
  };

  // Attempt inflating FlateDecode streams
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm: RegExpExecArray | null;
  while ((sm = streamRegex.exec(raw)) !== null) {
    const streamData = sm[1];
    try {
      const inflated = inflateSync(Buffer.from(streamData, 'latin1')).toString('latin1');
      if (inflated.includes('Tj') || inflated.includes('TJ')) {
        extractOperators(inflated);
      }
    } catch {
      if (streamData.includes('Tj') || streamData.includes('TJ')) {
        extractOperators(streamData);
      }
    }
  }

  return chunks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Extracts real multi-page plain text from any uploaded PDF buffer using unpdf,
 * with a pure-Node fallback parser for simple streams.
 */
export async function extractTextFromPdfBytes(bytes: Uint8Array): Promise<{
  text: string;
  totalPages: number;
}> {
  try {
    const result = await extractText(bytes, { mergePages: false });
    const pages = Array.isArray(result.text) ? result.text : [String(result.text ?? '')];
    const cleanedPages = pages
      .map((p) =>
        p
          .replace(/\r\n/g, '\n')
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      )
      .filter(Boolean);

    const joined = cleanedPages.join('\n\n');
    if (joined.length > 0) {
      return {
        text: joined,
        totalPages: result.totalPages || cleanedPages.length || 1,
      };
    }
  } catch {
    // Fall through to pure-Node stream parser
  }

  const fallback = fallbackExtractPdfText(bytes);
  return {
    text: fallback,
    totalPages: 1,
  };
}

/**
 * Normalizes text to WinAnsi-safe encoding while preserving all Italian accented characters.
 */
function toWinAnsiSafe(input: string): string {
  const normalized = input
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
    .replace(/\u00A0/g, ' ');

  let out = '';
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) ||
      code === 0x20ac ||
      code === 0x0a
    ) {
      out += normalized[i];
    }
  }
  return out;
}

interface PdfThemePalette {
  pageBg: RGB;
  headerBg: RGB;
  border: RGB;
  heading: RGB;
  body: RGB;
  muted: RGB;
  accent: RGB;
  label: string;
}

function blendColor(base: [number, number, number], tint: [number, number, number], alpha: number): RGB {
  return rgb(
    Math.min(1, Math.max(0, base[0] * (1 - alpha) + tint[0] * alpha)),
    Math.min(1, Math.max(0, base[1] * (1 - alpha) + tint[1] * alpha)),
    Math.min(1, Math.max(0, base[2] * (1 - alpha) + tint[2] * alpha))
  );
}

function resolvePdfPalette(contrast: ContrastMode, overlay: IrlenOverlayMode = 'none'): PdfThemePalette {
  const irlenTints: Record<IrlenOverlayMode, [number, number, number] | null> = {
    none: null,
    'warm-cream': [1.0, 0.925, 0.784],
    'soft-yellow': [0.996, 0.941, 0.541],
    'calm-blue': [0.22, 0.741, 0.973],
    'mint-green': [0.431, 0.906, 0.718],
  };

  const tint = irlenTints[overlay];
  const applyTint = (base: [number, number, number], alpha = 0.14): RGB =>
    tint ? blendColor(base, tint, alpha) : rgb(base[0], base[1], base[2]);

  switch (contrast) {
    case 'sepia':
      return {
        pageBg: applyTint([0.96, 0.925, 0.85], 0.18),
        headerBg: applyTint([0.915, 0.865, 0.77], 0.18),
        border: rgb(0.76, 0.69, 0.58),
        heading: rgb(0.22, 0.16, 0.11),
        body: rgb(0.26, 0.2, 0.15),
        muted: rgb(0.45, 0.37, 0.29),
        accent: rgb(0.76, 0.31, 0.09),
        label: 'Seppia Riposante',
      };
    case 'soft-cream':
      return {
        pageBg: applyTint([0.985, 0.972, 0.94], 0.18),
        headerBg: applyTint([0.94, 0.92, 0.87], 0.18),
        border: rgb(0.82, 0.79, 0.73),
        heading: rgb(0.11, 0.13, 0.17),
        body: rgb(0.18, 0.21, 0.27),
        muted: rgb(0.42, 0.45, 0.51),
        accent: rgb(0.85, 0.34, 0.11),
        label: 'Crema Morbida',
      };
    case 'high-contrast':
      return {
        pageBg: applyTint([0.0, 0.0, 0.0], 0.06),
        headerBg: rgb(0.06, 0.06, 0.07),
        border: rgb(0.95, 0.82, 0.05),
        heading: rgb(1.0, 0.88, 0.12),
        body: rgb(1.0, 1.0, 1.0),
        muted: rgb(0.82, 0.84, 0.88),
        accent: rgb(1.0, 0.88, 0.12),
        label: 'Alto Contrasto',
      };
    case 'monochrome':
      return {
        pageBg: applyTint([0.07, 0.07, 0.075], 0.08),
        headerBg: rgb(0.12, 0.12, 0.13),
        border: rgb(0.32, 0.32, 0.34),
        heading: rgb(0.97, 0.97, 0.97),
        body: rgb(0.88, 0.88, 0.88),
        muted: rgb(0.62, 0.62, 0.62),
        accent: rgb(0.85, 0.85, 0.85),
        label: 'Monocromatico',
      };
    case 'glow-dark':
    default:
      return {
        pageBg: applyTint([0.045, 0.048, 0.055], 0.1),
        headerBg: rgb(0.08, 0.085, 0.098),
        border: rgb(0.18, 0.195, 0.23),
        heading: rgb(1.0, 1.0, 1.0),
        body: rgb(0.91, 0.925, 0.95),
        muted: rgb(0.62, 0.65, 0.71),
        accent: rgb(1.0, 0.42, 0.17),
        label: 'Obsidian Dark',
      };
  }
}

const MIRROR_LETTER_COLORS: Record<string, RGB> = {
  b: rgb(0.29, 0.58, 0.98), // Blue
  d: rgb(1.0, 0.42, 0.17), // Copper
  p: rgb(0.12, 0.76, 0.53), // Emerald
  q: rgb(0.96, 0.32, 0.47), // Rose
};

export function buildBesProfileSummary(settings: NeuroSettings): string {
  const parts: string[] = [];
  const fontMap: Record<string, string> = {
    default: 'Standard',
    dyslexic: 'Dislessia',
    lexend: 'Lexend',
    atkinson: 'Atkinson',
  };
  const resolvedFont = settings.dyslexicFont
    ? 'Dislessia'
    : fontMap[settings.fontFamily || 'default'] || 'Standard';
  parts.push(resolvedFont);

  const scale = Math.round(settings.fontScale ?? 100);
  parts.push(`${scale}%`);

  if ((settings.letterSpacing ?? 0) > 0) {
    parts.push(`Track +${(settings.letterSpacing ?? 0).toFixed(2)}em`);
  }
  if ((settings.lineHeight ?? 1.5) !== 1.5) {
    parts.push(`Interlinea ${(settings.lineHeight ?? 1.5).toFixed(1)}`);
  }
  if (settings.bionicReading) parts.push('Bionic');
  if (settings.letterInversionHighlight) parts.push('b/d/p/q');
  if (settings.syllabification) parts.push('Sillabe');

  const contrastLabel = resolvePdfPalette(settings.contrastMode, settings.colorOverlay).label;
  parts.push(contrastLabel);

  if (settings.colorOverlay && settings.colorOverlay !== 'none') {
    const irlenLabels: Record<IrlenOverlayMode, string> = {
      none: '',
      'warm-cream': 'Irlen Crema',
      'soft-yellow': 'Irlen Giallo',
      'calm-blue': 'Irlen Blu',
      'mint-green': 'Irlen Menta',
    };
    parts.push(irlenLabels[settings.colorOverlay]);
  }

  return parts.join(' · ');
}

interface WordToken {
  text: string;
  width: number;
}

/**
 * Measures a single word taking into account Bionic bolding and custom letterSpacing.
 */
function measureStyledWord(
  word: string,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  fontSize: number,
  letterSpacingPt: number,
  bionic: boolean,
  highlightMirrors: boolean
): number {
  const splitIdx = bionic ? Math.max(1, Math.ceil(word.length * 0.45)) : 0;
  let width = 0;

  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const isMirror = highlightMirrors && ch.toLowerCase() in MIRROR_LETTER_COLORS;
    const useBold = isMirror || (bionic && i < splitIdx);
    const f = useBold ? fontBold : fontRegular;
    width += f.widthOfTextAtSize(ch, fontSize);
    if (i < word.length - 1) width += letterSpacingPt;
  }

  return width;
}

/**
 * Draws a single word with real baked-in BES/DSA styling:
 * - Bionic Reading (first 45% bold)
 * - Mirror letter coloring (b/d/p/q in distinct high-contrast colors + bold)
 * - Exact custom letter-spacing
 */
function drawStyledWord(params: {
  page: PDFPage;
  word: string;
  x: number;
  y: number;
  fontRegular: PDFFont;
  fontBold: PDFFont;
  fontSize: number;
  letterSpacingPt: number;
  bionic: boolean;
  highlightMirrors: boolean;
  syllabification: boolean;
  syllableAltColor: RGB;
  defaultColor: RGB;
}): number {
  const {
    page,
    word,
    x,
    y,
    fontRegular,
    fontBold,
    fontSize,
    letterSpacingPt,
    bionic,
    highlightMirrors,
    syllabification,
    syllableAltColor,
    defaultColor,
  } = params;

  // Fast path when no per-character styling is active
  if (!bionic && !highlightMirrors && !syllabification && letterSpacingPt <= 0.01) {
    page.drawText(word, { x, y, size: fontSize, font: fontRegular, color: defaultColor });
    return fontRegular.widthOfTextAtSize(word, fontSize);
  }

  // Map each character index to alternating syllable parity when syllabification is active
  let charSyllableParity: boolean[] | null = null;
  if (syllabification) {
    const syllables = syllabifyItalianWord(word);
    if (syllables.length > 1) {
      charSyllableParity = [];
      syllables.forEach((syl, sIdx) => {
        for (let k = 0; k < syl.length; k += 1) {
          charSyllableParity!.push(sIdx % 2 === 1);
        }
      });
    }
  }

  const splitIdx = bionic ? Math.max(1, Math.ceil(word.length * 0.45)) : 0;
  let cursorX = x;

  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const lower = ch.toLowerCase();
    const mirrorColor = highlightMirrors ? MIRROR_LETTER_COLORS[lower] : undefined;
    const useBold = Boolean(mirrorColor) || (bionic && i < splitIdx);
    const f = useBold ? fontBold : fontRegular;
    const isAltSyllable = charSyllableParity ? charSyllableParity[i] : false;
    const color = mirrorColor ?? (isAltSyllable ? syllableAltColor : defaultColor);

    page.drawText(ch, {
      x: cursorX,
      y,
      size: fontSize,
      font: f,
      color,
    });
    cursorX += f.widthOfTextAtSize(ch, fontSize) + (i < word.length - 1 ? letterSpacingPt : 0);
  }

  return cursorX - x;
}

/**
 * Permanently re-converts an unlocked study note / PDF into a custom BES/DSA A4 PDF
 * with the user's exact visual, typographic, Bionic, Mirror-Letter, and Irlen preferences baked in.
 */
export async function generateBesAccessiblePdf(
  input: BesPdfConversionInput
): Promise<BesPdfConversionOutput> {
  const { title, subject, author, school, typeLabel, description, extractedText, neuroSettings } =
    input;

  const pdfDoc = await PDFDocument.create();
  const profileSummary = buildBesProfileSummary(neuroSettings);
  const safeBaseName = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const fileName = `${safeBaseName || 'Appunti_Quantaly'}_BES_DSA.pdf`;

  pdfDoc.setTitle(`${toWinAnsiSafe(title)} (Versione BES/DSA)`);
  pdfDoc.setAuthor(toWinAnsiSafe(author));
  pdfDoc.setSubject(`Convertito definitivamente con Motore BES/DSA Quantaly: ${profileSummary}`);
  pdfDoc.setCreator('Quantaly BES/DSA PDF Re-Converter v2.6');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const palette = resolvePdfPalette(neuroSettings.contrastMode, neuroSettings.colorOverlay);

  // Typography metrics derived directly from NeuroSettings
  const scaleFactor = Math.max(0.9, Math.min(1.35, (neuroSettings.fontScale ?? 100) / 100));
  const bodySize = Number((10.2 * scaleFactor).toFixed(2));
  const headingSize = Number((13.5 * scaleFactor).toFixed(2));
  const letterSpacingPt = Math.max(0, Math.min(0.2, neuroSettings.letterSpacing ?? 0)) * bodySize;
  const baseSpaceW = fontRegular.widthOfTextAtSize(' ', bodySize);
  const wordSpacingPt =
    baseSpaceW + Math.max(0, Math.min(0.4, neuroSettings.wordSpacing ?? 0)) * bodySize;
  const lineHeightFactor = Math.max(1.3, Math.min(2.4, neuroSettings.lineHeight ?? 1.6));
  const lineAdvance = bodySize * lineHeightFactor;

  const bionic = Boolean(neuroSettings.bionicReading);
  const highlightMirrors = Boolean(neuroSettings.letterInversionHighlight);
  const syllabification = Boolean(neuroSettings.syllabification);
  const syllableAltColor =
    neuroSettings.contrastMode === 'sepia' || neuroSettings.contrastMode === 'soft-cream'
      ? rgb(0.11, 0.43, 0.72)
      : rgb(0.35, 0.76, 0.98);

  // A4 dimensions
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN_X = 46;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const TOP_Y = PAGE_H - 64;
  const BOTTOM_Y = 56;

  const pages: PDFPage[] = [];

  const paintPageCanvas = (p: PDFPage) => {
    p.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: palette.pageBg });
    p.drawRectangle({ x: 0, y: PAGE_H - 4, width: PAGE_W, height: 4, color: palette.accent });
  };

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  paintPageCanvas(page);
  pages.push(page);
  let y = PAGE_H - 42;

  const addPage = () => {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    paintPageCanvas(page);
    pages.push(page);
    y = TOP_Y;
  };

  // =========================================================================
  // BES/DSA HEADER BANNER ON PAGE 1
  // =========================================================================
  const headerBoxH = 114;
  page.drawRectangle({
    x: MARGIN_X,
    y: y - headerBoxH,
    width: CONTENT_W,
    height: headerBoxH,
    color: palette.headerBg,
    borderColor: palette.border,
    borderWidth: 1,
  });

  page.drawText(toWinAnsiSafe('QUANTALY BES/DSA VAULT · DOCUMENTO RICONVERTITO DEFINITIVAMENTE'), {
    x: MARGIN_X + 14,
    y: y - 20,
    size: 7.8,
    font: fontBold,
    color: palette.accent,
  });

  const safeTitle = toWinAnsiSafe(title);
  const titleWords = safeTitle.split(/\s+/);
  let titleLine = '';
  const titleLines: string[] = [];
  for (const w of titleWords) {
    const cand = titleLine ? `${titleLine} ${w}` : w;
    if (fontBold.widthOfTextAtSize(cand, 15.5) <= CONTENT_W - 28) {
      titleLine = cand;
    } else {
      if (titleLine) titleLines.push(titleLine);
      titleLine = w;
    }
  }
  if (titleLine) titleLines.push(titleLine);

  let ty = y - 42;
  for (const tl of titleLines.slice(0, 2)) {
    page.drawText(tl, {
      x: MARGIN_X + 14,
      y: ty,
      size: 15.5,
      font: fontBold,
      color: palette.heading,
    });
    ty -= 20;
  }

  page.drawText(toWinAnsiSafe(`${subject} · ${typeLabel} · Autore: ${author} (${school})`), {
    x: MARGIN_X + 14,
    y: y - 84,
    size: 8.6,
    font: fontRegular,
    color: palette.muted,
  });

  page.drawText(toWinAnsiSafe(`Profilo applicato: ${profileSummary}`), {
    x: MARGIN_X + 14,
    y: y - 101,
    size: 8.2,
    font: fontBold,
    color: palette.accent,
  });

  y = y - headerBoxH - 22;

  // Optional Mirror Letters Legend when enabled
  if (highlightMirrors) {
    page.drawText('Legenda lettere speculari:', {
      x: MARGIN_X,
      y,
      size: 8.5,
      font: fontBold,
      color: palette.muted,
    });
    let lx = MARGIN_X + 122;
    const legendItems: Array<[string, RGB]> = [
      ['b (blu)', MIRROR_LETTER_COLORS.b],
      ['d (rame)', MIRROR_LETTER_COLORS.d],
      ['p (smeraldo)', MIRROR_LETTER_COLORS.p],
      ['q (rosa)', MIRROR_LETTER_COLORS.q],
    ];
    for (const [label, col] of legendItems) {
      page.drawText(label, { x: lx, y, size: 8.5, font: fontBold, color: col });
      lx += fontBold.widthOfTextAtSize(label, 8.5) + 14;
    }
    y -= 20;
  }

  // Assemble clean structured paragraphs from description + extracted PDF text
  const rawBody = extractedText.trim()
    ? `${description.trim()}\n\n${extractedText.trim()}`
    : description.trim();

  const paragraphs = toWinAnsiSafe(rawBody)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    // Detect short section headings inside extracted notes
    const isShortHeading =
      para.length <= 72 &&
      !para.endsWith('.') &&
      (para === para.toUpperCase() || /^(?:cap\.|capitolo|sezione|\d+[\.\)])/i.test(para));

    if (isShortHeading) {
      if (y - headingSize * 2 < BOTTOM_Y) addPage();
      y -= 6;
      page.drawText(para, {
        x: MARGIN_X,
        y,
        size: headingSize,
        font: fontBold,
        color: palette.heading,
      });
      y -= headingSize * 1.45;
      continue;
    }

    // Wrap paragraph into word lines using exact BES/DSA widths
    const rawWords = para.split(/\s+/).filter(Boolean);
    const lines: WordToken[][] = [];
    let currentLine: WordToken[] = [];
    let currentLineW = 0;

    for (const w of rawWords) {
      const wWidth = measureStyledWord(
        w,
        fontRegular,
        fontBold,
        bodySize,
        letterSpacingPt,
        bionic,
        highlightMirrors
      );

      if (currentLine.length === 0) {
        currentLine.push({ text: w, width: wWidth });
        currentLineW = wWidth;
      } else if (currentLineW + wordSpacingPt + wWidth <= CONTENT_W) {
        currentLine.push({ text: w, width: wWidth });
        currentLineW += wordSpacingPt + wWidth;
      } else {
        lines.push(currentLine);
        currentLine = [{ text: w, width: wWidth }];
        currentLineW = wWidth;
      }
    }
    if (currentLine.length > 0) lines.push(currentLine);

    for (const lineTokens of lines) {
      if (y - lineAdvance < BOTTOM_Y) {
        addPage();
      }
      let cursorX = MARGIN_X;
      for (let ti = 0; ti < lineTokens.length; ti++) {
        const tok = lineTokens[ti];
        const drawnW = drawStyledWord({
          page,
          word: tok.text,
          x: cursorX,
          y,
          fontRegular,
          fontBold,
          fontSize: bodySize,
          letterSpacingPt,
          bionic,
          highlightMirrors,
          syllabification,
          syllableAltColor,
          defaultColor: palette.body,
        });
        cursorX += drawnW + (ti < lineTokens.length - 1 ? wordSpacingPt : 0);
      }
      y -= lineAdvance;
    }

    // Generous breathing space between paragraphs for BES/DSA readability
    y -= Math.max(8, bodySize * 0.75);
  }

  // Running headers & footers on every page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const pageNum = idx + 1;
    if (pageNum > 1) {
      p.drawText(toWinAnsiSafe(`${title.slice(0, 58)} · ${subject}`), {
        x: MARGIN_X,
        y: PAGE_H - 32,
        size: 7.5,
        font: fontBold,
        color: palette.muted,
      });
      p.drawLine({
        start: { x: MARGIN_X, y: PAGE_H - 40 },
        end: { x: PAGE_W - MARGIN_X, y: PAGE_H - 40 },
        thickness: 0.5,
        color: palette.border,
      });
    }

    p.drawLine({
      start: { x: MARGIN_X, y: 40 },
      end: { x: PAGE_W - MARGIN_X, y: 40 },
      thickness: 0.5,
      color: palette.border,
    });
    p.drawText(toWinAnsiSafe('Impaginato con Lettura Chiara · Quantaly'), {
      x: MARGIN_X,
      y: 26,
      size: 8,
      font: fontRegular,
      color: rgb(142 / 255, 142 / 255, 147 / 255),
    });
    const pageLabel = `Pagina ${pageNum} di ${totalPages}`;
    const labelW = fontBold.widthOfTextAtSize(pageLabel, 7.6);
    p.drawText(pageLabel, {
      x: PAGE_W - MARGIN_X - labelW,
      y: 26,
      size: 7.6,
      font: fontBold,
      color: palette.heading,
    });
  });

  const pdfBytes = await pdfDoc.save();

  return {
    pdfBytes,
    pageCount: totalPages,
    profileSummary,
    fileName,
  };
}
