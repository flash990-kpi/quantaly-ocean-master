'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Code2,
  Scale,
  Download,
  FileText,
  Printer,
  Search,
  Check,
  Copy,
  ShieldCheck,
  ExternalLink,
  Loader2,
  FolderArchive,
  X,
  ChevronRight,
  List,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import type { PitchDocMeta, PitchDocType } from '@/lib/pitchPdfGenerator';

interface HubDocumentRecord {
  type: PitchDocType;
  meta: PitchDocMeta;
  sections: string[];
  wordCount: number;
  byteSize: number;
  lineCount: number;
  markdown: string;
}

interface DocumentationHubViewProps {
  initialTrack?: PitchDocType;
  standalone?: boolean;
  onOpenPrivacyInApp?: () => void;
}

interface TrackDescriptor {
  type: PitchDocType;
  shortLabel: string;
  title: string;
  audienceLine: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TRACK_DESCRIPTORS: TrackDescriptor[] = [
  {
    type: 'technical',
    shortLabel: 'Tecnica',
    title: 'Area Tecnica & Sviluppatori',
    audienceLine: 'Tecnici · Programmatori · Architetti · DevOps',
    summary:
      'Architettura Next.js 15 & Obsidian Precision, Cloud Firestore Enterprise + Rules v3.1, Messaggi Protetti cifrati, API server-authoritative, Lettura Chiara PDF e guida deploy Vercel.',
    icon: Code2,
  },
  {
    type: 'consumer',
    shortLabel: 'Consumer',
    title: 'Area Consumer, Famiglie & Scuole',
    audienceLine: 'Famiglie · Studenti · Docenti · Dirigenti Scolastici',
    summary:
      'Guida chiara a Lettura Chiara, Quantaly Tutor, Messaggi Protetti, Archivio di Classe, Quantaly Awards e modello sostenibile Quantaly School (0 €) & Quantaly Plus.',
    icon: BookOpen,
  },
  {
    type: 'legal',
    shortLabel: 'Legale',
    title: 'Area Legale, DPO & Compliance',
    audienceLine: 'Avvocati · DPO · Dirigenti PA · Auditor ACN',
    summary:
      'Fascicolo Legale-Tecnico Master v3.1 (11 sezioni + 3 allegati): Data Mapping, GDPR, Age Gate, EU AI Act, HTTP Hardening, Trust Center /trust, trasparenza AGCM e bozza DPA B2G.',
    icon: Scale,
  },
];

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb.toFixed(1)} KB`;
}

type RenderedBlock =
  | { type: 'h1'; text: string; id: string }
  | { type: 'h2'; text: string; id: string }
  | { type: 'h3'; text: string; id: string }
  | { type: 'h4'; text: string; id: string }
  | { type: 'paragraph'; text: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'code'; lang: string; content: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' };

function parseMarkdownForHub(markdown: string): RenderedBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: RenderedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Headings
    const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = hMatch[2].replace(/\*\*/g, '').trim();
      const id = slugifyHeading(text);
      blocks.push({
        type: level === 1 ? 'h1' : level === 2 ? 'h2' : level === 3 ? 'h3' : 'h4',
        text,
        id,
      });
      i++;
      continue;
    }

    // Table (preserving escaped pipes \| inside cells)
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())
    ) {
      const PIPE_SENTINEL = '__QNT_ESCAPED_PIPE__';
      const parseRow = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/\\\|/g, PIPE_SENTINEL)
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.replace(new RegExp(PIPE_SENTINEL, 'g'), ' | ').trim());

      const headers = parseRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', lines: qLines });
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(raw)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(raw)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrim = next.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('#') ||
        nextTrim.startsWith('>') ||
        nextTrim.startsWith('```') ||
        nextTrim.startsWith('|') ||
        /^-{3,}$/.test(nextTrim) ||
        /^\s*[-*]\s+/.test(next) ||
        /^\s*\d+\.\s+/.test(next)
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i++;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

