import {
  Atom,
  BookOpen,
  Calculator,
  Cpu,
  Dna,
  Feather,
  FlaskConical,
  Globe,
  Landmark,
  type LucideIcon,
} from 'lucide-react';

export interface SubjectAccent {
  key: string;
  label: string;
  hex: string;
  textClass: string;
  iconBgClass: string;
  borderTintClass: string;
  glowGradient: string;
  Icon: LucideIcon;
}

const SUBJECT_ACCENTS: Record<string, SubjectAccent> = {
  fisica: {
    key: 'fisica',
    label: 'Fisica',
    hex: '#38BDF8',
    textClass: 'text-sky-400',
    iconBgClass: 'bg-sky-500/12 border-sky-400/25 text-sky-400',
    borderTintClass: 'hover:border-sky-400/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(56, 189, 248, 0.14) 0%, transparent 62%)',
    Icon: Atom,
  },
  matematica: {
    key: 'matematica',
    label: 'Matematica',
    hex: '#10B981',
    textClass: 'text-emerald-400',
    iconBgClass: 'bg-emerald-500/12 border-emerald-400/25 text-emerald-400',
    borderTintClass: 'hover:border-emerald-400/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(16, 185, 129, 0.14) 0%, transparent 62%)',
    Icon: Calculator,
  },
  informatica: {
    key: 'informatica',
    label: 'Informatica',
    hex: '#FF6B2B',
    textClass: 'text-[#FF6B2B]',
    iconBgClass: 'bg-[#FF6B2B]/12 border-[#FF6B2B]/30 text-[#FF6B2B]',
    borderTintClass: 'hover:border-[#FF6B2B]/45',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(255, 107, 43, 0.16) 0%, transparent 62%)',
    Icon: Cpu,
  },
  chimica: {
    key: 'chimica',
    label: 'Chimica',
    hex: '#A855F7',
    textClass: 'text-purple-400',
    iconBgClass: 'bg-purple-500/12 border-purple-400/25 text-purple-400',
    borderTintClass: 'hover:border-purple-400/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(168, 85, 247, 0.14) 0%, transparent 62%)',
    Icon: FlaskConical,
  },
  scienze: {
    key: 'scienze',
    label: 'Scienze',
    hex: '#22C55E',
    textClass: 'text-green-400',
    iconBgClass: 'bg-green-500/12 border-green-400/25 text-green-400',
    borderTintClass: 'hover:border-green-400/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(34, 197, 94, 0.14) 0%, transparent 62%)',
    Icon: Dna,
  },
  storia: {
    key: 'storia',
    label: 'Storia',
    hex: '#F59E0B',
    textClass: 'text-amber-400',
    iconBgClass: 'bg-amber-500/12 border-amber-400/25 text-amber-400',
    borderTintClass: 'hover:border-amber-400/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(245, 158, 11, 0.14) 0%, transparent 62%)',
    Icon: Landmark,
  },
  letteratura: {
    key: 'letteratura',
    label: 'Letteratura',
    hex: '#F43F5E',
    textClass: 'text-rose-400',
    iconBgClass: 'bg-rose-500/12 border-rose-400/25 text-rose-400',
    borderTintClass: 'hover:border-rose-400/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(244, 63, 94, 0.13) 0%, transparent 62%)',
    Icon: Feather,
  },
  inglese: {
    key: 'inglese',
    label: 'Inglese',
    hex: '#14B8A6',
    textClass: 'text-teal-400',
    iconBgClass: 'bg-teal-500/12 border-teal-400/25 text-teal-400',
    borderTintClass: 'hover:border-teal-400/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(20, 184, 166, 0.14) 0%, transparent 62%)',
    Icon: Globe,
  },
  default: {
    key: 'default',
    label: 'Didattica',
    hex: '#FF6B2B',
    textClass: 'text-[#FF6B2B]',
    iconBgClass: 'bg-[#FF6B2B]/12 border-[#FF6B2B]/25 text-[#FF6B2B]',
    borderTintClass: 'hover:border-[#FF6B2B]/40',
    glowGradient: 'radial-gradient(circle at 100% 0%, rgba(255, 107, 43, 0.13) 0%, transparent 62%)',
    Icon: BookOpen,
  },
};

export function getSubjectAccent(rawSubject?: string): SubjectAccent {
  const s = (rawSubject || '').toLowerCase();
  if (s.includes('fisic') || s.includes('meccan') || s.includes('elettro')) {
    return SUBJECT_ACCENTS.fisica;
  }
  if (s.includes('matem') || s.includes('geometr') || s.includes('analis') || s.includes('algebr')) {
    return SUBJECT_ACCENTS.matematica;
  }
  if (
    s.includes('inform') ||
    s.includes('sistemi') ||
    s.includes('tpsit') ||
    s.includes('coding') ||
    s.includes('algoritm') ||
    s.includes('reti')
  ) {
    return SUBJECT_ACCENTS.informatica;
  }
  if (s.includes('chimic')) {
    return SUBJECT_ACCENTS.chimica;
  }
  if (s.includes('biolog') || s.includes('scienz') || s.includes('anatom')) {
    return SUBJECT_ACCENTS.scienze;
  }
  if (s.includes('stori') || s.includes('filosof') || s.includes('diritto') || s.includes('geograf')) {
    return SUBJECT_ACCENTS.storia;
  }
  if (s.includes('letter') || s.includes('italian') || s.includes('latin') || s.includes('grec')) {
    return SUBJECT_ACCENTS.letteratura;
  }
  if (s.includes('ingles') || s.includes('frances') || s.includes('spagnol') || s.includes('tedesc')) {
    return SUBJECT_ACCENTS.inglese;
  }
  return SUBJECT_ACCENTS.default;
}
