import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Ruler,
  Scale,
  Plus,
  Trash2,
  CalendarCheck2,
  CheckCircle2,
  Sparkles,
  Syringe,
  AlertTriangle,
  Clock,
  Pencil,
  PawPrint,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { getAgeInMonths, getTodayDateOnly, addDaysDateOnly, type VaccineDoseRecord } from '@/lib/vaccines-pni';
import {
  ADULT_VACCINE_SCHEDULE,
  PET_VACCINE_SCHEDULE,
  getWhoReferenceAtMonths,
  evaluateChildGrowth,
  type HealthProfile,
  type HealthCheckup,
} from '@/lib/health-standards';

export function HealthGrowthCheckupsPanel({
  profile,
  section = 'all',
}: {
  profile: HealthProfile;
  section?: 'all' | 'checkups' | 'vaccines';
}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const isChild = profile.profile_type === 'child';
  const isAdult = profile.profile_type === 'adult';
  const isPet = profile.profile_type === 'pet';
  const today = getTodayDateOnly();

  // Modal Medição Crescimento (Criança)
  const [growthOpen, setGrowthOpen] = useState(false);
  const [growthMetric, setGrowthMetric] = useState<'weight' | 'height'>('weight');
  const [growthForm, setGrowthForm] = useState({
    measured_date: today,
    weight_kg: '',
    height_cm: '',
    head_cm: '',
    notes: '',
  });

  // Modal Novo / Editar Check-up
  const [ckOpen, setCkOpen] = useState(false);
  const [editingCkId, setEditingCkId] = useState<string | null>(null);
  const [ckForm, setCkForm] = useState({
    title: '',
    frequency_months: '12',
    last_done_date: '',
    doctor_or_clinic: '',
    notes: '',
  });

  // Modal Vacina Adulto rápida
  const [adultVacOpen, setAdultVacOpen] = useState<{ code: string; name: string; intervalYears: number | null } | null>(null);
  const [adultVacDate, setAdultVacDate] = useState(today);
  const [adultVacLot, setAdultVacLot] = useState('');

  const { data: growthData } = useQuery({
    queryKey: ['child-growth', profile.id, profile.name],
    queryFn: () =>
      api.get<{ logs: any[] }>(
        `/api/health/growth?profile_id=${profile.id}&child=${encodeURIComponent(profile.name)}`
      ),
    enabled: isChild || isPet,
  });

  const { data: checkupsData } = useQuery({
    queryKey: ['health-checkups', profile.id],
    queryFn: () => api.get<{ checkups: HealthCheckup[] }>(`/api/health/checkups?profile_id=${profile.id}`),
  });

  const { data: adultDosesData } = useQuery({
    queryKey: ['vaccine-doses', profile.id],
    queryFn: () => api.get<{ doses: VaccineDoseRecord[] }>(`/api/vaccines/doses?profile_id=${profile.id}`),
    enabled: isAdult || isPet,
  });

  const growthLogs = growthData?.logs || [];
  const latestGrowth = growthLogs[growthLogs.length - 1] || null;
  const checkups = checkupsData?.checkups || [];
  const adultDoses = adultDosesData?.doses || [];

  const latestDiagnosis = useMemo(() => {
    if (!isChild || !latestGrowth || !profile.birth_date) return null;
    const ageMonths = getAgeInMonths(profile.birth_date, latestGrowth.measured_date);
    return evaluateChildGrowth(
      ageMonths,
      profile.sex,
      latestGrowth.weight_kg !== null && latestGrowth.weight_kg !== undefined ? Number(latestGrowth.weight_kg) : null,
      latestGrowth.height_cm !== null && latestGrowth.height_cm !== undefined ? Number(latestGrowth.height_cm) : null
    );
  }, [isChild, latestGrowth, profile.birth_date, profile.sex]);

  // Série do gráfico OMS (Peso ou Altura) sobreposta às medições reais da criança!
  const whoChartData = useMemo(() => {
    if (!isChild || growthLogs.length === 0) return [];
    return growthLogs.map((g) => {
      const m = getAgeInMonths(profile.birth_date, g.measured_date);
      const who = getWhoReferenceAtMonths(m, profile.sex);
      return {
        label: `${m}m (${formatDateBR(g.measured_date).slice(0, 5)})`,
        peso: g.weight_kg,
        altura: g.height_cm,
        omsP3: growthMetric === 'weight' ? who?.w3 : who?.h3,
        omsP50: growthMetric === 'weight' ? who?.w50 : who?.h50,
        omsP97: growthMetric === 'weight' ? who?.w97 : who?.h97,
      };
    });
  }, [isChild, growthLogs, profile.birth_date, profile.sex, growthMetric]);

  // Mutations
  const addGrowthMutation = useMutation({
    mutationFn: () =>
      api.post('/api/health/growth', {
        ...growthForm,
        profile_id: profile.id,
        child_name: profile.name,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['child-growth'] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success('Medição salva na curva OMS!');
      setGrowthOpen(false);
      setGrowthForm({ measured_date: today, weight_kg: '', height_cm: '', head_cm: '', notes: '' });
    },
  });

  const deleteGrowthMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/growth/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['child-growth'] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
    },
  });

  const seedCheckupsMutation = useMutation({
    mutationFn: () => api.post<{ added: number }>('/api/health/checkups/seed', { profile_id: profile.id, profile_type: profile.profile_type }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['health-checkups', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success(`${res.added} check-up(s) recomendados adicionados!`);
    },
  });

  const resetCkForm = () => {
    setEditingCkId(null);
    setCkForm({ title: '', frequency_months: '12', last_done_date: '', doctor_or_clinic: '', notes: '' });
  };

  const openEditCk = (c: HealthCheckup) => {
    setEditingCkId(c.id);
    setCkForm({
      title: c.title,
      frequency_months: String(c.frequency_months || 12),
      last_done_date: c.last_done_date || '',
      doctor_or_clinic: c.doctor_or_clinic || '',
      notes: c.notes || '',
    });
    setCkOpen(true);
  };

  const saveCheckupMutation = useMutation({
    mutationFn: () =>
      editingCkId
        ? api.put(`/api/health/checkups/${editingCkId}`, ckForm)
        : api.post('/api/health/checkups', { ...ckForm, profile_id: profile.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-checkups', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['calendar-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success(editingCkId ? 'Check-up atualizado!' : 'Check-up adicionado!');
      setCkOpen(false);
      resetCkForm();
    },
  });

  const markCheckupDoneMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/api/health/checkups/${id}/done`, { done_date: today }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-checkups', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success('Check-up marcado como feito hoje e próximo agendado!');
    },
  });

  const deleteCheckupMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/checkups/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-checkups', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
    },
  });

  const saveAdultVacMutation = useMutation({
    mutationFn: () => {
      if (!adultVacOpen) return Promise.resolve();
      const nextDue = adultVacOpen.intervalYears
        ? addDaysDateOnly(adultVacDate, adultVacOpen.intervalYears * 365)
        : null;
      return api.post('/api/vaccines/doses', {
        profile_id: profile.id,
        schedule_code: adultVacOpen.code,
        vaccine_name: adultVacOpen.name,
        dose_label: adultVacOpen.intervalYears ? `Reforço (${adultVacOpen.intervalYears}a)` : 'Dose registrada',
        applied_date: adultVacDate,
        next_due_date: nextDue,
        lot_number: adultVacLot || null,
        network_type: 'sus',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-doses', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success('Vacina do adulto registrada!');
      setAdultVacOpen(null);
      setAdultVacLot('');
    },
  });

  return (
    <div className="space-y-6">
      {/* ==================== CRIANÇA: CURVA DE CRESCIMENTO OMS ==================== */}
      {section !== 'vaccines' && isChild && (
        <Card className="border-b-[3px] border-cyan-500/30">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Ruler className="w-5 h-5 text-cyan-600" />
                Curva de Crescimento com Referência OMS (P3 – P50 – P97)
              </CardTitle>
              <CardDescription>
                Acompanhe a evolução de peso, altura e IMC de {profile.name} comparada às faixas da Organização Mundial da Saúde
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border p-0.5 bg-muted/50">
                <button
                  type="button"
                  onClick={() => setGrowthMetric('weight')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer',
                    growthMetric === 'weight' ? 'bg-card shadow-2xs text-cyan-700 dark:text-cyan-300' : 'text-muted-foreground'
                  )}
                >
                  Peso (kg)
                </button>
                <button
                  type="button"
                  onClick={() => setGrowthMetric('height')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer',
                    growthMetric === 'height' ? 'bg-card shadow-2xs text-teal-700 dark:text-teal-300' : 'text-muted-foreground'
                  )}
                >
                  Altura (cm)
                </button>
              </div>
              <Button size="sm" onClick={() => setGrowthOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
                <Plus className="w-4 h-4" /> Nova Medição
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {latestGrowth && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                  <p className="text-[11px] font-bold uppercase text-muted-foreground">Peso Atual</p>
                  <p className="text-xl font-black tabular-nums">{latestGrowth.weight_kg ?? '—'} kg</p>
                  <p className="text-[10px] text-muted-foreground">{formatDateBR(latestGrowth.measured_date)}</p>
                </div>
                <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20">
                  <p className="text-[11px] font-bold uppercase text-muted-foreground">Altura</p>
                  <p className="text-xl font-black tabular-nums">{latestGrowth.height_cm ?? '—'} cm</p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                  <p className="text-[11px] font-bold uppercase text-muted-foreground">IMC</p>
                  <p className="text-xl font-black tabular-nums">{latestGrowth.bmi ?? '—'}</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <p className="text-[11px] font-bold uppercase text-muted-foreground">Perím. Cefálico</p>
                  <p className="text-xl font-black tabular-nums">{latestGrowth.head_cm ?? '—'} cm</p>
                </div>
              </div>
            )}

            {/* Diagnóstico & Percentil Atual OMS */}
            {latestGrowth && (
              <div className="rounded-xl border border-border/80 bg-muted/25 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-teal-600 shrink-0" />
                    <span className="text-xs font-extrabold uppercase tracking-wide text-foreground">
                      Diagnóstico de Crescimento &amp; Percentil Atual (OMS)
                    </span>
                  </div>
                  {!profile.birth_date ? (
                    <Badge variant="outline" className="text-[11px]">
                      Informe a data de nascimento no perfil para calcular o percentil
                    </Badge>
                  ) : latestDiagnosis?.supportedByWho ? (
                    <Badge
                      className={cn(
                        'text-[11px] font-bold border-0',
                        latestDiagnosis.overallWithinCurves
                          ? 'bg-emerald-600 text-white'
                          : 'bg-amber-600 text-white'
                      )}
                    >
                      {latestDiagnosis.summaryLabel} • {latestDiagnosis.ageMonths} meses
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[11px]">
                      {latestDiagnosis?.summaryLabel}
                    </Badge>
                  )}
                </div>

                {latestDiagnosis?.supportedByWho && (latestDiagnosis.weight || latestDiagnosis.height) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { title: 'Peso para Idade', unit: 'kg', val: latestGrowth.weight_kg, evalData: latestDiagnosis.weight },
                      { title: 'Estatura para Idade', unit: 'cm', val: latestGrowth.height_cm, evalData: latestDiagnosis.height },
                    ]
                      .filter((item) => item.evalData !== null)
                      .map(({ title, unit, val, evalData }) => {
                        const ev = evalData!;
                        return (
                          <div key={title} className="rounded-xl bg-card border p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-foreground">{title}</p>
                                <p className="text-[11px] text-muted-foreground">{ev.diagnosis}</p>
                              </div>
                              <Badge
                                variant="outline"
                                className={cn(
                                  'text-xs font-black tabular-nums shrink-0',
                                  ev.withinCurves
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                )}
                              >
                                {ev.percentileLabel}
                              </Badge>
                            </div>
                            <div className="space-y-1">
                              <div className="h-2 w-full rounded-full bg-muted overflow-hidden relative">
                                <div
                                  className={cn(
                                    'h-full rounded-full transition-all',
                                    ev.withinCurves ? 'bg-teal-600' : 'bg-amber-500'
                                  )}
                                  style={{ width: `${ev.percentile}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
                                <span>P3: {ev.p3} {unit}</span>
                                <span className="font-bold text-foreground">
                                  Atual: {val} {unit} ({ev.percentileLabel}) • P50: {ev.p50} {unit}
                                </span>
                                <span>P97: {ev.p97} {unit}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {whoChartData.length >= 1 ? (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={whoChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit={growthMetric === 'weight' ? 'kg' : 'cm'} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="omsP97" name="OMS P97 (teto)" stroke="#94a3b8" strokeDasharray="4 4" fill="#0ea5e9" fillOpacity={0.07} />
                    <Line type="monotone" dataKey="omsP50" name="OMS P50 (mediana)" stroke="#64748b" strokeDasharray="3 3" dot={false} />
                    <Line type="monotone" dataKey="omsP3" name="OMS P3 (base)" stroke="#94a3b8" strokeDasharray="4 4" dot={false} />
                    <Line
                      type="monotone"
                      dataKey={growthMetric === 'weight' ? 'peso' : 'altura'}
                      name={`${profile.name} (${growthMetric === 'weight' ? 'kg' : 'cm'})`}
                      stroke={growthMetric === 'weight' ? '#0891b2' : '#0d9488'}
                      strokeWidth={3}
                      dot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground text-center py-6 border border-dashed rounded-xl">
                Registre a primeira medição de peso e altura para plotar a curva de {profile.name} com a referência da OMS.
              </p>
            )}

            {growthLogs.length > 0 && (
              <div className="divide-y divide-border rounded-xl border overflow-hidden">
                {[...growthLogs].reverse().slice(0, 8).map((g) => (
                  <div key={g.id} className="px-3.5 py-2 flex items-center justify-between text-xs bg-card">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-bold tabular-nums">{formatDateBR(g.measured_date)}</span>
                      {g.weight_kg !== null && <span className="font-semibold"><Scale className="w-3 h-3 inline mr-0.5 text-cyan-600" />{g.weight_kg} kg</span>}
                      {g.height_cm !== null && <span className="font-semibold"><Ruler className="w-3 h-3 inline mr-0.5 text-teal-600" />{g.height_cm} cm</span>}
                      {g.notes && <span className="text-muted-foreground italic">{g.notes}</span>}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: 'Excluir medição?',
                          description: `Remover a medição de ${formatDateBR(g.measured_date)}?`,
                          confirmText: 'Excluir',
                          variant: 'destructive',
                        });
                        if (ok) deleteGrowthMutation.mutate(g.id);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ==================== PET: CONTROLE DE PESO DO PET (FAIXA DE ANTIPULGAS / VERMÍFUGO) ==================== */}
      {section !== 'vaccines' && isPet && (
        <Card className="border-b-[3px] border-amber-500/30">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <PawPrint className="w-5 h-5 text-amber-600" />
                Controle de Peso Veterinário — {profile.name}
              </CardTitle>
              <CardDescription>
                Mantenha o peso do pet atualizado para comprar a faixa correta de antipulgas, carrapaticida e vermífugo
              </CardDescription>
            </div>
            <Button size="sm" onClick={() => setGrowthOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
              <Plus className="w-4 h-4" /> Registrar Peso do Pet
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {latestGrowth ? (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase text-muted-foreground">Último Peso Registrado</p>
                  <p className="text-2xl font-black tabular-nums">{latestGrowth.weight_kg ?? '—'} kg</p>
                </div>
                <span className="text-xs text-muted-foreground font-semibold">
                  Medido em {formatDateBR(latestGrowth.measured_date)}
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-xl">
                Nenhuma pesagem veterinária registrada para {profile.name}.
              </p>
            )}

            {growthLogs.length > 0 && (
              <div className="divide-y divide-border rounded-xl border overflow-hidden">
                {[...growthLogs].reverse().slice(0, 6).map((g) => (
                  <div key={g.id} className="px-3.5 py-2 flex items-center justify-between text-xs bg-card">
                    <div className="flex items-center gap-3">
                      <span className="font-bold tabular-nums">{formatDateBR(g.measured_date)}</span>
                      {g.weight_kg !== null && <span className="font-extrabold">{g.weight_kg} kg</span>}
                      {g.notes && <span className="text-muted-foreground italic">{g.notes}</span>}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: 'Excluir pesagem?',
                          description: `Remover pesagem de ${formatDateBR(g.measured_date)}?`,
                          confirmText: 'Excluir',
                          variant: 'destructive',
                        });
                        if (ok) deleteGrowthMutation.mutate(g.id);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {/* Atalhos rápidos de Antipulgas & Vermífugo (1 clique) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-muted-foreground mr-1">Preventivos rápidos do Pet:</span>
              {[
                { label: 'Antipulgas / Carrapatos (Mensal)', freq: 1 },
                { label: 'Antipulgas / Carrapatos (3 meses)', freq: 3 },
                { label: 'Vermífugo (6 meses)', freq: 6 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setEditingCkId(null);
                    setCkForm({
                      title: preset.label.replace(/\s*\([^)]+\)$/, ''),
                      frequency_months: String(preset.freq),
                      last_done_date: today,
                      doctor_or_clinic: profile.health_plan || '',
                      notes: profile.latest_weight_kg ? `Peso ref.: ${profile.latest_weight_kg} kg` : '',
                    });
                    setCkOpen(true);
                  }}
                  className="touch-compact px-2.5 py-1 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-bold text-amber-900 dark:text-amber-200 transition-colors cursor-pointer"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ==================== CHECKLIST DE CHECK-UPS PREVENTIVOS & PUERICULTURA ==================== */}
      {section !== 'vaccines' && (
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarCheck2 className="w-5 h-5 text-teal-600" />
              {isChild ? 'Agenda de Puericultura & Consultas Preventivas' : 'Check-ups Preventivos'}
            </CardTitle>
            <CardDescription>
              Acompanhe periodicidade de consultas e exames de rotina sem deixar vencer
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            {checkups.length === 0 && (
              <Button size="sm" variant="outline" onClick={() => seedCheckupsMutation.mutate()} className="gap-1.5 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" /> Popular Sugeridos
              </Button>
            )}
            <Button size="sm" onClick={() => { resetCkForm(); setCkOpen(true); }} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 text-xs font-bold">
              <Plus className="w-4 h-4" /> Novo Check-up
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {checkups.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground">
              Clique em <strong>"Popular Sugeridos"</strong> para criar automaticamente a lista de check-ups recomendados para {profile.name}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {checkups.map((c) => {
                const isOverdue = Boolean(c.next_due_date && c.next_due_date < today);
                const isSoon = Boolean(c.next_due_date && !isOverdue && c.next_due_date <= addDaysDateOnly(today, 30));
                return (
                  <div
                    key={c.id}
                    className={cn(
                      'p-3.5 rounded-xl border bg-card flex flex-col justify-between gap-2.5',
                      isOverdue && 'border-rose-500/40 bg-rose-500/[0.03]',
                      isSoon && 'border-amber-500/40 bg-amber-500/[0.03]'
                    )}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-extrabold leading-tight">{c.title}</p>
                        <Badge
                          className={cn(
                            'text-[10px] font-bold shrink-0 gap-1',
                            isOverdue
                              ? 'bg-rose-600 text-white'
                              : isSoon
                                ? 'bg-amber-500 text-amber-950'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          )}
                        >
                          {isOverdue ? <AlertTriangle className="w-3 h-3" /> : isSoon ? <Clock className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                          {isOverdue ? 'Vencido' : isSoon ? 'Em breve' : 'Em dia'}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        A cada {c.frequency_months} {c.frequency_months === 1 ? 'mês' : 'meses'}
                        {c.last_done_date ? ` • Último: ${formatDateBR(c.last_done_date)}` : ' • Ainda não registrado'}
                      </p>
                      {c.next_due_date && (
                        <p className="text-xs font-bold">
                          Próximo: <span className="tabular-nums">{formatDateBR(c.next_due_date)}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1 font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                        onClick={() => markCheckupDoneMutation.mutate(c.id)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Fiz hoje ✓
                      </Button>
                      <div className="flex items-center gap-0.5">
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEditCk(c)} title="Editar check-up">
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          onClick={async () => {
                            const ok = await confirmDialog({
                              title: 'Excluir check-up?',
                              description: `Remover "${c.title}" da rotina de ${profile.name}?`,
                              confirmText: 'Excluir',
                              variant: 'destructive',
                            });
                            if (ok) deleteCheckupMutation.mutate(c.id);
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
          )}
        </CardContent>
      </Card>
      )}

      {/* ==================== ADULTO OU PET: VACINAS ESSENCIAIS ==================== */}
      {section !== 'checkups' && (isAdult || isPet) && (
        <Card className="border-b-[3px] border-cyan-500/25">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Syringe className="w-5 h-5 text-cyan-600" />
              {isPet ? `Carteira Veterinária de Vacinas — ${profile.name}` : 'Vacinas Essenciais do Adulto (PNI / SBIm)'}
            </CardTitle>
            <CardDescription>
              {isPet
                ? 'Controle os reforços anuais do pet (Polivalente V8/V10/V4/V5, Antirrábica, Giárdia e Gripe)'
                : 'Controle enxuto dos reforços do adulto (tétano/dTpa a cada 10 anos, gripe anual, febre amarela para viagens, hepatite B)'}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(isPet
              ? PET_VACCINE_SCHEDULE.filter(
                  (v) =>
                    !profile.species ||
                    (profile.species !== 'dog' && profile.species !== 'cat') ||
                    v.species.includes(profile.species)
                )
              : ADULT_VACCINE_SCHEDULE
            ).map((v) => {
              const history = adultDoses
                .filter((d) => d.schedule_code === v.code)
                .sort((a, b) => String(b.applied_date).localeCompare(String(a.applied_date)));
              const rec = history[0];
              const needsRefill = Boolean(rec?.next_due_date && rec.next_due_date <= today);
              return (
                <div key={v.code} className={cn('p-3.5 rounded-xl border bg-card flex flex-col justify-between gap-2', rec && !needsRefill && 'bg-emerald-500/[0.03] border-emerald-500/30')}>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-extrabold">{v.name}</p>
                      <Badge className={cn('text-[10px]', rec ? (needsRefill ? 'bg-amber-500 text-amber-950' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300') : 'bg-muted text-muted-foreground')}>
                        {rec ? (needsRefill ? 'Renovar' : 'Em dia ✓') : 'Pendente'}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">{v.note}</p>
                    {rec && (
                      <p className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
                        Última: {formatDateBR(rec.applied_date)}
                        {rec.next_due_date ? ` • Próx.: ${formatDateBR(rec.next_due_date)}` : ''}
                      </p>
                    )}
                    {history.length > 1 && (
                      <p className="text-[10px] text-muted-foreground">
                        Histórico ({history.length} doses): {history.slice(0, 3).map((d) => formatDateBR(d.applied_date)).join(' • ')}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs font-bold w-fit"
                    onClick={() => {
                      setAdultVacDate(today);
                      setAdultVacLot('');
                      setAdultVacOpen(v);
                    }}
                  >
                    <Syringe className="w-3 h-3 mr-1" /> {rec ? 'Nova dose / reforço' : 'Registrar dose'}
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Modal Medição Crescimento */}
      <Dialog open={growthOpen} onOpenChange={setGrowthOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Nova Medição — {profile.name}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-1">
            <div className="space-y-1 col-span-2">
              <Label>Data *</Label>
              <Input type="date" value={growthForm.measured_date} onChange={(e) => setGrowthForm((p) => ({ ...p, measured_date: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Peso (kg)</Label>
              <Input type="number" step="0.05" value={growthForm.weight_kg} onChange={(e) => setGrowthForm((p) => ({ ...p, weight_kg: e.target.value }))} placeholder="Ex: 11.4" />
            </div>
            <div className="space-y-1">
              <Label>Altura (cm)</Label>
              <Input type="number" step="0.5" value={growthForm.height_cm} onChange={(e) => setGrowthForm((p) => ({ ...p, height_cm: e.target.value }))} placeholder="Ex: 82.0" />
            </div>
            <div className="space-y-1">
              <Label>Perím. Cefálico (cm)</Label>
              <Input type="number" step="0.1" value={growthForm.head_cm} onChange={(e) => setGrowthForm((p) => ({ ...p, head_cm: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Observação</Label>
              <Input value={growthForm.notes} onChange={(e) => setGrowthForm((p) => ({ ...p, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrowthOpen(false)}>Cancelar</Button>
            <Button onClick={() => addGrowthMutation.mutate()} disabled={addGrowthMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
              Salvar Medição
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Novo Check-up */}
      <Dialog open={ckOpen} onOpenChange={setCkOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editingCkId ? 'Editar Check-up Preventivo' : 'Novo Check-up Preventivo'}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label>Especialidade / Exame *</Label>
              <Input value={ckForm.title} onChange={(e) => setCkForm((p) => ({ ...p, title: e.target.value }))} placeholder="Ex: Dentista, Oftalmologista, Check-up Sangue..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>A cada quantos meses?</Label>
                <Input type="number" min="1" value={ckForm.frequency_months} onChange={(e) => setCkForm((p) => ({ ...p, frequency_months: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Última vez que fez</Label>
                <Input type="date" value={ckForm.last_done_date} onChange={(e) => setCkForm((p) => ({ ...p, last_done_date: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Médico / Clínica</Label>
              <Input value={ckForm.doctor_or_clinic} onChange={(e) => setCkForm((p) => ({ ...p, doctor_or_clinic: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCkOpen(false)}>Cancelar</Button>
            <Button onClick={() => saveCheckupMutation.mutate()} disabled={!ckForm.title.trim() || saveCheckupMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
              {editingCkId ? 'Salvar Alterações' : 'Salvar Check-up'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Vacina Adulto */}
      <Dialog open={Boolean(adultVacOpen)} onOpenChange={(o) => !o && setAdultVacOpen(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Registrar {adultVacOpen?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label>Data da Aplicação *</Label>
              <Input type="date" value={adultVacDate} onChange={(e) => setAdultVacDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Lote (opcional)</Label>
              <Input value={adultVacLot} onChange={(e) => setAdultVacLot(e.target.value)} placeholder="Ex: 24A91" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdultVacOpen(null)}>Cancelar</Button>
            <Button onClick={() => saveAdultVacMutation.mutate()} disabled={saveAdultVacMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
