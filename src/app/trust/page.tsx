'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Lock,
  EyeOff,
  Building2,
  FileDown,
  ChevronDown,
  Mail,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import PublicObsidianShell from '@/components/layout/PublicObsidianShell';
import { PUBLIC_DPO_EMAIL, PUBLIC_PRIVACY_EMAIL } from '@/config/defaults';

const LEGAL_SOURCES = [
  'Regolamento (UE) 2016/679 (GDPR) — Art. 5, 6, 8, 9, 12-13, 20, 25, 28, 32, 35',
  'D.Lgs. 196/2003 (Codice Privacy) — Art. 2-quinquies (soglia 14 anni in Italia)',
  'Regolamento (UE) 2024/1689 (EU AI Act) — Art. 50 Trasparenza contenuti generati da AI',
  'Linee Guida Garante Privacy Cookie 10/06/2021 — Opt-in esplicito, parità grafica, TTL 180 giorni',
  'Legge 170/2010 & Direttiva BES — Inclusione didattica senza raccolta di diagnosi cliniche',
  'Legge 4/2004 (Legge Stanca) & WCAG 2.2 AA — Accessibilità e contrasto adattivo',
  'D.Lgs. 82/2005 (CAD) & ACN/AGID Cloud PA — Portabilità dati JSON e roadmap sovranità EU',
  'Codice del Consumo (D.Lgs. 206/2005) & AGCM — Prezzi IVA inclusa e disdetta trasparente',
];

