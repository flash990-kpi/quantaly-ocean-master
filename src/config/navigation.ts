import {
  LayoutDashboard,
  FileText,
  Video,
  Calendar,
  FileQuestion,
  Users,
  Lock,
  Sliders,
  ShoppingBag,
  HelpCircle,
  Trophy,
  Swords,
  User,
  Shield,
  FileDown,
  type LucideIcon,
} from 'lucide-react';
import type { AppTabId } from '@/types';

export interface NavItem {
  id: AppTabId;
  label: string;
  subtitle: string;
  section: 'didattica' | 'collaborazione' | 'sfide' | 'account';
  icon: LucideIcon;
}

export const NAV_SECTIONS: Array<{ id: NavItem['section']; label: string }> = [
  { id: 'didattica', label: 'Google Workspace' },
  { id: 'collaborazione', label: 'Aula & Messaggi' },
  { id: 'sfide', label: 'Economia & Sfide' },
  { id: 'account', label: 'Inclusione & Legale' },
];

export const APP_NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    subtitle: 'Google Classroom, Calendar e Tasks in tempo reale',
    section: 'didattica',
    icon: LayoutDashboard,
  },
  {
    id: 'workspace',
    label: 'Quantaly Tutor & Lettura Chiara',
    subtitle: 'Lettura Chiara su Google Drive, Foto → Quantaly Tutor e Flashcard',
    section: 'didattica',
    icon: FileText,
  },
  {
    id: 'calendar',
    label: 'Agenda',
    subtitle: 'Calendario lezioni e pause di recupero cognitivo',
    section: 'didattica',
    icon: Calendar,
  },
  {
    id: 'forms',
    label: 'Moduli',
    subtitle: 'Creazione verifiche reali su Google Moduli',
    section: 'didattica',
    icon: FileQuestion,
  },
  {
    id: 'meet',
    label: 'Aula Google Meet',
    subtitle: 'Stanze ufficiali Google Meet API, studio camera/mic e Chat Aula',
    section: 'collaborazione',
    icon: Video,
  },
  {
    id: 'chat',
    label: 'Messaggi Protetti',
    subtitle: 'Chat scolastica cifrata end-to-end tramite Codice Quantaly',
    section: 'collaborazione',
    icon: Lock,
  },
  {
    id: 'community',
    label: 'Rubrica Scuola',
    subtitle: 'Directory istituto, richieste di connessione e profili',
    section: 'collaborazione',
    icon: Users,
  },
  {
    id: 'marketplace',
    label: 'Archivio di Classe',
    subtitle: 'Appunti peer-to-peer, Libreria Privata e Crediti QNT',
    section: 'sfide',
    icon: ShoppingBag,
  },
  {
    id: 'awards',
    label: 'Quantaly Awards',
    subtitle: 'Sfide STEM a squadre, The Wall e classifica live',
    section: 'sfide',
    icon: Trophy,
  },
  {
    id: 'quizzes',
    label: 'Quiz Globali',
    subtitle: 'Verifiche della community con Crediti QNT',
    section: 'sfide',
    icon: HelpCircle,
  },
  {
    id: 'campus',
    label: 'Polo & Tornei',
    subtitle: 'Tornei pomeridiani, SOS Verifica, Quantaly Drop e Cassa d’Istituto',
    section: 'sfide',
    icon: Swords,
  },
  {
    id: 'accessibility',
    label: 'Comfort Visivo',
    subtitle: 'Lettura Chiara, font ad alta leggibilità, filtri colore, righello e audio',
    section: 'account',
    icon: Sliders,
  },
  {
    id: 'profile',
    label: 'Profilo',
    subtitle: 'Codice Quantaly, identità scolastica, PWA e account',
    section: 'account',
    icon: User,
  },
  {
    id: 'pitch',
    label: 'Hub Documentazione',
    subtitle: 'Archivio unificato: Documentazione Tecnica, Consumer & Scuole e Fascicolo Legale v3.1',
    section: 'account',
    icon: FileDown,
  },
  {
    id: 'legal',
    label: 'Privacy & Cookie',
    subtitle: 'Informativa GDPR, preferenze cookie e gestione amministratore',
    section: 'account',
    icon: Shield,
  },
];

export function getNavItem(tab: AppTabId): NavItem {
  return APP_NAV_ITEMS.find((item) => item.id === tab) ?? APP_NAV_ITEMS[0];
}
