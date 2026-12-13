import type {
  AuroraPresetId,
  LegalPolicyDocument,
  MarketplaceItem,
  NeuroSettings,
} from '@/types';

export const APP_LOGO_PATH = '/pwa-192.png';
export const APP_VERSION = 'v2.6';
export const DEFAULT_SCHOOL_NAME = 'ITT Informatico Marconi';
export const PRIMARY_OWNER_EMAIL = 'quantalyarchitect@gmail.com';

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
  readingLineMask: false,
  colorOverlay: 'none',
  reducedMotion: false,
  focusHighlight: false,
  aiFontName: 'Standard Chiaro',
  auroraEnabled: true,
  auroraPreset: 'obsidian-copper',
  auroraPrimaryColor: '#FF6B2B',
  auroraSecondaryColor: '#38BDF8',
  auroraScale: 100,
  auroraIntensity: 48,
};

export const DEFAULT_LEGAL_POLICY: LegalPolicyDocument = {
  title: 'Informativa sulla Privacy e Cookie Policy di Quantaly',
  version: '2.6',
  effectiveDate: '2026-12-13',
  summary:
    'Quantaly tutela la riservatezza di studenti, docenti e istituti scolastici in conformità al Regolamento UE 2016/679 (GDPR). Questa pagina descrive quali dati vengono trattati, come funziona la crittografia End-to-End (E2EE) e come gestire le preferenze sui cookie.',
  privacySections: [
    {
      id: 'p-1',
      heading: '1. Titolare del trattamento e finalità didattiche',
      body: 'Il trattamento dei dati personali è finalizzato esclusivamente all’erogazione dei servizi didattici della piattaforma Quantaly: sincronizzazione con Google Workspace for Education (Classroom, Calendar, Tasks, Drive, Meet e Forms), personalizzazione dell’accessibilità BES/DSA, partecipazione ai Quantaly Awards e gestione del Marketplace scolastico.',
    },
    {
      id: 'p-2',
      heading: '2. Integrazione con l’ecosistema Google Workspace',
      body: 'Quando colleghi il tuo account Google Workspace, i token di accesso OAuth vengono mantenuti esclusivamente nella sessione attiva del browser per interrogare le API ufficiali Google richieste dall’utente. Quantaly non vende, non cede a terzi e non utilizza i dati di Google Workspace per finalità pubblicitarie o di profilazione commerciale.',
    },
    {
      id: 'p-3',
      heading: '3. Chat Crittografata End-to-End (E2EE Zero-Knowledge)',
      body: 'I messaggi inviati nella sezione Chat E2EE sono cifrati localmente sul dispositivo del mittente tramite scambio chiavi ECDH P-256, derivazione HKDF-SHA-256 e cifratura autenticata AES-256-GCM. Sul database Firestore viene archiviato esclusivamente il testo cifrato; le chiavi private non lasciano mai il dispositivo dell’utente.',
    },
    {
      id: 'p-4',
      heading: '4. Diritti dell’interessato (Artt. 15–22 GDPR)',
      body: 'Ogni utente può richiedere in qualsiasi momento l’accesso, la rettifica, la portabilità o la cancellazione dei propri dati personali, nonché revocare i consensi concessi o disconnettere l’accesso Google dalle impostazioni di sicurezza del proprio Account Google.',
    },
  ],
  cookieSections: [
    {
      id: 'c-1',
      heading: 'Cosa sono i cookie e l’archiviazione locale',
      body: 'Quantaly utilizza cookie tecnici essenziali e meccanismi di archiviazione locale del browser (localStorage, IndexedDB e Cache API PWA) per garantire il funzionamento dell’autenticazione, l’accesso offline e il salvataggio immediato delle impostazioni BES/DSA e dell’Aurora Boreale.',
    },
    {
      id: 'c-2',
      heading: 'Nessun cookie pubblicitario o di tracciamento di terze parti',
      body: 'La piattaforma non installa cookie di profilazione pubblicitaria, pixel di retargeting o tracker analitici invasivi. Puoi modificare le tue preferenze o svuotare la cache offline in qualsiasi momento dalla scheda Preferenze Cookie o dal tuo Profilo.',
    },
  ],
  cookieTable: [
    {
      id: 'c-auth',
      name: 'Firebase Auth Session (IndexedDB)',
      category: 'Essenziali',
      purpose: 'Mantiene attiva in sicurezza la sessione utente autenticata.',
      duration: 'Fino alla disconnessione',
    },
    {
      id: 'c-consent',
      name: 'quantaly_cookie_consent',
      category: 'Essenziali',
      purpose: 'Memorizza le scelte dell’utente relative al consenso cookie.',
      duration: '12 mesi (localStorage)',
    },
    {
      id: 'c-bes',
      name: 'quantaly_aurora_prefs & BES/DSA',
      category: 'Preferenze BES/DSA',
      purpose: 'Conserva font accessibili, contrasti, filtri Irlen e impostazioni Aurora Boreale.',
      duration: 'Persistente (localStorage)',
    },
    {
      id: 'c-pwa',
      name: 'quantaly-pwa-cache (Service Worker)',
      category: 'Essenziali',
      purpose: 'Consente l’avvio rapido come PWA e la schermata di supporto offline.',
      duration: 'Gestito dal Service Worker (svuotabile)',
    },
    {
      id: 'c-workspace',
      name: 'Google Workspace OAuth (in-memory)',
      category: 'Workspace & Media',
      purpose: 'Consente l’accesso autorizzato a Classroom, Calendar, Tasks, Drive e Meet.',
      duration: 'Solo sessione attiva',
    },
  ],
  updatedAt: '2026-12-13T00:00:00.000Z',
  updatedBy: PRIMARY_OWNER_EMAIL,
};

export const INITIAL_MARKETPLACE_ITEMS: MarketplaceItem[] = [
  {
    id: 'mp-1',
    title: 'Mappa Concettuale Fisica Quantistica & Dualismo',
    author: 'Prof. L. Lombardo',
    authorUid: 'teacher-1',
    school: 'ITT Marconi',
    subject: 'Fisica',
    priceQnt: 50,
    rating: 4.9,
    reviewsCount: 18,
    description: 'Mappa concettuale ad alta leggibilità con font OpenDyslexic integrato.',
    type: 'mindmap',
    previewText: 'Concetti chiave: Fotoni, Equazione di Schrödinger, Principio di Indeterminazione.',
    pdfFileSize: '2.4 MB',
    verifiedByPeer: true,
  },
  {
    id: 'mp-2',
    title: 'Template Studio Google Drive & Note Sincronizzate',
    author: 'Marco Rossi',
    authorUid: 'student-1',
    school: 'Liceo Scientifico Galileo',
    subject: 'Informatica',
    priceQnt: 80,
    rating: 5.0,
    reviewsCount: 24,
    description: 'Template di appunti ottimizzati per la sintesi vocale e scomposizione compiti.',
    type: 'notes',
    previewText: 'Struttura a moduli con pause forzate di 30s per il bilanciamento cognitivo.',
    pdfFileSize: '1.8 MB',
    verifiedByPeer: true,
  },
];
