import {
  LayoutDashboard,
  FileText,
  Video,
  Calendar,
  FileQuestion,
  Users,
  Sliders,
  ShoppingBag,
  HelpCircle,
  Trophy,
  User,
  type LucideIcon,
} from 'lucide-react';
import type { AppTabId } from '@/types';

export interface NavItem {
  id: AppTabId;
  label: string;
  icon: LucideIcon;
}

export const APP_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'workspace', label: 'Hub Studio', icon: FileText },
  { id: 'meet', label: 'Aula Virtuale', icon: Video },
  { id: 'calendar', label: 'Agenda', icon: Calendar },
  { id: 'forms', label: 'Moduli', icon: FileQuestion },
  { id: 'community', label: 'Rubrica', icon: Users },
  { id: 'accessibility', label: 'Accessibilità', icon: Sliders },
  { id: 'marketplace', label: 'Marketplace', icon: ShoppingBag },
  { id: 'quizzes', label: 'Quiz Globali', icon: HelpCircle },
  { id: 'awards', label: 'Awards', icon: Trophy },
  { id: 'profile', label: 'Profilo', icon: User },
];
