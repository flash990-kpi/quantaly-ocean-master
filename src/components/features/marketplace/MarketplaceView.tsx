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
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import type {
  MarketplaceItem,
  MarketplaceItemType,
  NewMarketplaceItemInput,
  TokenTransaction,
  UserProfile,
} from '@/types';

interface MarketplaceViewProps {
  user: UserProfile;
  items: MarketplaceItem[];
  purchasedIds: string[];
  transactions: TokenTransaction[];
  onBuy: (item: MarketplaceItem) => Promise<boolean>;
  onPublish: (item: NewMarketplaceItemInput) => Promise<boolean>;
}

const SUBJECTS = ['Tutte', 'Fisica', 'Matematica', 'Informatica', 'Storia', 'Chimica', 'Letteratura'];

export default function MarketplaceView({
  user,
  items,
  purchasedIds,
  transactions,
  onBuy,
  onPublish,
}: MarketplaceViewProps) {
  const { toast } = useToast();
  const [viewMode, setViewMode] = useState<'catalog' | 'library' | 'ledger'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('Tutte');
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<MarketplaceItem | null>(null);

  // Publish modal state
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Fisica');
  const [type, setType] = useState<MarketplaceItemType>('notes');
  const [priceQnt, setPriceQnt] = useState(120);
  const [description, setDescription] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [pdfDataUrl, setPdfDataUrl] = useState<string | undefined>(undefined);
  const [pdfFileName, setPdfFileName] = useState<string | undefined>(undefined);
  const [pdfFileSize, setPdfFileSize] = useState<string | undefined>(undefined);

  const unlockedSet = useMemo(() => new Set(purchasedIds), [purchasedIds]);

  const isOwnedOrUnlocked = (item: MarketplaceItem) =>
    item.authorUid === user.uid || unlockedSet.has(item.id);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const ownedOrUnlocked = item.authorUid === user.uid || unlockedSet.has(item.id);
      if (viewMode === 'library' && !ownedOrUnlocked) return false;
      if (selectedSubject !== 'Tutte' && item.subject !== selectedSubject) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, viewMode, selectedSubject, searchQuery, unlockedSet, user.uid]);

  const totalEarned = useMemo(
    () => transactions.filter((t) => t.type === 'credit').reduce((sum, t) => sum + t.amount, 0),
    [transactions]
  );

  const totalSpent = useMemo(
    () => transactions.filter((t) => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0),
    [transactions]
  );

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
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPdfDataUrl(reader.result);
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
          `Sintesi completa di ${subject} verificata da ${user.displayName}.`,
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
        setShowPublishModal(false);
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleDownloadResource = (item: MarketplaceItem) => {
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
      <div className="relative overflow-hidden bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <AuroraBackdrop variant="header" />
        <div className="relative z-10 min-w-0">
          <h2 className="font-display text-2xl font-bold text-white">
            Marketplace & Economia $QNT
          </h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            Scambia appunti scolastici verificati con transazioni atomiche e consulta il registro
            completo dei tuoi punti $QNT.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPublishModal(true)}
          className="relative z-10 min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors self-start md:self-auto"
        >
          <Upload className="w-4 h-4" />
          <span>Pubblica appunti (+50 $QNT)</span>
        </button>
      </div>

      {/* Points Ledger KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-4">
          <p className="text-xs text-[#9A9DA6]">Saldo attuale</p>
          <p className="font-display text-2xl font-bold text-[#FF6B2B] tabular-nums mt-1">
            {user.qntTokens.toLocaleString('it-IT')} $QNT
          </p>
        </div>
        <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-4">
          <p className="text-xs text-[#9A9DA6]">Crediti registrati</p>
          <p className="font-display text-2xl font-bold text-emerald-400 tabular-nums mt-1">
            +{totalEarned.toLocaleString('it-IT')} $QNT
          </p>
        </div>
        <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-4">
          <p className="text-xs text-[#9A9DA6]">Risorse sbloccate · Spesi</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
            {purchasedIds.length}{' '}
            <span className="text-sm font-medium text-[#9A9DA6]">
              ({totalSpent.toLocaleString('it-IT')} $QNT)
            </span>
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E2026]">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar whitespace-nowrap">
          {[
            { id: 'catalog', label: `Catalogo (${items.length})` },
            { id: 'library', label: `Sbloccati (${purchasedIds.length})` },
            { id: 'ledger', label: `Registro Punti (${transactions.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id as 'catalog' | 'library' | 'ledger')}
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
          <div className="flex items-center gap-2 pb-2 sm:pb-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-[#6B6E77] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca titolo o materia..."
                className="bg-[#0D0E10] border border-[#222429] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] w-full sm:w-52"
              />
            </div>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* View 1 & 2: Catalog / Unlocked Library */}
      {viewMode !== 'ledger' ? (
        filteredItems.length === 0 ? (
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-10 text-center space-y-2">
            <p className="text-sm font-medium text-white">Nessuna risorsa trovata</p>
            <p className="text-xs text-[#9A9DA6]">
              {viewMode === 'library'
                ? 'Non hai ancora sbloccato risorse. Esplora il catalogo o pubblica i tuoi appunti.'
                : 'Prova a cambiare filtro materia o pubblica un nuovo documento.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredItems.map((item) => {
              const unlocked = isOwnedOrUnlocked(item);
              const isBuying = buyingId === item.id;

              return (
                <article
                  key={item.id}
                  className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#6B6E77]">
                      <span>
                        {item.subject} · {item.author}
                      </span>
                      <span className="tabular-nums font-semibold text-[#FF6B2B]">
                        {item.priceQnt} $QNT
                      </span>
                    </div>

                    <h3 className="font-display text-base font-bold text-white leading-snug">
                      {item.title}
                    </h3>

                    <p className="text-xs text-[#9A9DA6] leading-relaxed line-clamp-3">
                      {item.description}
                    </p>

                    <p className="text-[11px] text-[#6B6E77] tabular-nums pt-1">
                      {item.school}
                      {item.pdfFileName ? ` · PDF ${item.pdfFileSize || ''}` : ''}
                      {typeof item.salesCount === 'number' ? ` · ${item.salesCount} vendite` : ''}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#1E2026] flex items-center justify-between gap-2">
                    {unlocked ? (
                      <>
                        <span className="text-xs font-medium text-emerald-400 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {item.authorUid === user.uid ? 'Tuo contenuto' : 'Sbloccato'}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingItem(item)}
                            className="px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#FF6B2B]" /> Apri
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadResource(item)}
                            className="p-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#9A9DA6] hover:text-white transition-colors"
                            title="Scarica file"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="text-xs text-[#6B6E77] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" /> Anteprima bloccata
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleBuyClick(item)}
                          disabled={isBuying}
                          className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 tabular-nums"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>{isBuying ? 'Acquisto...' : `Sblocca ${item.priceQnt}`}</span>
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* View 3: Complete Points & Transactions Ledger */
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
                <label className="text-xs font-medium text-[#CBD5E1]">Formato</label>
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
                placeholder="Inserisci il testo completo degli appunti o le note di studio..."
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">
                Allega PDF (opzionale, max 5 MB)
              </label>
              <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#050506] border border-dashed border-[#222429] hover:border-[#FF6B2B] cursor-pointer text-xs text-[#9A9DA6] transition-colors">
                <span className="flex items-center gap-2 truncate">
                  <FileText className="w-4 h-4 text-[#FF6B2B]" />
                  {pdfFileName ? `${pdfFileName} (${pdfFileSize})` : 'Seleziona un file PDF...'}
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
                className="px-4 py-2 rounded-xl bg-[#141518] border border-[#262930] text-xs font-medium text-[#CBD5E1]"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={publishing}
                className="px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {publishing ? 'Pubblicazione...' : 'Pubblica sul Marketplace'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unlocked Resource Reader Modal */}
      {viewingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-white truncate">
                  {viewingItem.title}
                </h3>
                <p className="text-xs text-[#9A9DA6]">
                  {viewingItem.subject} · {viewingItem.author} · {viewingItem.school}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadResource(viewingItem)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Scarica
                </button>
                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
                  className="p-1.5 text-[#9A9DA6] hover:text-white"
                  aria-label="Chiudi lettore"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {viewingItem.pdfDataUrl ? (
                <iframe
                  title={viewingItem.title}
                  src={viewingItem.pdfDataUrl}
                  className="w-full h-[520px] rounded-xl border border-[#222429] bg-[#050506]"
                />
              ) : (
                <div className="space-y-3 text-sm text-[#E5E7EB] leading-relaxed whitespace-pre-wrap">
                  <p className="text-[#9A9DA6]">{viewingItem.description}</p>
                  <div className="pt-3 border-t border-[#1E2026]">{viewingItem.previewText}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
