'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Coins,
  Upload,
  FileText,
  Download,
  Eye,
  Lock,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  Sparkles,
  FolderArchive,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import BesPdfReaderModal from '@/components/features/marketplace/BesPdfReaderModal';
import { marketplaceService } from '@/services/marketplaceService';
import { getSubjectAccent } from '@/lib/subjectColors';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import type {
  MarketplaceItem,
  MarketplaceItemType,
  NewMarketplaceItemInput,
  NeuroSettings,
  TokenTransaction,
  UserProfile,
  VaultItemRecord,
} from '@/types';

interface MarketplaceViewProps {
  user: UserProfile;
  items: MarketplaceItem[];
  purchasedIds: string[];
  vaultRecords: Record<string, VaultItemRecord>;
  transactions: TokenTransaction[];
  onBuy: (item: MarketplaceItem) => Promise<boolean>;
  onPublish: (item: NewMarketplaceItemInput) => Promise<boolean>;
  onSaveVaultRecord: (record: VaultItemRecord) => Promise<VaultItemRecord>;
}

const SUBJECTS = [
  'Tutte',
  'Matematica',
  'Fisica',
  'Informatica',
  'Storia',
  'Inglese',
  'Chimica',
  'Letteratura',
];

const TYPE_LABELS: Record<MarketplaceItemType, string> = {
  notes: 'Appunti',
  summary: 'Riassunto',
  mindmap: 'Mappa',
  cheat_sheet: 'Formulario',
  contrast_theme: 'Tema Contrasto',
  tutoring_slot: 'Tutoring',
};

type VaultGroupBy = 'none' | 'subject' | 'type' | 'date';
type VaultSortDate = 'newest' | 'oldest';
type VaultConversionFilter = 'all' | 'converted' | 'pending';

function formatShortItalianDate(iso?: string): string {
  if (!iso) return 'Oggi';
  try {
    return new Date(iso).toLocaleDateString('it-IT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Europe/Rome',
    });
  } catch {
    return 'Oggi';
  }
}

function summarizeActiveNeuro(neuro: NeuroSettings): string {
  const fontLabels: Record<string, string> = {
    default: 'Standard',
    dyslexic: 'OpenDyslexic',
    lexend: 'Lexend',
    atkinson: 'Atkinson',
  };
  const contrastLabels: Record<string, string> = {
    'glow-dark': 'Obsidian',
    'high-contrast': 'Alto Contrasto',
    sepia: 'Seppia',
    'soft-cream': 'Crema',
    monochrome: 'Mono',
  };

  const parts = [
    neuro.dyslexicFont ? 'OpenDyslexic' : fontLabels[neuro.fontFamily || 'default'] || 'Standard',
    `${Math.round(neuro.fontScale ?? 100)}%`,
    contrastLabels[neuro.contrastMode] || 'Obsidian',
  ];
  if (neuro.bionicReading) parts.push('Bionic');
  if (neuro.letterInversionHighlight) parts.push('b/d/p/q');
  if (neuro.syllabification) parts.push('Sillabe');
  if (neuro.colorOverlay && neuro.colorOverlay !== 'none') parts.push('Irlen');
  return parts.join(' · ');
}

