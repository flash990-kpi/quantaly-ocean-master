import crypto from 'crypto';
import { getAdminDb, getConfiguredDatabaseId, getConfiguredProjectId, isAdminFirestoreConfigured } from '@/lib/firebaseAdmin';
import { DEFAULT_LEGAL_POLICY } from '@/config/defaults';
import { SEED_MARKETPLACE_ITEMS } from '@/data/seedMarketplaceCatalog';

export interface FirestoreBootstrapReport {
  projectId: string;
  databaseId: string;
  alreadyInitialized: boolean;
  seededLegalPolicy: boolean;
  seededMarketplaceItems: number;
  seededGlobalQuizzes: number;
}

const STARTER_GLOBAL_QUIZZES = [
  {
    id: 'seed-quiz-matematica-derivate',
    title: 'Calcolo Differenziale: Derivate e Studio di Funzione',
    subject: 'Matematica',
    author: 'Quantaly Curriculum Team',
    authorUid: 'quantaly-system-curriculum',
    questionsCount: 3,
    tokenReward: 160,
    hitlStatus: 'approved',
    status: 'published',
    createdAt: '2026-12-01T09:00:00.000Z',
    questions: [
      {
        id: 'q1',
        question: 'Qual è la derivata prima di f(x) = ln(3x² + 1)?',
        options: ['6x / (3x² + 1)', '1 / (3x² + 1)', '3x / (3x² + 1)', '6x · ln(3x² + 1)'],
        correctIndex: 0,
      },
      {
        id: 'q2',
        question: 'Se f′(x₀) = 0 e f″(x₀) > 0, cosa presenta la funzione in x₀?',
        options: ['Un minimo relativo', 'Un massimo relativo', 'Un flesso orizzontale', 'Un asintoto verticale'],
        correctIndex: 0,
      },
      {
        id: 'q3',
        question: 'Qual è il limite per x → 0 di (sin x) / x?',
        options: ['1', '0', '+∞', 'Non esiste'],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'seed-quiz-fisica-elettromagnetismo',
    title: 'Elettromagnetismo: Legge di Ohm, Lorentz e Faraday-Neumann',
    subject: 'Fisica',
    author: 'Quantaly Curriculum Team',
    authorUid: 'quantaly-system-curriculum',
    questionsCount: 3,
    tokenReward: 160,
    hitlStatus: 'approved',
    status: 'published',
    createdAt: '2026-12-02T09:00:00.000Z',
    questions: [
      {
        id: 'q1',
        question: 'Qual è l’espressione della forza di Lorentz su una carica q con velocità v perpendicolare a B?',
        options: ['F = q · v · B', 'F = q · v / B', 'F = q · B / v', 'F = m · v² / B'],
        correctIndex: 0,
      },
      {
        id: 'q2',
        question: 'Cosa afferma la legge di Lenz nell’induzione elettromagnetica?',
        options: [
          'La corrente indotta si oppone alla variazione di flusso che la genera',
          'Il campo magnetico è sempre proporzionale alla resistenza',
          'La carica elettrica si disperde in un circuito chiuso',
          'La forza elettromotrice è indipendente dal tempo',
        ],
        correctIndex: 0,
      },
      {
        id: 'q3',
        question: 'Qual è l’unità di misura del campo magnetico B nel Sistema Internazionale?',
        options: ['Tesla (T)', 'Weber (Wb)', 'Henry (H)', 'Coulomb (C)'],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'seed-quiz-informatica-algoritmi',
    title: 'Algoritmi, Strutture Dati e Sicurezza Web (SQLi, XSS, Hashing)',
    subject: 'Informatica',
    author: 'Quantaly Curriculum Team',
    authorUid: 'quantaly-system-curriculum',
    questionsCount: 3,
    tokenReward: 160,
    hitlStatus: 'approved',
    status: 'published',
    createdAt: '2026-12-03T09:00:00.000Z',
    questions: [
      {
        id: 'q1',
        question: 'Qual è la complessità temporale nel caso peggiore della ricerca binaria su n elementi ordinati?',
        options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(1)'],
        correctIndex: 0,
      },
      {
        id: 'q2',
        question: 'Qual è la difesa principale contro attacchi SQL Injection?',
        options: [
          'Prepared statements / query parametrizzate',
          'Nascondere i nomi delle tabelle nel CSS',
          'Usare Base64 sugli input utente',
          'Disabilitare HTTPS in locale',
        ],
        correctIndex: 0,
      },
      {
        id: 'q3',
        question: 'Che caratteristica ha la cifratura autenticata AES-256-GCM usata in Quantaly E2EE?',
        options: [
          'Garantisce sia riservatezza sia integrità/autenticità del messaggio',
          'Non richiede vettore di inizializzazione (IV)',
          'Permette al server di leggere il testo in chiaro',
          'È una funzione di hash irreversibile',
        ],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'seed-quiz-storia-novecento',
    title: 'Storia Contemporanea: Costituzione Italiana e Unione Europea',
    subject: 'Storia',
    author: 'Quantaly Curriculum Team',
    authorUid: 'quantaly-system-curriculum',
    questionsCount: 3,
    tokenReward: 160,
    hitlStatus: 'approved',
    status: 'published',
    createdAt: '2026-12-04T09:00:00.000Z',
    questions: [
      {
        id: 'q1',
        question: 'In quale data entrò in vigore la Costituzione della Repubblica Italiana?',
        options: ['1° gennaio 1948', '2 giugno 1946', '25 aprile 1945', '18 aprile 1948'],
        correctIndex: 0,
      },
      {
        id: 'q2',
        question: 'Quale trattato del 1957 istituì la Comunità Economica Europea (CEE)?',
        options: ['Trattati di Roma', 'Trattato di Maastricht', 'Trattato di Lisbona', 'Accordi di Schengen'],
        correctIndex: 0,
      },
      {
        id: 'q3',
        question: 'Quale articolo della Costituzione italiana sancisce il diritto all’istruzione aperta a tutti?',
        options: ['Articolo 34', 'Articolo 1', 'Articolo 21', 'Articolo 41'],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'seed-quiz-inglese-b2',
    title: 'English B2 / First: Conditionals, Passive Voice & Academic Connectors',
    subject: 'Inglese',
    author: 'Quantaly Curriculum Team',
    authorUid: 'quantaly-system-curriculum',
    questionsCount: 3,
    tokenReward: 160,
    hitlStatus: 'approved',
    status: 'published',
    createdAt: '2026-12-05T09:00:00.000Z',
    questions: [
      {
        id: 'q1',
        question: 'Choose the correct Third Conditional sentence:',
        options: [
          'If she had studied earlier, she would have passed the exam.',
          'If she would study earlier, she had passed the exam.',
          'If she studied earlier, she would have passed the exam.',
          'If she has studied earlier, she would pass the exam.',
        ],
        correctIndex: 0,
      },
      {
        id: 'q2',
        question: 'Which connector correctly expresses contrast in an academic essay?',
        options: ['Nevertheless', 'Furthermore', 'Consequently', 'In addition'],
        correctIndex: 0,
      },
      {
        id: 'q3',
        question: 'Convert to passive voice: "The researchers analyzed the dataset."',
        options: [
          'The dataset was analyzed by the researchers.',
          'The dataset is analyzing by the researchers.',
          'The dataset has analyzed by the researchers.',
          'The dataset were analyzed by the researchers.',
        ],
        correctIndex: 0,
      },
    ],
  },
];

let sessionBootstrapDone = false;

/**
 * Idempotently organizes and populates the connected Cloud Firestore database with:
 * - `legal_documents/privacy_cookie_policy` (v3.1)
 * - 60 curated `marketplace_items` + paywall-gated `marketplace_contents` + initial `sales_shards/shard_0`
 * - 5 starter `global_quizzes`
 * Never overwrites existing documents or modifies user accounts/balances.
 */
export async function ensureFirestoreInitialized(): Promise<FirestoreBootstrapReport> {
  const projectId = getConfiguredProjectId();
  const databaseId = getConfiguredDatabaseId();

  if (!isAdminFirestoreConfigured()) {
    throw new Error('ADMIN_SDK_UNCONFIGURED');
  }

  if (sessionBootstrapDone) {
    return {
      projectId,
      databaseId,
      alreadyInitialized: true,
      seededLegalPolicy: false,
      seededMarketplaceItems: 0,
      seededGlobalQuizzes: 0,
    };
  }

  const adminDb = getAdminDb();
  const [legalSnap, firstSeedSnap, firstQuizSnap] = await Promise.all([
    adminDb.collection('legal_documents').doc('privacy_cookie_policy').get(),
    adminDb.collection('marketplace_items').doc(SEED_MARKETPLACE_ITEMS[0].id).get(),
    adminDb.collection('global_quizzes').doc(STARTER_GLOBAL_QUIZZES[0].id).get(),
  ]);

  let seededLegalPolicy = false;
  let seededMarketplaceItems = 0;
  let seededGlobalQuizzes = 0;

  // 1. Seed Legal Policy if missing
  if (!legalSnap.exists) {
    await adminDb.collection('legal_documents').doc('privacy_cookie_policy').set({
      ...DEFAULT_LEGAL_POLICY,
      updatedAt: new Date().toISOString(),
      updatedBy: 'quantaly-bootstrap-v3.1',
    });
    seededLegalPolicy = true;
  }

  // 2. Seed 60 Curated Marketplace Packs (split into lightweight catalog + private contents + shard_0)
  if (!firstSeedSnap.exists) {
    const CHUNK_SIZE = 20;
    for (let i = 0; i < SEED_MARKETPLACE_ITEMS.length; i += CHUNK_SIZE) {
      const slice = SEED_MARKETPLACE_ITEMS.slice(i, i + CHUNK_SIZE);
      const batch = adminDb.batch();

      for (const item of slice) {
        const { extractedText, pdfDataUrl, ...lightweight } = item;
        const hashSource = extractedText || item.previewText || item.description;
        const contentHash = crypto.createHash('sha256').update(hashSource, 'utf8').digest('hex');

        const itemRef = adminDb.collection('marketplace_items').doc(item.id);
        batch.set(
          itemRef,
          {
            ...lightweight,
            hasPrivateContent: Boolean(extractedText || pdfDataUrl),
            contentHash,
            curatedOfficial: true,
          },
          { merge: true }
        );

        const shardRef = itemRef.collection('sales_shards').doc('shard_0');
        batch.set(
          shardRef,
          { count: 0, updatedAt: item.createdAt },
          { merge: true }
        );

        if (extractedText || pdfDataUrl) {
          const contentRef = adminDb.collection('marketplace_contents').doc(item.id);
          batch.set(
            contentRef,
            {
              itemId: item.id,
              authorUid: item.authorUid,
              contentHash,
              ...(extractedText ? { extractedText } : {}),
              ...(pdfDataUrl ? { pdfDataUrl } : {}),
              createdAt: item.createdAt,
            },
            { merge: true }
          );
        }
        seededMarketplaceItems += 1;
      }

      await batch.commit();
    }
  }

  // 3. Seed 5 Starter Community Quizzes if missing
  if (!firstQuizSnap.exists) {
    const quizBatch = adminDb.batch();
    for (const q of STARTER_GLOBAL_QUIZZES) {
      const { id, ...payload } = q;
      quizBatch.set(adminDb.collection('global_quizzes').doc(id), payload, { merge: true });
      seededGlobalQuizzes += 1;
    }
    await quizBatch.commit();
  }

  sessionBootstrapDone = true;

  return {
    projectId,
    databaseId,
    alreadyInitialized: !seededLegalPolicy && seededMarketplaceItems === 0 && seededGlobalQuizzes === 0,
    seededLegalPolicy,
    seededMarketplaceItems,
    seededGlobalQuizzes,
  };
}