export default function TrustCenterPage() {
  const [dpaExpanded, setDpaExpanded] = useState(false);

  return (
    <PublicObsidianShell activeNav="trust">
      {/* Hero */}
      <section className="pt-16 pb-16 sm:pt-24 sm:pb-20 px-5 sm:px-8">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FF6B2B]">
            Quantaly Trust Center
          </p>
          <h1 className="font-display text-4xl sm:text-6xl font-bold text-[#F5F5F7] tracking-[-0.03em] leading-[1.06] text-balance">
            Trasparenza verificabile. Non parole.
          </h1>
          <p className="text-base sm:text-xl text-[#8E8E93] max-w-2xl mx-auto leading-relaxed text-balance">
            Come proteggiamo i messaggi, le foto degli esercizi, i dati scolastici e i diritti dei
            minori. Spiegato in italiano chiaro, con documenti pronti per famiglie, Dirigenti e DPO.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="/api/compliance/dpia?schoolName=Verifica%20Trust%20Center&schoolCode=PUBLIC-AUDIT"
              download
              className="min-h-[46px] px-6 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              <FileDown className="w-4 h-4" />
              <span>Scarica DPIA &amp; Registro GDPR (PDF)</span>
            </a>
            <Link
              href="/privacy"
              className="min-h-[46px] px-6 py-2.5 rounded-full bg-[#0D0E10] hover:bg-[#16171A] border border-white/[0.12] text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5 transition-colors"
            >
              <span>Informativa Privacy &amp; Cookie</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4 Technical Pillars in Plain Italian */}
      <section className="py-12 sm:py-16 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <Lock className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              1. Messaggi cifrati sul dispositivo
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Le conversazioni in Messaggi Protetti usano crittografia end-to-end (ECDH P-256 +
              AES-256-GCM) con chiavi non-estraibili custodite solo sul dispositivo dell’utente. I
              server trasportano pacchetti cifrati che Quantaly non può decifrare.
            </p>
          </div>

          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <EyeOff className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              2. Foto pulite e mascheramento dati prima dell&apos;AI
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Quando uno studente fotografa un esercizio per Quantaly Tutor, il browser rimuove
              localmente tutti i metadati EXIF e GPS prima dell’invio. L’immagine viene elaborata in
              memoria e non viene salvata in modo permanente; email, telefoni e codici fiscali
              vengono oscurati automaticamente.
            </p>
          </div>

          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <Building2 className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              3. Isolamento per istituto e controlli lato server
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Le regole del database impongono che rubrica e chat scolastica siano leggibili solo
              agli utenti autenticati dello stesso Codice MIUR. Saldo Crediti QNT, punteggi Quantaly
              Awards e acquisti nell’Archivio di Classe sono validati esclusivamente lato server con
              token firmati.
            </p>
          </div>

          <div className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-7 space-y-3">
            <ShieldCheck className="w-6 h-6 text-[#FF6B2B]" />
            <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
              4. Comfort Visivo neutro senza dati sanitari
            </h2>
            <p className="text-sm text-[#8E8E93] leading-relaxed">
              Le impostazioni di Lettura Chiara (font, spaziatura, sillabazione, filtri colore) sono
              memorizzate come semplici preferenze ergonomiche non cliniche. Quantaly non chiede e
              non conserva certificazioni mediche o diagnosi DSA/BES (Art. 9 GDPR).
            </p>
          </div>
        </div>
      </section>

      {/* Legal Framework & Transparent Beta Status */}
      <section className="py-12 sm:py-16 px-5 sm:px-8 border-t border-white/[0.06] bg-[#050506]">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#F5F5F7]">
              Quadro normativo di riferimento
            </h2>
            <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
              {LEGAL_SOURCES.map((law) => (
                <li key={law} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#FF6B2B] shrink-0 mt-0.5" />
                  <span>{law}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 bg-[#0D0E10] border border-white/[0.1] rounded-3xl p-6 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Stato Infrastruttura · Trasparenza v3.1
            </p>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              In fase Beta pubblica i dati operativi sono ospitati su Cloud Firestore in regione
              europea (<span className="font-mono text-white">europe-west2</span>, Londra) con
              cifratura a riposo e in transito (TLS/HSTS). Prima delle convenzioni PA in produzione
              è pianificata la migrazione dedicata su regione EU/Italia (
              <span className="font-mono text-white">europe-west8</span>, Milano) e la revisione
              legale esterna definitiva dei contratti DPA.
            </p>
            <div className="pt-3 border-t border-white/[0.08] space-y-2 text-xs text-[#8E8E93]">
              <p className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>
                  Privacy: <strong className="text-[#F5F5F7]">{PUBLIC_PRIVACY_EMAIL}</strong>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>
                  DPO / RPD: <strong className="text-[#F5F5F7]">{PUBLIC_DPO_EMAIL}</strong>
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Expandable Schema DPA Art. 28 */}
      <section className="py-12 sm:py-16 px-5 sm:px-8 border-t border-white/[0.06]">
        <div className="max-w-4xl mx-auto bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-6 sm:p-8">
          <button
            type="button"
            onClick={() => setDpaExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-4 text-left"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
                Per Dirigenti &amp; DPO
              </p>
              <h2 className="font-display text-xl font-bold text-[#F5F5F7] mt-1">
                Schema Nomina Responsabile del Trattamento (DPA · Art. 28 GDPR)
              </h2>
            </div>
            <ChevronDown
              className={`w-5 h-5 text-[#8E8E93] transition-transform shrink-0 ${
                dpaExpanded ? 'rotate-180 text-[#FF6B2B]' : ''
              }`}
            />
          </button>

          {dpaExpanded && (
            <div className="mt-6 pt-6 border-t border-white/[0.08] space-y-4 text-sm text-[#CBD5E1] leading-relaxed">
              <p>
                <strong>Oggetto e Ruoli:</strong> L’Istituto Scolastico agisce in qualità di
                Titolare del Trattamento (Art. 4.7 GDPR) per gli account scolastici del proprio
                perimetro MIUR; Quantaly opera quale Responsabile del Trattamento (Art. 28 GDPR)
                esclusivamente per l’erogazione degli strumenti didattici e inclusivi.
              </p>
              <p>
                <strong>Misure Tecniche e Organizzative (Art. 32 GDPR):</strong> Autenticazione
                OAuth/Firebase verificata, isolamento multi-tenant per Codice MIUR, crittografia
                end-to-end dei messaggi diretti, rimozione client-side EXIF/GPS, mascheramento PII
                server-side prima delle chiamate AI e header HTTP di sicurezza (HSTS, CSP frame
                protection, Referrer-Policy, Permissions-Policy).
              </p>
              <p>
                <strong>Sub-responsabili ed Esercizio dei Diritti:</strong> Elenco sub-responsabili
                cloud/AI aggiornato nel Fascicolo Legale v3.1. Portabilità immediata in formato JSON
                dal profilo utente (Art. 20 GDPR) e cancellazione garantita entro 30 giorni dalla
                richiesta a <strong className="text-white">{PUBLIC_PRIVACY_EMAIL}</strong>.
              </p>
              <div className="pt-2">
                <Link
                  href="/docs"
                  className="text-xs font-semibold text-[#FF6B2B] hover:text-[#FF7E45] inline-flex items-center gap-1.5"
                >
                  <span>Apri il Fascicolo Legale v3.1 completo nell&apos;Hub Documentazione</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </PublicObsidianShell>
  );
}
