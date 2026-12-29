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
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { formatDateBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const DOW_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const ROUTINE_CATEGORIES = ['Manhã', 'Saúde', 'Trabalho', 'Casa', 'Estudos', 'Noite', 'Rotina'];
const QUICK_PRESETS = [
  { time: '07:30', title: 'Fazer café', category: 'Manhã' },
  { time: '09:00', title: 'Ir para a academia', category: 'Saúde' },
  { time: '10:00', title: 'Ver e-mails', category: 'Trabalho' },
  { time: '13:00', title: 'Beber água / pausa', category: 'Saúde' },
  { time: '21:00', title: 'Leitura / sem telas', category: 'Noite' },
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

  // Form rápido de nova rotina ou hábito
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

  // Seleciona automaticamente o usuário logado (ou primeiro adulto) na primeira carga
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
    mutationFn: (override?: { time: string; title: string; category: string; kind?: 'routine' | 'habit' }) => {
      const targetKind = override?.kind || activeTab;
      return api.post('/api/routines', {
        member_id: activePersonObj?.member_id || null,
        person_name: activePersonObj?.name || user?.name || 'Família',
        title: override ? override.title : newTitle.trim(),
        kind: targetKind,
        scheduled_time: targetKind === 'routine' ? (override ? override.time : newTime || null) : null,
        category: override ? override.category : newCategory,
        days_of_week: (newDays.length > 0 ? newDays : [0, 1, 2, 3, 4, 5, 6]).sort().join(','),
        weekly_goal: targetKind === 'habit' ? newWeeklyGoal : 7,
        color: activePersonObj?.color || '#0d9488',
        visibility: newPrivate ? 'private' : 'family',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
      setNewTitle('');
      toast.success(activeTab === 'habit' ? 'Hábito adicionado!' : 'Rotina adicionada!');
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
      toast.success('Rotina atualizada!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao atualizar rotina.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/routines/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
      toast.success('Rotina removida.');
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

  return (
    <div className="space-y-5">
      {/* Barra Superior: Seletor de Membro da Família + Navegação de Data */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card/85 border rounded-2xl p-3">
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
                    ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                    : 'bg-background hover:bg-muted border-border text-foreground'
                )}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/50"
                  style={{ backgroundColor: isSelected ? '#ffffff' : p.color }}
                />
                <span>{p.name}</span>
                {p.kind === 'child' && (
                  <span className={cn('text-[10px] opacity-80', isSelected ? 'text-teal-100' : 'text-muted-foreground')}>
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
            className="h-8 w-8"
            onClick={() => setSelectedDate(shiftISO(selectedDate, -1))}
            title="Dia anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button
            variant={selectedDate === todayISO ? 'default' : 'outline'}
            size="sm"
            className={cn('h-8 text-xs font-bold gap-1.5', selectedDate === todayISO && 'bg-teal-600 hover:bg-teal-700 text-white')}
            onClick={() => setSelectedDate(todayISO)}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            {selectedDate === todayISO ? 'Hoje' : formatDateBR(selectedDate)}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={selectedDate >= todayISO}
            onClick={() => setSelectedDate(shiftISO(selectedDate, 1))}
            title="Próximo dia"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* 3 Cards de Consistência & Sequência */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Card className="border-teal-500/30">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-muted-foreground uppercase tracking-wider">
                {selectedDate === todayISO ? 'Progresso de Hoje' : `Dia ${formatDateBR(selectedDate).slice(0, 5)}`}
              </span>
              <span className="font-black text-teal-600 tabular-nums">
                {summary?.doneOnDate || 0}/{summary?.expectedOnDate || 0}
              </span>
            </div>
            <Progress value={summary?.todayPct || 0} className="h-2" />
            <p className="text-[11px] text-muted-foreground">
              {summary && summary.expectedOnDate > 0
                ? summary.todayPct === 100
                  ? '🎉 100% da rotina concluída!'
                  : `${summary.todayPct}% concluído até agora`
                : 'Adicione horários abaixo para começar'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-sky-500/30">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Consistência (7 dias)</p>
              <p className={cn('text-2xl font-black tabular-nums mt-0.5', consistencyColor(summary?.avgConsistency7d || 0))}>
                {summary?.avgConsistency7d || 0}%
              </p>
              <p className="text-[11px] text-muted-foreground">Média da última semana</p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-orange-500/30">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Sequência &amp; Mês (30d)</p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-2xl font-black tabular-nums text-orange-600 dark:text-orange-400">
                  {summary?.bestStreak || 0}d
                </span>
                <span className="text-xs font-bold text-muted-foreground">
                  • {summary?.avgConsistency30d || 0}% em 30d
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">Maior sequência ativa</p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-orange-500/15 text-orange-600 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Seletor claro: Rotina Diária (horários) vs Hábitos & Metas (consistência) */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'routine' | 'habit')}>
        <TabsList className="grid grid-cols-2 w-full max-w-md h-auto p-1">
          <TabsTrigger value="routine" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
            <Clock className="w-4 h-4 text-teal-600" /> Rotina Diária ({routineCount})
          </TabsTrigger>
          <TabsTrigger value="habit" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
            <Flame className="w-4 h-4 text-orange-500" /> Hábitos &amp; Metas ({habitCount})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Criação Rápida */}
      <Card className="border-b-[3px]">
        <CardHeader className="pb-2.5">
          <CardTitle className="text-sm flex items-center gap-2">
            {activeTab === 'routine' ? (
              <><Clock className="w-4 h-4 text-teal-600" /> Novo Horário na Rotina de {activePersonObj?.name || 'Membro'}</>
            ) : (
              <><Flame className="w-4 h-4 text-orange-500" /> Novo Hábito / Meta para {activePersonObj?.name || 'Membro'}</>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newTitle.trim()) addMutation.mutate(undefined);
            }}
            className="flex flex-wrap gap-2"
          >
            {activeTab === 'routine' ? (
              <Input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="w-28 h-10 font-mono font-bold"
                title="Horário previsto"
                required
              />
            ) : (
              <Select value={String(newWeeklyGoal)} onValueChange={(v) => setNewWeeklyGoal(Number(v))}>
                <SelectTrigger className="w-36 h-10 text-xs font-bold" title="Meta semanal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <SelectItem key={n} value={String(n)}>Meta: {n}x / sem</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={
                activeTab === 'routine'
                  ? 'Ex: Fazer café, Levar na escola, Ver e-mail...'
                  : 'Ex: Ir para academia, Beber 2L de água, Ler 15 min...'
              }
              className="flex-1 min-w-[200px] h-10"
              required
            />
            <Select value={newCategory} onValueChange={setNewCategory}>
              <SelectTrigger className="w-32 h-10 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROUTINE_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="submit" disabled={addMutation.isPending} className="h-10 bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5">
              <Plus className="w-4 h-4" /> Adicionar
            </Button>
          </form>

          {/* Seletor de Dias da Semana + Atalhos */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground mr-1">Dias:</span>
              {DOW_SHORT.map((letter, idx) => {
                const active = newDays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setNewDays((prev) => toggleDayInList(prev, idx))}
                    className={cn(
                      'w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center',
                      active
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-background text-muted-foreground border-border hover:bg-muted'
                    )}
                  >
                    {letter}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setNewDays([0, 1, 2, 3, 4, 5, 6])}
                className="touch-compact text-[11px] px-2 py-1 rounded-lg border text-muted-foreground hover:text-foreground"
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setNewDays([1, 2, 3, 4, 5])}
                className="touch-compact text-[11px] px-2 py-1 rounded-lg border text-muted-foreground hover:text-foreground"
              >
                Seg–Sex
              </button>
              <button
                type="button"
                onClick={() => setNewPrivate((v) => !v)}
                title="Rotina privada: aparece apenas na sua conta (oculta no Tablet da Casa, para outros membros e no WhatsApp)"
                className={cn(
                  'touch-compact inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ml-1',
                  newPrivate
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/45'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                )}
              >
                <Lock className="w-3 h-3" /> {newPrivate ? 'Só para mim (Privado)' : 'Visível no Painel'}
              </button>
            </div>

            {routines.length === 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-teal-600" /> Sugestões:
                </span>
                {QUICK_PRESETS.map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => addMutation.mutate(p)}
                    className="touch-compact px-2 py-1 rounded-lg border bg-muted/40 hover:bg-teal-500/10 hover:border-teal-500/40 text-[11px] font-semibold transition-colors"
                  >
                    + {p.time} {p.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Linha do Tempo Cronológica das Rotinas */}
      {isLoading ? (
        <div className="py-12 text-center text-xs text-muted-foreground">Carregando rotinas...</div>
      ) : todayRoutines.length === 0 && offDayRoutines.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-2">
            <Clock className="w-8 h-8 text-muted-foreground/50 mx-auto" />
            <p className="text-sm font-bold">Nenhuma rotina cadastrada para {activePersonObj?.name || 'este membro'}.</p>
            <p className="text-xs text-muted-foreground">
              Adicione seus horários acima (ex: 08:00 Fazer café, 09:00 Academia, 10:00 Ver e-mail) para acompanhar sua consistência!
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2.5">
            {todayRoutines.map((r) => (
              <div
                key={r.id}
                className={cn(
                  'p-3.5 rounded-2xl border bg-card transition-all flex flex-col md:flex-row md:items-center justify-between gap-3',
                  r.done_on_date
                    ? 'border-emerald-500/40 bg-emerald-500/[0.04]'
                    : 'hover:border-teal-500/40'
                )}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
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

                  {r.scheduled_time && (
                    <span
                      className={cn(
                        'px-2.5 py-1 rounded-xl font-mono text-xs sm:text-sm font-black tabular-nums shrink-0 border',
                        r.done_on_date
                          ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-muted text-foreground border-border'
                      )}
                    >
                      {r.scheduled_time}
                    </span>
                  )}

                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-sm sm:text-base font-bold leading-snug truncate',
                        r.done_on_date && 'line-through text-muted-foreground'
                      )}
                    >
                      {r.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <Badge variant="outline" className="text-[10px] py-0">{r.category}</Badge>
                      {r.visibility === 'private' && (
                        <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-[10px] py-0 gap-0.5">
                          <Lock className="w-2.5 h-2.5" /> Privado
                        </Badge>
                      )}
                      {activeTab === 'habit' && (
                        <>
                          <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                            • {r.last_7_days.filter((d) => d.done).length}/{r.weekly_goal || 7} na semana
                          </span>
                          {r.current_streak > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-orange-600 dark:text-orange-400">
                              <Flame className="w-3 h-3" /> {r.current_streak}d seguidos
                            </span>
                          )}
                          <span className={cn('text-[11px] font-bold', consistencyColor(r.consistency_30d))}>
                            • {r.consistency_30d}% (30d)
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Mini-histórico de Consistência (Últimos 7 dias) + Ações */}
                <div className="flex items-center justify-between md:justify-end gap-3 pl-10 md:pl-0">
                  <div className="flex items-center gap-1" title="Últimos 7 dias">
                    {r.last_7_days.map((d) => (
                      <div key={d.date} className="flex flex-col items-center gap-0.5">
                        <span className="text-[9px] text-muted-foreground font-bold">{DOW_SHORT[d.dow]}</span>
                        <span
                          className={cn(
                            'w-4 h-4 rounded-md border flex items-center justify-center text-[9px] font-black',
                            !d.expected
                              ? 'border-dashed border-border/70 bg-transparent text-muted-foreground/40'
                              : d.done
                              ? 'bg-emerald-500 border-emerald-600 text-white'
                              : 'bg-muted/60 border-border text-transparent'
                          )}
                          title={`${formatDateBR(d.date)}: ${!d.expected ? 'Folga' : d.done ? 'Concluído' : 'Não feito'}`}
                        >
                          {d.done ? '✓' : '·'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground"
                      onClick={() =>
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
                        })
                      }
                    >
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
            ))}
          </div>

          {offDayRoutines.length > 0 && (
            <Card className="opacity-75">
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
        </div>
      )}

      {/* Modal Editar Rotina / Hábito */}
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
              <div className="grid grid-cols-3 gap-2">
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
                <div className="col-span-2 space-y-1.5">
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
