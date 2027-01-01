import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Scale,
  Ruler,
  Target,
  Dumbbell,
  Flame,
  TrendingDown,
  TrendingUp,
  Minus,
  Plus,
  Trash2,
  CheckCircle2,
  Timer,
  Settings2,
  Award,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import {
  ACTIVITY_TYPES,
  calculateBmi,
  classifyAdultBmi,
  computeWeightGoalProgress,
  estimateWorkoutCalories,
  getHealthyWeightRange,
  type HealthBodyGoal,
  type HealthProfile,
  type HealthWorkout,
} from '@/lib/health-standards';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

interface BodyLog {
  id: string;
  profile_id: string | null;
  child_name: string;
  measured_date: string;
  weight_kg: number | null;
  height_cm: number | null;
  waist_cm: number | null;
  body_fat_pct: number | null;
  bmi: number | null;
  notes: string | null;
}

interface WorkoutsResponse {
  workouts: HealthWorkout[];
  summary: {
    weekStart?: string;
    weekSessions: number;
    weekMinutes: number;
    weekCalories: number;
    monthSessions: number;
    monthMinutes: number;
  };
}

const GOAL_META = {
  lose: { label: 'Perder peso', icon: TrendingDown, color: 'text-emerald-600' },
  gain: { label: 'Ganhar peso / massa', icon: TrendingUp, color: 'text-sky-600' },
  maintain: { label: 'Manter peso', icon: Minus, color: 'text-teal-600' },
} as const;

