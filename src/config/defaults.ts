import type {
  AuroraPresetId,
  LegalPolicyDocument,
  MarketplaceItem,
  NeuroSettings,
} from '@/types';
import { SEED_MARKETPLACE_ITEMS } from '@/data/seedMarketplaceCatalog';

export const APP_LOGO_PATH = '/pwa-192.png';
export const APP_VERSION = 'v3.1';
export const DEFAULT_SCHOOL_NAME = 'ITT Informatico Marconi';
export const PRIMARY_OWNER_EMAIL = 'quantalyarchitect@gmail.com';
export const PUBLIC_PRIVACY_EMAIL =
  process.env.NEXT_PUBLIC_PRIVACY_EMAIL || 'privacy@quantaly.it';
export const PUBLIC_DPO_EMAIL =
  process.env.NEXT_PUBLIC_DPO_EMAIL || 'dpo@quantaly.it';

export interface AuroraPresetDefinition {
  id: Exclude<AuroraPresetId, 'custom'>;
  label: string;
  description: string;
  primary: string;
  secondary: string;
}

export const AURORA_PRESETS: AuroraPresetDefinition[] = [
  {
    id: 'obsidian-copper',
    label: 'Rame Ossidiana',
    description: 'Firma visiva calda Quantaly con bagliori ambra e rame',
    primary: '#FF6B2B',
    secondary: '#C2410C',
  },
  {
    id: 'arctic-teal',
    label: 'Aurora Artica',
    description: 'Onde boreali rilassanti azzurro ghiaccio e smeraldo',
    primary: '#14B8A6',
    secondary: '#38BDF8',
  },
  {
    id: 'midnight-violet',
    label: 'Notte Boreale',
    description: 'Toni indaco profondi e viola calmo per studio serale',
    primary: '#6366F1',
    secondary: '#A855F7',
  },
  {
    id: 'forest-calm',
    label: 'Quiete Smeraldo',
    description: 'Verde foresta attenuato per ridurre l’affaticamento visivo',
    primary: '#10B981',
    secondary: '#0EA5E9',
  },
];

export const DEFAULT_NEURO_SETTINGS: NeuroSettings = {
  visualProfileId: 'standard',
  dyslexicFont: false,
  fontFamily: 'default',
  contrastMode: 'glow-dark',
  fontScale: 100,
  letterSpacing: 0,
  wordSpacing: 0,
  lineHeight: 1.5,
  cognitiveFatigueDetection: true,
  audioSynthesis: true,
  ttsRate: 1.0,
  ttsPitch: 1.0,
  audioPauseDuration: 30,
  letterInversionHighlight: false,
  bionicReading: false,
  syllabification: false,
  readingLineMask: false,
  colorOverlay: 'none',
  reducedMotion: false,
  focusHighlight: false,
  aiFontName: 'Standard Chiaro',
  auroraEnabled: true,
  auroraScope: 'cards',
  auroraPreset: 'obsidian-copper',
  auroraPrimaryColor: '#FF6B2B',
  auroraSecondaryColor: '#38BDF8',
  auroraScale: 100,
  auroraIntensity: 48,
};

