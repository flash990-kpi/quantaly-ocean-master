import { NextRequest, NextResponse } from 'next/server';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function winAnsiSafe(text: string): string {
  return text
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');
}

/**
 * Compliance-as-Code DPIA (Art. 35 GDPR), Registro Art. 30 & FRIA Alignment (Art. 27(4) EU AI Act)
 * Generates a ready-to-sign institutional PDF for Italian schools (Quantaly v3.1).
 */
export async function GET(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'compliance-dpia-pdf',
    maxRequests: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste DPIA. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const schoolName = winAnsiSafe(
      (searchParams.get('schoolName') || 'Istituto Scolastico Partner Quantaly').slice(0, 120)
    );
    const schoolCode = winAnsiSafe(
      (searchParams.get('schoolCode') || 'DA COMPILARE (Codice Meccanografico MIUR)')
        .toUpperCase()
        .slice(0, 24)
    );
    const dpoEmail = winAnsiSafe(
      (searchParams.get('dpoEmail') || 'dpo@istituto.edu.it').slice(0, 120)
    );
    const generatedDate = new Date().toLocaleDateString('it-IT', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Rome',
    });

    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(`DPIA, FRIA & Registro GDPR v3.1 - ${schoolName}`);
    pdfDoc.setAuthor('Quantaly Compliance-as-Code Engine v3.1');
    pdfDoc.setSubject(
      'Valutazione Impatto Protezione Dati (Art. 35 GDPR), Registro Art. 30 & Allineamento AI Act / MIM / ACN'
    );

    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const PAGE_W = 595.28;
    const PAGE_H = 841.89;
    const MARGIN = 48;
    const CONTENT_W = PAGE_W - MARGIN * 2;

    const inkDark = rgb(0.08, 0.09, 0.11);
    const inkBody = rgb(0.2, 0.22, 0.26);
    const inkMuted = rgb(0.42, 0.45, 0.5);
    const copper = rgb(0.95, 0.39, 0.14);
    const borderCol = rgb(0.84, 0.86, 0.89);

    const pages = [pdfDoc.addPage([PAGE_W, PAGE_H])];
    let page = pages[0];
    let y = PAGE_H - 48;

    const ensureSpace = (needed: number) => {
      if (y - needed < 64) {
        page = pdfDoc.addPage([PAGE_W, PAGE_H]);
        pages.push(page);
        page.drawRectangle({ x: 0, y: PAGE_H - 4, width: PAGE_W, height: 4, color: copper });
        y = PAGE_H - 54;
      }
    };

    const drawWrapped = (text: string, size: number, bold = false, color = inkBody) => {
      const f = bold ? fontBold : fontRegular;
      const words = winAnsiSafe(text).split(/\s+/).filter(Boolean);
      let line = '';
      const lines: string[] = [];
      for (const w of words) {
        const cand = line ? `${line} ${w}` : w;
        if (f.widthOfTextAtSize(cand, size) <= CONTENT_W) {
          line = cand;
        } else {
          if (line) lines.push(line);
          line = w;
        }
      }
      if (line) lines.push(line);

      for (const l of lines) {
        ensureSpace(size * 1.5);
        page.drawText(l, { x: MARGIN, y, size, font: f, color });
        y -= size * 1.48;
      }
    };

    const drawSectionHeading = (title: string) => {
      ensureSpace(36);
      y -= 8;
      page.drawRectangle({ x: MARGIN, y: y - 2, width: 3, height: 14, color: copper });
      page.drawText(winAnsiSafe(title), {
        x: MARGIN + 10,
        y,
        size: 11.2,
        font: fontBold,
        color: inkDark,
      });
      y -= 18;
    };

    // Cover Header Banner (Page 1)
    page.drawRectangle({ x: 0, y: PAGE_H - 138, width: PAGE_W, height: 138, color: rgb(0.05, 0.055, 0.065) });
    page.drawRectangle({ x: 0, y: PAGE_H - 142, width: PAGE_W, height: 4, color: copper });

    page.drawText('QUANTALY EDTECH OS v3.1 - COMPLIANCE-AS-CODE (CORPUS EDTECH ITALIA)', {
      x: MARGIN,
      y: PAGE_H - 40,
      size: 8.3,
      font: fontBold,
      color: copper,
    });
    page.drawText('DPIA (Art. 35 GDPR), Registro Art. 30 & Allineamento AI Act / MIM / ACN', {
      x: MARGIN,
      y: PAGE_H - 66,
      size: 14.5,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(winAnsiSafe(`Istituto Titolare: ${schoolName}  |  Tenant MIUR: ${schoolCode}`), {
      x: MARGIN,
      y: PAGE_H - 94,
      size: 9.4,
      font: fontRegular,
      color: rgb(0.84, 0.86, 0.9),
    });
    page.drawText(winAnsiSafe(`Generato il: ${generatedDate}  |  Contatto DPO/RPD: ${dpoEmail}`), {
      x: MARGIN,
      y: PAGE_H - 114,
      size: 8.8,
      font: fontRegular,
      color: rgb(0.66, 0.69, 0.74),
    });

    y = PAGE_H - 168;

    drawSectionHeading('1. Ruoli Privacy, Base Giuridica e Tutela Minori (GDPR, D.Lgs. 196/2003, MIM 2025)');
    drawWrapped(
      `Il presente documento supporta la DPIA (Art. 35 GDPR), il Registro dei Trattamenti (Art. 30 GDPR) e l'allineamento FRIA (Art. 27(4) Reg. UE 2024/1689, come integrato dal Reg. UE 2026/1744) per l'adozione di Quantaly v3.1 presso ${schoolName} (Codice MIUR: ${schoolCode}). Ruoli: la Scuola e Titolare del trattamento (Art. 6(1)(e) interesse pubblico scolastico) e Deployer IA; Quantaly agisce come Responsabile ex Art. 28 GDPR previa sottoscrizione di DPA con clausola zero-training (Parere EDPB 28/2024). Verifica eta minori (Art. 8 GDPR & Art. 2-quinquies D.Lgs. 196/2003, Garante Provv. 114/2023 e 755/2024): age gate obbligatorio alla soglia dei 14 anni con conferma genitoriale per under 14.`,
      9.1
    );

    drawSectionHeading('2. Minimizzazione Dati Particolari (Art. 9 GDPR) & Strumenti Compensativi (L. 170/2010)');
    drawWrapped(
      '- Preferenze visive neutre: l’interfaccia salva solo identificativi tecnici neutri (standard, high-readability, focus-assist, high-contrast) e parametri tipografici. Nessuna diagnosi clinica o certificazione sanitaria ex Art. 9 GDPR e mai richiesta o archiviata su Firestore.',
      9.0
    );
    drawWrapped(
      '- Clausola non diagnostica (Art. 3 L. 170/2010): gli strumenti compensativi digitali (font OpenDyslexic/Lexend/Atkinson, sillabazione italiana, Bionic Reading, sintesi vocale, filtri Irlen, riconversione PDF locale) supportano il PDP ai sensi dell’Art. 5(2)(b) L. 170/2010 e Dir. MIUR 27/12/2012 senza sostituire la valutazione clinica SSN/ASL.',
      9.0
    );

    drawSectionHeading('3. Governance IA (Reg. UE 2024/1689, Reg. 2026/1744, L. 132/2025, MIM 2025 & AgID 2026)');
    drawWrapped(
      '- Divieti assoluti rispettati (Art. 5(1)(f) AI Act): nessun sistema di riconoscimento emozioni, volti o categorie biometriche a scuola; nessuna profilazione psicometrica o valutazione scolastica automatizzata (Art. 22 GDPR e All. III punto 3 AI Act).',
      9.0
    );
    drawWrapped(
      '- Foto Esercizi -> Tutor Socratico (/api/ai/vision): i metadati EXIF/GPS sono rimossi sul dispositivo prima della trasmissione via <canvas>, l’immagine e elaborata solo in RAM senza archiviazione su server, e il sistema rifiuta qualsiasi immagine contenente volti o documenti (biometricRefusal).',
      9.0
    );
    drawWrapped(
      '- Flashcard AI & Spaced Repetition SM-2 (/api/ai/flashcards): autovalutazione personale strettamente locale (quantaly_flashcards_v1_{uid}), mai condivisa con i docenti ne usata per voti (esclusa dall’Alto Rischio All. III punto 3 AI Act).',
      9.0
    );
    drawWrapped(
      '- Redazione PII & Verifica Matematica Deterministica: ogni prompt verso LLM esterni (NVIDIA NIM) attraversa src/lib/piiRedactor.ts (8 categorie PII) e src/lib/mathVerifier.ts (parser AST zero-eval). Ogni risposta espone metadati machine-readable Art. 50 AI Act (aiGenerated, aiCompliance) con supervisione umana obbligatoria (HITL).',
      9.0
    );

    drawSectionHeading('4. Sicurezza Server-Authoritative, Hardening HTTP & Isolamento MIUR (Art. 32 GDPR)');
    drawWrapped(
      '- Controllo server-side: le transazioni Crediti QNT, acquisti/pubblicazioni Archivio di Classe (con deduplicazione SHA-256 e shard distribuiti) e classifica Quantaly Awards sono eseguite esclusivamente lato server tramite Firebase Admin SDK previa verifica crittografica del Firebase ID Token; Cloud Firestore Enterprise e protetto da Firestore Security Rules v3.1 (con catch-all deny) e Realtime Database sigillato (.read/.write: false).',
      9.0
    );
    drawWrapped(
      '- Isolamento MIUR, Messaggi Protetti & Hardening HTTP: rubrica utenti, aule Meet e chat scolastiche sono segmentate tramite miurCode. I Messaggi Protetti impiegano ECDH P-256 effimero (Forward Secrecy) e AES-256-GCM con chiavi non-estraibili sul dispositivo. L’host applicativo (next.config.ts / vercel.json) applica HSTS (2 anni), X-Content-Type-Options: nosniff, COOP, Referrer-Policy e Permissions-Policy.',
      9.0
    );

    drawSectionHeading('5. Cookie (Garante 231/2021), Accessibilita (L. 4/2004 / EAA), Trasparenza & Portabilita');
    drawWrapped(
      '- Cookie Banner conforme Provv. 231/2021: opt-in puro (checkbox facoltative deselezionate di default), comando X in alto a destra con avviso mantenimento tecnici essenziali, parita grafica tra Solo essenziali e Accetta tutti, finestra di non reiterazione 6 mesi (180 gg) e controllo permanente Rivedi scelte cookie (Art. 7(3) GDPR). Documentazione pubblica sempre accessibile su /trust e /privacy.',
      9.0
    );
    drawWrapped(
      '- Accessibilita, Portabilita & Separazione B2G/B2C: skip-link da tastiera (WCAG 2.2 AA / L. 4/2004 / D.Lgs. 82/2022) e pulsante 1-click "Esporta i miei dati (JSON)" in Profilo (Art. 20 GDPR / CAD / ACN IP.PO-01). Quantaly School e gratuito (0 EUR) per gli istituti; eventuali piani famiglia Quantaly Plus (/genitori) operano in regime B2C separato con prezzi trasparenti IVA inclusa (Codice del Consumo / AGCM).',
      9.0
    );

    drawSectionHeading('6. Trasferimenti Extra-UE & Prerequisiti Infrastrutturali Esterni (ACN Det. 21007/2024)');
    drawWrapped(
      'Sub-responsabili tecnici: Google/Firebase (Beta in europe-west2, target PA europe-west8 Milano), Vercel (regione EU cdg1), NVIDIA NIM (DPF Art. 45 / SCC Art. 46 GDPR con redazione PII a monte). Per l’esercizio istituzionale nella PA scolastica sono richiesti quali prerequisiti infrastrutturali esterni: (a) variabile FIREBASE_SERVICE_ACCOUNT_KEY configurata in produzione; (b) migrazione database Firestore in regione UE dedicata (europe-west8 Milano, ACN PR.DS-01); (c) qualifica Cloud ACN QC1/QC2 e certificazioni ISO 9001 + ISO/IEC 27001/27017/27018; (d) firma DPA Art. 28; (e) verifica Google CASA per scope OAuth restricted.',
      9.0
    );

    // Signature Block
    ensureSpace(110);
    y -= 12;
    page.drawRectangle({
      x: MARGIN,
      y: y - 82,
      width: CONTENT_W,
      height: 82,
      borderColor: borderCol,
      borderWidth: 1,
      color: rgb(0.975, 0.978, 0.985),
    });
    page.drawText('VALIDAZIONE ISTITUZIONALE (DA FIRMARE DIGITALMENTE CAD / PADES)', {
      x: MARGIN + 14,
      y: y - 18,
      size: 8.2,
      font: fontBold,
      color: copper,
    });
    page.drawText('Dirigente Scolastico (Titolare / Deployer IA): ____________________________', {
      x: MARGIN + 14,
      y: y - 44,
      size: 8.8,
      font: fontRegular,
      color: inkDark,
    });
    page.drawText('Responsabile Protezione Dati (RPD / DPO): _______________________________', {
      x: MARGIN + 14,
      y: y - 66,
      size: 8.8,
      font: fontRegular,
      color: inkDark,
    });

    // Footers
    pages.forEach((p, idx) => {
      p.drawLine({
        start: { x: MARGIN, y: 40 },
        end: { x: PAGE_W - MARGIN, y: 40 },
        thickness: 0.5,
        color: borderCol,
      });
      p.drawText(winAnsiSafe(`Quantaly v3.1 · DPIA, FRIA & Registro GDPR · ${schoolCode}`), {
        x: MARGIN,
        y: 26,
        size: 7.5,
        font: fontRegular,
        color: inkMuted,
      });
      const label = `Pagina ${idx + 1} di ${pages.length}`;
      const lw = fontBold.widthOfTextAtSize(label, 7.5);
      p.drawText(label, {
        x: PAGE_W - MARGIN - lw,
        y: 26,
        size: 7.5,
        font: fontBold,
        color: inkDark,
      });
    });

    const bytes = await pdfDoc.save();
    const safeSlug = schoolCode.replace(/[^A-Z0-9_-]/gi, '').slice(0, 16) || 'ISTITUTO';

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        ...rl.headers,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Quantaly_DPIA_GDPR_v3.1_${safeSlug}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Errore generazione DPIA PDF';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
