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
    label: 'Hub Studio',
    subtitle: 'Documenti Google Drive, lettore BES/DSA e sintesi vocale',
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
    label: 'Chat E2EE',
    subtitle: 'Messaggistica crittografata AES-256-GCM tramite codice utente permanente',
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
    label: 'Marketplace',
    subtitle: 'Appunti peer-to-peer e registro punti $QNT',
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
    subtitle: 'Verifiche della community con premi $QNT',
    section: 'sfide',
    icon: HelpCircle,
  },
  {
    id: 'accessibility',
    label: 'Personalizzazione BES/DSA',
    subtitle: 'Font, Aurora Boreale calma, filtri Irlen, righello di lettura e audio',
    section: 'account',
    icon: Sliders,
  },
  {
    id: 'profile',
    label: 'Profilo',
    subtitle: 'Codice utente permanente, identità scolastica, PWA e account',
    section: 'account',
    icon: User,
  },
  {
    id: 'pitch',
    label: 'Pitch & PDF',
    subtitle: 'Scarica in PDF la presentazione Consumer e la documentazione Tecnica',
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