export default function MarketplaceView({
  user,
  items,
  purchasedIds,
  vaultRecords,
  transactions,
  onBuy,
  onPublish,
  onSaveVaultRecord,
}: MarketplaceViewProps) {
  const { toast } = useToast();
  const [viewMode, setViewMode] = useState<'catalog' | 'vault' | 'ledger'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('Tutte');
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<'all' | MarketplaceItemType>('all');
  const [catalogFreeOnly, setCatalogFreeOnly] = useState(false);
  const [visibleCatalogCount, setVisibleCatalogCount] = useState(18);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<MarketplaceItem | null>(null);

  // Vault organization state (Materia, Data di scaricamento/sblocco, Tipologia)
  const [vaultTypeFilter, setVaultTypeFilter] = useState<'all' | MarketplaceItemType>('all');
  const [vaultGroupBy, setVaultGroupBy] = useState<VaultGroupBy>('subject');
  const [vaultSortDate, setVaultSortDate] = useState<VaultSortDate>('newest');
  const [vaultConversionFilter, setVaultConversionFilter] = useState<VaultConversionFilter>('all');
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [batchConverting, setBatchConverting] = useState(false);

  // Publish modal state
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [extractingUpload, setExtractingUpload] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Fisica');
  const [type, setType] = useState<MarketplaceItemType>('notes');
  const [priceQnt, setPriceQnt] = useState(120);
  const [description, setDescription] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [pdfDataUrl, setPdfDataUrl] = useState<string | undefined>(undefined);
  const [pdfFileName, setPdfFileName] = useState<string | undefined>(undefined);
  const [pdfFileSize, setPdfFileSize] = useState<string | undefined>(undefined);
  const [extractedUploadText, setExtractedUploadText] = useState<string | undefined>(undefined);

  const activeNeuro: NeuroSettings = useMemo(
    () => ({
      ...DEFAULT_NEURO_SETTINGS,
      ...(user.neuroSettings || {}),
    }),
    [user.neuroSettings]
  );

  const activeNeuroSummary = useMemo(() => summarizeActiveNeuro(activeNeuro), [activeNeuro]);

  const unlockedSet = useMemo(() => new Set(purchasedIds), [purchasedIds]);

  const isOwnedOrUnlocked = (item: MarketplaceItem) =>
    item.authorUid === user.uid || unlockedSet.has(item.id);

  // All unlocked or owned items forming the user's Personal Accessible Vault
  const allVaultEntries = useMemo(() => {
    return items
      .filter((item) => item.authorUid === user.uid || unlockedSet.has(item.id))
      .map((item) => {
        const record = vaultRecords[item.id];
        const unlockedDate = record?.purchasedAt || item.createdAt || '2026-12-13T00:00:00.000Z';
        return {
          item,
          record,
          unlockedDate,
          isConverted: Boolean(record?.convertedPdfDataUrl),
        };
      });
  }, [items, user.uid, unlockedSet, vaultRecords]);

  const convertedCount = useMemo(
    () => allVaultEntries.filter((e) => e.isConverted).length,
    [allVaultEntries]
  );

  const dynamicSubjects = useMemo(() => {
    const extra = Array.from(new Set(items.map((i) => i.subject))).filter(
      (s) => !SUBJECTS.includes(s)
    );
    return [...SUBJECTS, ...extra];
  }, [items]);

  const filteredCatalogItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedSubject !== 'Tutte' && item.subject !== selectedSubject) return false;
      if (catalogTypeFilter !== 'all' && item.type !== catalogTypeFilter) return false;
      if (catalogFreeOnly && item.priceQnt > 0) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, selectedSubject, catalogTypeFilter, catalogFreeOnly, searchQuery]);

  const visibleCatalogItems = useMemo(
    () => filteredCatalogItems.slice(0, visibleCatalogCount),
    [filteredCatalogItems, visibleCatalogCount]
  );

  const filteredVaultEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allVaultEntries.filter(({ item, isConverted }) => {
      if (selectedSubject !== 'Tutte' && item.subject !== selectedSubject) return false;
      if (vaultTypeFilter !== 'all' && item.type !== vaultTypeFilter) return false;
      if (vaultConversionFilter === 'converted' && !isConverted) return false;
      if (vaultConversionFilter === 'pending' && isConverted) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      const ta = new Date(a.unlockedDate).getTime() || 0;
      const tb = new Date(b.unlockedDate).getTime() || 0;
      return vaultSortDate === 'newest' ? tb - ta : ta - tb;
    });

    return list;
  }, [
    allVaultEntries,
    selectedSubject,
    vaultTypeFilter,
    vaultConversionFilter,
    searchQuery,
    vaultSortDate,
  ]);

  // Group vault items cleanly by Materia, Tipologia, or Data di scaricamento/sblocco
  const groupedVaultSections = useMemo(() => {
    if (vaultGroupBy === 'none') {
      return [{ groupTitle: 'Tutti gli appunti nel Vault', entries: filteredVaultEntries }];
    }

    const map = new Map<string, typeof filteredVaultEntries>();
    for (const entry of filteredVaultEntries) {
      const key =
        vaultGroupBy === 'subject'
          ? entry.item.subject
          : vaultGroupBy === 'type'
            ? TYPE_LABELS[entry.item.type] || 'Appunti'
            : formatShortItalianDate(entry.unlockedDate);

      const bucket = map.get(key) || [];
      bucket.push(entry);
      map.set(key, bucket);
    }

    return Array.from(map.entries()).map(([groupTitle, entries]) => ({
      groupTitle,
      entries,
    }));
  }, [filteredVaultEntries, vaultGroupBy]);

  const totalEarned = useMemo(
    () => transactions.filter((t) => t.type === 'credit').reduce((sum, t) => sum + t.amount, 0),
    [transactions]
  );

  const totalSpent = useMemo(
    () => transactions.filter((t) => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0),
    [transactions]
  );

  const handleInstantConvertItem = async (
    item: MarketplaceItem,
    silent = false
  ): Promise<VaultItemRecord | null> => {
    if (!silent) setConvertingId(item.id);
    try {
      const existingRecord = vaultRecords[item.id];
      let resolvedPdf = item.pdfDataUrl;
      let resolvedText = existingRecord?.extractedText || item.extractedText;

      if (!resolvedPdf && !resolvedText) {
        const priv = await marketplaceService.fetchUnlockedContent(item.id, user.isDemoUser);
        if (priv) {
          resolvedPdf = priv.pdfDataUrl;
          resolvedText = priv.extractedText;
        }
      }

      const res = await fetch('/api/marketplace/convert-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: item.title,
          subject: item.subject,
          author: item.author,
          school: item.school,
          typeLabel: TYPE_LABELS[item.type] || 'Appunti',
          description: item.description,
          text: resolvedText || item.previewText || undefined,
          pdfDataUrl: resolvedPdf || undefined,
          neuroSettings: activeNeuro,
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Errore nella conversione BES/DSA.');
      }

      const data = (await res.json()) as {
        pdfDataUrl: string;
        fileName: string;
        extractedText: string;
        pageCount: number;
        profileSummary: string;
        convertedAt: string;
      };

      const saved = await onSaveVaultRecord({
        ...(existingRecord || {
          itemId: item.id,
          title: item.title,
          subject: item.subject,
          type: item.type,
          author: item.author,
          priceQnt: item.priceQnt,
          purchasedAt: item.createdAt || new Date().toISOString(),
        }),
        extractedText: data.extractedText,
        convertedAt: data.convertedAt,
        convertedProfileSummary: data.profileSummary,
        convertedPdfFileName: data.fileName,
        convertedPdfDataUrl: data.pdfDataUrl,
        convertedPageCount: data.pageCount,
        convertedSettings: activeNeuro,
      });

      if (!silent) {
        toast({
          title: 'PDF riconvertito definitivamente',
          description: `${item.title} salvato nel Vault con: ${data.profileSummary}`,
          variant: 'success',
        });
      }
      return saved;
    } catch (err: unknown) {
      if (!silent) {
        const msg = err instanceof Error ? err.message : 'Conversione non riuscita.';
        toast({
          title: 'Errore conversione',
          description: msg,
          variant: 'error',
        });
      }
      return null;
    } finally {
      if (!silent) setConvertingId(null);
    }
  };

  const handleBatchConvertAll = async () => {
    const targets = allVaultEntries.map((e) => e.item);
    if (targets.length === 0) return;

    setBatchConverting(true);
    let okCount = 0;
    try {
      for (const item of targets) {
        const result = await handleInstantConvertItem(item, true);
        if (result) okCount++;
      }
      toast({
        title: `Vault aggiornato (${okCount}/${targets.length} PDF)`,
        description: `Tutti gli appunti sono stati riconvertiti definitivamente con: ${activeNeuroSummary}`,
        variant: 'success',
      });
    } finally {
      setBatchConverting(false);
    }
  };

  const handleBuyClick = async (item: MarketplaceItem) => {
    if (isOwnedOrUnlocked(item)) {
      setViewingItem(item);
      return;
    }
    if (user.qntTokens < item.priceQnt) {
      toast({
        title: 'Saldo $QNT insufficiente',
        description: `Ti servono ${item.priceQnt} $QNT. Guadagna punti nei Quantaly Awards o pubblicando appunti.`,
        variant: 'warning',
      });
      return;
    }
    setBuyingId(item.id);
    try {
      const ok = await onBuy(item);
      if (ok) {
        setViewMode('vault');
        setViewingItem(item);
      }
    } finally {
      setBuyingId(null);
    }
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      toast({
        title: 'Formato non valido',
        description: 'Carica un documento in formato PDF.',
        variant: 'warning',
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: 'File troppo grande',
        description: 'Il limite massimo è 5 MB per documento PDF.',
        variant: 'warning',
      });
      return;
    }
    setPdfFileName(file.name);
    setPdfFileSize(`${(file.size / 1024).toFixed(0)} KB`);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      setPdfDataUrl(dataUrl);

      // Automatically extract text from the uploaded PDF so BES/DSA readers work immediately
      setExtractingUpload(true);
      try {
        const res = await fetch('/api/marketplace/extract-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pdfDataUrl: dataUrl }),
        });
        if (res.ok) {
          const data = (await res.json()) as { extractedText?: string; extractedFromPdf?: boolean };
          if (data.extractedText && data.extractedFromPdf) {
            setExtractedUploadText(data.extractedText);
            if (!previewText.trim()) {
              setPreviewText(data.extractedText.slice(0, 1200));
            }
          }
        }
      } catch {
        // Non-blocking: extraction can still happen lazily in the reader
      } finally {
        setExtractingUpload(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;

    setPublishing(true);
    try {
      const ok = await onPublish({
        title: title.trim(),
        author: user.displayName,
        authorUid: user.uid,
        school: user.schoolName,
        subject,
        priceQnt: Math.max(10, Math.min(2000, Number(priceQnt) || 100)),
        description: description.trim(),
        type,
        previewText:
          previewText.trim() ||
          extractedUploadText?.slice(0, 1200) ||
          `Sintesi completa di ${subject} verificata da ${user.displayName}.`,
        extractedText: extractedUploadText || previewText.trim() || undefined,
        pdfDataUrl,
        pdfFileName,
        pdfFileSize,
      });

      if (ok) {
        setTitle('');
        setDescription('');
        setPreviewText('');
        setPdfDataUrl(undefined);
        setPdfFileName(undefined);
        setPdfFileSize(undefined);
        setExtractedUploadText(undefined);
        setShowPublishModal(false);
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleDownloadResource = (item: MarketplaceItem) => {
    const vaultRec = vaultRecords[item.id];
    if (vaultRec?.convertedPdfDataUrl) {
      const link = document.createElement('a');
      link.href = vaultRec.convertedPdfDataUrl;
      link.download =
        vaultRec.convertedPdfFileName || `${item.title.replace(/\s+/g, '_')}_BES_DSA.pdf`;
      link.click();
      toast({
        title: 'PDF BES/DSA scaricato',
        description: `Versione riconvertita (${vaultRec.convertedProfileSummary || 'BES/DSA'})`,
        variant: 'success',
      });
      return;
    }

    if (item.pdfDataUrl) {
      const link = document.createElement('a');
      link.href = item.pdfDataUrl;
      link.download = item.pdfFileName || `${item.title.replace(/\s+/g, '_')}.pdf`;
      link.click();
      return;
    }
    const textContent = `${item.title}\nAutore: ${item.author} (${item.school})\nMateria: ${item.subject}\n\n${item.description}\n\n---\n${item.previewText}`;
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${item.title.replace(/\s+/g, '_')}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden q-card-elevated rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <AuroraBackdrop variant="header" />
        <div className="relative z-10 min-w-0">
          <h2 className="font-display text-2xl font-bold text-[#F5F5F7]">
            Marketplace, Vault BES/DSA &amp; Economia $QNT
          </h2>
          <p className="text-sm text-[#C7C7CC] mt-1 max-w-2xl leading-relaxed">
            Sblocca appunti e PDF scolastici, organizzali nel tuo Vault per materia, data e
            tipologia, e riconvertili istantaneamente in PDF definitivi con le tue impostazioni
            BES/DSA.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPublishModal(true)}
          className="relative z-10 min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors self-start md:self-auto whitespace-nowrap shrink-0"
        >
          <Upload className="w-4 h-4" />
          <span>Pubblica appunti (+50 $QNT)</span>
        </button>
      </div>

      {/* Unboxed Points & Vault KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border-y border-[#1E2026] divide-y sm:divide-y-0 sm:divide-x divide-[#1E2026]">
        <div className="py-4 sm:px-5 first:sm:pl-1">
          <p className="text-xs text-[#9A9DA6]">Saldo attuale</p>
          <p className="font-display text-2xl font-bold text-[#FF6B2B] tabular-nums mt-1">
            {user.qntTokens.toLocaleString('it-IT')} $QNT
          </p>
        </div>
        <div className="py-4 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Crediti registrati</p>
          <p className="font-display text-2xl font-bold text-emerald-400 tabular-nums mt-1">
            +{totalEarned.toLocaleString('it-IT')} $QNT
          </p>
        </div>
        <div className="py-4 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Vault Appunti · Convertiti BES/DSA</p>
          <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
            {allVaultEntries.length}{' '}
            <span className="text-sm font-medium text-[#9A9DA6]">
              ({convertedCount} convertiti · {totalSpent.toLocaleString('it-IT')} $QNT)
            </span>
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E2026]">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar whitespace-nowrap">
          {[
            { id: 'catalog', label: `Catalogo (${items.length})` },
            { id: 'vault', label: `Vault Sbloccati (${allVaultEntries.length})` },
            { id: 'ledger', label: `Registro Punti (${transactions.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id as 'catalog' | 'vault' | 'ledger')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors tabular-nums flex-shrink-0 ${
                viewMode === tab.id
                  ? 'border-[#FF6B2B] text-white'
                  : 'border-transparent text-[#6B6E77] hover:text-[#CBD5E1]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {viewMode !== 'ledger' && (
          <div className="flex flex-wrap items-center gap-2 pb-2 sm:pb-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-[#6B6E77] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCatalogCount(18);
                }}
                placeholder="Cerca titolo o materia..."
                className="bg-[#0D0E10] border border-[#222429] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] w-full sm:w-52"
              />
            </div>
            <select
              aria-label="Filtra per materia"
              value={selectedSubject}
              onChange={(e) => {
                setSelectedSubject(e.target.value);
                setVisibleCatalogCount(18);
              }}
              className="bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
            >
              {dynamicSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {viewMode === 'catalog' && (
              <>
                <select
                  aria-label="Filtra per formato"
                  value={catalogTypeFilter}
                  onChange={(e) => {
                    setCatalogTypeFilter(e.target.value as 'all' | MarketplaceItemType);
                    setVisibleCatalogCount(18);
                  }}
                  className="bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="all">Tutti i formati</option>
                  <option value="notes">Appunti</option>
                  <option value="summary">Riassunti</option>
                  <option value="mindmap">Mappe</option>
                  <option value="cheat_sheet">Formulari</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogFreeOnly((v) => !v);
                    setVisibleCatalogCount(18);
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                    catalogFreeOnly
                      ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                      : 'bg-[#0D0E10] border-[#222429] text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  Solo gratis (0 $QNT)
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* VIEW 1: CATALOG */}
      {viewMode === 'catalog' &&
        (filteredCatalogItems.length === 0 ? (
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-10 text-center space-y-2">
            <p className="text-sm font-medium text-white">Nessuna risorsa trovata</p>
            <p className="text-xs text-[#9A9DA6]">
              Prova a cambiare filtro materia o pubblica un nuovo documento.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between text-xs text-[#9A9DA6] tabular-nums">
              <span>
                Mostrando {visibleCatalogItems.length} di {filteredCatalogItems.length} pacchetti
                pronti per le superiori (compatibili con Lettore BES/DSA e Flashcard AI)
              </span>
              {(selectedSubject !== 'Tutte' || catalogTypeFilter !== 'all' || catalogFreeOnly || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubject('Tutte');
                    setCatalogTypeFilter('all');
                    setCatalogFreeOnly(false);
                    setSearchQuery('');
                    setVisibleCatalogCount(18);
                  }}
                  className="text-[#FF6B2B] hover:underline font-medium"
                >
                  Ripristina filtri
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {visibleCatalogItems.map((item) => {
                const unlocked = isOwnedOrUnlocked(item);
                const isBuying = buyingId === item.id;
                const vaultRec = vaultRecords[item.id];
                const isFree = item.priceQnt === 0;
                const subjectAccent = getSubjectAccent(item.subject);
                const SubjectIcon = subjectAccent.Icon;

                return (
                  <article
                    key={item.id}
                    className={`relative overflow-hidden q-card-elevated rounded-2xl p-5 flex flex-col justify-between space-y-4 transition-colors ${subjectAccent.borderTintClass}`}
                  >
                    {/* Subtle subject ambient micro-glow in top-right corner */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-80"
                      style={{ backgroundImage: subjectAccent.glowGradient }}
                    />
                    <div className="relative z-10 space-y-3">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 ${subjectAccent.iconBgClass}`}
                          >
                            <SubjectIcon className="w-4 h-4" />
                          </span>
                          <span className="text-xs truncate">
                            <span className={`font-semibold ${subjectAccent.textClass}`}>
                              {item.subject}
                            </span>
                            <span className="text-[#6B6E77]">
                              {' '}
                              · {TYPE_LABELS[item.type] || 'Appunti'} · {item.author}
                            </span>
                          </span>
                        </div>
                        <span
                          className={`text-xs tabular-nums font-semibold shrink-0 ${
                            isFree ? 'text-emerald-400' : 'text-[#FF6B2B]'
                          }`}
                        >
                          {isFree ? 'Gratis' : `${item.priceQnt} $QNT`}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-bold text-[#F5F5F7] leading-snug">
                        {item.title}
                      </h3>

                      <p className="text-xs text-[#C7C7CC] leading-relaxed line-clamp-3">
                        {item.description}
                      </p>

                      <p className="text-[11px] text-[#787B85] tabular-nums pt-1">
                        {item.school}
                        {item.pdfFileName ? ` · PDF ${item.pdfFileSize || ''}` : ''}
                        {typeof item.salesCount === 'number' ? ` · ${item.salesCount} sblocchi` : ''}
                        {vaultRec?.convertedPdfDataUrl ? ' · Convertito BES/DSA' : ''}
                      </p>
                    </div>

                    <div className="relative z-10 pt-3 border-t border-[#1E2026] flex items-center justify-between gap-2">
                      {unlocked ? (
                        <>
                          <span className="text-xs font-medium text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {item.authorUid === user.uid ? 'Nel tuo Vault' : 'Sbloccato'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setViewingItem(item)}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#FF6B2B]" />
                              <span>Lettore BES/DSA</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadResource(item)}
                              className="min-h-[36px] min-w-[36px] rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#9A9DA6] hover:text-white flex items-center justify-center transition-colors"
                              title={
                                vaultRec?.convertedPdfDataUrl
                                  ? 'Scarica PDF BES/DSA riconvertito'
                                  : 'Scarica file'
                              }
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="text-xs text-[#6B6E77] flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" /> Vault BES/DSA + Flashcard
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleBuyClick(item)}
                            disabled={isBuying}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 tabular-nums whitespace-nowrap"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            <span>
                              {isBuying
                                ? 'Sblocco...'
                                : isFree
                                  ? 'Sblocca gratis'
                                  : `Sblocca ${item.priceQnt}`}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {visibleCatalogCount < filteredCatalogItems.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCatalogCount((c) => c + 18)}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-semibold text-white transition-colors tabular-nums"
                >
                  Mostra altri pacchetti ({filteredCatalogItems.length - visibleCatalogCount}{' '}
                  rimanenti)
                </button>
              </div>
            )}
          </div>
        ))}

      {/* VIEW 2: PERSONAL ACCESSIBLE VAULT (Organized by Materia, Data di scaricamento, Tipologia) */}
      {viewMode === 'vault' && (
        <div className="space-y-5">
          {/* Active BES/DSA Engine Sync Bar */}
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center text-[#FF6B2B] flex-shrink-0">
                <FolderArchive className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-white">
                  Vault Appunti Sbloccati · Motore di Riconversione Istantanea BES/DSA
                </p>
                <p className="text-xs text-[#9A9DA6]">
                  Profilo attivo per la conversione:{' '}
                  <span className="text-[#FF6B2B] font-medium">{activeNeuroSummary}</span>
                </p>
              </div>
            </div>

            {allVaultEntries.length > 0 && (
              <button
                type="button"
                onClick={() => void handleBatchConvertAll()}
                disabled={batchConverting || convertingId !== null}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {batchConverting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {batchConverting
                    ? 'Riconversione Vault in corso...'
                    : `Riconverti tutto il Vault (${allVaultEntries.length})`}
                </span>
              </button>
            )}
          </div>

          {/* 3-Axis Vault Organization Controls: Materia, Data, Tipologia, Stato */}
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#6B6E77] mr-1">Raggruppa:</span>
              {[
                { id: 'subject', label: 'Per Materia' },
                { id: 'date', label: 'Per Data' },
                { id: 'type', label: 'Per Tipologia' },
                { id: 'none', label: 'Lista unica' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVaultGroupBy(opt.id as VaultGroupBy)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    vaultGroupBy === opt.id
                      ? 'bg-white text-[#050506] font-semibold'
                      : 'bg-[#141518] text-[#9A9DA6] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtra tipologia"
                value={vaultTypeFilter}
                onChange={(e) => setVaultTypeFilter(e.target.value as 'all' | MarketplaceItemType)}
                className="min-h-[34px] bg-[#050506] border border-[#222429] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
              >
                <option value="all">Tipologia: Tutte</option>
                <option value="notes">Appunti</option>
                <option value="summary">Riassunto</option>
                <option value="mindmap">Mappa</option>
                <option value="cheat_sheet">Formulario</option>
                <option value="contrast_theme">Tema Contrasto</option>
                <option value="tutoring_slot">Tutoring</option>
              </select>

              <select
                aria-label="Ordina per data di scaricamento"
                value={vaultSortDate}
                onChange={(e) => setVaultSortDate(e.target.value as VaultSortDate)}
                className="min-h-[34px] bg-[#050506] border border-[#222429] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
              >
                <option value="newest">Data: Più recenti</option>
                <option value="oldest">Data: Meno recenti</option>
              </select>

              <select
                aria-label="Filtra stato conversione"
                value={vaultConversionFilter}
                onChange={(e) => setVaultConversionFilter(e.target.value as VaultConversionFilter)}
                className="min-h-[34px] bg-[#050506] border border-[#222429] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
              >
                <option value="all">Stato: Tutti</option>
                <option value="converted">Solo Convertiti BES/DSA</option>
                <option value="pending">Da convertire</option>
              </select>
            </div>
          </div>

          {/* Vault Content Groups */}
          {filteredVaultEntries.length === 0 ? (
            <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-medium text-white">Il tuo Vault è vuoto per questi filtri</p>
              <p className="text-xs text-[#9A9DA6]">
                Sblocca un documento dal Catalogo o pubblica i tuoi appunti per vederli organizzati
                qui e riconvertirli con le tue preferenze BES/DSA.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedVaultSections.map((section) => (
                <section key={section.groupTitle} className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1E2026]">
                    <h3 className="font-display text-sm font-bold text-white">
                      {section.groupTitle}
                    </h3>
                    <span className="text-xs text-[#6B6E77] tabular-nums">
                      {section.entries.length}{' '}
                      {section.entries.length === 1 ? 'documento' : 'documenti'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {section.entries.map(({ item, record, unlockedDate, isConverted }) => {
                      const isConvertingThis = convertingId === item.id;
                      const subjectAccent = getSubjectAccent(item.subject);
                      const SubjectIcon = subjectAccent.Icon;
                      return (
                        <article
                          key={item.id}
                          className={`relative overflow-hidden q-card-elevated rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${subjectAccent.borderTintClass}`}
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 opacity-75"
                            style={{ backgroundImage: subjectAccent.glowGradient }}
                          />
                          <div className="relative z-10 space-y-2.5">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center flex-shrink-0 ${subjectAccent.iconBgClass}`}
                              >
                                <SubjectIcon className="w-3.5 h-3.5" />
                              </span>
                              <p className="text-xs text-[#9A9DA6] tabular-nums truncate">
                                <span className={`font-semibold ${subjectAccent.textClass}`}>
                                  {item.subject}
                                </span>
                                <span aria-hidden="true"> · </span>
                                <span>{TYPE_LABELS[item.type] || 'Appunti'}</span>
                                <span aria-hidden="true"> · </span>
                                <span>{formatShortItalianDate(unlockedDate)}</span>
                              </p>
                            </div>

                            <h4 className="font-display text-base font-bold text-[#F5F5F7] leading-snug">
                              {item.title}
                            </h4>

                            <p className="text-xs text-[#C7C7CC] leading-relaxed line-clamp-2">
                              {item.description}
                            </p>

                            <div className="pt-2 border-t border-[#1E2026] text-xs">
                              {isConverted && record ? (
                                <div className="space-y-0.5">
                                  <p className="text-emerald-400 font-medium flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                                    <span>
                                      Convertito definitivamente ({record.convertedPageCount || 1}{' '}
                                      pag.)
                                    </span>
                                  </p>
                                  <p className="text-[11px] text-[#6B6E77] truncate">
                                    {record.convertedProfileSummary}
                                  </p>
                                </div>
                              ) : (
                                <p className="text-[#9A9DA6] flex items-center gap-1.5">
                                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B2B] flex-shrink-0" />
                                  <span>PDF standard · Pronto per conversione BES/DSA</span>
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1E2026]">
                            <button
                              type="button"
                              onClick={() => setViewingItem(item)}
                              className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lettore BES/DSA</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleInstantConvertItem(item)}
                              disabled={isConvertingThis || batchConverting}
                              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#1A120E] hover:bg-[#241812] border border-[#FF6B2B]/45 text-[#FF6B2B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
                              title="Riconverti definitivamente con le tue impostazioni BES/DSA attive"
                            >
                              {isConvertingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isConverted ? (
                                <RefreshCw className="w-3.5 h-3.5" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5" />
                              )}
                              <span>{isConverted ? 'Riconverti' : 'Converti ora'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDownloadResource(item)}
                              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors"
                              title={
                                isConverted
                                  ? 'Scarica PDF BES/DSA riconvertito'
                                  : 'Scarica file originale'
                              }
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: LEDGER */}
      {viewMode === 'ledger' && (
        <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white">
              Movimenti & Transazioni $QNT
            </h3>
            <span className="text-xs text-[#6B6E77] tabular-nums">
              {transactions.length} operazioni registrate
            </span>
          </div>

          {transactions.length === 0 ? (
            <p className="p-8 text-sm text-[#9A9DA6] text-center">
              Nessuna transazione registrata ancora. Acquista appunti, pubblica risorse o gioca ai
              Quantaly Awards per vedere lo storico movimenti.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E2026] text-[#6B6E77]">
                    <th className="py-3 px-5 font-medium">Tipo</th>
                    <th className="py-3 px-4 font-medium">Descrizione</th>
                    <th className="py-3 px-4 font-medium">Data</th>
                    <th className="py-3 px-4 font-medium text-right">Importo</th>
                    <th className="py-3 px-5 font-medium text-right">Saldo dopo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2026]">
                  {transactions.map((tx) => {
                    const isCredit = tx.type === 'credit';
                    return (
                      <tr key={tx.id} className="hover:bg-[#141518]/60 transition-colors">
                        <td className="py-3 px-5">
                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              isCredit ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {isCredit ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            )}
                            {isCredit ? 'Accredito' : 'Acquisto'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-white font-medium">
                          {tx.reason}
                          {tx.counterparty && (
                            <span className="text-[#6B6E77] font-normal"> · {tx.counterparty}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#9A9DA6] tabular-nums">
                          {new Date(tx.timestamp).toLocaleString('it-IT', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Europe/Rome',
                          })}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold tabular-nums ${
                            isCredit ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {tx.amount.toLocaleString('it-IT')} $QNT
                        </td>
                        <td className="py-3 px-5 text-right text-[#FF6B2B] font-semibold tabular-nums">
                          {tx.balanceAfter.toLocaleString('it-IT')} $QNT
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Publish Resource Modal */}
      {showPublishModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePublishSubmit}
            className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1E2026]">
              <h3 className="font-display text-base font-bold text-white">
                Pubblica nuovi appunti (+50 $QNT)
              </h3>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="p-1 text-[#9A9DA6] hover:text-white"
                aria-label="Chiudi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Titolo risorsa</label>
              <input
                type="text"
                required
                placeholder="Es. Formulario Completo Elettromagnetismo"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#CBD5E1]">Materia</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-[#050506] border border-[#222429] rounded-xl px-2.5 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  {SUBJECTS.filter((s) => s !== 'Tutte').map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#CBD5E1]">Tipologia</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as MarketplaceItemType)}
                  className="w-full bg-[#050506] border border-[#222429] rounded-xl px-2.5 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="notes">Appunti</option>
                  <option value="summary">Riassunto</option>
                  <option value="mindmap">Mappa</option>
                  <option value="cheat_sheet">Formulario</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#CBD5E1]">Prezzo ($QNT)</label>
                <input
                  type="number"
                  min={10}
                  max={2000}
                  required
                  value={priceQnt}
                  onChange={(e) => setPriceQnt(Number(e.target.value))}
                  className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Descrizione</label>
              <textarea
                rows={2}
                required
                placeholder="Argomenti trattati, livello scolastico, punti chiave..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">
                Contenuto testuale o estratto
              </label>
              <textarea
                rows={3}
                placeholder="Inserisci il testo completo degli appunti o carica un PDF qui sotto per estrarlo automaticamente..."
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">
                Allega PDF (opzionale, max 5 MB · estrazione automatica BES/DSA)
              </label>
              <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#050506] border border-dashed border-[#222429] hover:border-[#FF6B2B] cursor-pointer text-xs text-[#9A9DA6] transition-colors">
                <span className="flex items-center gap-2 truncate">
                  {extractingUpload ? (
                    <Loader2 className="w-4 h-4 text-[#FF6B2B] animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4 text-[#FF6B2B]" />
                  )}
                  {extractingUpload
                    ? 'Estrazione testo dal PDF per BES/DSA...'
                    : pdfFileName
                      ? `${pdfFileName} (${pdfFileSize})${extractedUploadText ? ' · Testo estratto' : ''}`
                      : 'Seleziona un file PDF...'}
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handlePdfUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#141518] border border-[#262930] text-xs font-medium text-[#CBD5E1]"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={publishing || extractingUpload}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {publishing ? 'Pubblicazione...' : 'Pubblica sul Marketplace'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Integrated Real-Time BES/DSA PDF Reader & Permanent Re-Converter Modal */}
      {viewingItem && (
        <BesPdfReaderModal
          user={user}
          item={viewingItem}
          vaultRecord={vaultRecords[viewingItem.id]}
          onSaveVaultRecord={onSaveVaultRecord}
          onClose={() => setViewingItem(null)}
        />
      )}
    </div>
  );
}
