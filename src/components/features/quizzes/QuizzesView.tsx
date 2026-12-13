'use client';

import React, { useState, useEffect } from 'react';
import { HelpCircle, Plus, Play, CheckCircle2, Coins, RotateCcw, X } from 'lucide-react';
import { quizService } from '@/services/quizService';
import { getSubjectAccent } from '@/lib/subjectColors';
import { useToast } from '@/context/ToastContext';
import type { QuizItem, QuizQuestion, UserProfile } from '@/types';

interface QuizzesViewProps {
  user: UserProfile;
  onRewardTokens: (amount: number, reason: string) => Promise<void> | void;
}

const STARTER_QUIZZES: QuizItem[] = [
  {
    id: 'starter-physics',
    title: 'Leggi di Newton e Dinamica',
    subject: 'Fisica',
    author: 'Dipartimento STEM',
    questionsCount: 3,
    tokenReward: 120,
    hitlStatus: 'approved',
    status: 'published',
    questions: [
      {
        question: 'Quale grandezza fisica si misura in Newton (N)?',
        options: ['Forza', 'Energia', 'Potenza', 'Pressione'],
        correctAnswer: 0,
      },
      {
        question: 'Se la forza risultante su un corpo è nulla, la sua velocità:',
        options: ['Resta costante', 'Aumenta linearmente', 'Diminuisce a zero', 'Raddoppia'],
        correctAnswer: 0,
      },
      {
        question: 'Quale formula esprime il secondo principio della dinamica?',
        options: ['F = m * a', 'E = m * c^2', 'P = F / S', 'v = s / t'],
        correctAnswer: 0,
      },
    ],
  },
];

