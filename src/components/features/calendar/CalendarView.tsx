'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar as CalendarIcon, Plus, RefreshCw, Trash2, ExternalLink, Clock } from 'lucide-react';
import { calendarService } from '@/lib/workspaceService';
import { useToast } from '@/context/ToastContext';
import WorkspaceConnectBanner from '@/components/ui/WorkspaceConnectBanner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import type { WorkspaceCalendarEvent } from '@/types';

interface CalendarViewProps {
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean>;
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'primary' | 'danger';
  action: () => Promise<void>;
}

export default function CalendarView({
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
}: CalendarViewProps) {
  const { toast } = useToast();
  const [events, setEvents] = useState<WorkspaceCalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);

  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('15:00');
  const [durationMinutes, setDurationMinutes] = useState(60);

  useEffect(() => {
    setDate((prev) => prev || new Date().toISOString().split('T')[0]);
  }, []);

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const fetchEvents = useCallback(async () => {
    if (!workspaceConnected) {
      setEvents([]);
      return;
    }
    setLoading(true);
    try {
      const res = await calendarService.listEvents();
      setEvents(res.items ?? []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore sincronizzazione Google Calendar.';
      toast({ title: 'Errore Calendar', description: msg, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [workspaceConnected, toast]);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  const runConfirmed = async () => {
    if (!pendingConfirm) return;
    setConfirmLoading(true);
    try {
      await pendingConfirm.action();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Operazione non riuscita.';
      toast({ title: 'Errore Google Calendar', description: msg, variant: 'error' });
    } finally {
      setConfirmLoading(false);
      setPendingConfirm(null);
    }
  };

  const requestCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    const title = summary.trim();
    const startIso = new Date(`${date}T${startTime}:00`).toISOString();
    const endIso = new Date(new Date(startIso).getTime() + durationMinutes * 60 * 1000).toISOString();

    setPendingConfirm({
      title: 'Salvare evento su Google Calendar?',
      description: `Verrà creato "${title}" il ${date} alle ${startTime} (${durationMinutes} min).`,
      confirmLabel: 'Salva evento',
      variant: 'primary',
      action: async () => {
        await calendarService.createEvent({
          summary: title,
          description: description.trim() || undefined,
          start: { dateTime: startIso },
          end: { dateTime: endIso },
        });
        setSummary('');
        setDescription('');
        toast({
          title: 'Evento aggiunto',
          description: `"${title}" sincronizzato con Google Calendar.`,
          variant: 'success',
        });
        await fetchEvents();
      },
    });
  };

  const requestRecoverySlot = () => {
    const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 45 * 60 * 1000);

    setPendingConfirm({
      title: 'Pianificare pausa di recupero cognitivo?',
      description: `Verrà aggiunto uno slot di 45 minuti oggi alle ${start.toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      })} sul tuo Google Calendar.`,
      confirmLabel: 'Pianifica pausa',
      variant: 'primary',
      action: async () => {
        await calendarService.createEvent({
          summary: 'Pausa recupero cognitivo (Quantaly)',
          description: 'Slot protetto per ridurre il sovraccarico di studio.',
          start: { dateTime: start.toISOString() },
          end: { dateTime: end.toISOString() },
        });
        toast({
          title: 'Pausa pianificata',
          description: 'Slot inserito nel tuo Google Calendar.',
          variant: 'success',
        });
        await fetchEvents();
      },
    });
  };

  const requestDeleteEvent = (ev: WorkspaceCalendarEvent) => {
    setPendingConfirm({
      title: 'Eliminare evento da Google Calendar?',
      description: `L’evento "${ev.summary || 'Senza titolo'}" sarà eliminato dal calendario Google.`,
      confirmLabel: 'Elimina',
      variant: 'danger',
      action: async () => {
        await calendarService.deleteEvent(ev.id);
        setEvents((prev) => prev.filter((item) => item.id !== ev.id));
        toast({
          title: 'Evento rimosso',
          description: ev.summary || 'Evento eliminato.',
          variant: 'info',
        });
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#1E2026]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Agenda Google Calendar</h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            Visualizza, pianifica ed elimina lezioni o pause di recupero direttamente sul tuo
            calendario.
          </p>
        </div>

        {workspaceConnected && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={requestRecoverySlot}
              className="px-3.5 py-2 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-xs font-medium text-[#CBD5E1] flex items-center gap-2 transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-[#FF6B2B]" />
              <span>Aggiungi pausa 45m</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchEvents()}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-xs font-medium text-[#CBD5E1] flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FF6B2B] ${loading ? 'animate-spin' : ''}`} />
              <span>Aggiorna</span>
            </button>
          </div>
        )}
      </div>

      <WorkspaceConnectBanner
        connected={workspaceConnected}
        connecting={isConnectingWorkspace}
        onConnect={onConnectWorkspace}
        contextLabel="gli eventi del tuo Google Calendar"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={requestCreateEvent}
          className="lg:col-span-4 bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-[#1E2026]">
            <Plus className="w-4 h-4 text-[#FF6B2B]" />
            <h3 className="font-display text-base font-bold text-white">Nuovo evento</h3>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Titolo</label>
            <input
              type="text"
              required
              disabled={!workspaceConnected}
              placeholder="Es. Verifica di Fisica"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] disabled:opacity-50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Data</label>
              <input
                type="date"
                required
                disabled={!workspaceConnected}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B] disabled:opacity-50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Ora</label>
              <input
                type="time"
                required
                disabled={!workspaceConnected}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B] disabled:opacity-50"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Durata</label>
            <select
              disabled={!workspaceConnected}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B] disabled:opacity-50"
            >
              <option value={30}>30 minuti</option>
              <option value={45}>45 minuti</option>
              <option value={60}>1 ora</option>
              <option value={90}>1 ora e 30</option>
              <option value={120}>2 ore</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Note (opzionale)</label>
            <textarea
              rows={2}
              disabled={!workspaceConnected}
              placeholder="Argomenti, aula o materiali..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] disabled:opacity-50 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={!workspaceConnected}
            className="w-full py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors disabled:opacity-50"
          >
            Salva su Google Calendar
          </button>
        </form>

        <div className="lg:col-span-8 bg-[#0D0E10] border border-[#222429] rounded-2xl">
          <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#FF6B2B]" />
              <h3 className="font-display text-base font-bold text-white">Prossimi eventi</h3>
            </div>
            <span className="text-xs text-[#6B6E77] tabular-nums">{events.length} in agenda</span>
          </div>

          <div className="divide-y divide-[#1E2026]">
            {loading ? (
              <p className="p-6 text-sm text-[#9A9DA6]">Caricamento eventi in corso...</p>
            ) : !workspaceConnected ? (
              <p className="p-6 text-sm text-[#9A9DA6]">
                Connetti Google Workspace per leggere i tuoi eventi di calendario.
              </p>
            ) : events.length === 0 ? (
              <p className="p-6 text-sm text-[#9A9DA6]">
                Nessun evento imminente nel calendario primario.
              </p>
            ) : (
              events.map((ev) => {
                const rawStart = ev.start?.dateTime || ev.start?.date;
                const rawEnd = ev.end?.dateTime;
                const startDate = rawStart ? new Date(rawStart) : null;
                const endDate = rawEnd ? new Date(rawEnd) : null;

                return (
                  <div
                    key={ev.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#141518]/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-white">
                        {ev.summary || 'Evento senza titolo'}
                      </p>
                      <p className="text-xs text-[#9A9DA6] tabular-nums">
                        {startDate
                          ? startDate.toLocaleDateString('it-IT', {
                              weekday: 'short',
                              day: '2-digit',
                              month: 'long',
                            })
                          : 'Data non definita'}
                        {startDate && ev.start?.dateTime
                          ? ` · ${startDate.toLocaleTimeString('it-IT', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''}
                        {endDate
                          ? ` - ${endDate.toLocaleTimeString('it-IT', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''}
                      </p>
                      {ev.description && (
                        <p className="text-xs text-[#6B6E77] line-clamp-2">{ev.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#9A9DA6] hover:text-white transition-colors"
                          title="Apri su Google Calendar"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => requestDeleteEvent(ev)}
                        className="p-2 rounded-xl bg-[#141518] hover:bg-rose-950/60 border border-[#262930] text-[#9A9DA6] hover:text-rose-400 transition-colors"
                        title="Elimina evento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Conferma'}
        variant={pendingConfirm?.variant || 'primary'}
        loading={confirmLoading}
        onConfirm={runConfirmed}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