const INTENSITY_LABEL = {
  light: { label: 'Leve', badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
  moderate: { label: 'Moderada', badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35' },
  vigorous: { label: 'Intensa', badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35' },
} as const;

export function HealthBodyFitnessPanel({ profile }: { profile: HealthProfile }) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const { data: logsData } = useQuery({
    queryKey: ['health-growth-profile', profile.id],
    queryFn: () => api.get<{ logs: BodyLog[] }>(`/api/health/growth?profile_id=${profile.id}`),
  });

  const { data: goalData } = useQuery({
    queryKey: ['health-body-goal', profile.id],
    queryFn: () => api.get<{ goal: HealthBodyGoal | null }>(`/api/health/body-goal?profile_id=${profile.id}`),
  });

  const { data: workoutsData } = useQuery({
    queryKey: ['health-workouts', profile.id],
    queryFn: () => api.get<WorkoutsResponse>(`/api/health/workouts?profile_id=${profile.id}`),
  });

  const logs = logsData?.logs || [];
  const goal = goalData?.goal || null;
  const workouts = workoutsData?.workouts || [];
  const wSummary = workoutsData?.summary || {
    weekSessions: 0,
    weekMinutes: 0,
    weekCalories: 0,
    monthSessions: 0,
    monthMinutes: 0,
  };

  // Peso atual, anterior e altura efetiva (último registro com altura OU altura padrão da meta)
  const latestWeightLog = useMemo(() => {
    const withWeight = logs.filter((l) => l.weight_kg !== null);
    return withWeight[withWeight.length - 1] || null;
  }, [logs]);

  const previousWeightLog = useMemo(() => {
    const withWeight = logs.filter((l) => l.weight_kg !== null);
    return withWeight.length >= 2 ? withWeight[withWeight.length - 2] : null;
  }, [logs]);

  const effectiveHeightCm = useMemo(() => {
    const withHeight = logs.filter((l) => l.height_cm !== null);
    const lastLoggedHeight = withHeight[withHeight.length - 1]?.height_cm ?? null;
    return lastLoggedHeight ?? goal?.height_cm ?? null;
  }, [logs, goal]);

  const currentWeight = latestWeightLog?.weight_kg ?? null;
  const weightDeltaPrev =
    currentWeight !== null && previousWeightLog?.weight_kg !== null && previousWeightLog
      ? Number((currentWeight - previousWeightLog.weight_kg).toFixed(1))
      : null;

  const currentBmi = calculateBmi(currentWeight, effectiveHeightCm);
  const bmiInfo = currentBmi !== null ? classifyAdultBmi(currentBmi) : null;
  const healthyRange = getHealthyWeightRange(effectiveHeightCm);

  const goalProgress = useMemo(() => {
    if (!goal || !goal.target_weight_kg) return null;
    return computeWeightGoalProgress(
      goal.goal_type,
      goal.start_weight_kg ?? logs[0]?.weight_kg ?? currentWeight,
      currentWeight,
      goal.target_weight_kg
    );
  }, [goal, logs, currentWeight]);

  // Dados do gráfico de evolução de peso
  const weightChartData = useMemo(() => {
    return logs
      .filter((l) => l.weight_kg !== null)
      .map((l) => ({
        date: formatDateBR(l.measured_date).slice(0, 5) + '/' + l.measured_date.slice(2, 4),
        peso: l.weight_kg,
        imc: l.bmi ?? calculateBmi(l.weight_kg, l.height_cm ?? effectiveHeightCm),
      }));
  }, [logs, effectiveHeightCm]);

  // Modais
  const [weighOpen, setWeighOpen] = useState(false);
  const [weighForm, setWeighForm] = useState({
    measured_date: new Date().toISOString().slice(0, 10),
    weight_kg: '',
    height_cm: '',
    waist_cm: '',
    body_fat_pct: '',
    notes: '',
  });

  const [goalOpen, setGoalOpen] = useState(false);
  const [goalForm, setGoalForm] = useState({
    height_cm: '',
    goal_type: 'lose' as 'lose' | 'gain' | 'maintain',
    start_weight_kg: '',
    target_weight_kg: '',
    target_date: '',
    weekly_workout_goal: '4',
    weekly_minutes_goal: '150',
    notes: '',
  });

  const [workoutOpen, setWorkoutOpen] = useState(false);
  const [workoutForm, setWorkoutForm] = useState({
    workout_date: new Date().toISOString().slice(0, 10),
    activity_type: 'Caminhada',
    duration_minutes: '40',
    intensity: 'moderate' as 'light' | 'moderate' | 'vigorous',
    distance_km: '',
    calories_kcal: '',
    manualCalories: false,
    notes: '',
  });

  const openWeighModal = () => {
    setWeighForm({
      measured_date: new Date().toISOString().slice(0, 10),
      weight_kg: currentWeight !== null ? String(currentWeight) : '',
      height_cm: effectiveHeightCm !== null ? String(effectiveHeightCm) : '',
      waist_cm: '',
      body_fat_pct: '',
      notes: '',
    });
    setWeighOpen(true);
  };

  const openGoalModal = () => {
    setGoalForm({
      height_cm: effectiveHeightCm !== null ? String(effectiveHeightCm) : '',
      goal_type: goal?.goal_type || 'lose',
      start_weight_kg:
        goal?.start_weight_kg !== null && goal?.start_weight_kg !== undefined
          ? String(goal.start_weight_kg)
          : currentWeight !== null
            ? String(currentWeight)
            : '',
      target_weight_kg: goal?.target_weight_kg !== null && goal?.target_weight_kg !== undefined ? String(goal.target_weight_kg) : '',
      target_date: goal?.target_date || '',
      weekly_workout_goal: String(goal?.weekly_workout_goal || 3),
      weekly_minutes_goal: String(goal?.weekly_minutes_goal || 150),
      notes: goal?.notes || '',
    });
    setGoalOpen(true);
  };

  const openWorkoutModal = (presetActivity = 'Caminhada') => {
    const defaultDur = 40;
    const est = estimateWorkoutCalories(presetActivity, defaultDur, currentWeight || 70, 'moderate');
    setWorkoutForm({
      workout_date: new Date().toISOString().slice(0, 10),
      activity_type: presetActivity,
      duration_minutes: String(defaultDur),
      intensity: 'moderate',
      distance_km: '',
      calories_kcal: String(est),
      manualCalories: false,
      notes: '',
    });
    setWorkoutOpen(true);
  };

  const updateWorkoutWithEstimate = (patch: Partial<typeof workoutForm>) => {
    setWorkoutForm((prev) => {
      const next = { ...prev, ...patch };
      if (!next.manualCalories) {
        const dur = parseInt(next.duration_minutes || '0', 10);
        if (dur > 0) {
          next.calories_kcal = String(
            estimateWorkoutCalories(next.activity_type, dur, currentWeight || 70, next.intensity)
          );
        }
      }
      return next;
    });
  };

  // Mutations
  const addWeighMutation = useMutation({
    mutationFn: () =>
      api.post('/api/health/growth', {
        profile_id: profile.id,
        child_name: profile.name,
        measured_date: weighForm.measured_date,
        weight_kg: weighForm.weight_kg,
        height_cm: weighForm.height_cm || (effectiveHeightCm ? String(effectiveHeightCm) : ''),
        waist_cm: weighForm.waist_cm || null,
        body_fat_pct: weighForm.body_fat_pct || null,
        notes: weighForm.notes || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-growth-profile', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['child-growth'] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success('Pesagem e medidas registradas!');
      setWeighOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteWeighMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/growth/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-growth-profile', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
    },
  });

  const saveGoalMutation = useMutation({
    mutationFn: () =>
      api.put('/api/health/body-goal', {
        profile_id: profile.id,
        height_cm: goalForm.height_cm || null,
        goal_type: goalForm.goal_type,
        start_weight_kg: goalForm.start_weight_kg || null,
        target_weight_kg: goalForm.target_weight_kg || null,
        target_date: goalForm.target_date || null,
        weekly_workout_goal: Number(goalForm.weekly_workout_goal || 3),
        weekly_minutes_goal: Number(goalForm.weekly_minutes_goal || 150),
        notes: goalForm.notes || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-body-goal', profile.id] });
      toast.success('Metas de peso e treinos atualizadas!');
      setGoalOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const addWorkoutMutation = useMutation({
    mutationFn: () =>
      api.post('/api/health/workouts', {
        profile_id: profile.id,
        workout_date: workoutForm.workout_date,
        activity_type: workoutForm.activity_type,
        duration_minutes: Number(workoutForm.duration_minutes || 30),
        intensity: workoutForm.intensity,
        distance_km: workoutForm.distance_km || null,
        calories_kcal: workoutForm.calories_kcal || null,
        notes: workoutForm.notes || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-workouts', profile.id] });
      toast.success('Atividade física registrada! 💪');
      setWorkoutOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteWorkoutMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/workouts/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-workouts', profile.id] }),
  });

  const weeklySessionTarget = goal?.weekly_workout_goal || 3;
  const weeklyMinutesTarget = goal?.weekly_minutes_goal || 150;
  const sessionPct = Math.min(100, Math.round((wSummary.weekSessions / weeklySessionTarget) * 100));
  const minutesPct = Math.min(100, Math.round((wSummary.weekMinutes / weeklyMinutesTarget) * 100));

  const previewBmi = calculateBmi(
    weighForm.weight_kg ? Number(weighForm.weight_kg.replace(',', '.')) : null,
    weighForm.height_cm ? Number(weighForm.height_cm.replace(',', '.')) : effectiveHeightCm
  );

  return (
    <div className="space-y-6">
      {/* ==================== 1. PESO, ALTURA, IMC & META DE PESO ==================== */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Scale className="w-5 h-5 text-teal-600" />
              Peso, IMC &amp; Meta Corporal — {profile.name}
            </CardTitle>
            <CardDescription>
              Acompanhe peso, altura, classificação de IMC (OMS) e progresso rumo à sua meta de ganhar, perder ou manter peso
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={openGoalModal} className="h-8 text-xs gap-1.5 font-bold">
              <Target className="w-3.5 h-3.5 text-indigo-600" />
              {goal ? 'Editar Meta' : 'Definir Meta'}
            </Button>
            <Button size="sm" onClick={openWeighModal} className="h-8 text-xs bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
              <Plus className="w-3.5 h-3.5" /> Registrar Pesagem
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* 4 KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/20">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Peso Atual</p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-2xl font-black tabular-nums text-teal-800 dark:text-teal-300">
                  {currentWeight !== null ? `${currentWeight} kg` : '—'}
                </span>
                {weightDeltaPrev !== null && weightDeltaPrev !== 0 && (
                  <span
                    className={cn(
                      'text-[11px] font-bold tabular-nums',
                      weightDeltaPrev < 0 ? 'text-emerald-600' : 'text-amber-600'
                    )}
                  >
                    {weightDeltaPrev > 0 ? `+${weightDeltaPrev}` : weightDeltaPrev} kg
                  </span>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {latestWeightLog ? `Em ${formatDateBR(latestWeightLog.measured_date)}` : 'Sem pesagem ainda'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Altura</p>
              <p className="text-2xl font-black tabular-nums text-cyan-800 dark:text-cyan-300 mt-0.5">
                {effectiveHeightCm !== null ? `${(effectiveHeightCm / 100).toFixed(2)} m` : '—'}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {healthyRange
                  ? `Faixa IMC saudável: ${healthyRange.minKg}–${healthyRange.maxKg} kg`
                  : 'Informe sua altura'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">IMC Atual</p>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="text-2xl font-black tabular-nums text-indigo-800 dark:text-indigo-300">
                  {currentBmi !== null ? currentBmi : '—'}
                </span>
                {bmiInfo && (
                  <Badge className={cn('text-[10px] border font-bold', bmiInfo.toneClass)}>
                    {bmiInfo.shortLabel}
                  </Badge>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {bmiInfo ? bmiInfo.label : 'Registre peso e altura'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Meta de Peso</p>
              {goal && goal.target_weight_kg ? (
                <>
                  <p className="text-2xl font-black tabular-nums text-amber-800 dark:text-amber-300 mt-0.5">
                    {goal.target_weight_kg} kg
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {goalProgress?.reached
                      ? '🎉 Meta atingida!'
                      : goalProgress?.remainingKg !== null && goalProgress?.remainingKg !== undefined
                        ? `Faltam ${goalProgress.remainingKg} kg (${GOAL_META[goal.goal_type].label})`
                        : GOAL_META[goal.goal_type].label}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-muted-foreground mt-1">Não definida</p>
                  <button
                    type="button"
                    onClick={openGoalModal}
                    className="text-[11px] font-bold text-teal-600 hover:underline mt-0.5 cursor-pointer"
                  >
                    + Configurar agora
                  </button>
                </>
              )}
            </div>
          </div>

          {/* RÉGUA VISUAL DE IMC */}
          {currentBmi !== null && bmiInfo && (
            <div className="p-3.5 rounded-2xl border bg-muted/20 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Escala de IMC (OMS)</span>
                <span className="font-extrabold">
                  {currentBmi} kg/m² — {bmiInfo.label}
                </span>
              </div>
              <div className="relative pt-2 pb-1">
                <div className="h-3 rounded-full overflow-hidden flex">
                  <div className="bg-sky-400" style={{ width: '14%' }} title="< 18,5 Abaixo do peso" />
                  <div className="bg-emerald-500" style={{ width: '26%' }} title="18,5 – 24,9 Peso saudável" />
                  <div className="bg-amber-400" style={{ width: '20%' }} title="25,0 – 29,9 Sobrepeso" />
                  <div className="bg-orange-500" style={{ width: '20%' }} title="30,0 – 34,9 Obesidade I" />
                  <div className="bg-rose-600" style={{ width: '20%' }} title="≥ 35,0 Obesidade II/III" />
                </div>
                <div
                  className="absolute top-0.5 -translate-x-1/2 transition-all duration-500"
                  style={{ left: `${bmiInfo.markerPct}%` }}
                >
                  <div
                    className="w-4 h-4 rounded-full border-2 border-white shadow-md"
                    style={{ backgroundColor: bmiInfo.dotColor }}
                  />
                </div>
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground font-semibold tabular-nums">
                <span>15</span>
                <span>18,5</span>
                <span>25</span>
                <span>30</span>
                <span>35</span>
                <span>40+</span>
              </div>
            </div>
          )}

          {/* BARRA DE PROGRESSO DA META DE PESO */}
          {goal && goal.target_weight_kg && goalProgress && (
            <div className="p-4 rounded-2xl border bg-gradient-to-r from-indigo-500/[0.06] via-card to-teal-500/[0.06] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-extrabold">
                    Objetivo: {GOAL_META[goal.goal_type].label} ({goal.start_weight_kg ?? currentWeight ?? '—'} kg → {goal.target_weight_kg} kg)
                  </span>
                  {goal.target_date && (
                    <Badge variant="outline" className="text-[10px]">
                      Prazo: {formatDateBR(goal.target_date)}
                    </Badge>
                  )}
                </div>
                <span className="text-sm font-black tabular-nums text-indigo-700 dark:text-indigo-300">
                  {goalProgress.progressPct}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-700',
                    goalProgress.reached ? 'bg-emerald-500' : 'bg-indigo-600'
                  )}
                  style={{ width: `${goalProgress.progressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {goalProgress.deltaFromStart !== null
                    ? `Variação acumulada: ${goalProgress.deltaFromStart > 0 ? `+${goalProgress.deltaFromStart}` : goalProgress.deltaFromStart} kg`
                    : ''}
                </span>
                <span>{goal.notes || ''}</span>
              </div>
            </div>
          )}

          {/* GRÁFICO DE EVOLUÇÃO DO PESO */}
          {weightChartData.length >= 2 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" kg" domain={['auto', 'auto']} />
                  <Tooltip />
                  {goal?.target_weight_kg && (
                    <ReferenceLine
                      y={goal.target_weight_kg}
                      stroke="#6366f1"
                      strokeDasharray="6 4"
                      label={{ value: `Meta ${goal.target_weight_kg}kg`, position: 'insideTopRight', fill: '#6366f1', fontSize: 11 }}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="peso"
                    name="Peso (kg)"
                    stroke="#0d9488"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#0d9488' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : logs.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground space-y-1">
              <Scale className="w-8 h-8 mx-auto opacity-40" />
              <p className="font-semibold">Nenhuma pesagem registrada para {profile.name}.</p>
              <p>Clique em "Registrar Pesagem" para calcular seu IMC e acompanhar a evolução do peso.</p>
            </div>
          ) : null}

          {/* HISTÓRICO DE PESAGENS */}
          {logs.length > 0 && (
            <div className="divide-y divide-border rounded-xl border overflow-hidden">
              {[...logs].reverse().slice(0, 8).map((l) => {
                const rowBmi = l.bmi ?? calculateBmi(l.weight_kg, l.height_cm ?? effectiveHeightCm);
                return (
                  <div key={l.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-card">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-bold tabular-nums">{formatDateBR(l.measured_date)}</span>
                      {l.weight_kg !== null && (
                        <span className="font-extrabold inline-flex items-center gap-1">
                          <Scale className="w-3 h-3 text-teal-600" /> {l.weight_kg} kg
                        </span>
                      )}
                      {l.height_cm !== null && (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Ruler className="w-3 h-3 text-cyan-600" /> {l.height_cm} cm
                        </span>
                      )}
                      {rowBmi !== null && (
                        <Badge variant="outline" className="text-[10px] font-bold">
                          IMC {rowBmi}
                        </Badge>
                      )}
                      {l.waist_cm !== null && <span className="text-muted-foreground">Cintura {l.waist_cm} cm</span>}
                      {l.body_fat_pct !== null && <span className="text-muted-foreground">{l.body_fat_pct}% gord.</span>}
                      {l.notes && <span className="text-muted-foreground italic">{l.notes}</span>}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive shrink-0"
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: 'Excluir pesagem?',
                          description: `Remover a pesagem de ${formatDateBR(l.measured_date)}?`,
                          confirmText: 'Excluir',
                          variant: 'destructive',
                        });
                        if (ok) deleteWeighMutation.mutate(l.id);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ==================== 2. ATIVIDADE FÍSICA & TREINOS ==================== */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-orange-600" />
              Atividade Física &amp; Treinos
            </CardTitle>
            <CardDescription>
              Acompanhe seus treinos semanais em relação à sua meta e à recomendação da OMS (150 min/semana)
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() => openWorkoutModal('Musculação')}
            className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white gap-1.5 font-bold self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" /> Registrar Treino
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* KPIs SEMANAIS DE ATIVIDADE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl border bg-orange-500/[0.06] border-orange-500/20 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">Treinos na Semana</span>
                {wSummary.weekSessions >= weeklySessionTarget && (
                  <Award className="w-4 h-4 text-emerald-600" />
                )}
              </div>
              <p className="text-xl font-black tabular-nums">
                {wSummary.weekSessions} <span className="text-xs font-semibold text-muted-foreground">/ {weeklySessionTarget}x meta</span>
              </p>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn('h-full rounded-full transition-all', sessionPct >= 100 ? 'bg-emerald-500' : 'bg-orange-500')}
                  style={{ width: `${sessionPct}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl border bg-emerald-500/[0.06] border-emerald-500/20 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">Minutos Ativos (Sem.)</span>
                <Timer className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-black tabular-nums">
                {wSummary.weekMinutes} min <span className="text-xs font-semibold text-muted-foreground">/ {weeklyMinutesTarget}</span>
              </p>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn('h-full rounded-full transition-all', minutesPct >= 100 ? 'bg-emerald-500' : 'bg-teal-600')}
                  style={{ width: `${minutesPct}%` }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl border bg-rose-500/[0.06] border-rose-500/20 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-muted-foreground">Gasto &amp; Consistência</span>
                <Flame className="w-4 h-4 text-rose-600" />
              </div>
              <p className="text-xl font-black tabular-nums">
                {wSummary.weekCalories} <span className="text-xs font-semibold text-muted-foreground">kcal na semana</span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                No mês: <strong>{wSummary.monthSessions}</strong> treino(s) • <strong>{wSummary.monthMinutes} min</strong>
              </p>
            </div>
          </div>

          {/* ATALHOS RÁPIDOS DE MODALIDADES */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Lançamento rápido por atividade:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITY_TYPES.slice(0, 8).map((act) => (
                <button
                  key={act.name}
                  type="button"
                  onClick={() => openWorkoutModal(act.name)}
                  className="px-2.5 py-1.5 rounded-xl border bg-card hover:bg-orange-500/10 hover:border-orange-500/40 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>{act.emoji}</span>
                  <span>{act.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* HISTÓRICO DE TREINOS */}
          {workouts.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground space-y-1">
              <Dumbbell className="w-8 h-8 mx-auto opacity-40" />
              <p className="font-semibold">Nenhuma atividade física registrada ainda.</p>
              <p>Clique em um dos atalhos acima ou em "Registrar Treino" para começar seu diário.</p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border overflow-hidden">
              {workouts.slice(0, 15).map((w) => {
                const actMeta = ACTIVITY_TYPES.find((a) => a.name.toLowerCase() === w.activity_type.toLowerCase());
                const intMeta = INTENSITY_LABEL[w.intensity] || INTENSITY_LABEL.moderate;
                return (
                  <div key={w.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-card">
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <span className="text-base">{actMeta?.emoji || '⚡'}</span>
                      <span className="font-bold tabular-nums">{formatDateBR(w.workout_date)}</span>
                      <span className="font-extrabold text-foreground">{w.activity_type}</span>
                      <Badge variant="outline" className="text-[10px] font-bold">
                        {w.duration_minutes} min
                      </Badge>
                      <Badge className={cn('text-[10px] border', intMeta.badge)}>{intMeta.label}</Badge>
                      {w.distance_km !== null && (
                        <span className="text-muted-foreground font-semibold">{w.distance_km} km</span>
                      )}
                      {w.calories_kcal !== null && (
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">~{w.calories_kcal} kcal</span>
                      )}
                      {w.notes && <span className="text-muted-foreground italic truncate max-w-[220px]">{w.notes}</span>}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive shrink-0"
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: 'Excluir treino?',
                          description: `Remover "${w.activity_type}" de ${formatDateBR(w.workout_date)}?`,
                          confirmText: 'Excluir',
                          variant: 'destructive',
                        });
                        if (ok) deleteWorkoutMutation.mutate(w.id);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ==================== MODAL: NOVA PESAGEM / MEDIDAS ==================== */}
      <Dialog open={weighOpen} onOpenChange={setWeighOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-teal-600" /> Registrar Pesagem — {profile.name}
            </DialogTitle>
            <DialogDescription>
              Informe seu peso atual (e altura, se desejar atualizar). O IMC é calculado automaticamente.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data</Label>
                <Input
                  type="date"
                  value={weighForm.measured_date}
                  onChange={(e) => setWeighForm((p) => ({ ...p, measured_date: e.target.value }))}
                />
              </div>
              <div>
                <Label>Peso (kg) *</Label>
                <Input
                  placeholder="Ex: 74,5"
                  value={weighForm.weight_kg}
                  onChange={(e) => setWeighForm((p) => ({ ...p, weight_kg: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <Label>Altura (cm)</Label>
                <Input
                  placeholder="Ex: 175"
                  value={weighForm.height_cm}
                  onChange={(e) => setWeighForm((p) => ({ ...p, height_cm: e.target.value }))}
                />
              </div>
              <div>
                <Label>Cintura (cm)</Label>
                <Input
                  placeholder="Opcional"
                  value={weighForm.waist_cm}
                  onChange={(e) => setWeighForm((p) => ({ ...p, waist_cm: e.target.value }))}
                />
              </div>
              <div>
                <Label>% Gordura</Label>
                <Input
                  placeholder="Opcional"
                  value={weighForm.body_fat_pct}
                  onChange={(e) => setWeighForm((p) => ({ ...p, body_fat_pct: e.target.value }))}
                />
              </div>
            </div>
            {previewBmi !== null && (
              <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-between text-xs">
                <span className="font-semibold">IMC calculado:</span>
                <span className="font-black text-teal-700 dark:text-teal-300">
                  {previewBmi} kg/m² ({classifyAdultBmi(previewBmi).label})
                </span>
              </div>
            )}
            <div>
              <Label>Observação (opcional)</Label>
              <Input
                placeholder="Ex: Em jejum pela manhã, pós-avaliação física"
                value={weighForm.notes}
                onChange={(e) => setWeighForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWeighOpen(false)}>Cancelar</Button>
            <Button
              disabled={addWeighMutation.isPending || !weighForm.weight_kg.trim()}
              onClick={() => addWeighMutation.mutate()}
              className="bg-teal-600 hover:bg-teal-700 text-white"
            >
              Salvar Pesagem
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: CONFIGURAR METAS ==================== */}
      <Dialog open={goalOpen} onOpenChange={setGoalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-indigo-600" /> Metas de Peso &amp; Atividade Física
            </DialogTitle>
            <DialogDescription>
              Defina seu objetivo de controle de peso e sua meta semanal de exercícios.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Objetivo de Peso</Label>
              <div className="grid grid-cols-3 gap-2 mt-1">
                {(['lose', 'gain', 'maintain'] as const).map((t) => {
                  const M = GOAL_META[t];
                  const Icon = M.icon;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setGoalForm((p) => ({ ...p, goal_type: t }))}
                      className={cn(
                        'p-2 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition-all',
                        goalForm.goal_type === t
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-card hover:bg-muted'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[11px] text-center leading-tight">{M.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <Label>Altura (cm)</Label>
                <Input
                  placeholder="Ex: 175"
                  value={goalForm.height_cm}
                  onChange={(e) => setGoalForm((p) => ({ ...p, height_cm: e.target.value }))}
                />
              </div>
              <div>
                <Label>Peso Inicial</Label>
                <Input
                  placeholder="kg"
                  value={goalForm.start_weight_kg}
                  onChange={(e) => setGoalForm((p) => ({ ...p, start_weight_kg: e.target.value }))}
                />
              </div>
              <div>
                <Label>Peso Meta *</Label>
                <Input
                  placeholder="kg"
                  value={goalForm.target_weight_kg}
                  onChange={(e) => setGoalForm((p) => ({ ...p, target_weight_kg: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <Label>Prazo (opc.)</Label>
                <Input
                  type="date"
                  value={goalForm.target_date}
                  onChange={(e) => setGoalForm((p) => ({ ...p, target_date: e.target.value }))}
                />
              </div>
              <div>
                <Label>Treinos/sem</Label>
                <Input
                  type="number"
                  min={1}
                  max={14}
                  value={goalForm.weekly_workout_goal}
                  onChange={(e) => setGoalForm((p) => ({ ...p, weekly_workout_goal: e.target.value }))}
                />
              </div>
              <div>
                <Label>Min/sem (OMS)</Label>
                <Input
                  type="number"
                  min={30}
                  max={1200}
                  value={goalForm.weekly_minutes_goal}
                  onChange={(e) => setGoalForm((p) => ({ ...p, weekly_minutes_goal: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <Label>Motivação / Observação</Label>
              <Input
                placeholder="Ex: Melhorar exames de colesterol e disposição"
                value={goalForm.notes}
                onChange={(e) => setGoalForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGoalOpen(false)}>Cancelar</Button>
            <Button
              disabled={saveGoalMutation.isPending}
              onClick={() => saveGoalMutation.mutate()}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <CheckCircle2 className="w-4 h-4 mr-1.5" /> Salvar Metas
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: REGISTRAR ATIVIDADE FÍSICA ==================== */}
      <Dialog open={workoutOpen} onOpenChange={setWorkoutOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-orange-600" /> Registrar Atividade Física
            </DialogTitle>
            <DialogDescription>
              As calorias são estimadas automaticamente conforme a atividade, duração, intensidade e seu peso atual.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data</Label>
                <Input
                  type="date"
                  value={workoutForm.workout_date}
                  onChange={(e) => setWorkoutForm((p) => ({ ...p, workout_date: e.target.value }))}
                />
              </div>
              <div>
                <Label>Modalidade</Label>
                <Select
                  value={workoutForm.activity_type}
                  onValueChange={(v) => updateWorkoutWithEstimate({ activity_type: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ACTIVITY_TYPES.map((a) => (
                      <SelectItem key={a.name} value={a.name}>
                        {a.emoji} {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Duração (minutos)</Label>
                <Input
                  type="number"
                  min={1}
                  value={workoutForm.duration_minutes}
                  onChange={(e) => updateWorkoutWithEstimate({ duration_minutes: e.target.value })}
                />
              </div>
              <div>
                <Label>Intensidade</Label>
                <Select
                  value={workoutForm.intensity}
                  onValueChange={(v: any) => updateWorkoutWithEstimate({ intensity: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light">Leve</SelectItem>
                    <SelectItem value="moderate">Moderada</SelectItem>
                    <SelectItem value="vigorous">Intensa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Distância (km, opc.)</Label>
                <Input
                  placeholder="Ex: 5,2"
                  value={workoutForm.distance_km}
                  onChange={(e) => setWorkoutForm((p) => ({ ...p, distance_km: e.target.value }))}
                />
              </div>
              <div>
                <Label>Calorias est. (kcal)</Label>
                <Input
                  type="number"
                  value={workoutForm.calories_kcal}
                  onChange={(e) =>
                    setWorkoutForm((p) => ({ ...p, calories_kcal: e.target.value, manualCalories: true }))
                  }
                />
              </div>
            </div>

            <div>
              <Label>Observação (opcional)</Label>
              <Input
                placeholder="Ex: Treino A (superiores), corrida no parque"
                value={workoutForm.notes}
                onChange={(e) => setWorkoutForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWorkoutOpen(false)}>Cancelar</Button>
            <Button
              disabled={addWorkoutMutation.isPending}
              onClick={() => addWorkoutMutation.mutate()}
              className="bg-orange-600 hover:bg-orange-700 text-white"
            >
              Salvar Treino
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