function renderInlineMarkdown(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (!token) return null;
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white print:text-black">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#141518] border border-[#222429] font-mono text-[0.84em] text-[#FF8A54] print:bg-neutral-100 print:text-neutral-900 print:border-neutral-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      if (href.startsWith('#')) {
        return (
          <a
            key={idx}
            href={href}
            className="text-[#FF6B2B] hover:text-[#FF8A54] underline underline-offset-2 print:text-black"
          >
            {label}
          </a>
        );
      }
      return (
        <a
          key={idx}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#FF6B2B] hover:text-[#FF8A54] underline underline-offset-2 print:text-black"
        >
          {label}
        </a>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic text-[#CBD5E1] print:text-neutral-800">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function CodeBlockCard({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-4 rounded-xl border border-[#222429] bg-[#07080A] overflow-hidden print:bg-neutral-50 print:border-neutral-300">
      <div className="px-3.5 py-2 border-b border-[#1E2026] flex items-center justify-between text-[11px] text-[#9A9DA6] print:hidden">
        <span className="font-mono uppercase tracking-wider">{lang || 'text'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="flex items-center gap-1.5 text-[#CBD5E1] hover:text-white transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copiato' : 'Copia'}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs leading-relaxed font-mono text-[#E5E7EB] print:text-black print:whitespace-pre-wrap">
        <code>{content}</code>
      </pre>
    </div>
  );
}

interface SearchHit {
  docType: PitchDocType;
  docTitle: string;
  sectionTitle: string;
  sectionId: string;
  snippet: string;
}

export default function DocumentationHubView({
  initialTrack = 'legal',
  standalone = false,
  onOpenPrivacyInApp,
}: DocumentationHubViewProps) {
  const { toast } = useToast();

  const [activeTrack, setActiveTrack] = useState<PitchDocType>(initialTrack);
  const [documents, setDocuments] = useState<Record<PitchDocType, HubDocumentRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  useEffect(() => {
    setActiveTrack(initialTrack);
  }, [initialTrack]);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch('/api/docs', { cache: 'no-store' });
        if (!res.ok) {
          throw new Error('Impossibile caricare i documenti ufficiali dal server.');
        }
        const data = (await res.json()) as { documents: HubDocumentRecord[] };
        if (!active) return;
        const mapped = {} as Record<PitchDocType, HubDocumentRecord>;
        for (const doc of data.documents) {
          mapped[doc.type] = doc;
        }
        setDocuments(mapped);
      } catch (err: unknown) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Errore nel caricamento dell’Hub.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const activeDoc = documents?.[activeTrack] ?? null;

  const renderedBlocks = useMemo(() => {
    if (!activeDoc) return [];
    return parseMarkdownForHub(activeDoc.markdown);
  }, [activeDoc]);

  const tocEntries = useMemo(() => {
    return renderedBlocks
      .filter((b): b is { type: 'h2' | 'h3'; text: string; id: string } => b.type === 'h2' || b.type === 'h3')
      .filter((b) => !/^indice/i.test(b.text));
  }, [renderedBlocks]);

  // Cross-document full-text search across Technical, Consumer, and Legal docs
  const searchHits = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2 || !documents) return [];

    const hits: SearchHit[] = [];
    const order: PitchDocType[] = ['technical', 'consumer', 'legal'];

    for (const type of order) {
      const doc = documents[type];
      if (!doc) continue;
      const lines = doc.markdown.replace(/\r\n/g, '\n').split('\n');
      let currentSection = doc.meta.editionLabel;
      let currentId = '';

      for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        const headingMatch = /^##\s+(.+)$/.exec(trimmed);
        if (headingMatch) {
          currentSection = headingMatch[1].replace(/\*\*/g, '').trim();
          currentId = slugifyHeading(currentSection);
        }

        if (trimmed.toLowerCase().includes(q)) {
          const clean = trimmed
            .replace(/^#+\s*/, '')
            .replace(/\*\*/g, '')
            .replace(/`/g, '')
            .slice(0, 160);
          hits.push({
            docType: type,
            docTitle: TRACK_DESCRIPTORS.find((d) => d.type === type)?.shortLabel ?? type,
            sectionTitle: currentSection,
            sectionId: currentId,
            snippet: clean,
          });
          if (hits.length >= 24) return hits;
        }
      }
    }

    return hits;
  }, [searchQuery, documents]);

  const triggerBinaryDownload = async (
    url: string,
    fallbackName: string,
    key: string,
    successTitle: string
  ) => {
    setDownloadingKey(key);
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Generazione del file non riuscita.');
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fallbackName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

      toast({
        title: successTitle,
        description: fallbackName,
        variant: 'success',
      });
    } catch (err: unknown) {
      toast({
        title: 'Errore durante il download',
        description: err instanceof Error ? err.message : 'Riprova tra qualche istante.',
        variant: 'error',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadPdf = (type: PitchDocType) => {
    const fileName = documents?.[type]?.meta.fileName ?? `Quantaly_${type}.pdf`;
    return triggerBinaryDownload(
      `/api/pitch/pdf?type=${type}`,
      fileName,
      `pdf-${type}`,
      'PDF ufficiale scaricato'
    );
  };

  const handleDownloadMarkdown = (type: PitchDocType) => {
    const sourceFile = documents?.[type]?.meta.sourceFile ?? `Quantaly_${type}.md`;
    return triggerBinaryDownload(
      `/api/pitch/pdf?type=${type}&format=md`,
      sourceFile,
      `md-${type}`,
      'Sorgente Markdown scaricato'
    );
  };

  const handleDownloadDpiaPdf = () => {
    return triggerBinaryDownload(
      '/api/compliance/dpia',
      'Quantaly_DPIA_Art35_GDPR.pdf',
      'pdf-dpia',
      'DPIA ufficiale scaricata'
    );
  };

  const handleDownloadAllPdfs = async () => {
    setDownloadingKey('pdf-all');
    try {
      for (const type of ['technical', 'consumer', 'legal'] as PitchDocType[]) {
        const fileName = documents?.[type]?.meta.fileName ?? `Quantaly_${type}.pdf`;
        const res = await fetch(`/api/pitch/pdf?type=${type}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Errore esportazione PDF (${type}).`);
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        await new Promise((r) => setTimeout(r, 250));
      }
      toast({
        title: 'Pacchetto Completo scaricato (3 PDF)',
        description: 'Documentazione Tecnica, Consumer e Fascicolo Legale-Tecnico v3.1 salvati.',
        variant: 'success',
      });
    } catch (err: unknown) {
      toast({
        title: 'Errore download pacchetto',
        description: err instanceof Error ? err.message : 'Riprova.',
        variant: 'error',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleJumpToHit = (hit: SearchHit) => {
    setActiveTrack(hit.docType);
    setSearchQuery('');
    setTimeout(() => {
      if (hit.sectionId) {
        const el = document.getElementById(hit.sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  };

  const handleJumpToSection = (id: string) => {
    setMobileTocOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeDescriptor =
    TRACK_DESCRIPTORS.find((d) => d.type === activeTrack) ?? TRACK_DESCRIPTORS[2];

  return (
    <div className="space-y-8 print:space-y-4">
      {/* Editorial Masthead + Global Search + Suite Download */}
      <section className="rounded-2xl bg-[#0D0E10] border border-[#222429] p-6 sm:p-8 space-y-6 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-3xl">
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#FF6B2B]">
              Hub Documentazione Ufficiale Quantaly · v3.1
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Documentazione Tecnica, Consumer e Legale in un unico archivio
            </h1>
            <p className="text-sm text-[#9A9DA6] leading-relaxed">
              Consulta online con ricerca trasversale o scarica in formato PDF A4 impaginato e
              Markdown sorgente i tre fascicoli ufficiali: ingegneria software per sviluppatori,
              guida operativa per famiglie e scuole, e fascicolo notarile di validazione GDPR, PA e
              EU AI Act per avvocati e DPO.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownloadAllPdfs()}
              disabled={loading || downloadingKey !== null}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {downloadingKey === 'pdf-all' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FolderArchive className="w-4 h-4" />
              )}
              <span>Scarica Suite Completa (3 PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadDpiaPdf()}
              disabled={downloadingKey !== null}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#2A2D35] text-white text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {downloadingKey === 'pdf-dpia' ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#FF6B2B]" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[#FF6B2B]" />
              )}
              <span>DPIA PDF (Art. 35)</span>
            </button>

            {onOpenPrivacyInApp ? (
              <button
                type="button"
                onClick={onOpenPrivacyInApp}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#2A2D35] text-[#CBD5E1] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <span>Privacy & Cookie</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <Link
                href="/privacy"
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#2A2D35] text-[#CBD5E1] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <span>Privacy & Cookie</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* Cross-Document Search Input */}
        <div className="relative">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cerca in tutta la documentazione (es. ECDH, miurCode, Art. 50, europe-west8, BES/DSA, DPA, cookie)..."
            aria-label="Cerca nella documentazione Quantaly"
            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl bg-[#050506] border border-[#222429] text-sm text-white placeholder:text-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Pulisci ricerca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#9A9DA6] hover:text-white hover:bg-[#141518]"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {searchQuery.trim().length >= 2 && (
            <div className="mt-2 rounded-xl bg-[#050506] border border-[#262930] divide-y divide-[#1A1C22] max-h-80 overflow-y-auto">
              {searchHits.length === 0 ? (
                <p className="p-4 text-xs text-[#9A9DA6]">
                  Nessun risultato trovato per &ldquo;{searchQuery}&rdquo; nei tre fascicoli.
                </p>
              ) : (
                searchHits.map((hit, idx) => (
                  <button
                    key={`${hit.docType}-${idx}`}
                    type="button"
                    onClick={() => handleJumpToHit(hit)}
                    className="w-full text-left px-4 py-3 hover:bg-[#141518] transition-colors space-y-1"
                  >
                    <p className="text-[11px] font-mono text-[#FF6B2B]">
                      {hit.docTitle.toUpperCase()} · {hit.sectionTitle}
                    </p>
                    <p className="text-xs text-[#CBD5E1] line-clamp-2">{hit.snippet}</p>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* 3-Pillar Audience Selector Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4" role="tablist" aria-label="Aree documentali">
          {TRACK_DESCRIPTORS.map((track) => {
            const Icon = track.icon;
            const doc = documents?.[track.type];
            const isActive = activeTrack === track.type;
            return (
              <div
                key={track.type}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                onClick={() => setActiveTrack(track.type)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveTrack(track.type);
                  }
                }}
                className={`cursor-pointer rounded-xl p-5 border transition-colors flex flex-col justify-between gap-4 ${
                  isActive
                    ? 'bg-[#141518] border-[#FF6B2B]'
                    : 'bg-[#07080A] border-[#1E2026] hover:border-[#343844]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#9A9DA6]">
                      {track.audienceLine}
                    </span>
                    <Icon
                      className={`w-4 h-4 flex-shrink-0 ${
                        isActive ? 'text-[#FF6B2B]' : 'text-[#6B6E77]'
                      }`}
                    />
                  </div>
                  <h2 className="font-display text-base font-bold text-white">{track.title}</h2>
                  <p className="text-xs text-[#9A9DA6] leading-relaxed">{track.summary}</p>
                </div>

                <div className="pt-3 border-t border-[#1E2026] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#6B6E77] tabular-nums">
                    {doc
                      ? `${doc.sections.length} sez. · ${doc.wordCount.toLocaleString('it-IT')} parole · ${formatBytes(doc.byteSize)}`
                      : 'Caricamento...'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDownloadPdf(track.type);
                    }}
                    disabled={!doc || downloadingKey !== null}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#1C1E24] hover:bg-[#FF6B2B] text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {downloadingKey === `pdf-${track.type}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Reader Workspace (Sticky TOC + Document Canvas) */}
      {loading ? (
        <div className="rounded-2xl bg-[#0D0E10] border border-[#222429] p-12 flex flex-col items-center justify-center gap-3 text-sm text-[#9A9DA6]">
          <Loader2 className="w-6 h-6 text-[#FF6B2B] animate-spin" />
          <span>Caricamento dei fascicoli ufficiali dal repository...</span>
        </div>
      ) : loadError || !activeDoc ? (
        <div className="rounded-2xl bg-[#0D0E10] border border-[#222429] p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-white">Documentazione temporaneamente non disponibile</p>
          <p className="text-xs text-[#9A9DA6]">{loadError || 'Riprova a ricaricare la pagina.'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
          {/* Left Sticky Table of Contents */}
          <aside className="xl:sticky xl:top-20 rounded-2xl bg-[#0D0E10] border border-[#222429] overflow-hidden print:hidden">
            <div className="px-4 py-3.5 border-b border-[#1E2026] flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <List className="w-4 h-4 text-[#FF6B2B] flex-shrink-0" />
                <span className="text-xs font-semibold text-white truncate">
                  Indice · {activeDescriptor.shortLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileTocOpen((v) => !v)}
                className="xl:hidden text-xs text-[#FF6B2B] font-medium"
              >
                {mobileTocOpen ? 'Nascondi' : 'Mostra'}
              </button>
            </div>

            <nav
              aria-label="Indice del documento attivo"
              className={`${
                mobileTocOpen ? 'block' : 'hidden xl:block'
              } p-3 max-h-[70vh] overflow-y-auto space-y-1`}
            >
              {tocEntries.map((entry, idx) => (
                <button
                  key={`${entry.id}-${idx}`}
                  type="button"
                  onClick={() => handleJumpToSection(entry.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors hover:bg-[#141518] ${
                    entry.type === 'h2'
                      ? 'text-[#E5E7EB] font-medium'
                      : 'pl-5 text-[#9A9DA6] hover:text-white'
                  }`}
                >
                  <span className="line-clamp-2">{entry.text}</span>
                </button>
              ))}
            </nav>
          </aside>

          {/* Right Full Document Reader + Export Action Strip */}
          <article className="rounded-2xl bg-[#0D0E10] border border-[#222429] overflow-hidden print:bg-white print:border-0 print:rounded-none">
            {/* Document Action Header */}
            <div className="px-6 py-4 bg-[#07080A] border-b border-[#1E2026] flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-mono text-[#FF6B2B] truncate">
                  docs/{activeDoc.meta.sourceFile}
                </p>
                <p className="text-xs text-[#9A9DA6] tabular-nums">
                  {activeDoc.meta.editionLabel} · {activeDoc.meta.versionLabel} ·{' '}
                  {activeDoc.sections.length} sezioni · {activeDoc.wordCount.toLocaleString('it-IT')}{' '}
                  parole · {formatBytes(activeDoc.byteSize)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf(activeTrack)}
                  disabled={downloadingKey !== null}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {downloadingKey === `pdf-${activeTrack}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Scarica PDF A4</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadMarkdown(activeTrack)}
                  disabled={downloadingKey !== null}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#2A2D35] text-white text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {downloadingKey === `md-${activeTrack}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-[#9A9DA6]" />
                  )}
                  <span>Scarica .md</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#2A2D35] text-[#CBD5E1] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Stampa</span>
                </button>
              </div>
            </div>

            {/* Print-Only Cover Header */}
            <div className="hidden print:block pb-4 mb-6 border-b border-neutral-300">
              <p className="text-xs font-mono uppercase tracking-wider text-neutral-600">
                {activeDoc.meta.badge}
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                File sorgente: docs/{activeDoc.meta.sourceFile} · Destinatari: {activeDoc.meta.audience}
              </p>
            </div>

            {/* Editorial Markdown Content */}
            <div className="p-6 sm:p-10 space-y-4 text-sm leading-relaxed text-[#CBD5E1] print:p-0 print:text-black">
              {renderedBlocks.map((block, idx) => {
                switch (block.type) {
                  case 'hr':
                    return <hr key={idx} className="my-8 border-[#1E2026] print:border-neutral-300" />;

                  case 'h1':
                    return (
                      <h1
                        key={idx}
                        id={block.id}
                        className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight pt-2 pb-2 scroll-mt-24 print:text-black"
                      >
                        {block.text}
                      </h1>
                    );

                  case 'h2':
                    return (
                      <h2
                        key={idx}
                        id={block.id}
                        className="font-display text-xl font-bold text-white pt-8 pb-2.5 border-b border-[#1E2026] scroll-mt-24 print:text-black print:border-neutral-300"
                      >
                        {block.text}
                      </h2>
                    );

                  case 'h3':
                    return (
                      <h3
                        key={idx}
                        id={block.id}
                        className="font-display text-base sm:text-lg font-bold text-white pt-5 pb-1 scroll-mt-24 print:text-black"
                      >
                        {block.text}
                      </h3>
                    );

                  case 'h4':
                    return (
                      <h4
                        key={idx}
                        id={block.id}
                        className="font-display text-sm font-bold uppercase tracking-wide text-[#FF6B2B] pt-4 pb-0.5 scroll-mt-24 print:text-neutral-900"
                      >
                        {block.text}
                      </h4>
                    );

                  case 'paragraph':
                    return (
                      <p key={idx} className="max-w-4xl leading-7 text-[#CBD5E1] print:text-neutral-900">
                        {renderInlineMarkdown(block.text)}
                      </p>
                    );

                  case 'blockquote':
                    return (
                      <blockquote
                        key={idx}
                        className="my-4 rounded-xl bg-[#07080A] border border-[#262930] px-5 py-4 space-y-1.5 text-xs sm:text-sm text-[#D1D5DB] print:bg-neutral-50 print:border-neutral-300 print:text-neutral-800"
                      >
                        {block.lines.map((line, lIdx) => (
                          <p key={lIdx} className="leading-relaxed">
                            {renderInlineMarkdown(line)}
                          </p>
                        ))}
                      </blockquote>
                    );

                  case 'list':
                    if (block.ordered) {
                      return (
                        <ol
                          key={idx}
                          className="list-decimal pl-6 space-y-2 max-w-4xl text-[#CBD5E1] print:text-neutral-900"
                        >
                          {block.items.map((item, iIdx) => (
                            <li key={iIdx} className="leading-7">
                              {renderInlineMarkdown(item)}
                            </li>
                          ))}
                        </ol>
                      );
                    }
                    return (
                      <ul
                        key={idx}
                        className="list-disc pl-6 space-y-2 max-w-4xl text-[#CBD5E1] print:text-neutral-900"
                      >
                        {block.items.map((item, iIdx) => (
                          <li key={iIdx} className="leading-7">
                            {renderInlineMarkdown(item)}
                          </li>
                        ))}
                      </ul>
                    );

                  case 'code':
                    return <CodeBlockCard key={idx} lang={block.lang} content={block.content} />;

                  case 'table':
                    return (
                      <div
                        key={idx}
                        className="my-5 overflow-x-auto rounded-xl border border-[#222429] print:border-neutral-300"
                      >
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[#141518] border-b border-[#222429] print:bg-neutral-100 print:border-neutral-300">
                              {block.headers.map((header, hIdx) => (
                                <th
                                  key={hIdx}
                                  className="px-3.5 py-3 font-semibold text-white whitespace-nowrap print:text-black"
                                >
                                  {renderInlineMarkdown(header)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1A1C22] print:divide-neutral-200">
                            {block.rows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className={
                                  rIdx % 2 === 1
                                    ? 'bg-[#090A0D] print:bg-neutral-50'
                                    : 'bg-[#0D0E10] print:bg-white'
                                }
                              >
                                {block.headers.map((_, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="px-3.5 py-3 align-top text-[#CBD5E1] leading-relaxed min-w-[120px] print:text-neutral-900"
                                  >
                                    {renderInlineMarkdown(row[cIdx] ?? '')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                }
              })}
            </div>
          </article>
        </div>
      )}

      {standalone && (
        <footer className="pt-6 border-t border-[#1E2026] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6B6E77] print:hidden">
          <span>Quantaly EdTech · Hub Documentazione Unificato (Tecnica · Consumer · Legale)</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-white transition-colors">
              Informativa Privacy & Cookie
            </Link>
            <Link href="/" className="hover:text-white transition-colors">
              Accedi alla Piattaforma
            </Link>
          </div>
        </footer>
      )}
    </div>
  );
}
