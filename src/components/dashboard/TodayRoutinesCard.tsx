import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, CheckCircle2, Circle, Flame, ArrowRight, Plus } from 'lucide-react';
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

  const { data } = useQuery({
    queryKey: ['routines', '', todayIso],
    queryFn: () =>
      api.get<{
        people: Array<{ name: string; color: string; member_id: string | null }>;
        routines: Array<{
          id: string;
          person_name: string;
          title: string;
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
    if (personFilter === 'all') return allToday;
    return allToday.filter((r) => r.person_name.toLowerCase() === personFilter.toLowerCase());
  }, [allToday, personFilter]);

  const doneCount = visibleRoutines.filter((r) => r.done_on_date).length;
  const pct = visibleRoutines.length > 0 ? Math.round((doneCount / visibleRoutines.length) * 100) : 0;

  return (
    <Card className="border-b-teal-600/40">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </span>
          <div>
            <CardTitle className="text-base leading-tight flex items-center gap-2">
              <span>Rotinas &amp; Hábitos de Hoje</span>
              {visibleRoutines.length > 0 && (
                <Badge variant="secondary" className="text-[11px] font-bold tabular-nums">
                  {doneCount}/{visibleRoutines.length}
                </Badge>
              )}
            </CardTitle>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
          <Link to="/rotinas" className="text-xs font-bold text-teal-600 hover:underline flex items-center gap-1 ml-1">
            Gerenciar <ArrowRight className="w-3 h-3" />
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
                  'w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all cursor-pointer active:scale-[0.99]',
                  r.done_on_date
                    ? 'bg-emerald-500/[0.06] border-emerald-500/35'
                    : 'bg-muted/25 hover:bg-teal-500/10 hover:border-teal-500/30'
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
                      {r.scheduled_time && (
                        <span className="font-mono text-[11px] font-black text-teal-700 dark:text-teal-300 shrink-0">
                          {r.scheduled_time}
                        </span>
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
