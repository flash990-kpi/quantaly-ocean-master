'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  ShieldCheck,
  FileDown,
  Accessibility,
  Lock,
  CheckCircle2,
  ArrowRight,
  BookOpen,
} from 'lucide-react';
import PublicObsidianShell from '@/components/layout/PublicObsidianShell';

export default function ScuolePage() {
  const [schoolName, setSchoolName] = useState('');
  const [miurCode, setMiurCode] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Dirigente Scolastico');
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanMiur = miurCode.trim().toUpperCase();
    if (!schoolName.trim()) {
      setFormError('Inserisci la denominazione dell’istituto.');
      return;
    }
    if (cleanMiur.length < 6) {
      setFormError('Inserisci un Codice Meccanografico MIUR valido (es. RMPS01000A).');
      return;
    }
    if (!email.includes('@')) {
      setFormError('Inserisci un indirizzo email istituzionale valido.');
      return;
    }
    setSubmitted(true);
  };

  return (
    <PublicObsidianShell activeNav="scuole">
      {/* Hero */}
      <section className="pt-16 pb-16 sm:pt-24 sm:pb-20 px-5 sm:px-8">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FF6B2B]">
            Quantaly School · Adozione Istituzionale
          </p>
          <h1 className="font-display text-4xl sm:text-6xl font-bold text-[#F5F5F7] tracking-[-0.03em] leading-[1.06] text-balance">
            Porta l&apos;AI sicura e l&apos;inclusione in tutta la scuola. A costo zero.
          </h1>
          <p className="text-base sm:text-xl text-[#8E8E93] max-w-2xl mx-auto leading-relaxed text-balance">
            Quantaly School è gratuito per sempre per Dirigenti, Docenti e Studenti. Si integra con
            Google Workspace for Education, isola l’istituto tramite Codice MIUR e fornisce subito
            la documentazione per il DPO.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a
              href="#richiesta-pilota"
              className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <span>Richiedi attivazione Scuola Pilota</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="/api/compliance/dpia?schoolName=Istituto%20Scolastico&schoolCode=MIUR-PILOTA"
              download
              className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-full bg-[#0D0E10] hover:bg-[#16171A] border border-white/[0.12] text-sm font-semibold text-[#F5F5F7] flex items-center justify-center gap-2 transition-colors"
            >
              <FileDown className="w-4 h-4 text-[#FF6B2B]" />
              <span>Scarica Kit DPIA &amp; GDPR (PDF)</span>
            </a>
          </div>
        </div>
      </section>

      {/* 4 Institutional Cards */}
      <section className="py-12 sm:py-16 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <Accessibility className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              Inclusione nativa senza schedatura clinica
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Lettura Chiara e Comfort Visivo supportano la Legge 170/2010 e la Legge Stanca
              (WCAG 2.2 AA) con font leggibili, sillabazione italiana e sintesi vocale, senza mai
              raccogliere diagnosi o dati sanitari (Art. 9 GDPR).
            </p>
          </div>

          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <Building2 className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              Isolamento rigoroso per Codice Meccanografico MIUR
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Ogni istituto opera in un perimetro separato. Rubrica, aule Google Meet e chat
              scolastiche restano circoscritte agli utenti dello stesso Codice MIUR, proteggendo i
              minori da contatti esterni.
            </p>
          </div>

          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <BookOpen className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              Integrazione Google Workspace for Education
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Classroom, Drive, Calendar, Tasks, Moduli e Google Meet collegati via OAuth ufficiale
              con consenso esplicito: nessuna duplicazione di password o migrazione di archivi.
            </p>
          </div>

          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <Lock className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              Conformità GDPR, AI Act e Garante Minori
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Age Gate obbligatorio under-14 (Art. 2-quinquies D.Lgs. 196/2003), etichette di
              trasparenza AI (Art. 50 EU AI Act), zero cookie di profilazione e portabilità dati
              in formato JSON (Art. 20 GDPR).
            </p>
          </div>
        </div>
      </section>

      {/* Kit Dirigente & DPO */}
      <section className="py-12 sm:py-16 px-5 sm:px-8 border-t border-white/[0.06] bg-[#050506]">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Kit Dirigente &amp; DPO
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
              Tutta la documentazione pronta per il Collegio Docenti.
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Scarica la DPIA precompilata, consulta il Trust Center con lo schema DPA Art. 28 o
              apri l’Hub Documentazione completo.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <a
              href="/api/compliance/dpia?schoolName=Istituto%20Scolastico&schoolCode=MIUR-PILOTA"
              download
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              <FileDown className="w-4 h-4" />
              <span>DPIA &amp; Registro GDPR (PDF)</span>
            </a>
            <Link
              href="/trust"
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#141518] hover:bg-[#1C1E24] border border-white/[0.12] text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5 transition-colors"
            >
              <span>Trust Center &amp; DPA</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/docs"
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#141518] hover:bg-[#1C1E24] border border-white/[0.12] text-xs font-semibold text-[#F5F5F7] flex items-center transition-colors"
            >
              Hub Documentazione
            </Link>
          </div>
        </div>
      </section>

      {/* Pilot School Activation Request Form */}
      <section id="richiesta-pilota" className="py-16 sm:py-24 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-2xl mx-auto bg-[#0D0E10] border border-white/[0.1] rounded-3xl p-6 sm:p-9 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Attivazione Istituti · 0 €
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
              Richiedi l&apos;attivazione Scuola Pilota
            </h2>
            <p className="text-sm text-[#8E8E93]">
              Configuriamo il perimetro del tuo Codice MIUR e generiamo la DPIA personalizzata per
              il DPO del tuo istituto.
            </p>
          </div>

          {submitted ? (
            <div className="p-5 rounded-2xl bg-emerald-950/35 border border-emerald-500/35 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                <span>Richiesta Scuola Pilota registrata</span>
              </div>
              <p className="text-xs text-emerald-100/90 leading-relaxed">
                Istituto: <strong>{schoolName}</strong> · Codice MIUR:{' '}
                <strong className="font-mono">{miurCode.toUpperCase()}</strong> · Referente:{' '}
                <strong>{role}</strong> ({email}). Puoi scaricare subito la DPIA precompilata con i
                dati del tuo istituto:
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href={`/api/compliance/dpia?schoolName=${encodeURIComponent(
                    schoolName
                  )}&schoolCode=${encodeURIComponent(
                    miurCode.trim().toUpperCase()
                  )}&dpoEmail=${encodeURIComponent(email)}`}
                  download
                  className="min-h-[42px] px-4 py-2 rounded-full bg-white text-[#050506] text-xs font-semibold inline-flex items-center gap-2"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Scarica DPIA di {miurCode.toUpperCase()}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#141518] border border-white/[0.12] text-xs font-medium text-[#CBD5E1]"
                >
                  Modifica dati
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <p
                  role="alert"
                  className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/35 text-xs text-rose-200"
                >
                  {formError}
                </p>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#CBD5E1]">
                  Denominazione Istituto Scolastico
                </label>
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="Es. Liceo Scientifico Statale G. Galilei"
                  className="w-full bg-[#050506] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">
                    Codice Meccanografico MIUR
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={16}
                    value={miurCode}
                    onChange={(e) => setMiurCode(e.target.value.toUpperCase())}
                    placeholder="Es. RMPS01000A"
                    className="w-full bg-[#050506] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">Ruolo</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full bg-[#050506] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  >
                    <option value="Dirigente Scolastico">Dirigente Scolastico</option>
                    <option value="Animatore Digitale">Animatore Digitale</option>
                    <option value="Referente Inclusione / BES">Referente Inclusione / BES</option>
                    <option value="DPO / RPD di Istituto">DPO / RPD di Istituto</option>
                    <option value="Docente">Docente</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#CBD5E1]">
                  Email istituzionale (@istruzione.it o dominio scolastico)
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="dirigente@istituto.edu.it"
                  className="w-full bg-[#050506] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold transition-colors"
              >
                Invia richiesta e prepara la DPIA dell&apos;istituto
              </button>
            </form>
          )}
        </div>
      </section>
    </PublicObsidianShell>
  );
}
