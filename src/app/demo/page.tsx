import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-[#000000] text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-[#0D0E10] border border-[#222429] rounded-2xl p-8 space-y-6 ambient-copper">
        <div className="flex items-center gap-3">
          <img
            src={APP_LOGO_PATH}
            alt="Quantaly"
            className="w-10 h-10 rounded-xl object-cover border border-[#222429]"
          />
          <div>
            <h1 className="font-display text-xl font-bold text-white">Quantaly</h1>
            <p className="text-xs text-[#9A9DA6]">Piattaforma EdTech Adattiva</p>
          </div>
        </div>

        <p className="text-sm text-[#CBD5E1] leading-relaxed">
          Accedi alla piattaforma principale per usare Google Classroom, Calendar, Tasks, l’Aula
          Google Meet, la Chat E2EE crittografata, il motore BES/DSA, il Marketplace $QNT e i
          Quantaly Awards.
        </p>

        <Link
          href="/"
          className="w-full py-3 px-4 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <span>Apri Quantaly</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
