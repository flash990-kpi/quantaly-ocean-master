import type { MarketplaceItem, NeuroSettings } from '@/types';

export const APP_LOGO_PATH = '/unnamed_edited (1).png';
export const APP_VERSION = 'v2.5';
export const DEFAULT_SCHOOL_NAME = 'ITT Informatico Marconi';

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
};

export const PRESET_AVATARS: string[] = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80',
];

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
