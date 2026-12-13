'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { HelpCircle, Plus, Sparkles, ShieldCheck, Award, Trash2, AlertTriangle } from 'lucide-react';
import type { QuizItem, QuizQuestion, UserProfile } from '@/types';
import { quizService } from '@/services/quizService';
import { useToast } from '@/context/ToastContext';

interface QuizzesViewProps {
  user: UserProfile;
  onRewardTokens: (amount: number, reason: string) => void;
}

interface QuizResult {
  correctCount: number;
  totalQs: number;
  accuracy: number;
  earnedTokens: number;
}

const createEmptyQuestion = (): QuizQuestion => ({
  question: '',
  options: ['', '', '', ''],
  correctAnswer: 0,
});

export default function QuizzesView({ user, onRewardTokens }: QuizzesViewProps) {
  const { toast } = useToast();
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Multi-Question Wizard state
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('STEM & Informatica');
  const [questionsList, setQuestionsList] = useState<QuizQuestion[]>([createEmptyQuestion()]);

  const loadGlobalQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const list = await quizService.listPublishedQuizzes();
      setQuizzes(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGlobalQuizzes();
  }, [loadGlobalQuizzes]);

  const handleSelectAnswer = (qIdx: number, oIdx: number) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }));
  };

  const handleFinishActiveQuiz = () => {
    if (!activeQuiz) return;
    const totalQs = activeQuiz.questions?.length || 1;
    let correctCount = 0;

    activeQuiz.questions?.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctAnswer) {
        correctCount += 1;
      }
    });

    const accuracy = Math.round((correctCount / totalQs) * 100);
    const earnedTokens =
      accuracy >= 50 ? Math.round((activeQuiz.tokenReward || 120) * (accuracy / 100)) : 0;

    setQuizResult({ correctCount, totalQs, accuracy, earnedTokens });

    if (earnedTokens > 0) {
      onRewardTokens(
        earnedTokens,
        `Superamento Quiz "${activeQuiz.title}" col ${accuracy}% (${correctCount}/${totalQs})`
      );
    } else {
      toast({
        title: 'Soglia minima non raggiunta',
        description: `Hai ottenuto ${accuracy}% (${correctCount}/${totalQs}). Raggiungi almeno il 50% per guadagnare $QNT.`,
        variant: 'warning',
      });
    }
  };

  const handleAddQuestionField = () => {
    setQuestionsList((prev) => [...prev, createEmptyQuestion()]);
  };

  const handleRemoveQuestionField = (index: number) => {
    if (questionsList.length <= 1) return;
    setQuestionsList((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateQuestionText = (index: number, text: string) => {
    setQuestionsList((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, question: text } : q))
    );
  };

  const handleUpdateOptionText = (qIndex: number, optIndex: number, text: string) => {
    setQuestionsList((prev) =>
      prev.map((q, idx) =>
        idx === qIndex
          ? {
              ...q,
              options: q.options.map((opt, oIdx) => (oIdx === optIndex ? text : opt)),
            }
          : q
      )
    );
  };

  const handleSetCorrectAnswer = (qIndex: number, correctIdx: number) => {
    setQuestionsList((prev) =>
      prev.map((q, idx) => (idx === qIndex ? { ...q, correctAnswer: correctIdx } : q))
    );
  };

  const handlePublishQuizWizard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const validQuestions = questionsList
      .map((q) => ({
        question: q.question.trim(),
        options: q.options.map((o) => o.trim()),
        correctAnswer: q.correctAnswer,
      }))
      .filter((q) => q.question !== '' && q.options.every((o) => o !== ''));

    if (validQuestions.length === 0) {
      toast({
        title: 'Quesiti incompleti',
        description: 'Compila il testo della domanda e tutte e 4 le opzioni di risposta.',
        variant: 'warning',
      });
      return;
    }

    setPublishing(true);
    try {
      const createdItem = await quizService.createQuiz({
        title: newTitle.trim(),
        subject: newSubject,
        author: user.displayName,
        questions: validQuestions,
        isDemoUser: user.isDemoUser,
      });

      setQuizzes((prev) => [createdItem, ...prev]);
      setShowWizard(false);
      setNewTitle('');
      setQuestionsList([createEmptyQuestion()]);
      toast({
        title: 'Quiz pubblicato!',
        description: `"${createdItem.title}" è ora disponibile nel feed globale.`,
        variant: 'success',
      });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-cyan-400" /> Quiz Globali &amp; Sfide Adattive tra
            Classi
          </h2>
          <p className="text-xs text-slate-400">
            Feed sfide multiquisito sincronizzate su Firestore con calcolo reale dell&apos;accuratezza.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowWizard(true)}
          className="px-4 py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all shadow-lg shadow-cyan-500/20 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Crea Quiz Multiquisito
        </button>
      </div>

      {!activeQuiz ? (
        loading ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Caricamento sfide globali in corso...
          </div>
        ) : quizzes.length === 0 ? (
          <div className="p-12 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4 max-w-xl mx-auto my-8">
            <div className="w-16 h-16 rounded-3xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center mx-auto border border-cyan-500/20">
              <HelpCircle className="w-8 h-8" />
            </div>
            <h3 className="text-base font-black text-white">Non ci sono ancora sfide attive</h3>
            <p className="text-xs text-slate-400">
              Sii il primo ad arricchire la piattaforma! Usa il Wizard per pubblicare un quiz con
              quante domande desideri.
            </p>
            <button
              type="button"
              onClick={() => setShowWizard(true)}
              className="px-5 py-2.5 rounded-2xl bg-cyan-500 text-black font-extrabold text-xs shadow-lg shadow-cyan-500/20"
            >
              Creane uno per primo!
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {quizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="p-5 rounded-3xl bg-slate-900 border border-slate-800 hover:border-cyan-500/40 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 font-semibold whitespace-nowrap truncate">
                      {quiz.subject}
                    </span>
                    <span className="text-[11px] text-amber-400 font-bold px-3 py-1 rounded-full bg-amber-950/40 border border-amber-800/60 whitespace-nowrap">
                      fino a +{quiz.tokenReward || 120} $QNT
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-white leading-snug pt-1">{quiz.title}</h3>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span className="truncate">Autore: {quiz.author}</span>
                    <span className="text-cyan-400 font-bold whitespace-nowrap">
                      {quiz.questions?.length || quiz.questionsCount || 1} Domande
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-mono">
                    <ShieldCheck className="w-3.5 h-3.5" /> Approvato
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveQuiz(quiz);
                      setSelectedAnswers({});
                      setQuizResult(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all"
                  >
                    Affronta Quiz ({quiz.questions?.length || 1} D)
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Active Quiz Screen */
        <div className="max-w-2xl mx-auto p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          {!quizResult ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="font-bold text-sm text-white">{activeQuiz.title}</h3>
                  <p className="text-[10px] text-cyan-400 font-mono">
                    {activeQuiz.questions.length} Domande Totali • Soglia premio: 50%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveQuiz(null)}
                  className="text-xs text-slate-400 hover:text-white font-bold"
                >
                  ✕ Annulla
                </button>
              </div>

              <div className="space-y-6">
                {activeQuiz.questions.map((q, qIdx) => (
                  <div
                    key={qIdx}
                    className="space-y-3 p-4 rounded-2xl bg-slate-950 border border-slate-800"
                  >
                    <p className="text-xs font-bold text-cyan-300">
                      Domanda {qIdx + 1} di {activeQuiz.questions.length}:
                    </p>
                    <p className="text-sm font-semibold text-white">{q.question}</p>
                    <div className="space-y-2">
                      {q.options.map((opt, oIdx) => (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => handleSelectAnswer(qIdx, oIdx)}
                          className={`w-full p-3 rounded-xl text-left border text-xs font-semibold transition-all ${
                            selectedAnswers[qIdx] === oIdx
                              ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleFinishActiveQuiz}
                className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs transition-all shadow-lg shadow-emerald-500/20"
              >
                Conferma Risposte e Calcola Punteggio
              </button>
            </>
          ) : (
            <div className="text-center py-8 space-y-4">
              {quizResult.earnedTokens > 0 ? (
                <Award className="w-12 h-12 text-amber-400 mx-auto animate-bounce" />
              ) : (
                <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
              )}

              <h3 className="text-xl font-bold text-white">
                {quizResult.earnedTokens > 0 ? 'Quiz Superato!' : 'Quiz Completato'}
              </h3>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 max-w-sm mx-auto space-y-1 text-xs">
                <p className="text-slate-300">
                  Risposte corrette:{' '}
                  <strong className="text-cyan-300">
                    {quizResult.correctCount} / {quizResult.totalQs}
                  </strong>{' '}
                  ({quizResult.accuracy}%)
                </p>
                {quizResult.earnedTokens > 0 ? (
                  <p className="text-slate-300">
                    Token accreditati:{' '}
                    <strong className="text-amber-400">+{quizResult.earnedTokens} $QNT</strong>
                  </p>
                ) : (
                  <p className="text-amber-300">
                    Serve almeno il 50% di risposte esatte per ottenere la ricompensa $QNT.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnswers({});
                    setQuizResult(null);
                  }}
                  className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
                >
                  Riprova
                </button>
                <button
                  type="button"
                  onClick={() => setActiveQuiz(null)}
                  className="px-6 py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs"
                >
                  Torna al Feed Quiz
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Multi-Question Wizard Modal */}
      {showWizard && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#080c18] border border-slate-800 rounded-3xl p-6 max-w-2xl w-full space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="font-bold text-sm text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" /> Wizard Creazione Quiz Multiquisito
              </span>
              <button
                type="button"
                onClick={() => setShowWizard(false)}
                className="text-slate-400 hover:text-white font-bold text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handlePublishQuizWizard} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 font-medium">Titolo del Quiz</label>
                  <input
                    type="text"
                    required
                    placeholder="Es. Verifica su Algoritmi & Logica"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 font-medium">
                    Materia / Categoria
                  </label>
                  <select
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="STEM & Informatica">STEM &amp; Informatica</option>
                    <option value="Fisica & Matematica">Fisica &amp; Matematica</option>
                    <option value="IA & Neuro-Mapping">IA &amp; Neuro-Mapping</option>
                    <option value="Scienze & Biologia">Scienze &amp; Biologia</option>
                    <option value="Economia Circolare">Economia Circolare</option>
                  </select>
                </div>
              </div>

              {/* Dynamic Questions List */}
              <div className="space-y-4 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-300">
                    Elenco Quesiti ({questionsList.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddQuestionField}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold hover:bg-cyan-500/30 transition-all flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Aggiungi Domanda
                  </button>
                </div>

                {questionsList.map((q, qIdx) => (
                  <div
                    key={qIdx}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 relative"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">
                        Domanda #{qIdx + 1}
                      </span>
                      {questionsList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveQuestionField(qIdx)}
                          className="text-red-400 hover:text-red-300 p-1 rounded-lg hover:bg-red-950/50"
                          title="Rimuovi questa domanda"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      required
                      placeholder="Scrivi qui il testo del quesito..."
                      value={q.question}
                      onChange={(e) => handleUpdateQuestionText(qIdx, e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />

                    <div className="space-y-2">
                      <label className="text-[10px] text-slate-400 font-mono">
                        Opzioni di Risposta (seleziona la risposta corretta):
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((optText, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`correct-${qIdx}`}
                              checked={q.correctAnswer === oIdx}
                              onChange={() => handleSetCorrectAnswer(qIdx, oIdx)}
                              className="accent-cyan-500 cursor-pointer"
                              title="Segna come risposta corretta"
                            />
                            <input
                              type="text"
                              required
                              placeholder={`Opzione ${oIdx + 1}`}
                              value={optText}
                              onChange={(e) => handleUpdateOptionText(qIdx, oIdx, e.target.value)}
                              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleAddQuestionField}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-slate-300 border border-slate-800 hover:text-white text-xs font-bold"
                >
                  + Aggiungi Domanda
                </button>

                <button
                  type="submit"
                  disabled={publishing}
                  className="px-6 py-3 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all shadow-lg shadow-cyan-500/20 disabled:opacity-50"
                >
                  {publishing ? 'Pubblicazione...' : 'Pubblica Quiz su Firestore'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
