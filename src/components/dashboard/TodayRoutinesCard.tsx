import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, CheckCircle2, Circle, Flame, ChevronRight, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

function getTodayIsoLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function TodayRoutinesCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const todayIso = getTodayIsoLocal();
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<'all' | 'routine' | 'habit'>('all');

  const { data } = useQuery({
    queryKey: ['routines', '', todayIso],
    queryFn: () =>
      api.get<{
        people: Array<{ name: string; color: string; member_id: string | null }>;
        routines: Array<{
          id: string;
          person_name: string;
          title: string;
          kind?: 'routine' | 'habit';
          scheduled_time: string | null;
          category: string;
          color: string;
          expected_on_date: boolean;
          done_on_date: boolean;
          current_streak: number;
        }>;
      }>(`/api/routines?date=${todayIso}`),
    refetchInterval: 60_000,
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/routines/${id}/toggle`, { date: todayIso }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
    },
  });

  const people = data?.people || [];
  const allToday = useMemo(
    () => (data?.routines || []).filter((r) => r.expected_on_date),
    [data]
  );

  const visibleRoutines = useMemo(() => {
    return allToday.filter((r) => {
      if (personFilter !== 'all' && r.person_name.toLowerCase() !== personFilter.toLowerCase()) return false;
      const itemKind = r.kind || (r.scheduled_time ? 'routine' : 'habit');
      if (kindFilter !== 'all' && itemKind !== kindFilter) return false;
      return true;
    });
  }, [allToday, personFilter, kindFilter]);

  const doneCount = visibleRoutines.filter((r) => r.done_on_date).length;
  const pct = visibleRoutines.length > 0 ? Math.round((doneCount / visibleRoutines.length) * 100) : 0;

  // Próxima rotina pendente ordenada por horário para leitura instantânea
  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const pendingSorted = visibleRoutines
    .filter((r) => !r.done_on_date)
    .sort((a, b) => (a.scheduled_time || '99:99').localeCompare(b.scheduled_time || '99:99'));
  const nextRoutine =
    pendingSorted.find((r) => r.scheduled_time && r.scheduled_time >= nowHHMM) ||
    pendingSorted[0] ||
    null;

  return (
    <Card className="border-b-teal-600/40">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </span>
          <div>
            <CardTitle className="text-base leading-tight flex flex-wrap items-center gap-2">
              <span>Rotinas &amp; Hábitos de Hoje</span>
              {visibleRoutines.length > 0 && (
                <Badge variant="secondary" className="text-[11px] font-bold tabular-nums">
                  {doneCount}/{visibleRoutines.length} ({pct}%)
                </Badge>
              )}
            </CardTitle>
            {nextRoutine && (
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                Próxima:{' '}
                <strong className="text-teal-700 dark:text-teal-300 font-mono">
                  {nextRoutine.scheduled_time || 'Hoje'}
                </strong>{' '}
                • <strong className="text-foreground">{nextRoutine.title}</strong> ({nextRoutine.person_name.split(' ')[0]})
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1">
            {([
              ['all', 'Tudo'],
              ['routine', 'Rotina'],
              ['habit', 'Hábitos'],
            ] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={cn(
                  'touch-compact px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer',
                  kindFilter === k
                    ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900'
                    : 'bg-background text-muted-foreground hover:text-foreground border-border'
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
          {people.length > 1 && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setPersonFilter('all')}
                className={cn(
                  'touch-compact px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer',
                  personFilter === 'all'
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-background text-muted-foreground hover:text-foreground border-border'
                )}
              >
                Todos
              </button>
              {people.map((p) => {
                const active = personFilter.toLowerCase() === p.name.toLowerCase();
                const isMe = user?.name && p.name.toLowerCase() === user.name.toLowerCase();
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setPersonFilter(p.name)}
                    className={cn(
                      'touch-compact px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer',
                      active
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-background text-muted-foreground hover:text-foreground border-border'
                    )}
                  >
                    {p.name.split(' ')[0]}{isMe ? ' (eu)' : ''}
                  </button>
                );
              })}
            </div>
          )}
          <Link
            to="/rotinas"
            className="touch-compact inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-slate-400/55 dark:border-slate-700 border-b-[2px] border-b-slate-500/45 bg-gradient-to-b from-white to-[#e7edf5] dark:from-slate-800 dark:to-slate-900 hover:border-teal-600/60 text-xs font-extrabold text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.08)] active:translate-y-[1px] transition-all ml-1"
          >
            Gerenciar <ChevronRight className="w-3.5 h-3.5 text-teal-600" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {visibleRoutines.length > 0 && (
          <Progress value={pct} className="h-1.5" />
        )}

        {visibleRoutines.length === 0 ? (
          <Link
            to="/rotinas"
            className="flex items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/20 hover:bg-teal-500/5 hover:border-teal-500/40 py-5 px-3 text-xs font-semibold text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar horários de rotina da família (ex: 08:00 Café, 09:00 Academia)</span>
          </Link>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {visibleRoutines.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => toggleMutation.mutate(r.id)}
                className={cn(
                  'w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl border border-b-[3px] shadow-[0_1px_2px_rgba(15,23,42,0.07),inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-all cursor-pointer active:translate-y-[1px] active:border-b-[2px]',
                  r.done_on_date
                    ? 'bg-emerald-500/[0.09] border-emerald-500/40 border-b-emerald-600/45'
                    : 'bg-gradient-to-b from-white to-[#e9eff6] dark:from-slate-800/90 dark:to-slate-900 border-slate-400/50 border-b-slate-500/40 dark:border-slate-700 hover:border-teal-600/55'
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {r.done_on_date ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-teal-600/70 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {(r.kind || (r.scheduled_time ? 'routine' : 'habit')) === 'routine' && r.scheduled_time ? (
                        <span className="font-mono text-[11px] font-black text-teal-700 dark:text-teal-300 shrink-0">
                          {r.scheduled_time}
                        </span>
                      ) : (
                        <Badge variant="outline" className="text-[9.5px] px-1.5 py-0 border-orange-500/40 text-orange-700 dark:text-orange-300 shrink-0">
                          Hábito
                        </Badge>
                      )}
                      <p className={cn('text-xs sm:text-sm font-bold truncate', r.done_on_date && 'line-through text-muted-foreground')}>
                        {r.title}
                      </p>
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {r.person_name.split(' ')[0]} • {r.category}
                    </p>
                  </div>
                </div>

                {r.current_streak > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-orange-600 dark:text-orange-400 shrink-0">
                    <Flame className="w-3 h-3" /> {r.current_streak}d
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
