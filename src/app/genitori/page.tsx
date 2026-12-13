'use client';

import React, { Suspense, useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Volume2,
  VolumeX,
  CheckCircle2,
  ChevronDown,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import PublicObsidianShell from '@/components/layout/PublicObsidianShell';
import { QUANTALY_PLUS_PLANS, type PlusPlanId, type PlusTriggerReason } from '@/config/plans';
import { syllabifyItalianWord } from '@/lib/italianSyllabifier';

const SAMPLE_BOOK_TEXT =
  'Durante la rivoluzione industriale l’introduzione della macchina a vapore trasformò radicalmente i processi produttivi, accelerando i trasporti ferroviari e modificando l’organizzazione urbana delle città europee.';

const FAQS = [
  {
    q: 'Posso disdire in qualsiasi momento senza costi o penali?',
    a: 'Sì. Tutti i piani Quantaly Plus sono espressi IVA inclusa, senza vincoli nascosti e disattivabili in 1 clic direttamente dal profilo. Non applichiamo penali di recesso.',
  },
  {
    q: 'Posso leggere le chat private di mio figlio con Quantaly Plus?',
    a: 'No. I Messaggi Protetti sono cifrati sul dispositivo per tutelare la riservatezza della comunicazione scolastica. Con Quantaly Plus il genitore riceve solo un riepilogo facoltativo sul metodo di studio e i progressi nelle materie.',
  },
  {
    q: 'Quantaly sostituisce una certificazione BES o DSA?',
    a: 'No. Comfort Visivo e Lettura Chiara sono strumenti di personalizzazione ergonomica aperti a qualsiasi studente: Quantaly non raccoglie né archivia mai diagnosi cliniche o dati sanitari (Art. 9 GDPR).',
  },
  {
    q: 'Cosa succede se mio figlio ha meno di 14 anni?',
    a: 'Prima dell’accesso Quantaly attiva una verifica dell’età conforme all’Art. 8 GDPR e all’Art. 2-quinquies del Codice Privacy italiano, richiedendo l’autorizzazione esplicita del genitore o tutore legale.',
  },
];

function sanitizeParam(raw: string | null, maxLen: number): string {
  if (!raw) return '';
  return raw.replace(/[<>"{}`]/g, '').trim().slice(0, maxLen);
}

function GenitoriPageContent() {
  const searchParams = useSearchParams();
  const studentName = sanitizeParam(searchParams.get('name'), 40);
  const schoolName = sanitizeParam(searchParams.get('school'), 80);
  const triggerParam = sanitizeParam(searchParams.get('trigger'), 24) as PlusTriggerReason | '';

  const [sliderPos, setSliderPos] = useState(55);
  const [speaking, setSpeaking] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<PlusPlanId>('annual');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activationOpen, setActivationOpen] = useState(false);
  const [parentEmail, setParentEmail] = useState('');
  const [parentName, setParentName] = useState('');
  const [activationSent, setActivationSent] = useState(false);

  const tokens = useMemo(
    () =>
      SAMPLE_BOOK_TEXT.split(/\s+/).map((w, idx) => ({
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
    const u = new SpeechSynthesisUtterance(SAMPLE_BOOK_TEXT);
    u.lang = 'it-IT';
    u.rate = 0.92;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const selectedPlan =
    QUANTALY_PLUS_PLANS.find((p) => p.id === selectedPlanId) ?? QUANTALY_PLUS_PLANS[0];

  const triggerHint =
    triggerParam === 'tutor_limit'
      ? 'Ha completato le 3 sessioni gratuite di oggi su Quantaly Tutor.'
      : triggerParam === 'pdf_full_book'
        ? 'Sta convertendo dispense complete oltre le 5 pagine con Lettura Chiara.'
        : triggerParam === 'exam_sim'
          ? 'Sta preparando le prossime verifiche con le simulazioni guidate.'
          : null;

  const handleActivationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentEmail.trim() || !parentName.trim()) return;
    setActivationSent(true);
  };

  return (
    <PublicObsidianShell activeNav="genitori">
      {/* 1. PERSONALIZED HERO */}
      <section className="pt-16 pb-16 sm:pt-24 sm:pb-24 px-5 sm:px-8">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FF6B2B]">
            Quantaly per le Famiglie{schoolName ? ` · ${schoolName}` : ''}
          </p>
          <h1 className="font-display text-4xl sm:text-6xl font-bold text-[#F5F5F7] tracking-[-0.03em] leading-[1.06] text-balance">
            {studentName
              ? `${studentName} sta studiando su Quantaly.`
              : 'Il tutor che insegna a ragionare. Non a copiare.'}
          </h1>
          <p className="text-base sm:text-xl text-[#8E8E93] max-w-2xl mx-auto leading-relaxed text-balance">
            {triggerHint ? `${triggerHint} ` : ''}
            Con Quantaly Plus offri a casa uno strumento chiaro per leggere meglio i PDF, capire gli
            esercizi di matematica passo passo e preparare le verifiche senza distrazioni né
            pubblicità.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a
              href="#piani-plus"
              className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <span>Scegli il piano Plus (96 €/anno)</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#confronto-lettura"
              className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-full bg-[#0D0E10] hover:bg-[#16171A] border border-white/[0.12] text-sm font-semibold text-[#F5F5F7] flex items-center justify-center transition-colors"
            >
              Prova Lettura Chiara qui sotto
            </a>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE BEFORE / AFTER SLIDER FOR LETTURA CHIARA */}
      <section
        id="confronto-lettura"
        className="py-16 sm:py-20 px-5 sm:px-8 border-t border-white/[0.06]"
      >
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
                Provalo con i tuoi occhi
              </p>
              <h2 className="font-display text-3xl font-bold text-[#F5F5F7] tracking-tight text-balance">
                Trascina il cursore: da pagina fitta a Lettura Chiara.
              </h2>
            </div>
            <button
              type="button"
              onClick={toggleVoice}
              className="min-h-[42px] px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-[#F5F5F7] flex items-center gap-2 transition-colors self-start sm:self-auto"
            >
              {speaking ? (
                <>
                  <VolumeX className="w-4 h-4 text-[#FF6B2B]" /> Ferma ascolto vocale
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-[#FF6B2B]" /> Ascolta la voce di studio
                </>
              )}
            </button>
          </div>

          <div className="bg-[#0D0E10] border border-white/[0.1] rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#050506] min-h-[220px] sm:min-h-[200px]">
              {/* Base Layer: Standard Dense Textbook */}
              <div className="p-6 sm:p-8">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6E77] mb-3">
                  Prima · PDF scolastico standard
                </p>
                <p className="text-[13px] leading-[1.38] tracking-tight text-[#71717A] font-serif text-justify">
                  {SAMPLE_BOOK_TEXT}
                </p>
              </div>

              {/* Clipped Overlay Layer: Lettura Chiara */}
              <div
                className="absolute inset-0 bg-[#121418] p-6 sm:p-8 pointer-events-none"
                style={{ clipPath: `inset(0 0 0 ${100 - sliderPos}%)` }}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FF6B2B] mb-3">
                  Dopo · Lettura Chiara Quantaly
                </p>
                <p className="text-base sm:text-lg leading-[1.95] tracking-[0.04em] font-lexend text-left">
                  {tokens.map((tok) => (
                    <span key={tok.id} className="inline-block mr-[0.4em]">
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
              </div>

              {/* Vertical Divider Indicator */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#FF6B2B]"
                style={{ left: `${100 - sliderPos}%` }}
              />
            </div>

            <div className="flex items-center gap-4">
              <span className="text-xs text-[#8E8E93] shrink-0">Standard</span>
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Confronta testo standard e Lettura Chiara"
                className="w-full accent-[#FF6B2B] cursor-pointer"
              />
              <span className="text-xs font-semibold text-[#FF6B2B] shrink-0 flex items-center gap-1">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Lettura Chiara
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. AI GENERICA VS QUANTALY TUTOR */}
      <section className="py-16 sm:py-20 px-5 sm:px-8 border-t border-white/[0.06] bg-[#050506]">
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Metodo Socratico + Verifica Matematica
            </p>
            <h2 className="font-display text-3xl font-bold text-[#F5F5F7] tracking-tight text-balance">
              Perché è diverso da una chat AI generica.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-6 sm:p-7 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E8E93]">
                AI Generica
              </p>
              <div className="p-4 rounded-2xl bg-[#050506] border border-white/[0.06] text-xs font-mono text-[#8E8E93]">
                Studente: &ldquo;Risolvi 3x - 9 = 15&rdquo;
              </div>
              <p className="text-sm text-[#8E8E93] leading-relaxed">
                &ldquo;La soluzione è x = 8.&rdquo; Lo studente copia il risultato sul quaderno in
                due secondi, non capisce il passaggio e rischia errori di calcolo senza alcun
                controllo matematico.
              </p>
            </div>

            <div className="bg-[#121418] border border-[#FF6B2B]/40 rounded-3xl p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#FF6B2B] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Quantaly Tutor
                </p>
                <span className="text-[11px] font-medium text-emerald-400">
                  Calcolo verificato simbolicamente
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-[#050506] border border-white/[0.08] text-xs font-mono text-[#F5F5F7]">
                Studente: &ldquo;Non riesco a fare 3x - 9 = 15&rdquo;
              </div>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">
                &ldquo;Partiamo insieme: per lasciare <span className="font-mono text-white">3x</span>{' '}
                da solo a sinistra, cosa succede se aggiungi <span className="font-mono text-white">+9</span>{' '}
                a entrambi i lati? Scrivimi il passaggio e lo verifichiamo subito.&rdquo;
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. RATIONAL PRICE ANCHORING & PLANS */}
      <section id="piani-plus" className="py-16 sm:py-24 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-5xl mx-auto space-y-12">
          <div className="text-center space-y-3 max-w-2xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Un investimento trasparente
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F5F7] tracking-tight text-balance">
              Meno di tre ore di ripetizioni. Per un anno intero.
            </h2>
            <p className="text-sm text-[#8E8E93]">
              Confronto reale dei costi medi annui sostenuti dalle famiglie italiane.
            </p>
          </div>

          {/* Anchor Comparison Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-[#0D0E10] border border-white/[0.08] space-y-1">
              <p className="text-xs text-[#8E8E93]">3 ore di ripetizioni private</p>
              <p className="font-display text-2xl font-bold text-[#8E8E93] tabular-nums">
                75 – 110 €
              </p>
              <p className="text-[11px] text-[#6B6E77]">Solo per una materia e un solo mese</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#0D0E10] border border-white/[0.08] space-y-1">
              <p className="text-xs text-[#8E8E93]">Software compensativi desktop</p>
              <p className="font-display text-2xl font-bold text-[#8E8E93] tabular-nums">
                180 – 250 €
              </p>
              <p className="text-[11px] text-[#6B6E77]">Spesso vincolati a un solo PC</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#161210] border border-[#FF6B2B]/50 space-y-1">
              <p className="text-xs font-semibold text-[#FF6B2B]">Quantaly Plus Annuale</p>
              <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
                96 €/anno
              </p>
              <p className="text-[11px] text-[#CBD5E1]">IVA inclusa · 8,00 €/mese · Tutte le materie</p>
            </div>
          </div>

          {/* Plan Selector Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {QUANTALY_PLUS_PLANS.map((plan) => {
              const active = plan.id === selectedPlanId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`text-left rounded-3xl p-6 border transition-all flex flex-col justify-between space-y-5 ${
                    active
                      ? 'bg-[#141518] border-[#FF6B2B] shadow-[0_20px_60px_rgba(255,107,43,0.12)]'
                      : 'bg-[#0D0E10] border-white/[0.08] hover:border-white/[0.2]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold text-[#F5F5F7]">
                        {plan.name}
                      </span>
                      {plan.recommended && (
                        <span className="text-[11px] font-semibold text-[#FF6B2B]">Consigliato</span>
                      )}
                    </div>
                    <div>
                      <p className="font-display text-3xl font-bold text-[#F5F5F7] tabular-nums">
                        {plan.priceLabel}
                      </p>
                      <p className="text-xs text-[#8E8E93] mt-0.5">
                        {plan.monthlyEquivalent} · {plan.billingCycle}
                      </p>
                      {plan.savingsNote && (
                        <p className="text-xs text-emerald-400 mt-1.5 font-medium">
                          {plan.savingsNote}
                        </p>
                      )}
                    </div>
                    <ul className="space-y-2 text-xs text-[#CBD5E1] pt-2 border-t border-white/[0.08]">
                      {plan.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-[11px] text-[#8E8E93]">{plan.vatNotice}</p>
                </button>
              );
            })}
          </div>

          <div className="text-center space-y-3">
            <button
              type="button"
              onClick={() => {
                setActivationSent(false);
                setActivationOpen(true);
              }}
              className="min-h-[52px] px-9 py-3.5 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <span>Richiedi attivazione {selectedPlan.name} ({selectedPlan.priceLabel})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-xs text-[#8E8E93]">
              Prezzo finale IVA inclusa. Nessuna carta richiesta in fase Beta: ti avvisiamo appena il
              piano è attivo sul profilo dello studente.
            </p>
          </div>
        </div>
      </section>

      {/* 5. 3-LINE PRIVACY MANIFESTO */}
      <section className="py-12 px-5 sm:px-8 border-t border-white/[0.06] bg-[#050506]">
        <div className="max-w-4xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Manifesto Privacy per le Famiglie
            </p>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              Zero pubblicità e zero rivendita dati. Le foto degli esercizi vengono ripulite dai dati
              GPS prima di uscire dal dispositivo e non vengono salvate. Tutte le regole di sicurezza
              sono pubbliche e verificabili.
            </p>
          </div>
          <Link
            href="/trust"
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#141518] hover:bg-[#1C1E24] border border-white/[0.12] text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5 shrink-0 self-start md:self-center"
          >
            <span>Vai al Trust Center</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>

      {/* 6. ACCORDION FAQ */}
      <section className="py-16 sm:py-20 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-3xl mx-auto space-y-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] text-center">
            Domande frequenti dei genitori
          </h2>
          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1"
                  >
                    <span className="text-sm sm:text-base font-semibold text-[#F5F5F7]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#8E8E93] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#FF6B2B]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="text-sm text-[#8E8E93] leading-relaxed pt-3 pr-6">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Beta Priority Activation Modal (Zero fake card inputs) */}
      {activationOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="beta-activation-title"
        >
          <div className="w-full max-w-md bg-[#0D0E10] border border-white/[0.12] rounded-3xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
                  Attivazione Prioritaria Beta
                </p>
                <h3
                  id="beta-activation-title"
                  className="font-display text-xl font-bold text-[#F5F5F7] mt-1"
                >
                  {selectedPlan.name} · {selectedPlan.priceLabel}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActivationOpen(false)}
                aria-label="Chiudi finestra attivazione"
                className="w-9 h-9 rounded-full bg-white/[0.06] flex items-center justify-center text-[#8E8E93] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activationSent ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-2xl bg-emerald-950/35 border border-emerald-500/35 text-xs text-emerald-200 leading-relaxed">
                  Richiesta registrata per <strong>{parentEmail}</strong> ({selectedPlan.name}).
                  Nessun addebito è stato effettuato: riceverai il link ufficiale di attivazione
                  appena il checkout Stripe/PagoPA sarà aperto dal team Quantaly.
                </div>
                <button
                  type="button"
                  onClick={() => setActivationOpen(false)}
                  className="w-full min-h-[44px] rounded-full bg-white text-[#050506] text-sm font-semibold"
                >
                  Chiudi
                </button>
              </div>
            ) : (
              <form onSubmit={handleActivationSubmit} className="space-y-4">
                <p className="text-xs text-[#8E8E93] leading-relaxed">
                  Quantaly Plus è attualmente in fase Beta prioritaria: nessun dato di carta viene
                  chiesto oggi. Lascia la tua email per prenotare la tariffa bloccata{' '}
                  <strong className="text-[#F5F5F7]">{selectedPlan.priceLabel}</strong> (IVA inclusa).
                </p>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">Nome del genitore</label>
                  <input
                    type="text"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="Es. Laura Bianchi"
                    className="w-full bg-[#050506] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">Email del genitore</label>
                  <input
                    type="email"
                    required
                    value={parentEmail}
                    onChange={(e) => setParentEmail(e.target.value)}
                    placeholder="genitore@email.it"
                    className="w-full bg-[#050506] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold transition-colors"
                >
                  Prenota attivazione senza carta
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </PublicObsidianShell>
  );
}

export default function GenitoriPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#000000] text-[#8E8E93] flex items-center justify-center text-sm">
          Caricamento pagina famiglie...
        </div>
      }
    >
      <GenitoriPageContent />
    </Suspense>
  );
}
