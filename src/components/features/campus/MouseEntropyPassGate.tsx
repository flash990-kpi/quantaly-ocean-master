'use client';

import React, { useCallback, useRef, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  MousePointerClick,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  Fingerprint,
} from 'lucide-react';
import { campusService } from '@/services/campusService';
import type { CampusPassSessionInfo } from '@/types';

interface MouseEntropyPassGateProps {
  schoolName: string;
  miurCode: string;
  committeeRoleLabel: string;
  onUnlocked: (session: CampusPassSessionInfo) => Promise<void> | void;
}

interface MotionSample {
  x: number;
  y: number;
  t: number;
  dx: number;
  dy: number;
  dt: number;
}

const TARGET_SAMPLES = 52;
const TARGET_PATH_PX = 420;
const TARGET_DIR_CHANGES = 6;
const SCRAMBLE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function MouseEntropyPassGate({
  schoolName,
  miurCode,
  committeeRoleLabel,
  onUnlocked,
}: MouseEntropyPassGateProps) {
  const [phase, setPhase] = useState<'idle' | 'collecting' | 'minting' | 'unlocked'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [previewPass, setPreviewPass] = useState('PASS-••••-••••-••••');
  const [trailPoints, setTrailPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [mintedSession, setMintedSession] = useState<CampusPassSessionInfo | null>(null);

  const challengeRef = useRef<{ challengeId: string; serverNonce: string } | null>(null);
  const samplesRef = useRef<MotionSample[]>([]);
  const pathLengthRef = useRef(0);
  const dirChangesRef = useRef(0);
  const prevAngleRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const finalizingRef = useRef(false);

  const resetCollector = useCallback(() => {
    samplesRef.current = [];
    pathLengthRef.current = 0;
    dirChangesRef.current = 0;
    prevAngleRef.current = null;
    startTimeRef.current = 0;
    finalizingRef.current = false;
    setProgress(0);
    setTrailPoints([]);
    setPreviewPass('PASS-••••-••••-••••');
  }, []);

  const handleStartChallenge = async () => {
    setError(null);
    resetCollector();
    try {
      const challenge = await campusService.initPassChallenge();
      challengeRef.current = {
        challengeId: challenge.challengeId,
        serverNonce: challenge.serverNonce,
      };
      setPhase('collecting');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossibile avviare la verifica. Assicurati di essere un Collaboratore autorizzato.'
      );
      setPhase('idle');
    }
  };

  const finalizeEntropy = useCallback(async () => {
    if (finalizingRef.current || !challengeRef.current) return;
    finalizingRef.current = true;
    setPhase('minting');

    try {
      const samples = samplesRef.current;
      const dts = samples.map((s) => s.dt).filter((dt) => dt > 0);
      const meanDt = dts.length > 0 ? dts.reduce((a, b) => a + b, 0) / dts.length : 12;
      const variance =
        dts.length > 1
          ? dts.reduce((acc, v) => acc + Math.pow(v - meanDt, 2), 0) / dts.length
          : 4;
      const timingJitterMs = Math.max(0.6, Math.sqrt(variance));
      const durationMs = Math.max(
        400,
        samples.length > 1 ? samples[samples.length - 1].t - samples[0].t : 500
      );

      // Build deterministic canonical entropy payload mixed with serverNonce + browser CSPRNG
      const browserSalt = new Uint8Array(16);
      window.crypto.getRandomValues(browserSalt);
      const saltHex = Array.from(browserSalt)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const streamPayload = [
        challengeRef.current.serverNonce,
        saltHex,
        ...samples.map(
          (s) => `${s.x.toFixed(1)},${s.y.toFixed(1)},${s.dx.toFixed(1)},${s.dy.toFixed(1)},${s.dt.toFixed(2)}`
        ),
      ].join('|');

      const motionDigestHex = await sha256Hex(streamPayload);

      const session = await campusService.mintMouseEntropyPass({
        challengeId: challengeRef.current.challengeId,
        motionDigestHex,
        sampleCount: samples.length,
        pathLengthPx: Math.round(pathLengthRef.current),
        directionChanges: dirChangesRef.current,
        durationMs: Math.round(durationMs),
        timingJitterMs: Number(timingJitterMs.toFixed(2)),
      });

      setMintedSession(session);
      setPreviewPass(session.passCode);
      setPhase('unlocked');

      // Small beat so the collaborator sees their generated ephemeral Pass before opening console
      setTimeout(() => {
        void onUnlocked(session);
      }, 900);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Errore nella generazione del Pass dinamico. Riprova.'
      );
      setPhase('idle');
      challengeRef.current = null;
      resetCollector();
    }
  }, [onUnlocked, resetCollector]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'collecting' || finalizingRef.current) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const now = performance.now();

    const samples = samplesRef.current;
    if (samples.length === 0) {
      startTimeRef.current = now;
      samples.push({ x, y, t: now, dx: 0, dy: 0, dt: 16 });
      setTrailPoints([{ x: (x / rect.width) * 100, y: (y / rect.height) * 100 }]);
      return;
    }

    const prev = samples[samples.length - 1];
    const dx = x - prev.x;
    const dy = y - prev.y;
    const dist = Math.hypot(dx, dy);
    const dt = now - prev.t;

    // Ignore micro-jitter < 2px
    if (dist < 2.2) return;

    const angle = Math.atan2(dy, dx);
    if (prevAngleRef.current !== null) {
      let deltaAngle = Math.abs(angle - prevAngleRef.current);
      if (deltaAngle > Math.PI) deltaAngle = 2 * Math.PI - deltaAngle;
      if (deltaAngle > 0.35) {
        dirChangesRef.current += 1;
      }
    }
    prevAngleRef.current = angle;
    pathLengthRef.current += dist;

    samples.push({ x, y, t: now, dx, dy, dt });

    // Live kinetic scramble preview derived directly from pointer coordinates
    const seed = Math.abs(Math.floor(x * 73 + y * 131 + dt * 19 + samples.length * 37));
    const genGroup = (offset: number) =>
      Array.from({ length: 4 }, (_, i) => {
        const idx = (seed + (offset + i) * 29 + Math.floor(dist * (i + 3))) % SCRAMBLE_CHARS.length;
        return SCRAMBLE_CHARS[Math.abs(idx)];
      }).join('');
    setPreviewPass(`PASS-${genGroup(1)}-${genGroup(5)}-${genGroup(9)}`);

    setTrailPoints((old) => [
      ...old.slice(-42),
      { x: (x / rect.width) * 100, y: (y / rect.height) * 100 },
    ]);

    const sampleRatio = Math.min(1, samples.length / TARGET_SAMPLES);
    const pathRatio = Math.min(1, pathLengthRef.current / TARGET_PATH_PX);
    const dirRatio = Math.min(1, dirChangesRef.current / TARGET_DIR_CHANGES);
    const combinedPct = Math.min(
      100,
      Math.round((sampleRatio * 0.45 + pathRatio * 0.35 + dirRatio * 0.2) * 100)
    );
    setProgress(combinedPct);

    const elapsed = now - startTimeRef.current;
    if (
      samples.length >= TARGET_SAMPLES &&
      pathLengthRef.current >= TARGET_PATH_PX &&
      dirChangesRef.current >= TARGET_DIR_CHANGES &&
      elapsed >= 450
    ) {
      void finalizeEntropy();
    }
  };

  return (
    <div className="q-card-elevated rounded-2xl p-6 sm:p-8 max-w-3xl mx-auto space-y-6 border border-[#222429]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E2026] pb-5">
        <div className="flex items-start gap-3.5">
          <span className="w-11 h-11 rounded-xl bg-[#FF6B2B]/15 border border-[#FF6B2B]/35 text-[#FF6B2B] flex items-center justify-center flex-shrink-0">
            <Lock className="w-5 h-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
              Accesso Protetto Collaboratori · {miurCode}
            </p>
            <h3 className="font-display text-xl font-bold text-[#F5F5F7] mt-0.5">
              Genera il tuo Pass Dinamico dal Movimento del Mouse
            </h3>
            <p className="text-xs text-[#9A9DA6] mt-1">
              {schoolName} · Profilo riconosciuto:{' '}
              <span className="text-emerald-400 font-semibold">{committeeRoleLabel}</span>
            </p>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 self-start sm:self-center">
          <ShieldCheck className="w-4 h-4" />
          <span>Account Autorizzato</span>
        </span>
      </div>

      {/* Live Pass Display */}
      <div className="rounded-2xl bg-[#050506] border border-[#1E2026] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B6E77] font-semibold">
            Pass Temporaneo Crittografico (Valido 25 min · Solo in Memoria)
          </p>
          <p
            className={`font-mono text-lg sm:text-xl font-bold tracking-wider mt-1 ${
              phase === 'unlocked'
                ? 'text-emerald-400'
                : phase === 'collecting'
                  ? 'text-[#FF6B2B]'
                  : 'text-[#6B6E77]'
            }`}
          >
            {previewPass}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Fingerprint
            className={`w-4 h-4 ${phase === 'unlocked' ? 'text-emerald-400' : 'text-[#FF6B2B]'}`}
          />
          <span className="font-mono text-[#C7C7CC]">
            {phase === 'unlocked' && mintedSession
              ? `${mintedSession.entropyBits}-bit OK`
              : `${progress}% entropia`}
          </span>
        </div>
      </div>

      {/* Interactive Entropy Pad */}
      {phase === 'idle' && (
        <div className="rounded-2xl bg-[#090A0E] border border-dashed border-[#2A2D35] p-8 text-center space-y-4">
          <MousePointerClick className="w-8 h-8 text-[#FF6B2B] mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-sm font-semibold text-[#F5F5F7]">
              Pronto a sbloccare la Dashboard Collaboratori
            </p>
            <p className="text-xs text-[#9A9DA6]">
              Il server emette una sfida crittografica monouso legata al tuo account e la combina con il tuo movimento casuale del mouse (o del dito su mobile) per generare un Pass irripetibile.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleStartChallenge()}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>Avvia Generazione Pass</span>
          </button>
        </div>
      )}

      {(phase === 'collecting' || phase === 'minting' || phase === 'unlocked') && (
        <div className="space-y-3">
          <div
            onPointerMove={handlePointerMove}
            className={`relative h-56 rounded-2xl border overflow-hidden select-none touch-none transition-colors ${
              phase === 'unlocked'
                ? 'bg-emerald-950/20 border-emerald-500/45'
                : 'bg-[#06070A] border-[#FF6B2B]/50 cursor-crosshair'
            }`}
          >
            {/* Subtle technical grid */}
            <div
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #222429 1px, transparent 1px), linear-gradient(to bottom, #222429 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            />

            {/* Live SVG trajectory ribbon */}
            {trailPoints.length > 1 && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <polyline
                  fill="none"
                  stroke={phase === 'unlocked' ? '#34D399' : '#FF6B2B'}
                  strokeWidth="0.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={trailPoints.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
                />
              </svg>
            )}

            {/* Center Prompt */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center pointer-events-none">
              {phase === 'collecting' && (
                <>
                  <p className="font-display text-base font-bold text-[#F5F5F7]">
                    Muovi liberamente il mouse (o trascina) qui dentro
                  </p>
                  <p className="text-xs text-[#9A9DA6] mt-1">
                    Cambia direzione in modo naturale · Raccolta entropia: {progress}%
                  </p>
                </>
              )}
              {phase === 'minting' && (
                <div className="flex items-center gap-2.5 text-sm font-semibold text-[#FF6B2B]">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Verifica firma crittografica sul server...</span>
                </div>
              )}
              {phase === 'unlocked' && (
                <div className="space-y-1">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="font-display text-base font-bold text-emerald-300">
                    Pass Dinamico Convalidato! Apertura Console...
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-2 rounded-full bg-[#141518] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-100 ${
                phase === 'unlocked' ? 'bg-emerald-400' : 'bg-[#FF6B2B]'
              }`}
              style={{ width: `${phase === 'unlocked' ? 100 : progress}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/35 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void handleStartChallenge()}
            className="text-white font-semibold underline flex-shrink-0"
          >
            Riprova
          </button>
        </div>
      )}

      {/* Clear 3-point protection explanation */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#1E2026] text-[11px] text-[#9A9DA6]">
        <div className="p-3 rounded-xl bg-[#07080B] border border-[#1A1C22]">
          <p className="font-semibold text-[#F5F5F7] mb-0.5">1. Blocco Totale Non Autorizzati</p>
          <p>
            Ogni API controlla l’identità Firebase e la Whitelist Collaboratori lato server: gli studenti non autorizzati ricevono blocco immediato.
          </p>
        </div>
        <div className="p-3 rounded-xl bg-[#07080B] border border-[#1A1C22]">
          <p className="font-semibold text-[#F5F5F7] mb-0.5">2. Sfida Monouso + Entropia Mouse</p>
          <p>
            Il Pass nasce dalla combinazione irripetibile tra un nonce server bruciato al primo uso e il tuo tracciato cinetico reale.
          </p>
        </div>
        <div className="p-3 rounded-xl bg-[#07080B] border border-[#1A1C22]">
          <p className="font-semibold text-[#F5F5F7] mb-0.5">3. Zero Salvataggio su Disco</p>
          <p>
            Il Pass resta solo in RAM per 25 minuti, legato a questo browser: ricaricando o bloccando la console si revoca all’istante.
          </p>
        </div>
      </div>
    </div>
  );
}
