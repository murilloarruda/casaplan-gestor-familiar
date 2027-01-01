import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  Flame,
  CheckCircle2,
  Circle,
  Plus,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Sparkles,
  CalendarDays,
  Lock,
  Sunrise,
  Sun,
  Moon,
  Dumbbell,
  BookOpen,
  HeartPulse,
  Briefcase,
  Home,
  Check,
  Target,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { formatDateBR, getInitials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const DOW_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const ROUTINE_CATEGORIES = ['Manhã', 'Saúde', 'Trabalho', 'Casa', 'Estudos', 'Noite', 'Rotina'];

const ROUTINE_PRESETS = [
  { time: '07:30', title: 'Fazer café e organizar manhã', category: 'Manhã' },
  { time: '09:00', title: 'Ir para a academia', category: 'Saúde' },
  { time: '10:00', title: 'Ver e-mails e pendências', category: 'Trabalho' },
  { time: '19:30', title: 'Jantar em família', category: 'Casa' },
  { time: '21:30', title: 'Leitura / sem telas', category: 'Noite' },
];

const HABIT_PRESETS = [
  { title: 'Beber 2L de água', category: 'Saúde', weekly_goal: 7 },
  { title: 'Treino / Caminhada', category: 'Saúde', weekly_goal: 4 },
  { title: 'Ler 15 minutos', category: 'Estudos', weekly_goal: 5 },
  { title: 'Organizar a casa 15 min', category: 'Casa', weekly_goal: 5 },
  { title: 'Alongamento / Respiração', category: 'Manhã', weekly_goal: 6 },
];

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftISO(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  return toLocalISO(dt);
}

function getCategoryMeta(category: string, title = '') {
  const t = `${category} ${title}`.toLowerCase();
  if (t.includes('saúde') || t.includes('saude') || t.includes('academia') || t.includes('treino') || t.includes('água') || t.includes('agua')) {
    return {
      icon: t.includes('academia') || t.includes('treino') ? Dumbbell : HeartPulse,
      accent: 'from-rose-500 to-orange-500',
      pill: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
      iconBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
    };
  }
  if (t.includes('estudo') || t.includes('ler') || t.includes('leitura') || t.includes('livro')) {
    return {
      icon: BookOpen,
      accent: 'from-violet-500 to-indigo-500',
      pill: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25',
      iconBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
    };
  }
  if (t.includes('trabalho') || t.includes('e-mail') || t.includes('email')) {
    return {
      icon: Briefcase,
      accent: 'from-sky-500 to-blue-600',
      pill: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
      iconBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    };
  }
  if (t.includes('casa')) {
    return {
      icon: Home,
      accent: 'from-amber-500 to-orange-500',
      pill: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
      iconBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    };
  }
  if (t.includes('noite')) {
    return {
      icon: Moon,
      accent: 'from-indigo-500 to-slate-600',
      pill: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
      iconBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
    };
  }
  if (t.includes('manhã') || t.includes('manha')) {
    return {
      icon: Sunrise,
      accent: 'from-amber-400 to-teal-500',
      pill: 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25',
      iconBg: 'bg-teal-500/15 text-teal-600 dark:text-teal-400',
    };
  }
  return {
    icon: Sparkles,
    accent: 'from-teal-500 to-emerald-500',
    pill: 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25',
    iconBg: 'bg-teal-500/15 text-teal-600 dark:text-teal-400',
  };
}

function DayProgressRing({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (c * clamped) / 100;
  return (
    <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 56 56" className="w-16 h-16 -rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" stroke="currentColor" strokeWidth="5" className="text-white/15" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={cn(
            'transition-all duration-700',
            clamped >= 80 ? 'text-emerald-400' : clamped >= 40 ? 'text-teal-300' : 'text-amber-400'
          )}
        />
      </svg>
      <span className="absolute text-sm font-black tabular-nums text-white">{clamped}%</span>
    </div>
  );
}

interface RoutinePerson {
  member_id: string | null;
  name: string;
  color: string;
  kind: 'adult' | 'child';
}

