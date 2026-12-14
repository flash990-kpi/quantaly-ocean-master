'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  Square,
  Plus,
  RefreshCw,
  Trash2,
  ExternalLink,
  Volume2,
  ListChecks,
  Video,
  Lock,
  Swords,
  ArrowRight,
  X,
} from 'lucide-react';
import {
  classroomService,
  calendarService,
  tasksService,
  WorkspaceAuthError,
} from '@/lib/workspaceService';
import { aiService } from '@/services/aiService';
import { useToast } from '@/context/ToastContext';
import WorkspaceConnectBanner from '@/components/ui/WorkspaceConnectBanner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import StudentNoticeHeroCard from '@/components/features/dashboard/StudentNoticeHeroCard';
import { getSubjectAccent } from '@/lib/subjectColors';
import type {
  AppTabId,
  SchoolStudentNotice,
  UserProfile,
  WorkspaceCalendarEvent,
  WorkspaceCourse,
  WorkspaceCourseWork,
  WorkspaceTask,
} from '@/types';

interface DashboardViewProps {
  user: UserProfile;
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean>;
  onNavigate: (tab: AppTabId) => void;
  studentNotices?: SchoolStudentNotice[];
  onAcknowledgeStudentNotice?: (noticeId: string) => Promise<void> | void;
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'primary' | 'danger';
  action: () => Promise<void>;
}

