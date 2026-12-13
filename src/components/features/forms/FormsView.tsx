'use client';

import React, { useState, useEffect } from 'react';
import {
  FileQuestion,
  CheckCircle,
  Volume2,
  Award,
  ArrowRight,
  Send,
  Download,
} from 'lucide-react';
import type { UserProfile } from '@/types';
import { formsService } from '@/lib/workspaceService';
import { useToast } from '@/context/ToastContext';

interface FormsViewProps {
  user: UserProfile;
  onRewardTokens: (amount: number, reason: string) => void;
}

interface FormQuestion {
  id: number;
  question: string;
  options: string[];
  correctOption: number;
}

const DEFAULT_FORM_QUESTIONS: FormQuestion[] = [
  {
    id: 1,
    question: 'Qual è il principio alla base della legge di Ohm nei circuiti elettrici?',
    options: ['V = I * R', 'P = V / I', 'F = m * a', 'E = m * c^2'],
    correctOption: 0,
  },
  {
    id: 2,
    question: 'In Informatica, qual è la funzione principale del protocollo TCP/IP?',
    options: [
      'Generare la grafica 3D',
      'Garantire il trasferimento affidabile dei pacchetti dati',
      'Compilare i sorgenti C++',
      'Gestire i font di sistema',
    ],
    correctOption: 1,
  },
];

export default function FormsView({ onRewardTokens }: FormsViewProps) {
  const { toast } = useToast();
  const [formIdInput, setFormIdInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [questions, setQuestions] = useState<FormQuestion[]>(DEFAULT_FORM_QUESTIONS);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleImportGoogleForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formIdInput.trim()) return;

    setIsImporting(true);
    try {
      const res = await formsService.getForm(formIdInput.trim()).catch(() => null);
      if (res?.items && Array.isArray(res.items)) {
        const importedQs: FormQuestion[] = [];
        res.items.forEach(
          (
            item: {
              title?: string;
              questionItem?: {
                question?: { choiceQuestion?: { options?: Array<{ value: string }> } };
              };
            },
            idx: number
          ) => {
            if (item.questionItem?.question) {
              const qObj = item.questionItem.question;
              const title = item.title || `Domanda ${idx + 1}`;
              const choices = qObj.choiceQuestion?.options?.map((opt) => opt.value) || [
                'Opzione 1',
                'Opzione 2',
                'Opzione 3',
                'Opzione 4',
              ];
              importedQs.push({
                id: idx + 1,
                question: title,
                options: choices,
                correctOption: 0,
              });
            }
          }
        );

        if (importedQs.length > 0) {
          setQuestions(importedQs);
          setCurrentQuestionIndex(0);
          setSelectedAnswers({});
          setSubmitted(false);
          toast({
            title: 'Google Form importato',
            description: `Caricate ${importedQs.length} domande dal modulo.`,
            variant: 'success',
          });
          return;
        }
      }
      toast({
        title: 'Importazione non riuscita',
        description: 'Verifica ID modulo e accesso con Google Workspace.',
        variant: 'warning',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleSelectOption = (qIdx: number, oIdx: number) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }));
  };

  const handlePlayAudioQuestion = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'it-IT';
      utterance.rate = 0.85;
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleSubmitForm = () => {
    let correctCount = 0;
    questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctOption) {
        correctCount++;
      }
    });

    const calculatedScore = Math.round((correctCount / questions.length) * 100);
    setScore(calculatedScore);
    setSubmitted(true);

    if (calculatedScore > 0) {
      onRewardTokens(calculatedScore, `Superamento Test Inclusivo (${calculatedScore}% Punteggio)`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <FileQuestion className="w-5 h-5 text-cyan-400" /> Moduli di Valutazione & Autoverifica
            Inclusiva
          </h2>
          <p className="text-xs text-slate-400">
            Importazione Google Forms con adattamento touch-first BES/DSA e lettura vocale.
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto space-y-6">
        <form
          onSubmit={handleImportGoogleForm}
          className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-center gap-3"
        >
          <input
            type="text"
            placeholder="Inserisci ID Google Form (es. 1FAIpQLSc...)"
            value={formIdInput}
            onChange={(e) => setFormIdInput(e.target.value)}
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 w-full"
          />
          <button
            type="submit"
            disabled={isImporting}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all flex items-center justify-center gap-2 shadow-md shadow-cyan-500/20 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {isImporting ? 'Importazione...' : 'Importa Google Form'}
          </button>
        </form>

        {!submitted ? (
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-mono text-cyan-400">
                Quesito {currentQuestionIndex + 1} di {questions.length}
              </span>

              <button
                type="button"
                onClick={() => handlePlayAudioQuestion(questions[currentQuestionIndex].question)}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4 text-cyan-400" /> Leggi con Sintesi Vocale
              </button>
            </div>

            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white leading-relaxed tracking-wide">
                {questions[currentQuestionIndex].question}
              </h3>

              <div className="space-y-3 pt-2">
                {questions[currentQuestionIndex].options.map((opt, oIdx) => {
                  const isSelected = selectedAnswers[currentQuestionIndex] === oIdx;
                  return (
                    <button
                      type="button"
                      key={oIdx}
                      onClick={() => handleSelectOption(currentQuestionIndex, oIdx)}
                      className={`w-full p-4 rounded-2xl text-left border text-sm font-semibold transition-all flex items-center justify-between ${
                        isSelected
                          ? 'bg-cyan-950 border-cyan-500 text-cyan-200 shadow-md shadow-cyan-500/20'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span>{opt}</span>
                      {isSelected && <CheckCircle className="w-4 h-4 text-cyan-400" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-800">
              <button
                type="button"
                disabled={currentQuestionIndex === 0}
                onClick={() => setCurrentQuestionIndex((prev) => prev - 1)}
                className="px-4 py-2 rounded-xl bg-slate-800 disabled:opacity-40 text-xs font-bold text-slate-300"
              >
                Precedente
              </button>

              {currentQuestionIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentQuestionIndex((prev) => prev + 1)}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-black font-extrabold text-xs flex items-center gap-1"
                >
                  Prossimo <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitForm}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/20"
                >
                  <Send className="w-4 h-4" /> Concludi & Verifica Risposte
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-8 rounded-3xl bg-slate-900 border border-emerald-500/50 text-center space-y-4">
            <Award className="w-16 h-16 text-emerald-400 mx-auto animate-bounce" />
            <h3 className="text-2xl font-black text-white">Test Completato!</h3>
            <p className="text-sm text-slate-300">
              Punteggio ottenuto: <span className="font-bold text-emerald-400">{score} / 100</span>
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {score > 0 ? (
                <>
                  Sono stati accreditati <strong className="text-amber-400">+{score} $QNT</strong>{' '}
                  nel tuo saldo!
                </>
              ) : (
                'Riprova il test per migliorare il tuo punteggio e guadagnare token $QNT.'
              )}
            </p>

            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setCurrentQuestionIndex(0);
                setSelectedAnswers({});
              }}
              className="px-6 py-2.5 rounded-2xl bg-cyan-500 text-black font-extrabold text-xs"
            >
              Esegui un altro Test
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