export const DEFAULT_LEGAL_POLICY: LegalPolicyDocument = {
  title: 'Informativa Privacy, IA, Accessibilità e Cookie Policy di Quantaly',
  version: '3.1.0',
  effectiveDate: '2026-12-13',
  summary:
    'Documento unificato redatto in linguaggio chiaro e comprensibile anche ai minori (Art. 12(1) e Cons. 58 GDPR) in conformità al GDPR (Reg. UE 2016/679), Codice Privacy italiano (D.Lgs. 196/2003), Linee Guida Cookie Garante (Provv. 231/2021), EU AI Act (Reg. UE 2024/1689 e Omnibus Reg. UE 2026/1744), L. 132/2025, Linee Guida MIM 2025 e AgID 2026, Legge Stanca (L. 4/2004), L. 170/2010 (DSA), CAD e Regolamento ACN Cloud PA (Det. 21007/2024).',
  privacySections: [
    {
      id: 'p-1',
      heading: '1. Doppio Modello di Governance: Uso Beta/Consumer vs Adozione Scolastica (Art. 6 & Art. 28 GDPR)',
      body: 'In modalità sperimentale/beta individuale (tenant BETA-SANDBOX), il gestore della piattaforma Quantaly opera come Titolare del trattamento (Art. 4(7) GDPR) su base contrattuale/consenso (Art. 6(1)(a)-(b)). In caso di adozione istituzionale da parte di una scuola italiana (identificata dal Codice Meccanografico MIUR), l’Istituzione Scolastica è l’unico Titolare del trattamento (Art. 6(1)(e) interesse pubblico scolastico) e Deployer ai sensi del Reg. UE 2024/1689 e Linee Guida MIM 2025, mentre Quantaly agisce esclusivamente quale Responsabile del trattamento ex Art. 28 GDPR previa sottoscrizione di apposito DPA con clausola vincolante di divieto di riutilizzo dei dati scolastici per addestramento modelli IA (Parere EDPB 28/2024).',
    },
    {
      id: 'p-2',
      heading: '2. Tutela dei Minori e Verifica dell’Età (Art. 8 GDPR & Art. 2-quinquies D.Lgs. 196/2003)',
      body: 'In conformità all’Art. 8 GDPR, all’Art. 2-quinquies del Codice Privacy italiano (soglia dei 14 anni), ai Provvedimenti del Garante n. 114/2023 e n. 755/2024 e al Par. 3.3 delle Linee Guida MIM 2025, l’accesso diretto autonomo è consentito a partire dai 14 anni compiuti. Per gli studenti di età inferiore ai 14 anni la registrazione e l’accesso richiedono obbligatoriamente la conferma dell’autorizzazione di chi esercita la responsabilità genitoriale (o l’attivazione tramite istituto scolastico Titolare).',
    },
    {
      id: 'p-3',
      heading: '3. Dati Particolari (Art. 9 GDPR), Strumenti Compensativi L. 170/2010 e Dir. BES 27/12/2012',
      body: 'Quantaly applica rigorosamente la minimizzazione by design (Art. 5 e Art. 25 GDPR): le impostazioni di leggibilità e comfort visivo (font OpenDyslexic, Lexend, Atkinson, filtri Irlen, sillabazione, Bionic Reading, sintesi vocale) sono memorizzate esclusivamente tramite identificativi tecnici neutri (standard, high-readability, focus-assist, high-contrast). Nessuna diagnosi clinica, certificazione DSA/BES o dato sanitario ex Art. 9 GDPR viene mai richiesto o archiviato su Firestore. Gli strumenti digitali offerti sono ausili compensativi ai sensi dell’Art. 5(2)(b) L. 170/2010 e Dir. MIUR 27/12/2012 e non sostituiscono mai la diagnosi clinica riservata al SSN/ASL (Art. 3 L. 170/2010).',
    },
    {
      id: 'p-4',
      heading: '4. Trasparenza IA, Vision senza Biometria, Flashcard SM-2 e Sorveglianza Umana (EU AI Act, Omnibus 2026/1744, L. 132/2025, MIM 2025 & AgID 2026)',
      body: 'Le funzioni assistite da IA (scomposizione compiti, sintesi trascrizioni, tutoraggio socratico da testo o fotografia di esercizi, generazione di flashcard di ripasso attivo SM-2 e moderazione di secondo livello) operano esclusivamente come supporto didattico non valutativo con supervisione umana obbligatoria (Human-in-the-Loop, Art. 14 AI Act e Par. 3.1 MIM 2025). Quantaly non effettua mai riconoscimento di emozioni, volti o categorie biometriche in aula (pratica vietata ex Art. 5(1)(f) AI Act), rimuove localmente i metadati EXIF/GPS prima dell’elaborazione stateless in RAM di foto di quaderni/esercizi e non esegue valutazioni scolastiche automatizzate (Art. 22 GDPR e All. III punto 3 AI Act: i mazzi flashcard SM-2 sono strettamente locali per autovalutazione personale). Prima di qualsiasi invocazione a modelli esterni, il server esegue una redazione deterministica automatica dei dati personali (email, codici fiscali, telefoni, IBAN, indirizzi, nomi auto-dichiarati) e verifica i calcoli con motore deterministico (mathVerifier.ts). Ogni output IA espone marcatura visibile e metadati machine-readable ai sensi dell’Art. 50(1)(2)(5) Reg. UE 2024/1689.',
    },
    {
      id: 'p-5',
      heading: '5. Sicurezza Tecnica, Isolamento MIUR e Chat E2EE Zero-Knowledge (Art. 32 GDPR)',
      body: 'Le operazioni critiche di economia scolastica ($QNT, Marketplace, Awards) sono gestite in architettura server-authoritative (Firebase Admin SDK con verifica crittografica Firebase ID Token e blocco client-side in Firestore Security Rules v3.1). Rubrica utenti, aule Meet e chat scolastiche sono logicamente isolate per tenant scolastico tramite Codice Meccanografico MIUR. La Chat E2EE cifra i messaggi sul dispositivo con ECDH P-256 effimero (Forward Secrecy), HKDF-SHA-256 e AES-256-GCM con chiavi private non-estraibili in IndexedDB.',
    },
    {
      id: 'p-6',
      heading: '6. Sub-Responsabili, Trasferimenti Extra-UE (Artt. 44–49 GDPR) e Prerequisiti ACN Cloud PA',
      body: 'L’infrastruttura utilizza sub-fornitori tecnici: Google Cloud / Firebase (autenticazione, database Firestore, integrazione facoltativa Google Workspace), Vercel (hosting applicazione) e NVIDIA NIM (inferenza LLM opzionale su prompt redatti privi di PII). I trasferimenti verso gli USA si fondano su EU-US Data Privacy Framework (Art. 45 GDPR) e Clausole Contrattuali Tipo (SCC, Art. 46 GDPR) con misure supplementari tecniche (redazione PII, cifratura E2EE). Per l’adozione nella PA scolastica italiana ai sensi del Regolamento ACN Det. 21007/2024 e del CAD (D.Lgs. 82/2005), costituiscono prerequisiti infrastrutturali esterni all’applicativo: selezione regione Firestore UE (es. europe-west8 Milano), qualifica Cloud ACN (livello QC1/QC2), certificazioni ISO 9001 e ISO/IEC 27001/27017/27018 del fornitore cloud in produzione, sottoscrizione DPA Art. 28 e audit Google CASA per scope OAuth restricted.',
    },
    {
      id: 'p-7',
      heading: '7. Dichiarazione di Accessibilità (L. 4/2004 Legge Stanca, D.Lgs. 82/2022 EAA & WCAG 2.1/2.2 AA)',
      body: 'Quantaly è progettata per garantire l’accessibilità dell’interfaccia, del banner cookie e delle informative IA (Art. 50(5) AI Act) in conformità ai criteri WCAG 2.1/2.2 livello AA: navigazione da tastiera con skip-link al contenuto principale, contrasto elevato, target tattili adeguati, assenza di dark pattern, modalità moto ridotto, filtri cromatici Irlen e riconversione PDF compensativa. Segnalazioni di accessibilità possono essere inviate al contatto del Titolare (meccanismo di feedback ex L. 4/2004).',
    },
    {
      id: 'p-8',
      heading: '8. Diritti dell’Interessato e Portabilità in Formato Aperto (Artt. 15–22 GDPR, CAD Art. 1, ACN IP.PO-01)',
      body: 'In qualsiasi momento puoi accedere ai tuoi dati, rettificarli, revocare i consensi (Art. 7(3) GDPR), esportare i tuoi dati strutturati in formato aperto JSON direttamente dalla sezione Profilo (“Esporta i miei dati JSON” — Art. 20 GDPR, CAD Art. 1 e requisito ACN IP.PO-01), richiederne la cancellazione o proporre reclamo al Garante per la Protezione dei Dati Personali (www.garanteprivacy.it).',
    },
  ],
  cookieSections: [
    {
      id: 'c-1',
      heading: 'Conformità alle Linee Guida Cookie del Garante (Provv. n. 231 del 10/06/2021)',
      body: 'Quantaly applica un approccio privacy-by-default (Art. 25(2) GDPR): alla prima visita tutte le categorie facoltative sono deselezionate (opt-in puro), i pulsanti “Solo essenziali” e “Accetta tutti” hanno identiche dimensioni e rilievo visivo, la chiusura tramite il comando “X” in alto a destra mantiene esclusivamente i cookie tecnici essenziali, e la scelta viene memorizzata per 6 mesi (180 giorni) senza reiterazione molesta (Par. 6.2 e 7.1 Provv. 231/2021). Nessuno scrolling o cookie wall è utilizzato per estorcere il consenso.',
    },
    {
      id: 'c-2',
      heading: 'Revoca e revisione delle preferenze in qualsiasi momento',
      body: 'Puoi modificare o revocare le tue scelte in qualunque momento dal link permanente “Rivedi le tue scelte sui cookie” presente nel footer dell’app, nella schermata di accesso e nella sezione Profilo, oppure svuotare la cache offline PWA dal Profilo. Quantaly non utilizza cookie pubblicitari, pixel di profilazione o tracker analitici di terze parti.',
    },
  ],
  cookieTable: [
    {
      id: 'c-auth',
      name: 'Firebase Auth Session (IndexedDB)',
      category: 'Essenziali',
      purpose: 'Mantiene autenticata in sicurezza la sessione utente (cookie/storage tecnico strettamente necessario).',
      duration: 'Fino alla disconnessione',
    },
    {
      id: 'c-consent',
      name: 'quantaly_cookie_consent (localStorage)',
      category: 'Essenziali',
      purpose: 'Memorizza le scelte sul consenso cookie dell’utente nel rispetto della finestra di non reiterazione.',
      duration: '6 mesi (180 giorni — Garante Par. 6.2)',
    },
    {
      id: 'c-e2ee',
      name: 'quantaly_e2ee_keystore_v3 (IndexedDB)',
      category: 'Essenziali',
      purpose: 'Custodisce localmente sul dispositivo le chiavi crittografiche private ECDH P-256 non-estraibili (Zero-Knowledge).',
      duration: 'Persistente sul dispositivo (cancellabile)',
    },
    {
      id: 'c-vault',
      name: 'quantaly_local_vault_v3 (IndexedDB)',
      category: 'Essenziali',
      purpose: 'Archivia localmente i PDF riconvertiti in formato accessibile per studio offline senza traffico server.',
      duration: 'Persistente sul dispositivo (svuotabile)',
    },
    {
      id: 'c-pwa',
      name: 'quantaly-pwa-cache (Service Worker Cache API)',
      category: 'Essenziali',
      purpose: 'Consente l’esecuzione come PWA installabile e la schermata di continuità offline.',
      duration: 'Gestito dal Service Worker (svuotabile)',
    },
    {
      id: 'c-flashcards',
      name: 'quantaly_flashcards_v1_{uid} (localStorage)',
      category: 'Essenziali',
      purpose: 'Conserva localmente sul dispositivo i mazzi di Flashcard AI e gli intervalli personali di ripasso SM-2 (autovalutazione non valutativa, mai trasmessa ai docenti).',
      duration: 'Persistente sul dispositivo (cancellabile in ogni momento)',
    },
    {
      id: 'c-bes',
      name: 'quantaly_aurora_prefs & Preferenze Visive (localStorage)',
      category: 'Preferenze BES/DSA',
      purpose: 'Conserva le preferenze visive neutre (font, spaziatura, contrasto, filtri Irlen, Aurora). Attivo solo con opt-in.',
      duration: 'Persistente finché non revocato',
    },
    {
      id: 'c-workspace',
      name: 'Google Workspace OAuth Token (RAM in-memory)',
      category: 'Workspace & Media',
      purpose: 'Token OAuth facoltativo tenuto esclusivamente in memoria volatile per Classroom, Calendar, Tasks, Drive e Meet.',
      duration: 'Solo sessione attiva (azzerato al ricaricamento)',
    },
  ],
  updatedAt: '2026-12-13T00:00:00.000Z',
  updatedBy: PUBLIC_PRIVACY_EMAIL,
};

export const INITIAL_MARKETPLACE_ITEMS: MarketplaceItem[] = SEED_MARKETPLACE_ITEMS;
