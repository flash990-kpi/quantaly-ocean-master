'use client';

import React, { useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ShieldCheck,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Layers,
  Calculator,
  HelpCircle,
} from 'lucide-react';
import { getFirebaseAuthHeaders } from '@/lib/firebase';
import { useToast } from '@/context/ToastContext';
import PlusUpgradeSheet from '@/components/features/plus/PlusUpgradeSheet';
import {
  FREE_TUTOR_DAILY_LIMIT,
  getTutorDailyUsage,
  incrementTutorDailyUsage,
} from '@/config/plans';
import type { UserProfile } from '@/types';

interface VisionSocraticPanelProps {
  user: UserProfile;
  onCreateFlashcardsFromExercise: (title: string, subject: string, text: string) => void;
}

interface VisionResponseData {
  transcribedProblem: string;
  subject: string;
  socraticSteps: string[];
  guidingQuestion: string;
  keyConcepts: string[];
  verifiedMath: {
    expression: string;
    formattedResult: string;
    verifiedBy: string;
  } | null;
  source: string;
  aiGenerated: boolean;
  aiNotice: string;
  aiCompliance?: {
    exifStrippedClientSide?: boolean;
    piiRedacted?: boolean;
    zeroImagePersistence?: boolean;
    mathVerified?: boolean;
  };
}

const VISION_SUBJECTS = [
  'Matematica',
  'Fisica',
  'Chimica',
  'Informatica',
  'Storia',
  'Inglese',
  'Letteratura',
  'Generale',
];

/**
 * Strips all EXIF/GPS/camera metadata client-side by re-encoding the image through
 * an HTML5 <canvas> before any network transmission (Art. 5(1)(c) & Art. 25 GDPR).
 */
