import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Copy,
  Trash2,
  MapPin,
  CalendarCheck2,
  Unlink,
  Clock,
  Pencil,
} from 'lucide-react';
import { api, CalendarEvent } from '@/lib/api';
import { buildGoogleCalendarUrl, formatDateBR, formatMonthLabel, getCurrentMonth, shiftMonth } from '@/lib/format';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_FULL = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysISO(iso: string, delta: number): string {
  const d = parseLocalISO(iso);
  d.setDate(d.getDate() + delta);
  return toLocalISO(d);
}

function getWeekDaysISO(anchorISO: string): string[] {
  const d = parseLocalISO(anchorISO);
  const start = new Date(d);
  start.setDate(d.getDate() - d.getDay()); // Domingo
  return Array.from({ length: 7 }, (_, idx) => {
    const curr = new Date(start);
    curr.setDate(start.getDate() + idx);
    return toLocalISO(curr);
  });
}

export default function CalendarPage() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [searchParams] = useSearchParams();
  const { isKioskMode, isTabletDevice } = useAppSidebar();
  const todayISO = toLocalISO(new Date());
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>(() => {
    const urlView = searchParams.get('view');
    if (urlView === 'day' || urlView === 'week' || urlView === 'month') return urlView;
    return isKioskMode || isTabletDevice ? 'week' : 'month';
  });
  const [month, setMonth] = useState(getCurrentMonth());
  const [selectedDay, setSelectedDay] = useState<string>(todayISO);
  const [showBills, setShowBills] = useState(true);
  const [showTasks, setShowTasks] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    location: '',
    date: todayISO,
    startTime: '09:00',
    endTime: '10:00',
    all_day: false,
    category: 'Família',
    color: '#0f766e',
    visibility: 'family' as 'family' | 'private',
  });

  const [yearNum, monthNum] = month.split('-').map(Number);
  const lastDay = new Date(yearNum, monthNum, 0).getDate();
  const weekDays = useMemo(() => getWeekDaysISO(selectedDay), [selectedDay]);

  const startStr = viewMode === 'month' ? `${month}-01` : viewMode === 'week' ? weekDays[0] : selectedDay;
  const endStr =
    viewMode === 'month'
      ? `${month}-${String(lastDay).padStart(2, '0')}`
      : viewMode === 'week'
      ? weekDays[6]
      : selectedDay;

  const { data } = useQuery({
    queryKey: ['calendar-unified', startStr, endStr],
    queryFn: () =>
      api.get<{ events: CalendarEvent[]; billEvents: CalendarEvent[]; taskEvents: CalendarEvent[] }>(
        `/api/calendar/unified?start=${startStr}&end=${endStr}`
      ),
  });

  const { data: gcalStatus } = useQuery({
    queryKey: ['google-calendar-status'],
    queryFn: () => api.get<{ oauthConfigured: boolean; connected: boolean; icsFeedUrl: string }>('/api/google-calendar/status'),
  });

  const allItems = useMemo(() => {
    const items: CalendarEvent[] = [...(data?.events || [])];
    if (showBills) items.push(...(data?.billEvents || []));
    if (showTasks) items.push(...(data?.taskEvents || []));
    return items.sort((a, b) => a.start_at.localeCompare(b.start_at));
  }, [data, showBills, showTasks]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const item of allItems) {
      const key = item.start_at.slice(0, 10);
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [allItems]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!form.all_day && form.endTime < form.startTime) {
        return Promise.reject(new Error('O horário de término não pode ser anterior ao horário de início.'));
      }
      const payload = {
        title: form.title,
        description: form.description,
        location: form.location,
        start_at: form.all_day ? `${form.date} 00:00:00` : `${form.date} ${form.startTime}:00`,
        end_at: form.all_day ? `${form.date} 23:59:00` : `${form.date} ${form.endTime}:00`,
        all_day: form.all_day,
        category: form.category,
        color: form.color,
        visibility: form.visibility,
        sync_google: true,
      };
      return editingEventId
        ? api.put(`/api/calendar/events/${editingEventId}`, payload)
        : api.post('/api/calendar/events', payload);
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-dashboard'] });
      if (editingEventId) {
        toast.success('Compromisso atualizado!');
      } else {
        toast.success(res.googleSynced ? 'Compromisso criado e sincronizado com o Google Calendar!' : 'Compromisso adicionado!');
      }
      setOpen(false);
      setEditingEventId(null);
      setForm({ ...form, title: '', description: '', location: '' });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/calendar/events/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
      toast.success('Compromisso removido.');
    },
  });

  const syncGoogleMutation = useMutation({
    mutationFn: () => api.post<{ imported: number; pushed: number }>('/api/google-calendar/sync'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
      toast.success(`Sincronizado! ${res.imported} importado(s) do Google e ${res.pushed} enviado(s).`);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const connectGoogle = async () => {
    try {
      const res = await api.get<{ url: string }>('/api/google-calendar/auth-url');
      window.location.href = res.url;
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const disconnectGoogle = async () => {
    await api.post('/api/google-calendar/disconnect');
    queryClient.invalidateQueries({ queryKey: ['google-calendar-status'] });
    toast.success('Google Calendar desconectado.');
  };

  // Montar células do calendário mensal
  const firstWeekday = new Date(yearNum, monthNum - 1, 1).getDay();
  const calendarDays: Array<string | null> = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: lastDay }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];

  const selectedDayItems = itemsByDay.get(selectedDay) || [];

  const handleStep = (delta: -1 | 1) => {
    if (viewMode === 'month') {
      const nextMonth = shiftMonth(month, delta);
      setMonth(nextMonth);
      return;
    }
    const nextDay = addDaysISO(selectedDay, viewMode === 'week' ? delta * 7 : delta);
    setSelectedDay(nextDay);
    setMonth(nextDay.slice(0, 7));
  };

  const handleGoToday = () => {
    const nowToday = toLocalISO(new Date());
    setSelectedDay(nowToday);
    setMonth(nowToday.slice(0, 7));
  };

  const openNewOnDate = (isoDate: string) => {
    setSelectedDay(isoDate);
    setEditingEventId(null);
    setForm({
      title: '',
      description: '',
      location: '',
      date: isoDate,
      startTime: '09:00',
      endTime: '10:00',
      all_day: false,
      category: 'Família',
      color: '#0f766e',
      visibility: 'family',
    });
    setOpen(true);
  };

  const openEditEvent = (item: CalendarEvent) => {
    const cleanStart = String(item.start_at || '').replace('T', ' ');
    const cleanEnd = String(item.end_at || '').replace('T', ' ');
    setEditingEventId(item.id);
    setForm({
      title: item.title || '',
      description: item.description || '',
      location: item.location || '',
      date: cleanStart.slice(0, 10) || selectedDay,
      startTime: cleanStart.slice(11, 16) || '09:00',
      endTime: cleanEnd.slice(11, 16) || '10:00',
      all_day: Boolean(item.all_day),
      category: item.category || 'Família',
      color: item.color || '#0f766e',
      visibility: item.visibility === 'private' ? 'private' : 'family',
    });
    setOpen(true);
  };

  const periodTitle =
    viewMode === 'month'
      ? formatMonthLabel(month)
      : viewMode === 'week'
      ? `Semana de ${formatDateBR(weekDays[0]).slice(0, 5)} a ${formatDateBR(weekDays[6])}`
      : `${WEEKDAYS_FULL[parseLocalISO(selectedDay).getDay()]}, ${formatDateBR(selectedDay)}`;

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Calendário Familiar"
        subtitle="Compromissos, vencimentos de contas, prazos de tarefas e integração Google Calendar"
        actions={
          <Button
            size="sm"
            onClick={() => openNewOnDate(selectedDay)}
            className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
          >
            <Plus className="w-4 h-4" /> Novo Compromisso
          </Button>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {/* Barra de Integração Google Calendar & Filtros */}
        <Card className="bg-blue-500/5 border-blue-500/20">
          <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300">
                <CalendarCheck2 className="w-4 h-4" />
                <span>Google Calendar</span>
              </div>

              {gcalStatus?.connected ? (
                <div className="flex items-center gap-2">
                  <Badge className="bg-emerald-600 text-white">Conectado</Badge>
                  <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => syncGoogleMutation.mutate()} disabled={syncGoogleMutation.isPending}>
                    <RefreshCw className={`w-3 h-3 ${syncGoogleMutation.isPending ? 'animate-spin' : ''}`} /> Sincronizar Agora
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground" onClick={disconnectGoogle}>
                    <Unlink className="w-3 h-3" /> Desconectar
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {gcalStatus?.oauthConfigured && (
                    <Button size="sm" variant="default" className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white" onClick={connectGoogle}>
                      Conectar Conta Google
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1.5"
                    onClick={() => {
                      navigator.clipboard.writeText(gcalStatus?.icsFeedUrl || '');
                      toast.success('Link .ics copiado! No Google Calendar, vá em Outras Agendas (+) → Do URL.');
                    }}
                  >
                    <Copy className="w-3 h-3" /> Copiar Feed .ics p/ Google Calendar
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <Checkbox checked={showBills} onCheckedChange={(v) => setShowBills(Boolean(v))} />
                <span>Mostrar contas/salários</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <Checkbox checked={showTasks} onCheckedChange={(v) => setShowTasks(Boolean(v))} />
                <span>Mostrar tarefas</span>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Seletor de Visão (Hoje | Semana | Mês) & Navegação */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-card/80 border border-border/70 rounded-2xl p-3">
          <div className="inline-flex rounded-xl bg-muted/60 p-1 gap-1">
            {(
              [
                { id: 'day', label: 'Hoje' },
                { id: 'week', label: 'Semana' },
                { id: 'month', label: 'Mês' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setViewMode(mode.id);
                  if (mode.id === 'day' && selectedDay.slice(0, 7) !== month) {
                    setMonth(selectedDay.slice(0, 7));
                  }
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  viewMode === mode.id
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm sm:text-base font-bold capitalize text-foreground mr-1">
              {periodTitle}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleStep(-1)} title="Anterior">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="sm" className="h-8 text-xs font-semibold" onClick={handleGoToday}>
                Hoje
              </Button>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleStep(1)} title="Próximo">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* VISÃO HOJE (Dia focado — ideal para leitura rápida no Tablet) */}
        {viewMode === 'day' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg">
                  {WEEKDAYS_FULL[parseLocalISO(selectedDay).getDay()]} • {formatDateBR(selectedDay)}
                </CardTitle>
                {selectedDay === todayISO && (
                  <Badge className="bg-teal-600 text-white">Hoje</Badge>
                )}
              </div>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openNewOnDate(selectedDay)}>
                <Plus className="w-4 h-4" /> Adicionar neste dia
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {selectedDayItems.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <p className="text-base font-medium">Dia livre! Nenhum compromisso, conta ou tarefa para {formatDateBR(selectedDay)}.</p>
                </div>
              ) : (
                selectedDayItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-teal-500/40 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-3 h-10 rounded-full shrink-0 mt-0.5"
                        style={{ backgroundColor: item.color }}
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-md bg-muted text-foreground">
                            <Clock className="w-3 h-3" />
                            {item.all_day ? 'Dia inteiro' : `${item.start_at.slice(11, 16)} – ${item.end_at.slice(11, 16)}`}
                          </span>
                          <Badge variant="outline" className="text-[11px]">{item.category}</Badge>
                        </div>
                        <p className="text-base font-bold leading-snug">{item.title}</p>
                        {item.location && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" /> {item.location}
                          </p>
                        )}
                        {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <a
                        href={
                          item.google_html_link ||
                          buildGoogleCalendarUrl({
                            title: item.title,
                            start: item.start_at,
                            end: item.end_at,
                            allDay: item.all_day,
                            description: item.description,
                            location: item.location,
                          })
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-medium px-2 py-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Google
                      </a>
                      {item.source === 'event' && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            aria-label={`Editar ${item.title}`}
                            title="Editar compromisso"
                            onClick={() => openEditEvent(item)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive shrink-0"
                            aria-label={`Excluir ${item.title}`}
                            title="Excluir compromisso"
                            onClick={async () => {
                              if (await confirmDialog({ title: `Remover "${item.title}"?`, confirmText: 'Excluir', destructive: true })) {
                                deleteMutation.mutate(item.id);
                              }
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {/* VISÃO SEMANA (7 cards legíveis — padrão no Tablet da Casa) */}
        {viewMode === 'week' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {weekDays.map((dayStr, idx) => {
              const dayItems = itemsByDay.get(dayStr) || [];
              const isToday = dayStr === todayISO;
              const isSelected = dayStr === selectedDay;
              return (
                <Card
                  key={dayStr}
                  onClick={() => setSelectedDay(dayStr)}
                  className={`cursor-pointer transition-all flex flex-col ${
                    isToday
                      ? 'border-teal-500 ring-1 ring-teal-500/40 bg-teal-500/[0.03]'
                      : isSelected
                      ? 'border-primary/50'
                      : 'border-border/70 hover:border-border'
                  }`}
                >
                  <CardHeader className="p-3 pb-2 flex flex-row items-center justify-between space-y-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-black ${
                          isToday ? 'bg-teal-600 text-white' : 'bg-muted text-foreground'
                        }`}
                      >
                        {Number(dayStr.slice(8, 10))}
                      </span>
                      <div>
                        <p className="text-xs font-bold leading-none">
                          {WEEKDAYS[idx]} {isToday ? '• Hoje' : ''}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {formatDateBR(dayStr).slice(0, 5)}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-teal-600"
                      onClick={(e) => {
                        e.stopPropagation();
                        openNewOnDate(dayStr);
                      }}
                      title={`Novo compromisso em ${formatDateBR(dayStr)}`}
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </CardHeader>
                  <CardContent className="p-3 pt-1 space-y-2 flex-1">
                    {dayItems.length === 0 ? (
                      <p className="text-xs text-muted-foreground/70 py-4 text-center">Dia livre</p>
                    ) : (
                      dayItems.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl border bg-background/90 space-y-1 group"
                          style={{ borderLeftWidth: '3px', borderLeftColor: item.color }}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <p className="text-xs font-bold leading-snug line-clamp-2">{item.title}</p>
                            {item.source === 'event' && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  className="touch-compact text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                                  aria-label={`Editar ${item.title}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditEvent(item);
                                  }}
                                  title="Editar"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  className="touch-compact text-muted-foreground hover:text-destructive shrink-0 p-0.5"
                                  aria-label={`Excluir ${item.title}`}
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (await confirmDialog({ title: `Remover "${item.title}"?`, confirmText: 'Excluir', destructive: true })) {
                                      deleteMutation.mutate(item.id);
                                    }
                                  }}
                                  title="Excluir"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {item.all_day ? 'Dia inteiro' : item.start_at.slice(11, 16)} • {item.category}
                          </p>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* VISÃO MÊS (Grade mensal completa + painel lateral — padrão no PC) */}
        {viewMode === 'month' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Grade Mensal */}
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base capitalize">{formatMonthLabel(month)}</CardTitle>
              <span className="text-xs text-muted-foreground">Clique em um dia para ver detalhes</span>
            </CardHeader>

            <CardContent>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted-foreground mb-2">
                {WEEKDAYS.map((w) => <div key={w} className="py-1">{w}</div>)}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((dayStr, idx) => {
                  if (!dayStr) return <div key={`empty-${idx}`} className="h-20 sm:h-24 rounded-lg bg-muted/15" />;
                  const dayItems = itemsByDay.get(dayStr) || [];
                  const isSelected = dayStr === selectedDay;
                  const isToday = dayStr === todayISO;

                  return (
                    <button
                      key={dayStr}
                      type="button"
                      onClick={() => setSelectedDay(dayStr)}
                      className={`h-20 sm:h-24 p-1.5 rounded-lg border text-left flex flex-col transition-colors overflow-hidden ${
                        isSelected
                          ? 'border-teal-600 bg-teal-600/10 ring-1 ring-teal-600'
                          : 'border-border hover:bg-muted/40'
                      }`}
                    >
                      <span className={`text-xs font-semibold w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday ? 'bg-teal-600 text-white' : ''
                      }`}>
                        {Number(dayStr.slice(8, 10))}
                      </span>

                      <div className="mt-1 space-y-0.5 overflow-hidden w-full">
                        {dayItems.slice(0, 2).map((item) => (
                          <div
                            key={item.id}
                            className="text-[10px] leading-tight truncate px-1 py-0.5 rounded text-white font-medium"
                            style={{ backgroundColor: item.color }}
                          >
                            {item.title}
                          </div>
                        ))}
                        {dayItems.length > 2 && (
                          <span className="text-[10px] text-muted-foreground font-medium pl-1">
                            +{dayItems.length - 2} mais
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Detalhes do Dia Selecionado */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Agenda de {formatDateBR(selectedDay)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {selectedDayItems.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Nenhum item para este dia.</p>
              ) : (
                selectedDayItems.map((item) => (
                  <div key={item.id} className="p-3 rounded-xl border bg-card space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: item.color }} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug">{item.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.category} • {item.all_day ? 'Dia inteiro' : `${item.start_at.slice(11, 16)} - ${item.end_at.slice(11, 16)}`}
                          </p>
                        </div>
                      </div>

                      {item.source === 'event' && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0"
                            aria-label={`Editar ${item.title}`}
                            title="Editar compromisso"
                            onClick={() => openEditEvent(item)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive shrink-0"
                            aria-label={`Excluir ${item.title}`}
                            title="Excluir compromisso"
                            onClick={async () => {
                              if (await confirmDialog({ title: `Remover "${item.title}"?`, confirmText: 'Excluir', destructive: true })) {
                                deleteMutation.mutate(item.id);
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {item.location && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {item.location}
                      </p>
                    )}

                    {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}

                    <div className="pt-1 flex items-center justify-between">
                      <a
                        href={
                          item.google_html_link ||
                          buildGoogleCalendarUrl({
                            title: item.title,
                            start: item.start_at,
                            end: item.end_at,
                            allDay: item.all_day,
                            description: item.description,
                            location: item.location,
                          })
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-medium"
                      >
                        <ExternalLink className="w-3 h-3" />
                        {item.google_html_link ? 'Ver no Google Calendar' : 'Adicionar ao Google Calendar'}
                      </a>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
        )}
      </div>

      {/* Modal Novo / Editar Compromisso */}
      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setEditingEventId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingEventId ? 'Editar Compromisso' : 'Novo Compromisso'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Título</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex: Consulta pediatra, Reunião escola, Jantar" required />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Data</Label>
                <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
              </div>
              {!form.all_day && (
                <>
                  <div className="space-y-1.5">
                    <Label>Início</Label>
                    <Input
                      type="time"
                      value={form.startTime}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          startTime: nextStart,
                          endTime: prev.endTime < nextStart ? nextStart : prev.endTime,
                        }));
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Término</Label>
                    <Input
                      type="time"
                      min={form.startTime}
                      value={form.endTime}
                      onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={form.all_day} onCheckedChange={(v) => setForm({ ...form, all_day: Boolean(v) })} />
              <span>Evento de dia inteiro</span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Família">Família</SelectItem>
                    <SelectItem value="Saúde">Saúde / Médico</SelectItem>
                    <SelectItem value="Escola">Escola / Cursos</SelectItem>
                    <SelectItem value="Lazer">Lazer / Viagem</SelectItem>
                    <SelectItem value="Casa">Casa / Serviços</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Visibilidade</Label>
                <Select value={form.visibility} onValueChange={(v: any) => setForm({ ...form, visibility: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="family">Toda a família</SelectItem>
                    <SelectItem value="private">Somente eu</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Local (opcional)</Label>
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Endereço ou link de chamada" />
            </div>

            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Salvar Compromisso</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
