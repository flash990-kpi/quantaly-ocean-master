import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center text-white p-6 text-center">
      <h2 className="font-display text-2xl font-bold mb-2">Pagina non trovata</h2>
      <p className="text-sm text-[#9A9DA6] mb-6 max-w-sm">
        La risorsa richiesta non esiste o è stata spostata.
      </p>
      <Link
        href="/"
        className="px-4 py-2.5 bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold rounded-xl transition-colors"
      >
        Torna a Quantaly
      </Link>
    </div>
  );
}