async function stripExifAndResizeImage(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  approxKb: number;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossibile leggere il file immagine selezionato.'));
      el.src = objectUrl;
    });

    const maxSide = 1400;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contesto grafico del browser non disponibile.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const approxKb = Math.round((dataUrl.length * 3) / 4 / 1024);
    return { dataUrl, width: targetW, height: targetH, approxKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function VisionSocraticPanel({
  user,
  onCreateFlashcardsFromExercise,
}: VisionSocraticPanelProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [subject, setSubject] = useState('Matematica');
  const [exerciseText, setExerciseText] = useState('');
  const [studentAttempt, setStudentAttempt] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{ name: string; width: number; height: number; kb: number } | null>(
    null
  );
  const [strippingExif, setStrippingExif] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showVerifiedMathResult, setShowVerifiedMathResult] = useState(false);
  const [result, setResult] = useState<VisionResponseData | null>(null);
  const [tutorUsageCount, setTutorUsageCount] = useState(0);
  const [showPlusSheet, setShowPlusSheet] = useState(false);

  React.useEffect(() => {
    setTutorUsageCount(getTutorDailyUsage(user.uid));
  }, [user.uid]);

  const handleSelectImage = async (file: File | undefined) => {
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: 'Formato non supportato',
        description: 'Carica un’immagine JPEG, PNG o WEBP del tuo quaderno o libro.',
        variant: 'error',
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: 'Immagine troppo pesante',
        description: 'Seleziona una foto inferiore a 10 MB.',
        variant: 'error',
      });
      return;
    }

    setStrippingExif(true);
    try {
      const cleaned = await stripExifAndResizeImage(file);
      setImagePreviewUrl(cleaned.dataUrl);
      setImageMeta({
        name: file.name,
        width: cleaned.width,
        height: cleaned.height,
        kb: cleaned.approxKb,
      });
      toast({
        title: 'Foto pronta e ripulita',
        description: `Metadati EXIF/GPS rimossi localmente (${cleaned.approxKb} KB).`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore lettura immagine.';
      toast({ title: 'Errore immagine', description: msg, variant: 'error' });
    } finally {
      setStrippingExif(false);
    }
  };

  const handleClearImage = () => {
    setImagePreviewUrl(null);
    setImageMeta(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imagePreviewUrl && exerciseText.trim().length < 3) {
      toast({
        title: 'Inserisci un esercizio',
        description: 'Carica una foto del quaderno oppure scrivi la traccia/formula.',
        variant: 'warning',
      });
      return;
    }

    if (!user.isDemoUser && tutorUsageCount >= FREE_TUTOR_DAILY_LIMIT) {
      setShowPlusSheet(true);
      return;
    }

    setSubmitting(true);
    setShowVerifiedMathResult(false);
    try {
      const authHeaders = user.isDemoUser ? {} : await getFirebaseAuthHeaders();
      const res = await fetch('/api/ai/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          imageDataUrl: imagePreviewUrl || undefined,
          exerciseText: exerciseText.trim() || undefined,
          studentAttempt: studentAttempt.trim() || undefined,
          subject,
          exifStrippedClientSide: Boolean(imagePreviewUrl),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({
          title: data.biometricRefusal ? 'Immagine bloccata per sicurezza' : 'Analisi non riuscita',
          description: data.error || 'Impossibile completare la spiegazione Socratica.',
          variant: 'error',
        });
        return;
      }

      setResult(data as VisionResponseData);
      const nextCount = incrementTutorDailyUsage(user.uid);
      setTutorUsageCount(nextCount);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore di connessione al Tutor Socratico.';
      toast({ title: 'Errore Tutor AI', description: msg, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Photo Upload & Exercise Input */}
      <form
        onSubmit={handleAnalyze}
        className="lg:col-span-5 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 space-y-4"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#FF6B2B]" />
              <h3 className="font-display text-base font-bold text-white">
                Foto Esercizio → Quantaly Tutor
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowPlusSheet(true)}
              className="text-[11px] font-medium text-[#8E8E93] hover:text-[#FF6B2B] tabular-nums transition-colors"
            >
              {Math.min(tutorUsageCount, FREE_TUTOR_DAILY_LIMIT)}/{FREE_TUTOR_DAILY_LIMIT} oggi · Plus
            </button>
          </div>
          <p className="text-xs text-[#9A9DA6] leading-relaxed">
            Fotografa un esercizio di Fisica, Matematica o Chimica oppure scrivi la formula:
            Quantaly Tutor ti guida passo-passo al ragionamento senza copiare la soluzione.
          </p>
        </div>

        {/* Non-biometric & Privacy-by-design Guardrail */}
        <div className="p-3 rounded-xl bg-[#141518] border border-[#262930] flex items-start gap-2.5 text-xs text-[#CBD5E1]">
          <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-white">
              Privacy-by-Design · Zero salvataggio · No volti (Art. 5(1)(f) AI Act)
            </p>
            <p className="text-[11px] text-[#9A9DA6] leading-relaxed">
              Carica solo foto di quaderni, libri o lavagne (mai volti umani o documenti). I
              metadati EXIF/GPS vengono rimossi sul tuo dispositivo prima dell’invio e l’immagine
              non viene mai archiviata su server.
            </p>
          </div>
        </div>

        {/* Photo Upload / Camera Capture Box */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#CBD5E1]">
            Foto del quaderno o della lavagna (JPEG, PNG, WEBP)
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => void handleSelectImage(e.target.files?.[0])}
            className="hidden"
          />

          {!imagePreviewUrl ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={strippingExif}
              className="w-full min-h-[120px] rounded-xl border border-dashed border-[#2C303A] hover:border-[#FF6B2B] bg-[#050506] p-4 flex flex-col items-center justify-center gap-2 text-center transition-colors"
            >
              {strippingExif ? (
                <Loader2 className="w-6 h-6 text-[#FF6B2B] animate-spin" />
              ) : (
                <Upload className="w-6 h-6 text-[#FF6B2B]" />
              )}
              <span className="text-xs font-semibold text-white">
                {strippingExif
                  ? 'Rimozione metadati EXIF/GPS in corso...'
                  : 'Scatta o carica foto dell’esercizio'}
              </span>
              <span className="text-[11px] text-[#6B6E77]">
                Compressione locale automatica · Zero archiviazione cloud
              </span>
            </button>
          ) : (
            <div className="rounded-xl border border-[#222429] bg-[#050506] overflow-hidden">
              <div className="relative max-h-52 overflow-hidden flex items-center justify-center bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreviewUrl}
                  alt="Anteprima esercizio priva di metadati EXIF"
                  className="max-h-52 w-auto object-contain"
                />
              </div>
              <div className="px-3 py-2.5 border-t border-[#1E2026] flex items-center justify-between gap-2 text-[11px]">
                <span className="text-emerald-400 flex items-center gap-1.5 truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">
                    EXIF/GPS rimossi · {imageMeta?.width}×{imageMeta?.height}px · {imageMeta?.kb} KB
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleClearImage}
                  className="text-rose-400 hover:text-rose-300 flex items-center gap-1 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Rimuovi</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Subject + Optional Text / Formula */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Materia</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full min-h-[40px] bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
            >
              {VISION_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setSubject('Matematica');
                setExerciseText('Calcola il valore di (18 + 6) * 3 - 12 / 4 e spiega la priorità delle operazioni.');
                setStudentAttempt('Ho sommato prima 18 + 6 = 24, poi moltiplicato per 3 ottenendo 72.');
              }}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] transition-colors whitespace-nowrap"
            >
              Carica esempio STEM
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
            Traccia o formula (opzionale se hai caricato la foto)
          </label>
          <textarea
            rows={3}
            value={exerciseText}
            onChange={(e) => setExerciseText(e.target.value)}
            placeholder="Es. Un corpo di massa 2 kg accelera a 3.5 m/s^2: calcola F = 2 * 3.5 oppure incolla la traccia..."
            className="w-full bg-[#050506] border border-[#222429] rounded-xl p-3 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] resize-y"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
            Il tuo tentativo di svolgimento (opzionale)
          </label>
          <textarea
            rows={2}
            value={studentAttempt}
            onChange={(e) => setStudentAttempt(e.target.value)}
            placeholder="Scrivi dove ti sei bloccato: il Tutor partirà dal tuo ragionamento."
            className="w-full bg-[#050506] border border-[#222429] rounded-xl p-3 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] resize-y"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || strippingExif}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          <span>{submitting ? 'Elaborazione Socratica in corso...' : 'Ottieni Spiegazione Socratica'}</span>
        </button>
      </form>

      {/* Right: Socratic Guidance Output */}
      <section className="lg:col-span-7 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 space-y-5 min-h-[460px]">
        {!result ? (
          <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#141518] border border-[#222429] flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-[#FF6B2B]" />
            </div>
            <h4 className="font-display text-lg font-bold text-white">
              Impara il metodo, non la scorciatoia
            </h4>
            <p className="text-xs text-[#9A9DA6] leading-relaxed">
              Scatta una foto a un esercizio di Matematica, Fisica o Chimica o scrivi una formula a
              sinistra. Quantaly scompone il problema in passi guidati, verifica deterministicamente
              i calcoli con <span className="text-white font-medium">mathVerifier.ts</span> e
              protegge i tuoi dati con <span className="text-white font-medium">piiRedactor.ts</span>.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E2026]">
              <div>
                <p className="text-xs text-[#FF6B2B] font-semibold">
                  {result.subject} · Percorso Socratico Guidato
                </p>
                <h4 className="font-display text-base font-bold text-white mt-0.5">
                  Traccia analizzata (priva di PII)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  const flashText = [
                    `Esercizio (${result.subject}): ${result.transcribedProblem}`,
                    ...result.socraticSteps,
                    `Domanda chiave: ${result.guidingQuestion}`,
                    result.keyConcepts.length > 0
                      ? `Concetti chiave: ${result.keyConcepts.join('; ')}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join('\n\n');
                  onCreateFlashcardsFromExercise(
                    `Ripasso: ${result.subject}`,
                    result.subject,
                    flashText
                  );
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Trasforma in Flashcard</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#050506] border border-[#1E2026] text-sm text-[#E5E7EB] leading-relaxed">
              {result.transcribedProblem}
            </div>

            {/* Deterministic Math Verifier Card */}
            {result.verifiedMath && (
              <div className="p-4 rounded-xl bg-[#141518] border border-[#262930] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Calculator className="w-4 h-4 text-[#FF6B2B] flex-shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-white">
                      Nucleo matematico verificato deterministicamente ({result.verifiedMath.verifiedBy})
                    </p>
                    <p className="text-xs text-[#9A9DA6] font-mono tabular-nums">
                      Espressione: {result.verifiedMath.expression}
                      {showVerifiedMathResult
                        ? ` = ${result.verifiedMath.formattedResult}`
                        : ' = [nascosto per metodo Socratico]'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVerifiedMathResult((v) => !v)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0D0E10] hover:bg-[#1C1E24] border border-[#2C303A] text-xs font-medium text-white transition-colors whitespace-nowrap self-start sm:self-auto"
                >
                  {showVerifiedMathResult ? 'Nascondi controllo' : 'Controlla risultato finale'}
                </button>
              </div>
            )}

            {/* Socratic Steps */}
            <div className="space-y-2.5">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-[#9A9DA6]">
                Passi guidati
              </h5>
              <ol className="space-y-2.5">
                {result.socraticSteps.map((step, idx) => (
                  <li
                    key={idx}
                    className="p-3.5 rounded-xl bg-[#050506] border border-[#1E2026] text-sm text-[#E5E7EB] leading-relaxed flex items-start gap-3"
                  >
                    <span className="w-6 h-6 rounded-lg bg-[#1A120E] border border-[#FF6B2B]/40 text-[#FF6B2B] text-xs font-bold flex items-center justify-center flex-shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{step.replace(/^\d+\.\s*/, '')}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Guiding Socratic Question */}
            <div className="p-4 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/35 space-y-1.5">
              <p className="text-xs font-semibold text-[#FF6B2B] flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Domanda guida per sbloccarti</span>
              </p>
              <p className="text-sm text-white leading-relaxed">{result.guidingQuestion}</p>
            </div>

            {result.keyConcepts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#9A9DA6]">Concetti da ripassare:</span>
                {result.keyConcepts.map((c, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg bg-[#141518] border border-[#222429] text-[#E5E7EB]"
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}

            {/* Art. 50 EU AI Act Mandatory Transparency Notice */}
            <div className="p-3 rounded-xl bg-[#050506] border border-[#1E2026] flex items-start gap-2.5 text-[11px] text-[#9A9DA6]">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{result.aiNotice}</p>
                <p className="text-[#6B6E77]">
                  Motore: {result.source}
                  {result.aiCompliance?.exifStrippedClientSide ? ' · EXIF rimossi on-device' : ''}
                  {result.aiCompliance?.piiRedacted ? ' · PII redatte prima dell’analisi' : ''}
                  {' · Zero archiviazione immagini'}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      <PlusUpgradeSheet
        open={showPlusSheet}
        trigger="tutor_limit"
        firstName={user.displayName.split(' ')[0]}
        schoolName={user.schoolName}
        onClose={() => setShowPlusSheet(false)}
      />
    </div>
  );
}