export default function QuizzesView({ user, onRewardTokens }: QuizzesViewProps) {
  const { toast } = useToast();
  const [quizzes, setQuizzes] = useState<QuizItem[]>(STARTER_QUIZZES);
  const [loading, setLoading] = useState(true);

  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Informatica');
  const [draftQuestion, setDraftQuestion] = useState('');
  const [draftOptions, setDraftOptions] = useState(['', '', '', '']);
  const [draftCorrect, setDraftCorrect] = useState(0);
  const [draftQuestions, setDraftQuestions] = useState<QuizQuestion[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    quizService
      .listPublishedQuizzes(30)
      .then((list) => {
        if (active && list.length > 0) {
          setQuizzes(list);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const startQuiz = (quiz: QuizItem) => {
    setActiveQuiz(quiz);
    setQIdx(0);
    setScore(0);
    setSelected(null);
    setFinished(false);
  };

  const handleSelectOption = (idx: number) => {
    if (!activeQuiz || selected !== null) return;
    setSelected(idx);
    const current = activeQuiz.questions[qIdx];
    const nextScore = idx === current.correctAnswer ? score + 1 : score;
    setScore(nextScore);

    setTimeout(() => {
      if (qIdx + 1 < activeQuiz.questions.length) {
        setQIdx((i) => i + 1);
        setSelected(null);
      } else {
        setFinished(true);
        const earned = Math.round(
          (nextScore / Math.max(1, activeQuiz.questions.length)) * activeQuiz.tokenReward
        );
        if (earned > 0) {
          void onRewardTokens(earned, `Quiz "${activeQuiz.title}"`);
        }
      }
    }, 650);
  };

  const handleAddDraftQuestion = () => {
    if (!draftQuestion.trim() || draftOptions.some((o) => !o.trim())) {
      toast({
        title: 'Campi incompleti',
        description: 'Compila il testo della domanda e tutte e 4 le risposte.',
        variant: 'warning',
      });
      return;
    }
    setDraftQuestions((prev) => [
      ...prev,
      {
        question: draftQuestion.trim(),
        options: draftOptions.map((o) => o.trim()),
        correctAnswer: draftCorrect,
      },
    ]);
    setDraftQuestion('');
    setDraftOptions(['', '', '', '']);
    setDraftCorrect(0);
  };

  const handlePublishQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || draftQuestions.length === 0) {
      toast({
        title: 'Aggiungi almeno una domanda',
        description: 'Inserisci titolo e almeno una domanda prima di pubblicare.',
        variant: 'warning',
      });
      return;
    }
    setSavingQuiz(true);
    try {
      const created = await quizService.createQuiz({
        title: newTitle.trim(),
        subject: newSubject,
        author: user.displayName,
        questions: draftQuestions,
        isDemoUser: user.isDemoUser,
      });
      setQuizzes((prev) => [created, ...prev]);
      setNewTitle('');
      setDraftQuestions([]);
      setShowCreate(false);
      toast({
        title: 'Quiz pubblicato',
        description: `"${created.title}" è ora disponibile per tutta la piattaforma.`,
        variant: 'success',
      });
    } finally {
      setSavingQuiz(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#1E2026]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Quiz Globali</h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            Completa verifiche create dalla community per guadagnare $QNT oppure pubblica nuovi quiz
            su Firestore.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Crea nuovo quiz</span>
        </button>
      </div>

      {activeQuiz ? (
        <div className="q-card-elevated rounded-2xl p-6 max-w-3xl space-y-6">
          {finished ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-[#1E2026]">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Quiz completato</h3>
                  <p className="text-sm text-[#9A9DA6] mt-0.5">{activeQuiz.title}</p>
                </div>
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              </div>
              <p className="text-sm text-[#CBD5E1] tabular-nums">
                Risposte corrette:{' '}
                <strong className="text-white">
                  {score} / {activeQuiz.questions.length}
                </strong>
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => startQuiz(activeQuiz)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Ripeti
                </button>
                <button
                  type="button"
                  onClick={() => setActiveQuiz(null)}
                  className="px-4 py-2 rounded-xl bg-[#141518] border border-[#262930] text-xs font-medium text-[#CBD5E1]"
                >
                  Torna ai quiz
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between pb-4 border-b border-[#1E2026]">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {activeQuiz.title}
                  </h3>
                  <p className="text-xs text-[#9A9DA6] tabular-nums">
                    Domanda {qIdx + 1} di {activeQuiz.questions.length} · {activeQuiz.subject}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveQuiz(null)}
                  className="text-xs text-[#9A9DA6] hover:text-white"
                >
                  Esci
                </button>
              </div>

              <p className="font-display text-lg font-bold text-white">
                {activeQuiz.questions[qIdx].question}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeQuiz.questions[qIdx].options.map((opt, idx) => {
                  const isCorrect = idx === activeQuiz.questions[qIdx].correctAnswer;
                  const isSelected = selected === idx;
                  let cls = 'bg-[#141518] hover:bg-[#1C1E24] border-[#262930] text-white';
                  if (selected !== null) {
                    if (isCorrect) cls = 'bg-emerald-950/60 border-emerald-500 text-emerald-200';
                    else if (isSelected) cls = 'bg-rose-950/60 border-rose-500 text-rose-200';
                    else cls = 'bg-[#050506] border-[#1E2026] text-[#6B6E77]';
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={selected !== null}
                      onClick={() => handleSelectOption(idx)}
                      className={`p-3.5 rounded-xl border text-left text-sm font-medium transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : loading ? (
        <p className="text-sm text-[#9A9DA6]">Caricamento quiz da Firestore...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {quizzes.map((quiz) => {
            const accent = getSubjectAccent(quiz.subject);
            const SubjectIcon = accent.Icon;
            return (
              <article
                key={quiz.id}
                className={`relative overflow-hidden q-card-elevated rounded-2xl p-5 flex flex-col justify-between space-y-4 transition-colors ${accent.borderTintClass}`}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-80"
                  style={{ backgroundImage: accent.glowGradient }}
                />
                <div className="relative z-10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 ${accent.iconBgClass}`}
                      >
                        <SubjectIcon className="w-4 h-4" />
                      </span>
                      <span className="text-xs truncate">
                        <span className={`font-semibold ${accent.textClass}`}>{quiz.subject}</span>
                        <span className="text-[#9A9DA6]"> · {quiz.author}</span>
                      </span>
                    </div>
                    <span className="text-xs text-[#FF6B2B] font-semibold tabular-nums flex items-center gap-1 flex-shrink-0">
                      <Coins className="w-3.5 h-3.5" /> +{quiz.tokenReward}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#F5F5F7]">{quiz.title}</h3>
                  <p className="text-xs text-[#C7C7CC] tabular-nums">
                    {quiz.questions.length} domande verificate
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => startQuiz(quiz)}
                  className="relative z-10 w-full py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 text-[#FF6B2B]" /> Avvia quiz
                </button>
              </article>
            );
          })}
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePublishQuiz}
            className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1E2026]">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#FF6B2B]" /> Pubblica un nuovo quiz
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-[#9A9DA6] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#CBD5E1]">Titolo quiz</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Es. Basi di Algoritmi"
                  className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#CBD5E1]">Materia</label>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#1E2026] space-y-3">
              <p className="text-xs font-semibold text-[#CBD5E1]">
                Aggiungi domanda ({draftQuestions.length} inserite)
              </p>
              <input
                type="text"
                value={draftQuestion}
                onChange={(e) => setDraftQuestion(e.target.value)}
                placeholder="Testo della domanda..."
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {draftOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={draftCorrect === idx}
                      onChange={() => setDraftCorrect(idx)}
                      aria-label={`Risposta corretta ${idx + 1}`}
                      className="accent-[#FF6B2B]"
                    />
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setDraftOptions((prev) =>
                          prev.map((v, i) => (i === idx ? e.target.value : v))
                        )
                      }
                      placeholder={`Opzione ${idx + 1}`}
                      className="flex-1 bg-[#050506] border border-[#222429] rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleAddDraftQuestion}
                className="px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#FF6B2B] transition-colors"
              >
                + Aggiungi domanda alla lista
              </button>
            </div>

            <div className="pt-3 border-t border-[#1E2026] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-xl bg-[#141518] border border-[#262930] text-xs font-medium text-[#CBD5E1]"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={savingQuiz || draftQuestions.length === 0}
                className="px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {savingQuiz ? 'Salvataggio...' : `Pubblica (${draftQuestions.length} domande)`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
