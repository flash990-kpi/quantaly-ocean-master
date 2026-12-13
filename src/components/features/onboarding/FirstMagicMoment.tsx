'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Volume2, VolumeX, ArrowRight, Sparkles, RotateCcw } from 'lucide-react';
import { syllabifyItalianWord } from '@/lib/italianSyllabifier';
import { OBSIDIAN_SPRING, OBSIDIAN_FAST_TRANSITION } from '@/lib/motionConfig';

interface FirstMagicMomentProps {
  firstName: string;
  onComplete: () => void;
}

const SAMPLE_PARAGRAPH =
  'Il secondo principio della termodinamica stabilisce che in un sistema isolato l’entropia non può mai diminuire: ogni trasformazione spontanea evolve verso uno stato di equilibrio energetico e maggiore disordine molecolare, spiegando perché il calore fluisce sempre spontaneamente dal corpo più caldo a quello più freddo.';

export default function FirstMagicMoment({ firstName, onComplete }: FirstMagicMomentProps) {
  const prefersReducedMotion = useReducedMotion();
  const [transformed, setTransformed] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const tokens = useMemo(() => {
    return SAMPLE_PARAGRAPH.split(/\s+/).map((word, wIdx) => ({
      id: wIdx,
      raw: word,
      syllables: syllabifyItalianWord(word),
    }));
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(SAMPLE_PARAGRAPH);
    utterance.lang = 'it-IT';
    utterance.rate = 0.92;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="min-h-screen bg-[#000000] text-[#F5F5F7] flex flex-col items-center justify-center px-5 py-10 sm:px-8">
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : OBSIDIAN_FAST_TRANSITION}
        className="w-full max-w-2xl space-y-8"
      >
        <div className="space-y-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
            Benvenuto, {firstName} · Lettura Chiara
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F5F7] tracking-tight text-balance">
            Prova Lettura Chiara adesso.
          </h1>
          <p className="text-sm sm:text-base text-[#8E8E93] max-w-lg mx-auto leading-relaxed">
            Guarda come Quantaly trasforma una pagina fitta di Fisica in un testo spazioso,
            sillabato e pronto per l’ascolto in un secondo.
          </p>
        </div>

        {/* Live Interactive Card */}
        <motion.div
          layout={!prefersReducedMotion}
          transition={prefersReducedMotion ? { duration: 0 } : OBSIDIAN_SPRING}
          className={`rounded-3xl border transition-colors duration-300 p-6 sm:p-8 ${
            transformed
              ? 'bg-[#121417] border-[#FF6B2B]/40 shadow-[0_24px_80px_rgba(255,107,43,0.12)]'
              : 'bg-[#0D0E10] border-white/[0.08]'
          }`}
        >
          <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-white/[0.08]">
            <span className="text-xs font-medium text-[#8E8E93]">
              {transformed
                ? 'Lettura Chiara attiva · Sillabazione e spaziatura aperta'
                : 'Testo standard da libro scolastico'}
            </span>
            {transformed && (
              <button
                type="button"
                onClick={handleToggleSpeech}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5 transition-colors"
              >
                {speaking ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#FF6B2B]" />
                    <span>Ferma voce</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#FF6B2B]" />
                    <span>Ascolta ad alta voce</span>
                  </>
                )}
              </button>
            )}
          </div>

          {!transformed ? (
            <p className="text-[13px] leading-[1.4] tracking-tight text-[#A1A1AA] font-serif text-justify">
              {SAMPLE_PARAGRAPH}
            </p>
          ) : (
            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0.4, scale: 0.99 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={prefersReducedMotion ? { duration: 0 } : OBSIDIAN_SPRING}
              className="text-lg sm:text-xl leading-[2.05] tracking-[0.045em] font-lexend text-left"
            >
              {tokens.map((tok) => (
                <span key={tok.id} className="inline-block mr-[0.42em]">
                  {tok.syllables.map((syl, sIdx) => (
                    <span
                      key={`${tok.id}-${sIdx}`}
                      className={sIdx % 2 === 0 ? 'text-[#F5F5F7]' : 'text-[#FF9E6D]'}
                    >
                      {syl}
                    </span>
                  ))}
                </span>
              ))}
            </motion.p>
          )}
        </motion.div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {!transformed ? (
            <button
              type="button"
              onClick={() => setTransformed(true)}
              className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>Trasforma per i tuoi occhi</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onComplete}
                className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Inizia a studiare</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setTransformed(false)}
                className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-full bg-[#0D0E10] hover:bg-[#16171A] border border-white/[0.1] text-sm font-medium text-[#CBD5E1] flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rivedi prima</span>
              </button>
            </>
          )}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onComplete}
            className="text-xs font-medium text-[#8E8E93] hover:text-[#F5F5F7] transition-colors py-2 px-4"
          >
            Vai subito alla Dashboard
          </button>
        </div>
      </motion.div>
    </div>
  );
}
