'use client';

import React, { useEffect } from 'react';
import {
  BellRing,
  CheckCircle2,
  Download,
  Laptop,
  Maximize2,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import type { PwaInstallState, PwaPlatform } from '@/hooks/usePwa';

interface PwaInstallSheetProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  platform: PwaPlatform;
  platformLabel: string;
  installState: PwaInstallState;
  onConfirmInstall: () => Promise<boolean>;
}

export default function PwaInstallSheet({
  open,
  onClose,
  isInstallable,
  isInstalled,
  platform,
  platformLabel,
  installState,
  onConfirmInstall,
}: PwaInstallSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const completed = isInstalled || installState === 'installed';
  const isPrompting = installState === 'prompting';

  const renderManualSteps = () => {
    if (platform === 'ios') {
      return (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[#F5F5F7]">
            Come installare su iPhone o iPad (Safari)
          </p>
          <ol className="space-y-2.5 text-xs text-[#C7C7CC]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
                1
              </span>
              <span className="leading-relaxed pt-0.5">
                Tocca il pulsante{' '}
                <strong className="text-[#F5F5F7] inline-flex items-center gap-1 align-middle">
                  <Share className="w-3.5 h-3.5 text-[#FF6B2B]" /> Condividi
                </strong>{' '}
                nella barra in basso di Safari.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
                2
              </span>
              <span className="leading-relaxed pt-0.5">
                Scorri il menu e seleziona{' '}
                <strong className="text-[#F5F5F7] inline-flex items-center gap-1 align-middle">
                  <PlusSquare className="w-3.5 h-3.5 text-[#FF6B2B]" /> Aggiungi alla schermata Home
                </strong>
                .
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
                3
              </span>
              <span className="leading-relaxed pt-0.5">
                Conferma toccando <strong className="text-[#F5F5F7]">Aggiungi</strong> in alto a
                destra.
              </span>
            </li>
          </ol>
        </div>
      );
    }

    if (platform === 'android') {
      return (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[#F5F5F7]">
            Come installare su Android (Chrome / Edge)
          </p>
          <ol className="space-y-2.5 text-xs text-[#C7C7CC]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
                1
              </span>
              <span className="leading-relaxed pt-0.5">
                Apri il menu{' '}
                <strong className="text-[#F5F5F7] inline-flex items-center gap-0.5 align-middle">
                  <MoreVertical className="w-3.5 h-3.5 text-[#FF6B2B]" /> Altro
                </strong>{' '}
                in alto a destra nel browser.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
                2
              </span>
              <span className="leading-relaxed pt-0.5">
                Tocca <strong className="text-[#F5F5F7]">Installa app</strong> (oppure{' '}
                <strong className="text-[#F5F5F7]">Aggiungi a schermata Home</strong>) e conferma.
              </span>
            </li>
          </ol>
        </div>
      );
    }

    if (platform === 'desktop-safari') {
      return (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[#F5F5F7]">Come installare su Mac (Safari)</p>
          <ol className="space-y-2.5 text-xs text-[#C7C7CC]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
                1
              </span>
              <span className="leading-relaxed pt-0.5">
                Clicca <strong className="text-[#F5F5F7]">File</strong> nella barra in alto oppure
                l’icona{' '}
                <strong className="text-[#F5F5F7] inline-flex items-center gap-1 align-middle">
                  <Share className="w-3.5 h-3.5 text-[#FF6B2B]" /> Condividi
                </strong>
                .
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
                2
              </span>
              <span className="leading-relaxed pt-0.5">
                Seleziona <strong className="text-[#F5F5F7]">Aggiungi al Dock</strong> per aprire
                Quantaly come app dedicata.
              </span>
            </li>
          </ol>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <p className="text-xs font-semibold text-[#F5F5F7]">
          Come installare su {platformLabel}
        </p>
        <ol className="space-y-2.5 text-xs text-[#C7C7CC]">
          <li className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
              1
            </span>
            <span className="leading-relaxed pt-0.5">
              Clicca l’icona <strong className="text-[#F5F5F7]">Installa</strong> nella parte
              destra della barra degli indirizzi di Chrome o Edge.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-[11px] font-bold text-[#FF6B2B] shrink-0 tabular-nums">
              2
            </span>
            <span className="leading-relaxed pt-0.5">
              In alternativa, apri il menu del browser e scegli{' '}
              <strong className="text-[#F5F5F7]">Trasmetti, salva e condividi → Installa pagina come app</strong>.
            </span>
          </li>
        </ol>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quantaly-install-title"
      onClick={onClose}
    >
      <div
        className="q-card-elevated relative w-full sm:max-w-[460px] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile bottom-sheet grab handle */}
        <div className="sm:hidden flex justify-center pt-3 pb-1 relative z-10">
          <span className="w-10 h-1 rounded-full bg-white/20" aria-hidden="true" />
        </div>

        {/* App Identity Showcase Header */}
        <div className="relative overflow-hidden px-6 pt-5 pb-5 border-b border-white/[0.08]">
          <AuroraBackdrop variant="header" />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-16 h-16 rounded-2xl bg-[#050506] border border-white/[0.14] p-1.5 shadow-lg shrink-0 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={APP_LOGO_PATH}
                  alt="Icona Quantaly"
                  className="w-full h-full rounded-xl object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#FF6B2B] flex items-center gap-1.5">
                  {platform === 'ios' || platform === 'android' ? (
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Laptop className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>App Web · {platformLabel}</span>
                </p>
                <h3
                  id="quantaly-install-title"
                  className="font-display text-xl font-bold text-[#F5F5F7] mt-0.5 truncate"
                >
                  Installa Quantaly
                </h3>
                <p className="text-xs text-[#9A9DA6] mt-0.5">
                  Avvio rapido · Zero pubblicità · Offline pronto
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi finestra installazione"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#9A9DA6] hover:text-[#F5F5F7] flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5">
          {completed ? (
            <div className="py-4 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-lg font-bold text-[#F5F5F7]">
                  Quantaly è pronta sul tuo dispositivo
                </h4>
                <p className="text-xs text-[#C7C7CC] leading-relaxed max-w-xs mx-auto">
                  Puoi avviarla direttamente dalla schermata Home o dal Dock come un’app nativa, a
                  schermo intero e senza distrazioni.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] mt-2 rounded-2xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors"
              >
                Perfetto, continua
              </button>
            </div>
          ) : (
            <>
              {/* 3 Clean Unboxed Benefit Rows */}
              <div className="divide-y divide-white/[0.07]">
                <div className="pb-3.5 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-[#FF6B2B]/12 border border-[#FF6B2B]/25 text-[#FF6B2B] flex items-center justify-center shrink-0 mt-0.5">
                    <Maximize2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F5F5F7]">
                      Finestra dedicata senza barre del browser
                    </p>
                    <p className="text-xs text-[#C7C7CC] mt-0.5 leading-relaxed">
                      Più spazio per appunti, lettore BES/DSA e lavagna condivisa, con avvio in un
                      tocco dalla Home.
                    </p>
                  </div>
                </div>

                <div className="py-3.5 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/12 border border-sky-500/25 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F5F5F7]">
                      Notifiche con il logo Quantaly
                    </p>
                    <p className="text-xs text-[#C7C7CC] mt-0.5 leading-relaxed">
                      Ricevi avvisi immediati per nuovi messaggi E2EE, quiz assegnati e inviti alle
                      riunioni Meet.
                    </p>
                  </div>
                </div>

                <div className="pt-3.5 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                    <WifiOff className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F5F5F7]">
                      Scorciatoie rapide &amp; continuità offline
                    </p>
                    <p className="text-xs text-[#C7C7CC] mt-0.5 leading-relaxed">
                      Accesso diretto ad Aula Meet, Chat, Agenda e impostazioni di lettura anche con
                      connessione instabile.
                    </p>
                  </div>
                </div>
              </div>

              {/* Action / Guided Steps Footer */}
              <div className="pt-3 border-t border-white/[0.08] space-y-3">
                {isInstallable ? (
                  <>
                    <button
                      type="button"
                      disabled={isPrompting}
                      onClick={() => void onConfirmInstall()}
                      className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {isPrompting ? 'Conferma nel browser...' : 'Installa Quantaly ora'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-[#9A9DA6] hover:text-[#F5F5F7] transition-colors"
                    >
                      Magari più tardi
                    </button>
                  </>
                ) : (
                  <>
                    {renderManualSteps()}
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full min-h-[46px] mt-1 rounded-2xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors"
                    >
                      Ho capito
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
