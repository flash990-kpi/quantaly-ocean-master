'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Volume2,
  VolumeX,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Lock,
  Trophy,
  BookOpen,
} from 'lucide-react';
import PublicObsidianShell from '@/components/layout/PublicObsidianShell';
import { syllabifyItalianWord } from '@/lib/italianSyllabifier';
import { OBSIDIAN_SPRING, OBSIDIAN_TRANSITION } from '@/lib/motionConfig';
import { QUANTALY_PLUS_PLANS, QUANTALY_SCHOOL_PLAN } from '@/config/plans';

interface ObsidianLandingPageProps {
  onStartAuth: (mode: 'login' | 'register') => void;
}

const DEMO_TEXT =
  'La fotosintesi clorofilliana trasforma l’energia solare in energia chimica: nei cloroplasti le piante utilizzano anidride carbonica e acqua per produrre glucosio e liberare ossigeno nell’atmosfera.';

export default function ObsidianLandingPage({ onStartAuth }: ObsidianLandingPageProps) {
  const prefersReducedMotion = useReducedMotion();
  const [clearReadingOn, setClearReadingOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const syllabifiedTokens = useMemo(
    () =>
      DEMO_TEXT.split(/\s+/).map((w, idx) => ({
        id: idx,
        syllables: syllabifyItalianWord(w),
      })),
    []
  );

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(DEMO_TEXT);
    u.lang = 'it-IT';
    u.rate = 0.92;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const annualPlan = QUANTALY_PLUS_PLANS[0];

  return (
    <PublicObsidianShell activeNav="home" onStartAuth={onStartAuth}>
      {/* SECTION 1: HERO */}
      <section className="relative overflow-hidden pt-20 pb-20 sm:pt-28 sm:pb-28 px-5 sm:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[780px] h-[360px] rounded-full opacity-20 blur-[120px]"
          style={{
            background: 'radial-gradient(circle, rgba(255,107,43,0.45) 0%, rgba(0,0,0,0) 70%)',
          }}
        />

        <div className="relative z-10 max-w-5xl mx-auto text-center space-y-8">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={prefersReducedMotion ? { duration: 0 } : OBSIDIAN_TRANSITION}
            className="space-y-6"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FF6B2B]">
              Quantaly · Studio, inclusione e sicurezza per le scuole italiane
            </p>
            <h1 className="font-display text-4xl sm:text-6xl lg:text-[68px] font-bold tracking-[-0.03em] leading-[1.04] text-[#F5F5F7] text-balance max-w-4xl mx-auto">
              Studia la metà del tempo. Capisci il doppio.
            </h1>
            <p className="text-base sm:text-xl text-[#C7C7CC] max-w-2xl mx-auto leading-relaxed text-balance">
              Trasforma i PDF scolastici in pagine chiare per i tuoi occhi, risolvi gli esercizi
              passo passo con Quantaly Tutor e resta connesso alla tua classe in uno spazio
              protetto, senza pubblicità.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onStartAuth('register')}
                className="w-full sm:w-auto min-h-[50px] px-8 py-3.5 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Inizia gratis</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                href="/scuole"
                className="w-full sm:w-auto min-h-[50px] px-8 py-3.5 rounded-full bg-[#0D0E10] hover:bg-[#16171A] border border-white/[0.12] text-[#F5F5F7] text-sm font-semibold flex items-center justify-center transition-colors"
              >
                Per le Scuole (0 €)
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 2: LETTURA CHIARA (Interactive Preview) */}
      <section id="lettura-chiara" className="py-16 sm:py-24 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Lettura Chiara
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F5F7] tracking-tight text-balance">
              Ogni dispensa diventa finalmente leggibile.
            </h2>
            <p className="text-sm sm:text-base text-[#C7C7CC] leading-relaxed">
              Carica un PDF da Google Drive o dall’Archivio di Classe: Quantaly ri-impagina il
              testo con font ad alta leggibilità, sillabazione italiana alternata, righello
              di lettura e voce naturale. Nessuna etichetta clinica richiesta: solo comfort visivo
              per ogni studente.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#D1D1D6]">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#FF6B2B]" /> Sillabazione italiana
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-sky-400" /> Ascolto ad alta voce
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Salvataggio offline
              </span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="q-card-elevated rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                <div className="inline-flex rounded-full bg-[#050506] p-1 border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setClearReadingOn(false)}
                    className={`min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors ${
                      !clearReadingOn ? 'bg-white text-[#050506]' : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    PDF Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setClearReadingOn(true)}
                    className={`min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors ${
                      clearReadingOn ? 'bg-[#FF6B2B] text-white' : 'text-[#8E8E93] hover:text-white'
                    }`}
                  >
                    Lettura Chiara
                  </button>
                </div>

                <button
                  type="button"
                  onClick={toggleVoice}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-[#F5F5F7] flex items-center gap-1.5 transition-colors"
                >
                  {speaking ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-[#FF6B2B]" /> Ferma
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-[#FF6B2B]" /> Ascolta
                    </>
                  )}
                </button>
              </div>

              <motion.div
                layout={!prefersReducedMotion}
                transition={prefersReducedMotion ? { duration: 0 } : OBSIDIAN_SPRING}
                className="min-h-[168px] flex items-center"
              >
                {!clearReadingOn ? (
                  <p className="text-[13px] leading-[1.42] tracking-tight text-[#8E8E93] font-serif text-justify">
                    {DEMO_TEXT}
                  </p>
                ) : (
                  <p className="text-lg sm:text-xl leading-[2.05] tracking-[0.04em] font-lexend text-left">
                    {syllabifiedTokens.map((tok) => (
                      <span key={tok.id} className="inline-block mr-[0.42em]">
                        {tok.syllables.map((s, i) => (
                          <span
                            key={`${tok.id}-${i}`}
                            className={i % 2 === 0 ? 'text-[#F5F5F7]' : 'text-[#FF9E6D]'}
                          >
                            {s}
                          </span>
                        ))}
                      </span>
                    ))}
                  </p>
                )}
              </motion.div>

              <p className="text-[11px] text-[#6B6E77] pt-3 border-t border-white/[0.06]">
                Impaginato con Lettura Chiara · Quantaly
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: QUANTALY TUTOR */}
      <section id="quantaly-tutor" className="py-16 sm:py-24 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="q-card-elevated rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                <span className="text-xs font-semibold text-[#F5F5F7] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" /> Quantaly Tutor · Matematica
                </span>
                <span className="text-[11px] text-emerald-400 font-medium">
                  Calcolo verificato simbolicamente
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-[#050506] border border-white/[0.06] space-y-1">
                <p className="text-[11px] text-[#8E8E93]">Esercizio dal quaderno</p>
                <p className="font-mono text-base font-semibold text-[#F5F5F7] tabular-nums">
                  2x + 6 = 18
                </p>
              </div>

              <div className="space-y-3 text-sm leading-relaxed">
                <div className="p-4 rounded-2xl bg-[#141518] border border-white/[0.06] space-y-2">
                  <p className="text-xs font-semibold text-[#FF6B2B]">Passo 1 · Isola il termine con x</p>
                  <p className="text-[#CBD5E1]">
                    Non ti do subito il numero finale: guarda il <span className="font-mono text-white">+ 6</span>{' '}
                    a sinistra. Quale operazione puoi fare su entrambi i lati per eliminarlo?
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-[#050506] border border-emerald-500/25 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-emerald-400 font-semibold">
                      Verifica deterministica pronta
                    </p>
                    <p className="text-xs text-[#8E8E93]">
                      Quando provi a rispondere, il motore controlla il risultato esatto senza errori.
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#F5F5F7] tabular-nums shrink-0">
                    x = 6
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Quantaly Tutor
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F5F7] tracking-tight text-balance">
              Non scrive il compito al posto tuo. Ti fa arrivare alla soluzione.
            </h2>
            <p className="text-sm sm:text-base text-[#C7C7CC] leading-relaxed">
              Scatta una foto al quaderno o incolla un problema: prima di partire, Quantaly rimuove
              automaticamente i dati GPS dalla foto e ti guida con domande brevi e mirate. In
              matematica ogni risultato viene verificato da un motore deterministico, mai tirato a
              indovinare.
            </p>
            <div className="pt-1">
              <Link
                href="/genitori"
                className="text-sm font-semibold text-[#FF6B2B] hover:text-[#FF7E45] inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Scopri perché piace anche ai genitori</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: MESSAGGI PROTETTI & QUANTALY AWARDS — Open editorial columns directly on canvas */}
      <section className="py-16 sm:py-24 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-12 md:divide-x md:divide-white/[0.08]">
          <div className="space-y-4">
            <span className="w-10 h-10 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-400 inline-flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </span>
            <h3 className="font-display text-2xl font-bold text-[#F5F5F7] tracking-tight">
              Messaggi Protetti senza numero di telefono.
            </h3>
            <p className="text-sm sm:text-base text-[#C7C7CC] leading-relaxed">
              Ogni studente riceve un Codice Quantaly personale per chattare con i compagni di
              classe senza esporre il proprio cellulare. I messaggi sono cifrati sul dispositivo e
              le directory restano isolate per singolo istituto.
            </p>
          </div>

          <div className="md:pl-12 space-y-4">
            <span className="w-10 h-10 rounded-xl bg-[#FF6B2B]/12 border border-[#FF6B2B]/30 text-[#FF6B2B] inline-flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </span>
            <h3 className="font-display text-2xl font-bold text-[#F5F5F7] tracking-tight">
              Quantaly Awards e Archivio di Classe.
            </h3>
            <p className="text-sm sm:text-base text-[#C7C7CC] leading-relaxed">
              Sfida i compagni in prove STEM cronometrate con punteggio certificato, raccogli
              Crediti QNT e scambia appunti verificati nell’Archivio di Classe, pronti per essere
              letti offline nella tua Libreria Privata.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 5: MANIFESTO PRIVACY */}
      <section className="py-16 sm:py-24 px-5 sm:px-8 border-t border-white/[0.06] bg-[#050506]">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Privacy progettata per i minori
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F5F7] tracking-tight text-balance">
              Trasparenza verificabile. Zero compromessi sui dati degli studenti.
            </h2>
            <p className="text-sm sm:text-base text-[#8E8E93] leading-relaxed">
              Quantaly rispetta il GDPR, la tutela dei minori sotto i 14 anni, l’AI Act europeo e le
              linee guida del Garante sui cookie. Nessun annuncio, nessun profilo commerciale.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 pt-4 border-t border-white/[0.08]">
            <div className="space-y-1.5">
              <p className="font-display text-5xl font-bold text-[#F5F5F7] tabular-nums tracking-tight">
                0
              </p>
              <p className="text-sm font-semibold text-[#F5F5F7]">Pubblicità e cookie di profilazione</p>
              <p className="text-xs text-[#8E8E93]">
                I dati di studio non vengono mai venduti né usati per addestrare modelli AI pubblici.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-display text-5xl font-bold text-[#F5F5F7] tabular-nums tracking-tight">
                100%
              </p>
              <p className="text-sm font-semibold text-[#F5F5F7]">Gratuito per tutte le scuole</p>
              <p className="text-xs text-[#8E8E93]">
                Dirigenti, docenti e classi usano Quantaly School a costo zero, con kit DPIA pronto.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-display text-5xl font-bold text-[#FF6B2B] tabular-nums tracking-tight">
                14+
              </p>
              <p className="text-sm font-semibold text-[#F5F5F7]">Age Gate nativo (Art. 8 GDPR)</p>
              <p className="text-xs text-[#8E8E93]">
                Consenso genitoriale richiesto prima dell’accesso per gli studenti sotto i 14 anni.
              </p>
            </div>
          </div>

          <div>
            <Link
              href="/trust"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#F5F5F7] hover:text-[#FF6B2B] transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-[#FF6B2B]" />
              <span>Esplora il Trust Center e scarica la documentazione GDPR</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 6: QUANTALY SCHOOL VS QUANTALY PLUS */}
      <section className="py-16 sm:py-24 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="text-center space-y-3">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F5F7] tracking-tight text-balance">
              Gratis a scuola. Illimitato a casa.
            </h2>
            <p className="text-sm sm:text-base text-[#8E8E93] max-w-xl mx-auto">
              Prezzi chiari, IVA inclusa, zero vincoli e nessun costo nascosto per gli istituti.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xl font-bold text-[#F5F5F7]">
                    {QUANTALY_SCHOOL_PLAN.name}
                  </p>
                  <BookOpen className="w-5 h-5 text-[#8E8E93]" />
                </div>
                <div>
                  <p className="font-display text-4xl font-bold text-[#F5F5F7] tabular-nums">
                    {QUANTALY_SCHOOL_PLAN.priceLabel}
                  </p>
                  <p className="text-xs text-[#8E8E93] mt-1">{QUANTALY_SCHOOL_PLAN.billingCycle}</p>
                </div>
                <ul className="space-y-2.5 text-sm text-[#CBD5E1] pt-2">
                  {QUANTALY_SCHOOL_PLAN.features.slice(0, 5).map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#8E8E93] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onStartAuth('register')}
                  className="min-h-[44px] px-6 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors"
                >
                  Inizia gratis
                </button>
                <Link
                  href="/scuole"
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#141518] hover:bg-[#1C1E24] border border-white/[0.1] text-sm font-medium text-[#F5F5F7] flex items-center transition-colors"
                >
                  Sei un Dirigente?
                </Link>
              </div>
            </div>

            <div className="q-card-elevated border-[#FF6B2B]/40 rounded-3xl p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xl font-bold text-[#F5F5F7]">
                    Quantaly Plus
                  </p>
                  <span className="text-xs font-semibold text-[#FF6B2B]">Per le famiglie</span>
                </div>
                <div>
                  <p className="font-display text-4xl font-bold text-[#F5F5F7] tabular-nums">
                    {annualPlan.priceLabel}
                  </p>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    {annualPlan.monthlyEquivalent} · {annualPlan.billingCycle} · Piano Famiglia fino a 3 figli 149 €/anno
                  </p>
                </div>
                <ul className="space-y-2.5 text-sm text-[#CBD5E1] pt-2">
                  {annualPlan.highlights.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#FF6B2B] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-2">
                <Link
                  href="/genitori"
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Scopri Quantaly Plus per la famiglia</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicObsidianShell>
  );
}