interface RoutineItem {
  id: string;
  member_id: string | null;
  person_name: string;
  title: string;
  kind?: 'routine' | 'habit';
  scheduled_time: string | null;
  category: string;
  days_of_week: string;
  weekly_goal?: number;
  color: string;
  visibility?: 'family' | 'private';
  expected_on_date: boolean;
  done_on_date: boolean;
  current_streak: number;
  consistency_7d: number;
  consistency_30d: number;
  last_7_days: Array<{ date: string; dow: number; expected: boolean; done: boolean }>;
}

interface RoutinesResponse {
  date: string;
  today: string;
  people: RoutinePerson[];
  routines: RoutineItem[];
  summary: {
    expectedOnDate: number;
    doneOnDate: number;
    todayPct: number;
    avgConsistency7d: number;
    avgConsistency30d: number;
    bestStreak: number;
  };
}

export function RoutinesHabitsPanel() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const todayISO = toLocalISO(new Date());
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [selectedPerson, setSelectedPerson] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'routine' | 'habit'>('routine');

  // Modal de criação
  const [createOpen, setCreateOpen] = useState(false);
  const [newTime, setNewTime] = useState('08:00');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Manhã');
  const [newWeeklyGoal, setNewWeeklyGoal] = useState(5);
  const [newDays, setNewDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [newPrivate, setNewPrivate] = useState(false);

  // Modal de edição
  const [editing, setEditing] = useState<{
    id: string;
    title: string;
    kind: 'routine' | 'habit';
    scheduled_time: string;
    category: string;
    weekly_goal: number;
    visibility: 'family' | 'private';
    days: number[];
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['routines', selectedPerson, selectedDate],
    queryFn: () => {
      const qs = new URLSearchParams({ date: selectedDate });
      if (selectedPerson) qs.set('person', selectedPerson);
      return api.get<RoutinesResponse>(`/api/routines?${qs.toString()}`);
    },
  });

  const people = data?.people || [];

  useEffect(() => {
    if (selectedPerson || people.length === 0) return;
    const matchUser = people.find(
      (p) => (user?.id && p.member_id === user.id) || p.name.toLowerCase() === (user?.name || '').toLowerCase()
    );
    setSelectedPerson((matchUser || people[0]).name);
  }, [people, selectedPerson, user]);

  const activePersonObj = useMemo(
    () => people.find((p) => p.name.toLowerCase() === selectedPerson.toLowerCase()) || people[0] || null,
    [people, selectedPerson]
  );

  const addMutation = useMutation({
    mutationFn: (override?: { time?: string; title: string; category: string; weekly_goal?: number; kind?: 'routine' | 'habit' }) => {
      const targetKind = override?.kind || activeTab;
      return api.post('/api/routines', {
        member_id: activePersonObj?.member_id || null,
        person_name: activePersonObj?.name || user?.name || 'Família',
        title: override ? override.title : newTitle.trim(),
        kind: targetKind,
        scheduled_time: targetKind === 'routine' ? (override?.time ?? (newTime || null)) : null,
        category: override ? override.category : newCategory,
        days_of_week: (newDays.length > 0 ? newDays : [0, 1, 2, 3, 4, 5, 6]).sort().join(','),
        weekly_goal: targetKind === 'habit' ? (override?.weekly_goal ?? newWeeklyGoal) : 7,
        color: activePersonObj?.color || '#0d9488',
        visibility: newPrivate ? 'private' : 'family',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
      setNewTitle('');
      setCreateOpen(false);
      toast.success(activeTab === 'habit' ? 'Hábito adicionado!' : 'Horário adicionado à rotina!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao adicionar.'),
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editing) return Promise.resolve();
      return api.put(`/api/routines/${editing.id}`, {
        title: editing.title.trim(),
        kind: editing.kind,
        scheduled_time: editing.kind === 'routine' ? editing.scheduled_time || null : null,
        category: editing.category,
        weekly_goal: editing.weekly_goal,
        visibility: editing.visibility,
        days_of_week: (editing.days.length > 0 ? editing.days : [0, 1, 2, 3, 4, 5, 6]).sort().join(','),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
      setEditing(null);
      toast.success('Atualizado com sucesso!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao atualizar.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/routines/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
      toast.success('Item removido.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/routines/${id}/toggle`, { date: selectedDate }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
    },
  });

  const allRoutines = data?.routines || [];
  const routines = allRoutines.filter((r) => (r.kind || (r.scheduled_time ? 'routine' : 'habit')) === activeTab);
  const routineCount = allRoutines.filter((r) => (r.kind || (r.scheduled_time ? 'routine' : 'habit')) === 'routine').length;
  const habitCount = allRoutines.filter((r) => (r.kind || (r.scheduled_time ? 'routine' : 'habit')) === 'habit').length;
  const todayRoutines = routines.filter((r) => r.expected_on_date);
  const offDayRoutines = routines.filter((r) => !r.expected_on_date);
  const summary = data?.summary;

  const toggleDayInList = (list: number[], dayIdx: number) =>
    list.includes(dayIdx) ? list.filter((d) => d !== dayIdx) : [...list, dayIdx].sort();

  const consistencyColor = (pct: number) =>
    pct >= 80
      ? 'text-emerald-600 dark:text-emerald-400'
      : pct >= 50
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  // Agrupamento da Rotina Diária por Período (Manhã / Tarde / Noite) + próximo horário do dia
  const nowHHMM = useMemo(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  const nextRoutineId = useMemo(() => {
    if (activeTab !== 'routine' || selectedDate !== todayISO) return null;
    const pending = todayRoutines.filter((r) => !r.done_on_date);
    if (pending.length === 0) return null;
    const upcoming = pending.find((r) => (r.scheduled_time || '99:99') >= nowHHMM);
    return (upcoming || pending[0]).id;
  }, [activeTab, selectedDate, todayISO, todayRoutines, nowHHMM]);

  const routinePeriods = useMemo(() => {
    const morning: RoutineItem[] = [];
    const afternoon: RoutineItem[] = [];
    const night: RoutineItem[] = [];
    for (const r of todayRoutines) {
      const hour = r.scheduled_time ? Number(r.scheduled_time.split(':')[0]) : 20;
      if (hour < 12) morning.push(r);
      else if (hour < 18) afternoon.push(r);
      else night.push(r);
    }
    return [
      {
        id: 'morning',
        label: 'Manhã',
        sub: '05:00 – 11:59',
        icon: Sunrise,
        badgeCls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
        lineCls: 'bg-amber-500/30',
        items: morning,
      },
      {
        id: 'afternoon',
        label: 'Tarde',
        sub: '12:00 – 17:59',
        icon: Sun,
        badgeCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
        lineCls: 'bg-sky-500/30',
        items: afternoon,
      },
      {
        id: 'night',
        label: 'Noite',
        sub: '18:00 – 23:59',
        icon: Moon,
        badgeCls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
        lineCls: 'bg-indigo-500/30',
        items: night,
      },
    ].filter((g) => g.items.length > 0);
  }, [todayRoutines]);

  const openEditModal = (r: RoutineItem) =>
    setEditing({
      id: r.id,
      title: r.title,
      kind: r.kind || (r.scheduled_time ? 'routine' : 'habit'),
      scheduled_time: r.scheduled_time || '',
      category: r.category || 'Rotina',
      weekly_goal: r.weekly_goal || 7,
      visibility: r.visibility === 'private' ? 'private' : 'family',
      days: String(r.days_of_week || '0,1,2,3,4,5,6')
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n)),
    });

  return (
    <div className="space-y-5">
      {/* ==================== HERO DE CONSISTÊNCIA DO MEMBRO ==================== */}
      <section className="relative overflow-hidden rounded-[22px] border border-slate-700/80 bg-gradient-to-br from-[#1d2e40] via-[#172536] to-[#111b28] text-white p-4 sm:p-6 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.45)] space-y-4">
        <div className="pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-teal-400 via-emerald-400 to-amber-400" />
        <div className="pointer-events-none absolute -top-20 right-10 w-64 h-40 rounded-full bg-teal-400/15 blur-3xl" />

        {/* Seletor de Membro + Navegador de Data */}
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {people.map((p) => {
              const isSelected = p.name.toLowerCase() === (activePersonObj?.name || '').toLowerCase();
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setSelectedPerson(p.name)}
                  className={cn(
                    'touch-compact inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shrink-0 cursor-pointer',
                    isSelected
                      ? 'bg-teal-500 text-white border-teal-400 shadow-sm'
                      : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/15 text-slate-200'
                  )}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/50"
                    style={{ backgroundColor: isSelected ? '#ffffff' : p.color }}
                  />
                  <span>{p.name}</span>
                  {p.kind === 'child' && (
                    <span className={cn('text-[10px] opacity-80', isSelected ? 'text-teal-100' : 'text-slate-400')}>
                      • Criança
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 bg-white/10 border-white/15 text-white hover:bg-white/20"
              onClick={() => setSelectedDate(shiftISO(selectedDate, -1))}
              title="Dia anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                'h-8 text-xs font-bold gap-1.5 border-white/15',
                selectedDate === todayISO
                  ? 'bg-teal-500/25 text-teal-200 hover:bg-teal-500/35'
                  : 'bg-white/10 text-white hover:bg-white/20'
              )}
              onClick={() => setSelectedDate(todayISO)}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              {selectedDate === todayISO ? 'Hoje' : formatDateBR(selectedDate)}
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 bg-white/10 border-white/15 text-white hover:bg-white/20 disabled:opacity-35"
              disabled={selectedDate >= todayISO}
              onClick={() => setSelectedDate(shiftISO(selectedDate, 1))}
              title="Próximo dia"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Progresso Circular + Métricas de Ritmo + CTA */}
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-4">
            <DayProgressRing percent={summary?.todayPct || 0} />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="w-6 h-6 rounded-lg text-[10px] font-black flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: activePersonObj?.color || '#0d9488' }}
                >
                  {getInitials(activePersonObj?.name || 'F')}
                </span>
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  {activePersonObj?.name || 'Família'}
                </h2>
                <Badge className="bg-white/15 text-white border-0 text-[11px] font-black tabular-nums">
                  {summary?.doneOnDate || 0}/{summary?.expectedOnDate || 0} hoje
                </Badge>
              </div>
              <p className="text-xs text-slate-300">
                {summary && summary.expectedOnDate > 0
                  ? summary.todayPct === 100
                    ? 'Dia 100% concluído — ritmo impecável!'
                    : `Faltam ${summary.expectedOnDate - summary.doneOnDate} atividade(s) para fechar o dia.`
                  : 'Crie seus primeiros horários ou hábitos para acompanhar seu ritmo diário.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-2 rounded-xl bg-white/[0.08] border border-white/15 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-300 shrink-0" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Semana</p>
                <p className="text-sm font-black tabular-nums text-white">{summary?.avgConsistency7d || 0}%</p>
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/[0.08] border border-white/15 flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400 shrink-0" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Sequência</p>
                <p className="text-sm font-black tabular-nums text-white">
                  {summary?.bestStreak || 0}d <span className="text-[11px] font-semibold text-slate-300">({summary?.avgConsistency30d || 0}% 30d)</span>
                </p>
              </div>
            </div>
            <Button
              onClick={() => {
                setNewTitle('');
                setNewCategory(activeTab === 'habit' ? 'Saúde' : 'Manhã');
                setCreateOpen(true);
              }}
              className="h-10 px-4 bg-gradient-to-b from-teal-400 to-teal-600 hover:from-teal-400 hover:to-teal-500 text-white font-extrabold gap-1.5 border border-teal-300/40 border-b-[3px] border-b-teal-900 shadow-md"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{activeTab === 'routine' ? 'Novo Horário' : 'Novo Hábito'}</span>
            </Button>
          </div>
        </div>
      </section>

      {/* ==================== SELETOR ROTINA DIÁRIA vs HÁBITOS & METAS ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'routine' | 'habit')}>
          <TabsList className="grid grid-cols-2 w-full sm:w-[380px] h-auto p-1">
            <TabsTrigger value="routine" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Clock className="w-4 h-4 text-teal-600" /> Rotina Diária ({routineCount})
            </TabsTrigger>
            <TabsTrigger value="habit" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Flame className="w-4 h-4 text-orange-500" /> Hábitos &amp; Metas ({habitCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <p className="text-xs text-muted-foreground hidden md:block">
          {activeTab === 'routine'
            ? 'Linha do tempo cronológica dividida por Manhã, Tarde e Noite'
            : 'Cards de consistência com meta semanal e mapa dos últimos 7 dias'}
        </p>
      </div>

      {/* ==================== CONTEÚDO PRINCIPAL ==================== */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-muted-foreground">Carregando rotinas...</div>
      ) : todayRoutines.length === 0 && offDayRoutines.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-600 flex items-center justify-center mx-auto">
              {activeTab === 'routine' ? <Clock className="w-6 h-6" /> : <Flame className="w-6 h-6 text-orange-500" />}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-extrabold">
                {activeTab === 'routine'
                  ? `Nenhum horário na rotina de ${activePersonObj?.name || 'este membro'}`
                  : `Nenhum hábito cadastrado para ${activePersonObj?.name || 'este membro'}`}
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {activeTab === 'routine'
                  ? 'Monte a linha do tempo do dia com horários para Manhã, Tarde e Noite — ou comece com 1 clique abaixo:'
                  : 'Crie hábitos com meta semanal (ex: Treino 4x/sem, Beber 2L de água) ou comece com 1 clique:'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {(activeTab === 'routine' ? ROUTINE_PRESETS : HABIT_PRESETS).slice(0, 4).map((p: any) => (
                <Button
                  key={p.title}
                  size="sm"
                  variant="outline"
                  onClick={() => addMutation.mutate({ ...p, kind: activeTab })}
                  className="text-xs font-bold gap-1.5 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5 text-teal-600" />
                  {p.time ? `${p.time} ${p.title}` : `${p.title} (${p.weekly_goal}x/sem)`}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : activeTab === 'routine' ? (
        /* ==================== VISÃO 1: TIMELINE MANHÃ / TARDE / NOITE ==================== */
        <div className="space-y-5">
          {routinePeriods.map((period) => {
            const PeriodIcon = period.icon;
            const doneCount = period.items.filter((i) => i.done_on_date).length;
            return (
              <div key={period.id} className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-extrabold', period.badgeCls)}>
                      <PeriodIcon className="w-3.5 h-3.5" />
                      {period.label}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground hidden sm:inline">
                      {period.sub}
                    </span>
                  </div>
                  <span className="text-xs font-extrabold tabular-nums text-muted-foreground">
                    {doneCount}/{period.items.length} feitos
                  </span>
                </div>

                <div className="relative pl-5 sm:pl-6 space-y-2.5">
                  <div className={cn('absolute left-[9px] sm:left-[11px] top-3 bottom-3 w-[2px] rounded-full', period.lineCls)} />

                  {period.items.map((r) => {
                    const catMeta = getCategoryMeta(r.category, r.title);
                    const CatIcon = catMeta.icon;
                    const isNext = r.id === nextRoutineId;
                    return (
                      <div key={r.id} className="relative">
                        {/* Nó da timeline */}
                        <span
                          className={cn(
                            'absolute -left-5 sm:-left-6 top-5 w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all',
                            r.done_on_date
                              ? 'bg-emerald-500 border-emerald-600 text-white'
                              : isNext
                              ? 'bg-teal-500 border-white dark:border-slate-900 ring-4 ring-teal-500/25'
                              : 'bg-card border-slate-400 dark:border-slate-600'
                          )}
                        >
                          {r.done_on_date && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>

                        <div
                          className={cn(
                            'rounded-2xl border bg-card p-3.5 sm:px-4 transition-all flex items-center justify-between gap-3',
                            r.done_on_date
                              ? 'border-emerald-500/35 bg-emerald-500/[0.03] opacity-80'
                              : isNext
                              ? 'border-teal-500/70 shadow-sm ring-1 ring-teal-500/20'
                              : 'hover:border-teal-500/40'
                          )}
                        >
                          <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => toggleMutation.mutate(r.id)}
                              className="touch-compact shrink-0 cursor-pointer active:scale-90 transition-transform"
                              title={r.done_on_date ? 'Desmarcar' : 'Marcar como feito'}
                            >
                              {r.done_on_date ? (
                                <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                              ) : (
                                <Circle className="w-7 h-7 text-muted-foreground hover:text-teal-600" />
                              )}
                            </button>

                            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3.5 min-w-0 flex-1">
                              {r.scheduled_time && (
                                <span
                                  className={cn(
                                    'font-mono text-base sm:text-lg font-black tabular-nums tracking-tight shrink-0',
                                    r.done_on_date ? 'text-muted-foreground' : isNext ? 'text-teal-600 dark:text-teal-400' : 'text-foreground'
                                  )}
                                >
                                  {r.scheduled_time}
                                </span>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p
                                    className={cn(
                                      'text-sm sm:text-base font-extrabold leading-snug truncate',
                                      r.done_on_date && 'line-through text-muted-foreground'
                                    )}
                                  >
                                    {r.title}
                                  </p>
                                  {isNext && (
                                    <Badge className="bg-teal-600 text-white text-[10px] font-black border-0">
                                      Agora / Próximo
                                    </Badge>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <Badge variant="outline" className={cn('text-[10px] py-0 gap-1', catMeta.pill)}>
                                    <CatIcon className="w-2.5 h-2.5" /> {r.category}
                                  </Badge>
                                  {r.visibility === 'private' && (
                                    <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-[10px] py-0 gap-0.5">
                                      <Lock className="w-2.5 h-2.5" /> Privado
                                    </Badge>
                                  )}
                                  {r.current_streak > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-orange-600 dark:text-orange-400">
                                      <Flame className="w-3 h-3" /> {r.current_streak}d
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <div className="hidden lg:flex items-center gap-1 mr-2" title="Últimos 7 dias">
                              {r.last_7_days.map((d) => (
                                <span
                                  key={d.date}
                                  className={cn(
                                    'w-3.5 h-3.5 rounded-sm border',
                                    !d.expected
                                      ? 'border-dashed border-border/60 bg-transparent'
                                      : d.done
                                      ? 'bg-emerald-500 border-emerald-600'
                                      : 'bg-muted/60 border-border'
                                  )}
                                  title={`${formatDateBR(d.date)}: ${!d.expected ? 'Folga' : d.done ? 'Feito' : 'Pendente'}`}
                                />
                              ))}
                            </div>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={() => openEditModal(r)}>
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive"
                              onClick={async () => {
                                if (await confirmDialog({ title: `Remover "${r.title}"?`, confirmText: 'Excluir', variant: 'destructive' })) {
                                  deleteMutation.mutate(r.id);
                                }
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ==================== VISÃO 2: CARDS DE HÁBITOS & METAS COM HEATMAP ==================== */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {todayRoutines.map((r) => {
            const catMeta = getCategoryMeta(r.category, r.title);
            const CatIcon = catMeta.icon;
            const weekDone = r.last_7_days.filter((d) => d.done).length;
            const weekGoal = r.weekly_goal || 7;
            const weekPct = Math.min(100, Math.round((weekDone / weekGoal) * 100));
            const goalMet = weekDone >= weekGoal;

            return (
              <Card
                key={r.id}
                className={cn(
                  'relative overflow-hidden border-b-[3px] flex flex-col justify-between transition-all',
                  r.done_on_date ? 'border-emerald-500/50 bg-emerald-500/[0.02]' : 'hover:border-teal-500/45'
                )}
              >
                <div className={cn('h-1.5 w-full bg-gradient-to-r', catMeta.accent)} />

                <CardContent className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', catMeta.iconBg)}>
                          <CatIcon className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-extrabold leading-tight truncate">{r.title}</h3>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <Badge variant="outline" className="text-[10px] py-0">{r.category}</Badge>
                            {r.visibility === 'private' && (
                              <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-0 text-[10px] py-0 gap-0.5">
                                <Lock className="w-2.5 h-2.5" /> Privado
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={() => openEditModal(r)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive"
                          onClick={async () => {
                            if (await confirmDialog({ title: `Remover "${r.title}"?`, confirmText: 'Excluir', variant: 'destructive' })) {
                              deleteMutation.mutate(r.id);
                            }
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Progresso da Meta Semanal */}
                    <div className="rounded-xl bg-muted/40 border p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-muted-foreground flex items-center gap-1">
                          <Target className="w-3.5 h-3.5 text-teal-600" /> Meta semanal
                        </span>
                        <span className={cn('font-black tabular-nums', goalMet ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}>
                          {weekDone}/{weekGoal} {goalMet && '✓'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-500',
                            goalMet ? 'bg-emerald-500' : 'bg-teal-500'
                          )}
                          style={{ width: `${weekPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] pt-0.5">
                        <span className="inline-flex items-center gap-1 font-extrabold text-orange-600 dark:text-orange-400">
                          <Flame className="w-3.5 h-3.5" /> {r.current_streak}d seguidos
                        </span>
                        <span className={cn('font-bold tabular-nums', consistencyColor(r.consistency_30d))}>
                          {r.consistency_30d}% em 30d
                        </span>
                      </div>
                    </div>

                    {/* Heatmap Últimos 7 dias */}
                    <div className="grid grid-cols-7 gap-1.5">
                      {r.last_7_days.map((d) => (
                        <div key={d.date} className="flex flex-col items-center gap-1">
                          <span className="text-[10px] font-bold text-muted-foreground">{DOW_SHORT[d.dow]}</span>
                          <span
                            className={cn(
                              'w-full h-7 rounded-lg border flex items-center justify-center text-xs font-black transition-colors',
                              !d.expected
                                ? 'border-dashed border-border/70 bg-transparent text-muted-foreground/40'
                                : d.done
                                ? 'bg-emerald-500 border-emerald-600 text-white shadow-2xs'
                                : d.date === selectedDate
                                ? 'bg-teal-500/10 border-teal-500/50 text-teal-700 dark:text-teal-300'
                                : 'bg-muted/60 border-border text-muted-foreground/40'
                            )}
                            title={`${formatDateBR(d.date)}: ${!d.expected ? 'Folga' : d.done ? 'Concluído' : 'Pendente'}`}
                          >
                            {d.done ? '✓' : '·'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Botão Tátil de Conclusão do Dia */}
                  <Button
                    type="button"
                    onClick={() => toggleMutation.mutate(r.id)}
                    variant={r.done_on_date ? 'outline' : 'default'}
                    className={cn(
                      'w-full h-9 font-extrabold gap-1.5 transition-all',
                      r.done_on_date
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
                    )}
                  >
                    {r.done_on_date ? (
                      <><CheckCircle2 className="w-4 h-4" /> Concluído hoje</>
                    ) : (
                      <><Circle className="w-4 h-4" /> Marcar hoje</>
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {offDayRoutines.length > 0 && (
        <Card className="opacity-80">
          <CardHeader className="py-2.5 px-4 border-b bg-muted/30">
            <CardTitle className="text-xs font-bold text-muted-foreground">
              Folga neste dia da semana ({offDayRoutines.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 flex flex-wrap gap-2">
            {offDayRoutines.map((r) => (
              <Badge key={r.id} variant="secondary" className="text-xs gap-1.5 py-1 px-2.5">
                {r.scheduled_time && <span className="font-mono font-bold">{r.scheduled_time}</span>}
                <span>{r.title}</span>
                <span className="text-[10px] text-muted-foreground">({r.consistency_30d}% 30d)</span>
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      {/* ==================== MODAL: NOVO HORÁRIO / NOVO HÁBITO ==================== */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {activeTab === 'routine' ? (
                <><Clock className="w-5 h-5 text-teal-600" /> Novo Horário na Rotina — {activePersonObj?.name || 'Membro'}</>
              ) : (
                <><Flame className="w-5 h-5 text-orange-500" /> Novo Hábito / Meta — {activePersonObj?.name || 'Membro'}</>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {activeTab === 'routine'
                ? 'Adicione um horário fixo para organizar a linha do tempo do dia.'
                : 'Defina uma meta semanal para acompanhar sequência e consistência.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newTitle.trim()) addMutation.mutate(undefined);
            }}
            className="space-y-4 py-1"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {activeTab === 'routine' ? (
                <div className="space-y-1.5">
                  <Label className="text-xs">Horário *</Label>
                  <Input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="font-mono font-bold"
                    required
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-xs">Meta semanal *</Label>
                  <Select value={String(newWeeklyGoal)} onValueChange={(v) => setNewWeeklyGoal(Number(v))}>
                    <SelectTrigger className="text-xs font-bold"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <SelectItem key={n} value={String(n)}>{n}x / semana</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="col-span-2 space-y-1.5">
                <Label className="text-xs">Descrição *</Label>
                <Input
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={
                    activeTab === 'routine'
                      ? 'Ex: Fazer café, Levar na escola...'
                      : 'Ex: Beber 2L de água, Academia...'
                  }
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs">Categoria</Label>
                <Select value={newCategory} onValueChange={setNewCategory}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ROUTINE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Visibilidade</Label>
                <button
                  type="button"
                  onClick={() => setNewPrivate((v) => !v)}
                  className={cn(
                    'w-full h-9 px-3 rounded-md border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                    newPrivate
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                      : 'bg-background hover:bg-muted text-foreground border-border'
                  )}
                >
                  <Lock className="w-3.5 h-3.5" />
                  {newPrivate ? 'Só para mim (Privado)' : 'Visível para a família'}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Dias da Semana</Label>
                <div className="flex gap-1 text-[10px]">
                  <button type="button" onClick={() => setNewDays([0, 1, 2, 3, 4, 5, 6])} className="px-2 py-0.5 rounded bg-muted hover:bg-muted/80 font-bold cursor-pointer">Todos</button>
                  <button type="button" onClick={() => setNewDays([1, 2, 3, 4, 5])} className="px-2 py-0.5 rounded bg-muted hover:bg-muted/80 font-bold cursor-pointer">Seg–Sex</button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DOW_SHORT.map((letter, idx) => {
                  const active = newDays.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setNewDays((prev) => toggleDayInList(prev, idx))}
                      className={cn(
                        'w-9 h-9 rounded-xl text-xs font-extrabold border cursor-pointer transition-all',
                        active
                          ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                          : 'bg-background text-muted-foreground border-border hover:bg-muted'
                      )}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modelos rápidos 1 clique */}
            <div className="rounded-xl border bg-muted/30 p-3 space-y-2">
              <p className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" /> Sugestões prontas (1 clique):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(activeTab === 'routine' ? ROUTINE_PRESETS : HABIT_PRESETS).map((p: any) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => addMutation.mutate({ ...p, kind: activeTab })}
                    className="px-2.5 py-1 rounded-lg border bg-card hover:border-teal-500/50 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    + {p.time ? `${p.time} ` : ''}{p.title}
                  </button>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={addMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
                {addMutation.isPending ? 'Salvando...' : activeTab === 'routine' ? 'Adicionar Horário' : 'Criar Hábito'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: EDITAR ROTINA / HÁBITO ==================== */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing?.kind === 'habit' ? 'Editar Hábito' : 'Editar Rotina'}</DialogTitle>
          </DialogHeader>
          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {editing.kind === 'routine' ? (
                  <div className="space-y-1.5">
                    <Label>Horário</Label>
                    <Input
                      type="time"
                      value={editing.scheduled_time}
                      onChange={(e) => setEditing({ ...editing, scheduled_time: e.target.value })}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label>Meta / sem</Label>
                    <Select value={String(editing.weekly_goal)} onValueChange={(v) => setEditing({ ...editing, weekly_goal: Number(v) })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                          <SelectItem key={n} value={String(n)}>{n}x / sem</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Título</Label>
                  <Input
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>Categoria</Label>
                  <Select value={editing.category} onValueChange={(v) => setEditing({ ...editing, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ROUTINE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Visibilidade</Label>
                  <Select
                    value={editing.visibility}
                    onValueChange={(v: any) => setEditing({ ...editing, visibility: v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="family">Família / Painel</SelectItem>
                      <SelectItem value="private">🔒 Só para mim</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Dias da Semana</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DOW_SHORT.map((letter, idx) => {
                    const active = editing.days.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setEditing({ ...editing, days: toggleDayInList(editing.days, idx) })}
                        className={cn(
                          'touch-compact w-8 h-8 rounded-lg text-xs font-bold border',
                          active ? 'bg-teal-600 text-white border-teal-600' : 'bg-background text-muted-foreground border-border'
                        )}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
                <Button type="submit" disabled={updateMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white">
                  Salvar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
