'use client';

import React, { useState } from 'react';
import { FileQuestion, ExternalLink, CheckCircle2, Plus } from 'lucide-react';
import { formsService } from '@/lib/workspaceService';
import { useToast } from '@/context/ToastContext';
import WorkspaceConnectBanner from '@/components/ui/WorkspaceConnectBanner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

interface FormsViewProps {
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean>;
}

interface CreatedFormRecord {
  formId: string;
  title: string;
  responderUri?: string;
  createdAt: string;
}

export default function FormsView({
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
}: FormsViewProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [createdForms, setCreatedForms] = useState<CreatedFormRecord[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const requestCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setConfirmOpen(true);
  };

  const handleConfirmCreate = async () => {
    setCreating(true);
    try {
      const cleanTitle = title.trim();
      const res = await formsService.createForm(cleanTitle);
      const record: CreatedFormRecord = {
        formId: res.formId,
        title: cleanTitle,
        responderUri: res.responderUri || `https://docs.google.com/forms/d/${res.formId}/edit`,
        createdAt: new Date().toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setCreatedForms((prev) => [record, ...prev]);
      setTitle('');
      toast({
        title: 'Modulo creato su Google Forms',
        description: `"${cleanTitle}" è stato generato nel tuo Google Drive.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore creazione Google Form.';
      toast({ title: 'Errore Google Moduli', description: msg, variant: 'error' });
    } finally {
      setCreating(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#1E2026]">
        <h2 className="font-display text-2xl font-bold text-white">Google Moduli & Verifiche</h2>
        <p className="text-sm text-[#9A9DA6] mt-1">
          Crea questionari e verifiche reali sul tuo account Google Workspace pronti per essere
          condivisi con gli studenti.
        </p>
      </div>

      <WorkspaceConnectBanner
        connected={workspaceConnected}
        connecting={isConnectingWorkspace}
        onConnect={onConnectWorkspace}
        contextLabel="la creazione di moduli su Google Forms"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={requestCreate}
          className="lg:col-span-5 bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-[#1E2026]">
            <Plus className="w-4 h-4 text-[#FF6B2B]" />
            <h3 className="font-display text-base font-bold text-white">
              Nuova verifica Google Forms
            </h3>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Titolo del modulo</label>
            <input
              type="text"
              required
              disabled={!workspaceConnected}
              placeholder="Es. Verifica di Fisica - Elettromagnetismo"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={!workspaceConnected || !title.trim()}
            className="w-full py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors disabled:opacity-50"
          >
            Crea su Google Moduli
          </button>
        </form>

        <section className="lg:col-span-7 bg-[#0D0E10] border border-[#222429] rounded-2xl">
          <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileQuestion className="w-4 h-4 text-[#FF6B2B]" />
              <h3 className="font-display text-base font-bold text-white">
                Moduli creati in questa sessione
              </h3>
            </div>
            <span className="text-xs text-[#6B6E77] tabular-nums">{createdForms.length} moduli</span>
          </div>

          <div className="divide-y divide-[#1E2026]">
            {createdForms.length === 0 ? (
              <p className="p-6 text-sm text-[#9A9DA6]">
                Nessun modulo creato in questa sessione. Compila il titolo a sinistra per generarne
                uno reale su Google Forms.
              </p>
            ) : (
              createdForms.map((form) => (
                <div
                  key={form.formId}
                  className="p-4 sm:px-5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span className="truncate">{form.title}</span>
                    </p>
                    <p className="text-xs text-[#6B6E77] tabular-nums mt-0.5">
                      ID {form.formId} · Creato alle {form.createdAt}
                    </p>
                  </div>

                  <a
                    href={`https://docs.google.com/forms/d/${form.formId}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors flex-shrink-0"
                  >
                    <span>Apri editor</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#FF6B2B]" />
                  </a>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Creare un nuovo Google Form?"
        description={`Verrà creato il modulo "${title.trim()}" direttamente nel tuo Google Drive.`}
        confirmLabel="Crea modulo"
        loading={creating}
        onConfirm={handleConfirmCreate}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