export default function DashboardView({
  user,
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
  onNavigate,
  studentNotices = [],
  onAcknowledgeStudentNotice,
}: DashboardViewProps) {
  const { toast } = useToast();
  const [courses, setCourses] = useState<WorkspaceCourse[]>([]);
  const [courseWorkMap, setCourseWorkMap] = useState<Record<string, WorkspaceCourseWork[]>>({});
  const [events, setEvents] = useState<WorkspaceCalendarEvent[]>([]);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [taskListId, setTaskListId] = useState<string>('@default');
  const [loading, setLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Inline creation drawers
  const [showAddCourse, setShowAddCourse] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseSection, setNewCourseSection] = useState('');

  const [showAddEvent, setShowAddEvent] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventTime, setNewEventTime] = useState('15:00');

  useEffect(() => {
    setNewEventDate((prev) => prev || new Date().toISOString().split('T')[0]);
  }, []);

  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  const [breakingTaskId, setBreakingTaskId] = useState<string | null>(null);
  const [microStepsByTask, setMicroStepsByTask] = useState<Record<string, string[]>>({});

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    if (!workspaceConnected) {
      setCourses([]);
      setEvents([]);
      setTasks([]);
      setSyncError(null);
      return;
    }

    setLoading(true);
    setSyncError(null);
    const errors: string[] = [];

    const [coursesRes, eventsRes, taskListsRes] = await Promise.allSettled([
      classroomService.listCourses(),
      calendarService.listEvents(),
      tasksService.listTaskLists(),
    ]);

    if (coursesRes.status === 'fulfilled') {
      const activeCourses = coursesRes.value.courses ?? [];
      setCourses(activeCourses);

      const topCourses = activeCourses.slice(0, 3);
      const cwResults = await Promise.allSettled(
        topCourses.map((c) => classroomService.listCourseWork(c.id))
      );
      const nextMap: Record<string, WorkspaceCourseWork[]> = {};
      topCourses.forEach((course, idx) => {
        const res = cwResults[idx];
        if (res.status === 'fulfilled') {
          nextMap[course.id] = (res.value.courseWork ?? []).slice(0, 3);
        }
      });
      setCourseWorkMap(nextMap);
    } else if (!(coursesRes.reason instanceof WorkspaceAuthError)) {
      errors.push('Classroom');
    }

    if (eventsRes.status === 'fulfilled') {
      setEvents(eventsRes.value.items ?? []);
    } else if (!(eventsRes.reason instanceof WorkspaceAuthError)) {
      errors.push('Calendar');
    }

    if (taskListsRes.status === 'fulfilled') {
      const lists = taskListsRes.value.items ?? [];
      const primaryId = lists[0]?.id || '@default';
      setTaskListId(primaryId);
      try {
        const taskItemsRes = await tasksService.listTasks(primaryId);
        setTasks(taskItemsRes.items ?? []);
      } catch {
        errors.push('Tasks');
      }
    } else if (!(taskListsRes.reason instanceof WorkspaceAuthError)) {
      errors.push('Tasks');
    }

    if (errors.length > 0) {
      setSyncError(
        `Alcuni servizi (${errors.join(', ')}) hanno risposto con un errore. Verifica i permessi o riprova la sincronizzazione.`
      );
    }

    setLoading(false);
  }, [workspaceConnected]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const runConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setConfirmLoading(true);
    try {
      await pendingConfirm.action();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Operazione Workspace non riuscita.';
      toast({ title: 'Errore Google Workspace', description: msg, variant: 'error' });
    } finally {
      setConfirmLoading(false);
      setPendingConfirm(null);
    }
  };

  const requestCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim()) return;
    const title = newCourseName.trim();
    const section = newCourseSection.trim();
    setPendingConfirm({
      title: 'Creare un nuovo corso su Google Classroom?',
      description: `Verrà creato il corso "${title}"${section ? ` (${section})` : ''} sul tuo account Google Classroom.`,
      confirmLabel: 'Crea corso',
      variant: 'primary',
      action: async () => {
        await classroomService.createCourse({ name: title, section: section || undefined });
        setNewCourseName('');
        setNewCourseSection('');
        setShowAddCourse(false);
        toast({
          title: 'Corso creato su Classroom',
          description: `"${title}" è ora attivo nel tuo registro.`,
          variant: 'success',
        });
        await loadWorkspaceData();
      },
    });
  };

  const requestCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim()) return;
    const summary = newEventTitle.trim();
    const startIso = new Date(`${newEventDate}T${newEventTime}:00`).toISOString();
    const endIso = new Date(new Date(startIso).getTime() + 60 * 60 * 1000).toISOString();

    setPendingConfirm({
      title: 'Aggiungere evento su Google Calendar?',
      description: `Verrà pianificato "${summary}" il ${newEventDate} alle ${newEventTime} sul tuo Google Calendar primario.`,
      confirmLabel: 'Salva evento',
      variant: 'primary',
      action: async () => {
        await calendarService.createEvent({
          summary,
          start: { dateTime: startIso },
          end: { dateTime: endIso },
        });
        setNewEventTitle('');
        setShowAddEvent(false);
        toast({
          title: 'Evento aggiunto a Google Calendar',
          description: `"${summary}" sincronizzato correttamente.`,
          variant: 'success',
        });
        await loadWorkspaceData();
      },
    });
  };

  const requestDeleteEvent = (ev: WorkspaceCalendarEvent) => {
    setPendingConfirm({
      title: 'Eliminare questo evento da Google Calendar?',
      description: `L’evento "${ev.summary || 'Senza titolo'}" verrà rimosso dal tuo calendario Google.`,
      confirmLabel: 'Elimina evento',
      variant: 'danger',
      action: async () => {
        await calendarService.deleteEvent(ev.id);
        setEvents((prev) => prev.filter((item) => item.id !== ev.id));
        toast({
          title: 'Evento eliminato',
          description: `"${ev.summary || 'Evento'}" rimosso da Google Calendar.`,
          variant: 'info',
        });
      },
    });
  };

  const requestCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const title = newTaskTitle.trim();
    const notes = newTaskNotes.trim();
    setPendingConfirm({
      title: 'Creare nuova attività su Google Tasks?',
      description: `L’attività "${title}" verrà aggiunta alla tua lista Google Tasks.`,
      confirmLabel: 'Crea attività',
      variant: 'primary',
      action: async () => {
        await tasksService.createTask(title, notes || undefined, taskListId);
        setNewTaskTitle('');
        setNewTaskNotes('');
        setShowAddTask(false);
        toast({
          title: 'Attività creata su Google Tasks',
          description: `"${title}" aggiunta alla lista.`,
          variant: 'success',
        });
        await loadWorkspaceData();
      },
    });
  };

  const requestToggleTask = (task: WorkspaceTask) => {
    const nextStatus = task.status === 'completed' ? 'needsAction' : 'completed';
    setPendingConfirm({
      title:
        nextStatus === 'completed'
          ? 'Segnare attività come completata?'
          : 'Riaprire questa attività su Google Tasks?',
      description: `Lo stato di "${task.title}" verrà aggiornato su Google Tasks.`,
      confirmLabel: nextStatus === 'completed' ? 'Completa' : 'Riapri',
      variant: 'primary',
      action: async () => {
        await tasksService.updateTaskStatus(task.id, nextStatus, taskListId);
        setTasks((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
        );
        toast({
          title: nextStatus === 'completed' ? 'Attività completata' : 'Attività riaperta',
          description: task.title,
          variant: 'success',
        });
      },
    });
  };

  const requestDeleteTask = (task: WorkspaceTask) => {
    setPendingConfirm({
      title: 'Eliminare attività da Google Tasks?',
      description: `"${task.title}" verrà eliminata definitivamente da Google Tasks.`,
      confirmLabel: 'Elimina',
      variant: 'danger',
      action: async () => {
        await tasksService.deleteTask(task.id, taskListId);
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        toast({
          title: 'Attività eliminata',
          description: task.title,
          variant: 'info',
        });
      },
    });
  };

  const handleDecomposeTask = async (task: WorkspaceTask) => {
    setBreakingTaskId(task.id);
    try {
      const steps = await aiService.decomposeTask(task.title, task.notes);
      setMicroStepsByTask((prev) => ({ ...prev, [task.id]: steps }));
    } catch {
      toast({
        title: 'Scomposizione non disponibile',
        description: 'Riprova tra qualche istante.',
        variant: 'warning',
      });
    } finally {
      setBreakingTaskId(null);
    }
  };

  const speakText = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'it-IT';
      utterance.rate = user.neuroSettings?.ttsRate ?? 0.95;
      utterance.pitch = user.neuroSettings?.ttsPitch ?? 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  const openTasksCount = tasks.filter((t) => t.status !== 'completed').length;

  return (
    <div className="space-y-6">
      {/* FIRST CARD: Targeted Personal Student Notices & New School Tournaments (ONLY for this user) */}
      {studentNotices.length > 0 && onAcknowledgeStudentNotice && (
        <StudentNoticeHeroCard
          notices={studentNotices}
          onAcknowledge={onAcknowledgeStudentNotice}
          onNavigate={onNavigate}
        />
      )}

      {/* Header Welcome & Primary Actions */}
      <div className="relative overflow-hidden q-card-elevated rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <AuroraBackdrop variant="header" />
        <div className="relative z-10 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
            Console Google Workspace
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] mt-1">
            Ciao, {user.displayName.split(' ')[0]}
          </h2>
          <p className="text-sm text-[#C7C7CC] mt-1 break-words">
            {user.schoolName} · Codice Quantaly{' '}
            <span className="font-mono text-[#FF6B2B] font-semibold">{user.userCode}</span>
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('meet')}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors"
          >
            <Video className="w-4 h-4" />
            <span>Aula Google Meet</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-sm font-medium text-white flex items-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4 text-[#FF6B2B]" />
            <span>Messaggi Protetti</span>
          </button>

          {workspaceConnected && (
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              disabled={loading}
              className="min-h-[42px] px-3.5 py-2.5 rounded-xl bg-[#050506]/80 hover:bg-[#141518] border border-[#222429] text-sm font-medium text-[#CBD5E1] flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 text-[#FF6B2B] ${loading ? 'animate-spin' : ''}`} />
              <span>Aggiorna</span>
            </button>
          )}
        </div>
      </div>

      <WorkspaceConnectBanner
        connected={workspaceConnected}
        connecting={isConnectingWorkspace}
        onConnect={onConnectWorkspace}
      />

      {syncError && (
        <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-200 text-xs flex items-center justify-between gap-3">
          <span>{syncError}</span>
          <button
            type="button"
            onClick={() => void onConnectWorkspace()}
            className="text-[#FF6B2B] hover:text-[#FF7E45] font-semibold flex-shrink-0"
          >
            Riautorizza Google
          </button>
        </div>
      )}

      {/* Unboxed KPI Metric Strip — Data breathes directly on the canvas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#1E2026] divide-y lg:divide-y-0 sm:divide-x divide-[#1E2026]">
        <div className="py-4 sm:px-5 first:sm:pl-1">
          <p className="text-xs text-[#9A9DA6]">Corsi Classroom</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] tabular-nums mt-1">
            {courses.length}
          </p>
        </div>
        <div className="py-4 px-3 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Eventi in agenda</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] tabular-nums mt-1">
            {events.length}
          </p>
        </div>
        <div className="py-4 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Attività aperte</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] tabular-nums mt-1">
            {openTasksCount}
          </p>
        </div>
        <div className="py-4 px-3 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Saldo disponibile</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#FF6B2B] tabular-nums mt-1">
            {user.qntTokens.toLocaleString('it-IT')} $QNT
          </p>
        </div>
      </div>

      {/* Main 3-Column Elevated Top-Lit Interactive Workspace Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Column 1: Google Classroom */}
        <section className="q-card-elevated rounded-2xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#FF6B2B]/12 border border-[#FF6B2B]/25 text-[#FF6B2B] flex items-center justify-center">
                <BookOpen className="w-3.5 h-3.5" />
              </span>
              <h3 className="font-display text-base font-bold text-[#F5F5F7]">Google Classroom</h3>
            </div>
            {workspaceConnected && (
              <button
                type="button"
                onClick={() => setShowAddCourse((v) => !v)}
                className="p-1.5 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#CBD5E1] transition-colors"
                title="Crea corso Classroom"
                aria-label="Crea corso Classroom"
              >
                {showAddCourse ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>
            )}
          </div>

          {showAddCourse && (
            <form
              onSubmit={requestCreateCourse}
              className="p-4 border-b border-[#1E2026] bg-[#050506] space-y-3"
            >
              <input
                type="text"
                required
                placeholder="Nome corso (es. Fisica 5A)"
                value={newCourseName}
                onChange={(e) => setNewCourseName(e.target.value)}
                className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <input
                type="text"
                placeholder="Sezione o materia (opzionale)"
                value={newCourseSection}
                onChange={(e) => setNewCourseSection(e.target.value)}
                className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors"
              >
                Crea su Classroom
              </button>
            </form>
          )}

          <div className="divide-y divide-[#1E2026]">
            {loading ? (
              <p className="p-5 text-xs text-[#9A9DA6]">Caricamento corsi da Google Classroom...</p>
            ) : !workspaceConnected ? (
              <div className="p-5 space-y-2">
                <p className="text-xs text-[#9A9DA6]">
                  Collega il tuo account Google per visualizzare i corsi e i compiti assegnati.
                </p>
              </div>
            ) : courses.length === 0 ? (
              <div className="p-5 space-y-3">
                <p className="text-xs text-[#9A9DA6]">
                  Nessun corso attivo trovato nel tuo account Google Classroom.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddCourse(true)}
                  className="text-xs font-semibold text-[#FF6B2B] hover:text-[#FF7E45]"
                >
                  + Crea il tuo primo corso
                </button>
              </div>
            ) : (
              courses.map((course) => {
                const works = courseWorkMap[course.id] ?? [];
                const accent = getSubjectAccent(`${course.name} ${course.section || ''}`);
                const SubjectIcon = accent.Icon;
                return (
                  <div
                    key={course.id}
                    className="p-4 space-y-2 hover:bg-[#141518]/60 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg border flex items-center justify-center flex-shrink-0 mt-0.5 ${accent.iconBgClass}`}
                        >
                          <SubjectIcon className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F5F5F7] truncate">{course.name}</p>
                          <p className="text-xs text-[#9A9DA6] truncate mt-0.5">
                            {[
                              course.section,
                              course.room,
                              course.enrollmentCode ? `Codice ${course.enrollmentCode}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Corso attivo'}
                          </p>
                        </div>
                      </div>
                      {course.alternateLink && (
                        <a
                          href={course.alternateLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-[#6B6E77] hover:text-[#FF6B2B] transition-colors flex-shrink-0"
                          title="Apri su Google Classroom"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    {works.length > 0 && (
                      <div className="pt-2 border-t border-[#1E2026] space-y-1.5">
                        {works.map((w) => (
                          <div
                            key={w.id}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-[#CBD5E1] truncate">{w.title}</span>
                            {w.dueDate && (
                              <span className="text-[11px] text-[#6B6E77] tabular-nums flex-shrink-0">
                                {w.dueDate.day}/{w.dueDate.month}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Column 2: Google Calendar */}
        <section className="q-card-elevated rounded-2xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-sky-500/12 border border-sky-400/25 text-sky-400 flex items-center justify-center">
                <Calendar className="w-3.5 h-3.5" />
              </span>
              <h3 className="font-display text-base font-bold text-[#F5F5F7]">Google Calendar</h3>
            </div>
            {workspaceConnected && (
              <button
                type="button"
                onClick={() => setShowAddEvent((v) => !v)}
                className="p-1.5 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#CBD5E1] transition-colors"
                title="Aggiungi evento"
                aria-label="Aggiungi evento"
              >
                {showAddEvent ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>
            )}
          </div>

          {showAddEvent && (
            <form
              onSubmit={requestCreateEvent}
              className="p-4 border-b border-[#1E2026] bg-[#050506] space-y-3"
            >
              <input
                type="text"
                required
                placeholder="Titolo lezione o verifica"
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  className="bg-[#0D0E10] border border-[#222429] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                />
                <input
                  type="time"
                  required
                  value={newEventTime}
                  onChange={(e) => setNewEventTime(e.target.value)}
                  className="bg-[#0D0E10] border border-[#222429] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors"
              >
                Salva su Google Calendar
              </button>
            </form>
          )}

          <div className="divide-y divide-[#1E2026]">
            {loading ? (
              <p className="p-5 text-xs text-[#9A9DA6]">Caricamento eventi da Google Calendar...</p>
            ) : !workspaceConnected ? (
              <p className="p-5 text-xs text-[#9A9DA6]">
                Collega Google Workspace per sincronizzare le lezioni e le verifiche in agenda.
              </p>
            ) : events.length === 0 ? (
              <div className="p-5 space-y-3">
                <p className="text-xs text-[#9A9DA6]">
                  Nessun evento programmato nei prossimi giorni.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddEvent(true)}
                  className="text-xs font-semibold text-[#FF6B2B] hover:text-[#FF7E45]"
                >
                  + Aggiungi una lezione in agenda
                </button>
              </div>
            ) : (
              events.slice(0, 8).map((ev) => {
                const startRaw = ev.start?.dateTime || ev.start?.date;
                const formattedDate = startRaw
                  ? new Date(startRaw).toLocaleString('it-IT', {
                      day: '2-digit',
                      month: 'short',
                      hour: ev.start?.dateTime ? '2-digit' : undefined,
                      minute: ev.start?.dateTime ? '2-digit' : undefined,
                    })
                  : 'Orario da definire';

                return (
                  <div
                    key={ev.id}
                    className="p-4 flex items-start justify-between gap-3 hover:bg-[#141518]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {ev.summary || 'Evento senza titolo'}
                      </p>
                      <p className="text-xs text-[#9A9DA6] tabular-nums mt-0.5">{formattedDate}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => requestDeleteEvent(ev)}
                      className="p-1.5 text-[#6B6E77] hover:text-rose-400 transition-colors flex-shrink-0"
                      title="Elimina evento"
                      aria-label="Elimina evento"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Column 3: Google Tasks */}
        <section className="q-card-elevated rounded-2xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-emerald-500/12 border border-emerald-400/25 text-emerald-400 flex items-center justify-center">
                <CheckSquare className="w-3.5 h-3.5" />
              </span>
              <h3 className="font-display text-base font-bold text-[#F5F5F7]">Google Tasks</h3>
            </div>
            {workspaceConnected && (
              <button
                type="button"
                onClick={() => setShowAddTask((v) => !v)}
                className="p-1.5 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#CBD5E1] transition-colors"
                title="Nuova attività"
                aria-label="Nuova attività"
              >
                {showAddTask ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>
            )}
          </div>

          {showAddTask && (
            <form
              onSubmit={requestCreateTask}
              className="p-4 border-b border-[#1E2026] bg-[#050506] space-y-3"
            >
              <input
                type="text"
                required
                placeholder="Titolo attività (es. Esercizi pag. 42)"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <input
                type="text"
                placeholder="Note aggiuntive (opzionale)"
                value={newTaskNotes}
                onChange={(e) => setNewTaskNotes(e.target.value)}
                className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors"
              >
                Salva su Google Tasks
              </button>
            </form>
          )}

          <div className="divide-y divide-[#1E2026]">
            {loading ? (
              <p className="p-5 text-xs text-[#9A9DA6]">Caricamento attività da Google Tasks...</p>
            ) : !workspaceConnected ? (
              <p className="p-5 text-xs text-[#9A9DA6]">
                Collega Google Workspace per gestire i tuoi compiti e scomporli in micro-passi.
              </p>
            ) : tasks.length === 0 ? (
              <div className="p-5 space-y-3">
                <p className="text-xs text-[#9A9DA6]">
                  Nessuna attività nella tua lista Google Tasks.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddTask(true)}
                  className="text-xs font-semibold text-[#FF6B2B] hover:text-[#FF7E45]"
                >
                  + Crea la prima attività
                </button>
              </div>
            ) : (
              tasks.slice(0, 10).map((task) => {
                const isDone = task.status === 'completed';
                const steps = microStepsByTask[task.id];
                return (
                  <div
                    key={task.id}
                    className="p-4 space-y-2 hover:bg-[#141518]/60 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => requestToggleTask(task)}
                        className="mt-0.5 text-[#FF6B2B] hover:text-[#FF7E45] flex-shrink-0"
                        aria-label={isDone ? 'Riapri attività' : 'Completa attività'}
                      >
                        {isDone ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Square className="w-4 h-4 text-[#6B6E77]" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            isDone ? 'line-through text-[#6B6E77]' : 'text-white'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.notes && (
                          <p className="text-xs text-[#6B6E77] mt-0.5 line-clamp-2">{task.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => speakText(task.title)}
                          className="p-1 text-[#6B6E77] hover:text-white transition-colors"
                          title="Leggi ad alta voce"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDecomposeTask(task)}
                          disabled={breakingTaskId === task.id}
                          className="p-1 text-[#6B6E77] hover:text-[#FF6B2B] transition-colors disabled:opacity-40"
                          title="Dividi in micro-passi"
                        >
                          <ListChecks className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteTask(task)}
                          className="p-1 text-[#6B6E77] hover:text-rose-400 transition-colors"
                          title="Elimina attività"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {steps && steps.length > 0 && (
                      <div className="pl-6 space-y-1.5">
                        <p className="text-[10px] font-medium text-[#FF6B2B] uppercase tracking-wider">
                          Generato da IA assistiva (Art. 50 AI Act) · Dati personali oscurati · Verifica umana richiesta
                        </p>
                        <ol className="space-y-1 text-xs text-[#9A9DA6] list-decimal pl-4">
                          {steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Quick-Access Card: Polo Studentesco Pomeridiano */}
      <section className="q-card-elevated rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-[#FF6B2B]/12 border border-[#FF6B2B]/30 text-[#FF6B2B] flex items-center justify-center flex-shrink-0">
            <Swords className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF6B2B]">
              Polo Studentesco Pomeridiano
            </p>
            <h3 className="font-display text-base font-bold text-[#F5F5F7]">
              Tornei d’Istituto, SOS Verifica &amp; Quantaly Drop
            </h3>
            <p className="text-xs text-[#C7C7CC] mt-0.5">
              Tabelloni live, tutoraggio tra pari, attestati anti-frode 500 $QNT e Registro di Cassa trasparente.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('campus')}
          className="min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-2 flex-shrink-0 transition-colors"
        >
          <span>Apri Polo &amp; Tornei</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Conferma'}
        variant={pendingConfirm?.variant || 'primary'}
        loading={confirmLoading}
        onConfirm={runConfirmedAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
