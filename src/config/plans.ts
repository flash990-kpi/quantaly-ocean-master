export type PlusTriggerReason = 'tutor_limit' | 'pdf_full_book' | 'exam_sim';

export type PlusPlanId = 'annual' | 'monthly' | 'family';

export interface PlusPlanDefinition {
  id: PlusPlanId;
  name: string;
  priceLabel: string;
  billingCycle: string;
  monthlyEquivalent: string;
  savingsNote?: string;
  recommended?: boolean;
  profilesIncluded: number;
  vatNotice: string;
  highlights: string[];
}

export const FREE_TUTOR_DAILY_LIMIT = 3;
export const FREE_PDF_PAGE_LIMIT = 5;

export const QUANTALY_SCHOOL_PLAN = {
  name: 'Quantaly School',
  priceLabel: '0 €',
  billingCycle: 'per sempre per scuole e studenti',
  features: [
    'Messaggi Protetti cifrati end-to-end e Codice Quantaly permanente',
    'Aule Meet di istituto e Rubrica isolata per codice MIUR',
    'Archivio di Classe con 60 pacchetti di studio e pacchetti gratuiti',
    'Comfort Visivo completo su interfaccia e PDF fino a 5 pagine',
    'Quantaly Awards con sfide STEM e punteggi verificati',
    '3 sessioni gratuite al giorno con Quantaly Tutor',
    '1 simulazione di prova gratuita per materia',
  ],
} as const;

export const QUANTALY_PLUS_PLANS: PlusPlanDefinition[] = [
  {
    id: 'annual',
    name: 'Quantaly Plus Annuale',
    priceLabel: '96 €/anno',
    billingCycle: 'IVA inclusa · rinnovo annuale',
    monthlyEquivalent: '8,00 €/mese',
    savingsNote: 'Risparmi 22,80 € rispetto al piano mensile',
    recommended: true,
    profilesIncluded: 1,
    vatNotice: 'Prezzo finale IVA inclusa. Disdetta in 1 clic dal profilo, senza penali.',
    highlights: [
      'Quantaly Tutor illimitato 24/7 con verifica matematica deterministica',
      'Lettura Chiara illimitata su libri interi e PDF multipagina offline',
      'Simulazioni complete illimitate (verifiche, INVALSI, Maturità)',
      'Riepilogo settimanale Metodo di Studio facoltativo per i genitori (zero accesso alle chat private)',
    ],
  },
  {
    id: 'monthly',
    name: 'Quantaly Plus Mensile',
    priceLabel: '9,90 €/mese',
    billingCycle: 'IVA inclusa · nessun vincolo',
    monthlyEquivalent: '9,90 €/mese',
    profilesIncluded: 1,
    vatNotice: 'Prezzo finale IVA inclusa. Disdici quando vuoi in 1 clic.',
    highlights: [
      'Quantaly Tutor illimitato 24/7 con guida passo-passo',
      'Lettura Chiara illimitata su PDF multipagina nella Libreria Privata',
      'Simulazioni e mazzi di ripasso illimitati',
      'Zero pubblicità e zero tracciamento sui minori',
    ],
  },
  {
    id: 'family',
    name: 'Quantaly Plus Famiglia',
    priceLabel: '149 €/anno',
    billingCycle: 'IVA inclusa · fino a 3 figli',
    monthlyEquivalent: '4,14 €/mese a profilo',
    savingsNote: 'Risparmi il 48% rispetto a 3 piani individuali',
    profilesIncluded: 3,
    vatNotice: 'Prezzo finale IVA inclusa per massimo 3 profili studente indipendenti.',
    highlights: [
      'Fino a 3 account studente separati con Libreria Privata dedicata',
      'Quantaly Tutor e Lettura Chiara illimitati per tutti i figli',
      'Riepilogo settimanale Metodo di Studio separato per ciascuno studente',
      'Un solo pagamento trasparente, disattivabile in 1 clic',
    ],
  },
];

export const TRIGGER_COPY: Record<
  PlusTriggerReason,
  {
    title: string;
    subtitle: string;
    whatsappFragment: string;
  }
> = {
  tutor_limit: {
    title: 'Hai finito le 3 sessioni gratuite di oggi.',
    subtitle: 'Continua ad allenarti senza limiti con Quantaly Plus e il calcolo matematico verificato.',
    whatsappFragment: 'Ho finito le domande gratuite di oggi su Quantaly Tutor',
  },
  pdf_full_book: {
    title: 'Questo PDF supera le 5 pagine del piano gratuito.',
    subtitle: 'Con Quantaly Plus converti interi libri e dispense con Lettura Chiara e li salvi offline nella Libreria Privata.',
    whatsappFragment: 'Vorrei trasformare un PDF di studio completo con Lettura Chiara su Quantaly',
  },
  exam_sim: {
    title: 'Hai completato la simulazione gratuita di prova.',
    subtitle: 'Con Quantaly Plus sblocchi simulazioni illimitate per verifiche, INVALSI e Maturità con ripasso guidato.',
    whatsappFragment: 'Vorrei sbloccare le simulazioni complete per prepararmi alle verifiche su Quantaly',
  },
};

function todayIsoDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getTutorDailyUsage(uid: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const key = `quantaly_tutor_daily_${uid || 'guest'}_${todayIsoDay()}`;
    const raw = window.localStorage.getItem(key);
    const num = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(num) && num >= 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function incrementTutorDailyUsage(uid: string): number {
  if (typeof window === 'undefined') return 1;
  try {
    const key = `quantaly_tutor_daily_${uid || 'guest'}_${todayIsoDay()}`;
    const next = getTutorDailyUsage(uid) + 1;
    window.localStorage.setItem(key, String(next));
    return next;
  } catch {
    return 1;
  }
}

export function buildParentsLandingUrl(params: {
  origin?: string;
  firstName?: string;
  trigger: PlusTriggerReason;
  schoolName?: string;
}): string {
  const base =
    params.origin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://quantaly.it');
  const url = new URL('/genitori', base);
  if (params.firstName?.trim()) {
    url.searchParams.set('name', params.firstName.trim().slice(0, 40));
  }
  url.searchParams.set('trigger', params.trigger);
  if (params.schoolName?.trim()) {
    url.searchParams.set('school', params.schoolName.trim().slice(0, 80));
  }
  return url.toString();
}

export function buildParentsWhatsAppUrl(params: {
  origin?: string;
  firstName?: string;
  trigger: PlusTriggerReason;
  schoolName?: string;
}): { shareUrl: string; whatsappUrl: string; message: string } {
  const shareUrl = buildParentsLandingUrl(params);
  const triggerLine = TRIGGER_COPY[params.trigger].whatsappFragment;
  const message =
    `Ciao! Sto usando Quantaly per studiare (l'app che usiamo anche a scuola) e mi aiuta un sacco con gli esercizi e i PDF. ` +
    `${triggerLine}: se hai 2 minuti dai un'occhiata qui a Quantaly Plus così vedi come funziona: ${shareUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  return { shareUrl, whatsappUrl, message };
}
