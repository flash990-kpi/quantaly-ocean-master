'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  FolderOpen,
  RefreshCw,
  Volume2,
  Square,
  Save,
  Eye,
  ExternalLink,
  BookOpenCheck,
  Camera,
  Layers,
} from 'lucide-react';
import { driveService, docsService } from '@/lib/workspaceService';
import { useToast } from '@/context/ToastContext';
import WorkspaceConnectBanner from '@/components/ui/WorkspaceConnectBanner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import VisionSocraticPanel from '@/components/features/workspace/VisionSocraticPanel';
import FlashcardStudioPanel from '@/components/features/workspace/FlashcardStudioPanel';
import type { UserProfile, WorkspaceDriveFile } from '@/types';

interface WorkspaceViewProps {
  user: UserProfile;
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean>;
}

type StudioTabId = 'drive' | 'vision' | 'flashcards';

const DEFAULT_STUDY_TEXT =
  'Incolla qui i tuoi appunti oppure seleziona un documento da Google Drive a sinistra. Puoi attivare la lettura vocale calibrata, la modalità Bionic Reading, l’evidenziazione delle lettere speculari (b, d, p, q) per supporto BES/DSA e salvare il testo direttamente come nuovo Google Doc nel tuo Drive.';

export default function WorkspaceView({
  user,
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
}: WorkspaceViewProps) {
  const { toast } = useToast();
  const [studioTab, setStudioTab] = useState<StudioTabId>('drive');
  const [flashcardHandoff, setFlashcardHandoff] = useState<{
    title: string;
    subject: string;
    text: string;
  }>({ title: '', subject: 'Generale', text: '' });

  const [driveFiles, setDriveFiles] = useState<WorkspaceDriveFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  const [docTitle, setDocTitle] = useState('Appunti di Studio');
  const [docContent, setDocContent] = useState(DEFAULT_STUDY_TEXT);
  const [isEditing, setIsEditing] = useState(false);
  const [highlightSpecular, setHighlightSpecular] = useState(
    Boolean(user.neuroSettings?.letterInversionHighlight)
  );
  const [bionicReading, setBionicReading] = useState(
    Boolean(user.neuroSettings?.bionicReading)
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);

  const handleHandoffToFlashcards = (title: string, subject: string, text: string) => {
    setFlashcardHandoff({ title, subject, text });
    setStudioTab('flashcards');
  };

  const fetchDriveFiles = useCallback(async () => {
    if (!workspaceConnected) {
      setDriveFiles([]);
      return;
    }
    setLoadingDrive(true);
    try {
      const res = await driveService.listFiles();
      setDriveFiles(res.files ?? []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore caricamento file Google Drive.';
      toast({ title: 'Errore Google Drive', description: msg, variant: 'error' });
    } finally {
      setLoadingDrive(false);
    }
  }, [workspaceConnected, toast]);

  useEffect(() => {
    void fetchDriveFiles();
  }, [fetchDriveFiles]);

  const handleOpenDriveDoc = async (file: WorkspaceDriveFile) => {
    setDocTitle(file.name);
    if (file.mimeType !== 'application/vnd.google-apps.document') {
      toast({
        title: 'File non testuale',
        description: 'Apri questo file direttamente su Google Drive con il link esterno.',
        variant: 'info',
      });
      return;
    }

    setLoadingDocId(file.id);
    try {
      const docData = await docsService.getDocument(file.id);
      const extracted = (docData.body?.content ?? [])
        .map((block) =>
          (block.paragraph?.elements ?? [])
            .map((el) => el.textRun?.content ?? '')
            .join('')
        )
        .join('')
        .trim();

      setDocContent(extracted || 'Documento vuoto.');
      setIsEditing(false);
      toast({
        title: 'Documento caricato',
        description: `"${file.name}" importato da Google Docs.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Impossibile leggere il documento.';
      toast({ title: 'Errore Google Docs', description: msg, variant: 'error' });
    } finally {
      setLoadingDocId(null);
    }
  };

  const handleConfirmSaveToDocs = async () => {
    setSavingDoc(true);
    try {
      const created = await docsService.createDocument(
        docTitle.trim() || 'Appunti Quantaly',
        docContent
      );
      toast({
        title: 'Salvato su Google Docs',
        description: `Creato il documento "${created.title}" nel tuo Google Drive.`,
        variant: 'success',
      });
      await fetchDriveFiles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore salvataggio su Google Docs.';
      toast({ title: 'Salvataggio fallito', description: msg, variant: 'error' });
    } finally {
      setSavingDoc(false);
      setConfirmSaveOpen(false);
    }
  };

  const toggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(docContent);
    utterance.lang = 'it-IT';
    utterance.rate = user.neuroSettings?.ttsRate ?? 0.95;
    utterance.pitch = user.neuroSettings?.ttsPitch ?? 1.0;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const renderAccessibleText = (text: string) => {
    if (bionicReading) {
      return (
        <div className="whitespace-pre-wrap leading-relaxed text-[#E5E7EB]">
          {text.split(/(\s+)/).map((token, idx) => {
            if (!token.trim()) return <React.Fragment key={idx}>{token}</React.Fragment>;
            const splitPoint = Math.max(1, Math.ceil(token.length * 0.45));
            return (
              <React.Fragment key={idx}>
                <strong className="font-bold text-white">{token.slice(0, splitPoint)}</strong>
                <span className="text-[#CBD5E1]">{token.slice(splitPoint)}</span>
              </React.Fragment>
            );
          })}
        </div>
      );
    }

    if (!highlightSpecular) {
      return <div className="whitespace-pre-wrap leading-relaxed text-[#E5E7EB]">{text}</div>;
    }
    const colorMap: Record<string, string> = {
      b: 'text-[#38BDF8] font-bold',
      d: 'text-[#FF6B2B] font-bold',
      p: 'text-emerald-400 font-bold',
      q: 'text-rose-400 font-bold',
    };
    return (
      <div className="whitespace-pre-wrap leading-relaxed text-[#E5E7EB]">
        {text.split('').map((ch, i) => {
          const cls = colorMap[ch.toLowerCase()];
          return cls ? (
            <span key={i} className={cls}>
              {ch}
            </span>
          ) : (
            <React.Fragment key={i}>{ch}</React.Fragment>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 pb-5 border-b border-[#1E2026]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Hub Studio, Vision AI & Flashcard
            </h2>
            <p className="text-sm text-[#9A9DA6] mt-1">
              Leggi documenti Google Drive in modalità BES/DSA, fotografa un esercizio per il Tutor
              Socratico o genera mazzi Flashcard con Spaced Repetition SM-2.
            </p>
          </div>

          {studioTab === 'drive' && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleHandoffToFlashcards(docTitle, 'Generale', docContent)}
                className="px-3.5 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Crea Flashcard AI</span>
              </button>

              <button
                type="button"
                onClick={() => setBionicReading((v) => !v)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  bionicReading
                    ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                    : 'bg-[#0D0E10] border-[#222429] text-[#CBD5E1] hover:bg-[#141518]'
                }`}
              >
                <BookOpenCheck className="w-3.5 h-3.5" />
                <span>Bionic Reading</span>
              </button>

              <button
                type="button"
                onClick={() => setHighlightSpecular((v) => !v)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  highlightSpecular
                    ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                    : 'bg-[#0D0E10] border-[#222429] text-[#CBD5E1] hover:bg-[#141518]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Evidenzia b/d/p/q</span>
              </button>

              <button
                type="button"
                onClick={toggleSpeech}
                className={`px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  isSpeaking
                    ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                    : 'bg-[#0D0E10] border-[#222429] text-[#CBD5E1] hover:bg-[#141518]'
                }`}
              >
                {isSpeaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isSpeaking ? 'Ferma audio' : 'Ascolta'}</span>
              </button>

              {workspaceConnected && (
                <button
                  type="button"
                  onClick={() => setConfirmSaveOpen(true)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salva su Google Docs</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3-Tab Studio Mode Switcher */}
        <div
          role="tablist"
          aria-label="Strumenti Hub Studio"
          className="inline-flex items-center gap-1 p-1 bg-[#0D0E10] border border-[#222429] rounded-xl overflow-x-auto no-scrollbar self-start max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'drive'}
            onClick={() => setStudioTab('drive')}
            className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
              studioTab === 'drive'
                ? 'bg-white text-[#050506]'
                : 'text-[#9A9DA6] hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Lettore & Google Drive BES/DSA</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'vision'}
            onClick={() => setStudioTab('vision')}
            className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
              studioTab === 'vision'
                ? 'bg-white text-[#050506]'
                : 'text-[#9A9DA6] hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Foto → Tutor Socratico AI</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'flashcards'}
            onClick={() => setStudioTab('flashcards')}
            className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
              studioTab === 'flashcards'
                ? 'bg-white text-[#050506]'
                : 'text-[#9A9DA6] hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>PDF / Testo → Flashcard AI</span>
          </button>
        </div>
      </div>

      {studioTab === 'vision' && (
        <VisionSocraticPanel
          user={user}
          onCreateFlashcardsFromExercise={handleHandoffToFlashcards}
        />
      )}

      {studioTab === 'flashcards' && (
        <FlashcardStudioPanel
          user={user}
          initialTitle={flashcardHandoff.title}
          initialSubject={flashcardHandoff.subject}
          initialSourceText={flashcardHandoff.text}
        />
      )}

      {studioTab === 'drive' && (
        <>
          <WorkspaceConnectBanner
            connected={workspaceConnected}
            connecting={isConnectingWorkspace}
            onConnect={onConnectWorkspace}
            contextLabel="i tuoi documenti di Google Drive e Google Docs"
          />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Google Drive Browser */}
        <aside className="lg:col-span-4 bg-[#0D0E10] border border-[#222429] rounded-2xl">
          <div className="px-4 py-3.5 border-b border-[#1E2026] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#FF6B2B]" />
              <h3 className="font-display text-sm font-bold text-white">Google Drive</h3>
            </div>
            {workspaceConnected && (
              <button
                type="button"
                onClick={() => void fetchDriveFiles()}
                disabled={loadingDrive}
                className="p-1.5 rounded-md text-[#9A9DA6] hover:text-white transition-colors"
                aria-label="Aggiorna file Drive"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          <div className="divide-y divide-[#1E2026] max-h-[540px] overflow-y-auto">
            {loadingDrive ? (
              <p className="p-4 text-xs text-[#9A9DA6]">Caricamento file da Drive...</p>
            ) : !workspaceConnected ? (
              <p className="p-4 text-xs text-[#9A9DA6]">
                Connetti Google Workspace per sfogliare i tuoi documenti Drive.
              </p>
            ) : driveFiles.length === 0 ? (
              <p className="p-4 text-xs text-[#9A9DA6]">Nessun documento trovato su Google Drive.</p>
            ) : (
              driveFiles.map((file) => (
                <div
                  key={file.id}
                  className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#141518] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void handleOpenDriveDoc(file)}
                    disabled={loadingDocId === file.id}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                  >
                    <FileText className="w-4 h-4 text-[#FF6B2B] flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{file.name}</p>
                      <p className="text-[11px] text-[#6B6E77] truncate">
                        {file.mimeType.includes('document')
                          ? 'Google Docs'
                          : file.mimeType.includes('pdf')
                            ? 'PDF'
                            : 'File Drive'}
                      </p>
                    </div>
                  </button>
                  {file.webViewLink && (
                    <a
                      href={file.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 text-[#6B6E77] hover:text-[#FF6B2B] transition-colors flex-shrink-0"
                      title="Apri su Drive"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Right: Adaptive Reader & Editor */}
        <section className="lg:col-span-8 bg-[#0D0E10] border border-[#222429] rounded-2xl flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#1E2026] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="bg-transparent font-display text-base font-bold text-white focus:outline-none border-b border-transparent focus:border-[#FF6B2B] pb-0.5 flex-1 min-w-0"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  !isEditing
                    ? 'bg-[#141518] text-white border border-[#262930]'
                    : 'text-[#9A9DA6] hover:text-white'
                }`}
              >
                Lettura BES/DSA
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  isEditing
                    ? 'bg-[#141518] text-white border border-[#262930]'
                    : 'text-[#9A9DA6] hover:text-white'
                }`}
              >
                Modifica testo
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6 min-h-[420px]">
            {isEditing ? (
              <textarea
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                rows={16}
                className="w-full h-full min-h-[380px] bg-[#050506] border border-[#222429] rounded-xl p-4 text-sm text-white leading-relaxed focus:outline-none focus:border-[#FF6B2B] resize-y"
              />
            ) : (
              <div
                style={{
                  letterSpacing: `${user.neuroSettings?.letterSpacing ?? 0.02}em`,
                  wordSpacing: `${user.neuroSettings?.wordSpacing ?? 0}em`,
                  lineHeight: user.neuroSettings?.lineHeight ?? 1.7,
                }}
                className="text-base max-w-[68ch]"
              >
                {renderAccessibleText(docContent)}
              </div>
            )}
          </div>
        </section>
      </div>
        </>
      )}

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Salvare documento su Google Docs?"
        description={`Verrà creato un nuovo documento Google Docs intitolato "${
          docTitle.trim() || 'Appunti Quantaly'
        }" con il contenuto attuale nel tuo Drive.`}
        confirmLabel="Crea su Google Docs"
        loading={savingDoc}
        onConfirm={handleConfirmSaveToDocs}
        onCancel={() => setConfirmSaveOpen(false)}
      />
    </div>
  );
}
