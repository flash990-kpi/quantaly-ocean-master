# OBIETTIVO: GENERAZIONE DEL FASCICOLO MASTER LEGALE-TECNICO INTEGRALE PER VALIDAZIONE AVVOCATO (QUANTALY v3.1)

Crea un singolo documento esaustivo, strutturato con rigore notarile e forense, salvandolo nel repository come docs/FASCICOLO_LEGALE_TECNICO_AVVOCATO_QUANTALY_v3.1.md (e predisponi se necessario una vista o script di esportazione PDF pulito).

Il documento deve essere talmente completo, analitico e auto-consistente che un avvocato esperto in GDPR, Diritto Scolastico/PA e EU AI Act possa leggerlo da solo e disporre di OGNI singolo dettaglio tecnico, architetturale, di flusso dati, di sicurezza e normativo necessario per validare, emendare e controfirmare l'intera piattaforma Quantaly v3.1, senza dover aprire il codice sorgente.

Ispeziona realmente tutti i file del progetto (firestore.rules, src/lib/*, src/services/*, src/app/api/*, src/components/legal/*, src/components/features/legal/*, WelcomeScreen.tsx, AccessibilitySettingsView.tsx, ProfileSettings.tsx, package.json, .env.example) e incrociali con tutte le 14 fonti normative presenti in CORPUS_EDTECH_ITALIA_COMPLETO.pdf. NON usare segnaposto generici: estrai i nomi reali delle collezioni, dei campi, delle chiavi storage, degli endpoint API, dei moduli crittografici e degli articoli di legge.

## STRUTTURA OBBLIGATORIA DEL DOCUMENTO (TUTTE LE 11 SEZIONI)

## SEZIONE 1 — SCHEDA IDENTIFICATIVA DEL SISTEMA & ARCHITETTURA TECNICA

Identità del Sistema: Quantaly v3.1 (PWA EdTech Local-First, Server-Authoritative, Zero-Trust E2EE).

Stack Tecnologico Reale: Framework (Next.js / React / TypeScript), Database (Cloud Firestore & regole v3.1), Autenticazione (Firebase Auth + Admin SDK), Storage Locale (IndexedDB Vault, localStorage, sessionStorage, Cookie), Moduli Crittografici (cryptoE2E.ts, Web Crypto API ECDH P-256 + AES-256-GCM), Motore AI Ibrido (piiRedactor.ts, provider LLM esterni / locali), Generazione Documentale (pdf-lib / DPIA PDF).

Modello di Governance Giuridica (Doppio Regime):

- Scenario A — Fase Beta / Uso Consumer B2C: Soggetto sviluppatore/titolare (con chiara distinzione operativa pre-costituzione societaria vs post-costituzione Srl), finalità di test tecnico e uso didattico individuale.
- Scenario B — Adozione Istituzionale B2G (Scuola Pubblica / Paritaria): Istituto Scolastico = Titolare del trattamento (Art. 4(7) GDPR); Soggetto gestore di Quantaly = Responsabile del trattamento (Art. 28 GDPR), con isolamento multi-tenant rigido basato su Codice Meccanografico MIUR (miurCode, fallback 'BETA-SANDBOX').

## SEZIONE 2 — INVENTARIO ANALITICO COMPLETO DEI DATI TRATTATI (DATA MAPPING RIGA PER RIGA)

Costruisci una Master Data Table che elenchi OGNI singolo dato raccolto, generato o memorizzato dall'applicazione, suddiviso per collezione Firestore e archivio client-side (users/{uid}, user_codes/{code}, e2ee_chats/{pairId}/messages, users/{uid}/e2ee_contacts, marketplace_items, marketplace_contents, marketplace_content_hashes, users/{uid}/purchases, users/{uid}/transactions, users/{uid}/awards, awards_leaderboard, meet_rooms, chat_messages, user_invites, global_quizzes, legal_documents, legal_config, più tutte le chiavi di IndexedDB, localStorage, sessionStorage e Cookie).

Per CIASCUN campo/dato, specifica in colonne dedicate:

- Nome esatto del campo / chiave e collezione / storage
- Categoria di dato (Comune identificativo, Accademico/Didattico, Tecnico/Log, Crittografico, Preferenza visiva compensativa ex Art. 9 minimizzata, Economico-virtuale $QNT)
- Finalità specifica del trattamento (a cosa serve esattamente nel flusso dell'app)
- Base giuridica esatta (Art. 6(1)(a), (b), (c), (e), (f) GDPR; Art. 8 GDPR & Art. 2-quinquies D.Lgs. 196/2003 per minori; Art. 9(2)(a)/(g) ove rilevante)
- Dove risiede fisicamente (Client Browser/IndexedDB/RAM vs Server Serverless vs Cloud Firestore + region UE prevista europe-west8 / europe-west1 vs eventuali chiamate API esterne)
- Periodo di conservazione (Data Retention) e meccanismo di cancellazione (es. durata sessione, 180 giorni per cookie, fino a revoca/cancellazione account, cancellazione immediata su richiesta)
- Chi può accedervi (Regola esatta da firestore.rules v3.1 + eventuale accesso Server Admin SDK)

## SEZIONE 3 — FLUSSI DI TRATTAMENTO, SUB-RESPONSABILI E TRASFERIMENTI EXTRA-UE (ARTT. 28, 44–49 GDPR)

Mappa dettagliata di ogni flusso dati in ingresso, elaborazione, transito e uscita:

- Flusso Autenticazione & Age Gate (WelcomeScreen.tsx -> Firebase Auth -> Firestore users/{uid})
- Flusso AI Socratica & Moderazione (Client -> /api/ai e /api/moderation -> piiRedactor.ts -> Provider LLM esterno -> risposta con metadati Art. 50 AI Act)
- Flusso Chat E2EE Zero-Trust (cryptoE2E.ts -> ECDH P-256 non estraibile in IndexedDB -> AES-256-GCM effimero -> e2ee_chats/{pairId})
- Flusso Marketplace & Vault PDF (POST /api/marketplace/publish e /buy -> SHA-256 dedup -> marketplace_contents -> IndexedDB Vault -> Neuro-Semantic Reflow)
- Flusso Quantaly Awards (GET/POST /api/awards/wall -> matchToken AES-256-GCM -> calcolo server-side -> awards_leaderboard)

Elenco completo dei Sub-responsabili tecnici (Google Cloud / Firebase, Vercel o host serverless, Provider AI/NVIDIA NIM, Cloudflare R2 / Upstash Redis come prerequisiti di produzione), con indicazione della sede legale, del ruolo GDPR, delle garanzie di trasferimento Extra-UE (EU-U.S. Data Privacy Framework ex Art. 45 GDPR e Clausole Contrattuali Tipo - SCC ex Art. 46 GDPR), delle clausole Zero-Data-Retention / No-Training e dei link alle relative DPA.

## SEZIONE 4 — TUTELA DEI MINORI E AGE GATE (ART. 8 GDPR & ART. 2-QUINQUIES D.LGS. 196/2003)

Analisi puntuale dell'implementazione tecnica in WelcomeScreen.tsx (soglia dei 14 anni nell'ordinamento italiano, blocco preventivo sia su Google OAuth sia su Email/Password per utenti < 14 anni privi di dichiarazione di consenso/autorizzazione del titolare della responsabilità genitoriale, campi salvati ageBracket, parentalConsentDeclared, ageVerifiedAt).

Evidenziazione chiara per l'avvocato dei limiti giuridici dell'autodichiarazione digitale (recital 38 & Art. 8(2) GDPR: "ogni modo ragionevole in considerazione delle tecnologie disponibili") e delle eventuali clausole contrattuali da inserire nei Termini di Servizio e nella delega scolastica.

## SEZIONE 5 — TRATTAMENTO PROFILI VISIVI COMPENSATIVI E NORMATIVA BES/DSA (ART. 9 GDPR, L. 170/2010, DIR. BES 2012)

Dimostrazione tecnica e giuridica del perché i profili visivi (standard, high-readability, focus-assist, high-contrast) in NeuroSettings e AccessibilitySettingsView.tsx applicano il principio di minimizzazione e privacy by design (Art. 5(1)(c) e Art. 25 GDPR) evitando la raccolta di diagnosi cliniche (riservate al SSN/specialisti ex Art. 3 L. 170/2010), accompagnati da disclaimer espliciti nell'interfaccia e nella DPIA.

## SEZIONE 6 — DISCIPLINA COOKIE E STRUMENTI DI TRACCIAMENTO CLIENT-SIDE (PROVVEDIMENTO GARANTE 10/06/2021 & ART. 122 CODICE PRIVACY)

Censimento integrale di ogni cookie, chiave localStorage, sessionStorage e database IndexedDB realmente presente nel codice, classificato tra Strettamente Necessario / Tecnico e Funzionale / Preferenze.

Analisi dettagliata della conformità di CookieConsentBanner.tsx e LegalPolicyView.tsx: opt-in puro (false di default), pulsante X di chiusura con mantenimento dei soli tecnici, parità visiva/cromatica/dimensionale tra "Solo essenziali" e "Accetta tutti", assenza di cookie wall, scadenza consenso a 180 giorni (legalService.ts) e meccanismo persistente di revoca/modifica in un clic.

## SEZIONE 7 — CONFORMITÀ ALLA NORMATIVA SULL'INTELLIGENZA ARTIFICIALE (EU AI ACT REG. 2024/1689, REG. 2026/1744, L. 132/2025, LINEE GUIDA MIM 2025 & AGID 2026)

Classificazione del rischio AI Act: Analisi rispetto all'Allegato III, punto 3 (Istruzione e formazione professionale): dimostrazione che Quantaly non effettua valutazione automatizzata di esami, ammissioni o orientamento vincolante, operando esclusivamente come strumento di supporto didattico/compensativo sotto controllo umano (Human-in-the-Loop).

Divieto pratiche vietate (Art. 5 AI Act): Assenza di riconoscimento delle emozioni (Art. 5(1)(f)), social scoring o manipolazione subliminale.

Obblighi di trasparenza (Art. 50 AI Act & L. 132/2025): Etichette UI visibili su contenuti/riepiloghi generati da AI, metadati machine-readable nelle risposte /api/ai, verificatore matematico deterministico anti-allucinazione.

Protezione dati nei prompt (Linee Guida MIM Agosto 2025 Par. 3.2 & Linee Guida AgID 2026): Analisi del funzionamento reale di src/lib/piiRedactor.ts (regex e pattern oscurati prima dell'invio agli LLM) e divieto contrattuale di addestramento sui dati degli studenti.

## SEZIONE 8 — ACCESSIBILITÀ DIGITALE E INTEROPERABILITÀ PA (LEGGE STANCA L. 4/2004, WCAG 2.1/2.2 AA, D.LGS. 82/2022 EAA, CAD D.LGS. 82/2005)

Dettaglio delle misure tecniche implementate (skip-link da tastiera, navigazione ARIA, contrasti, target touch , sillabazione fonetica bicolore, Karaoke-TTS, export dati 1-click in formato aperto JSON ex Art. 20 GDPR e Art. 1 CAD) e stato della Dichiarazione di Accessibilità AgID.

## SEZIONE 9 — ARCHITETTURA DI SICUREZZA (ART. 32 GDPR & REGOLAMENTO ACN CLOUD PA DET. 21007/2024)

Analisi completa delle misure tecniche e organizzative (TOMs):

- Crittografia E2EE (ECDH P-256 chiavi non estraibili in IndexedDB + AES-256-GCM effimero per singolo messaggio)
- Sicurezza server-authoritative (firebaseAdmin.ts, verifica token JWT, blocco client su saldi/transazioni/classifiche/acquisti in firestore.rules v3.1)
- Anti-tampering e anti-replay (matchToken AES-256-GCM nei Quantaly Awards, deduplicazione SHA-256 nel Marketplace, rate-limiting sliding window per uid, circuit-breaker)
- Isolamento multi-tenant per Codice Meccanografico MIUR (isSameSchool())
- Procedura gestione Data Breach (Artt. 33–34 GDPR, notifica entro 72 ore) e Disaster Recovery / Backup.

## SEZIONE 10 — ANALISI NORMATIVA INTEGRALE (TUTTE LE 14 FONTI DEL CORPUS EDTECH ITALIA)

Una rassegna ragionata, articolo per articolo, su come Quantaly v3.1 adempie a ciascuna delle 14 fonti normative contenute in CORPUS_EDTECH_ITALIA_COMPLETO.pdf:

- Regolamento (UE) 2016/679 (GDPR) — Artt. 5, 6, 7, 8, 9, 12–22, 24, 25, 28, 30, 32, 33–36, 37–39, 44–49
- D.Lgs. 30 giugno 2003, n. 196 (Codice Privacy) — Artt. 2-quinquies, 2-sexies, 2-septies, 2-quaterdecies, 122
- Linee Guida Cookie Garante Privacy (Provv. n. 231 del 10/06/2021)
- Regolamento (UE) 2024/1689 (EU AI Act) — Artt. 3, 4, 5, 6, Allegato III, 14, 27(4), 50
- Regolamento (UE) 2026/1744 (Omnibus Digitale IA dell'8 luglio 2026)
- Legge 23 settembre 2025, n. 132 & D.Lgs. 7 ottobre 2026, n. 179 (Legge italiana sull'IA)
- Linee Guida MIM per l'introduzione dell'IA nelle Istituzioni Scolastiche (Agosto 2025)
- Linee Guida AgID per l'adozione dell'IA nella Pubblica Amministrazione (Novembre 2026)
- Legge 9 gennaio 2004, n. 4 (Legge Stanca)
- Linee Guida AgID sull'Accessibilità degli Strumenti Informatici (WCAG 2.1/2.2 AA) & D.Lgs. 82/2022 (EAA)
- Legge 8 ottobre 2010, n. 170 (Nuove norme in materia di disturbi specifici di apprendimento in ambito scolastico - DSA)
- Direttiva Ministeriale MIUR 27 dicembre 2012 (Bisogni Educativi Speciali - BES)
- D.Lgs. 7 marzo 2005, n. 82 (Codice dell'Amministrazione Digitale - CAD)
- Regolamento ACN Cloud per la PA (Determinazione ACN n. 21007 del 27 giugno 2024)

## SEZIONE 11 — ALLEGATI OPERATIVI PER L'AVVOCATO (BOZZE PRONTE DA VALIDARE & CHECKLIST PRE-GO-LIVE)

Testo integrale vigente di Informativa Privacy, Cookie Policy e Dichiarazione di Accessibilità estratto da DEFAULT_LEGAL_POLICY (legalService.ts).

Schema contrattuale DPA (Nomina a Responsabile del Trattamento ex Art. 28 GDPR) pronto da sottoporre ai Dirigenti Scolastici in fase di adozione B2G.

Matrice di sintesi DPIA (Art. 35 GDPR) & Registro Trattamenti (Art. 30 GDPR) + elenco esplicito delle azioni formali/infrastrutturali demandate alla fase di costituzione societaria e go-live commerciale (costituzione Srl, firma DPA, eventuale nomina DPO, region Firestore europe-west8, qualifica ACN QC1/QC2, certificazione ISO/IEC 27001).

## VINCOLI DI QUALITÀ

Scrivi in italiano giuridico-tecnico impeccabile, chiaro, preciso e privo di fuffa.

Verifica ogni dettaglio direttamente sui file reali del repository prima di scriverlo.

Conferma al termine della generazione il percorso esatto del file creato e la sua dimensione/completezza. ovviamente deve essere scaricabile da chiunque facilmente
