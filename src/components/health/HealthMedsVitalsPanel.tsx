import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Pill,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Activity,
  Scale,
  Package,
  Pencil,
  ShoppingCart,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '@/lib/api';
import { formatDateBR, formatDateTimeBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import type { HealthProfile, HealthMedication, HealthVital } from '@/lib/health-standards';
import { useConfirm } from '@/components/ConfirmDialog';
import { HealthFeverTracker } from '@/components/health/HealthFeverTracker';

function classifyBP(sys: number | null, dia: number | null) {
  if (!sys || !dia) return null;
  if (sys >= 140 || dia >= 90) return { label: 'Elevada', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
  if (sys >= 130 || dia >= 85) return { label: 'Limítrofe', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' };
  return { label: 'Normal', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
}

export function HealthMedsVitalsPanel({ profile }: { profile: HealthProfile }) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const isChild = profile.profile_type === 'child';
  const isAdult = profile.profile_type === 'adult';
  const isPet = profile.profile_type === 'pet';

  // Modal Medicação
  const [medOpen, setMedOpen] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medForm, setMedForm] = useState({
    med_mode: (isChild ? 'pediatric_guide' : 'continuous') as HealthMedication['med_mode'],
    name: '',
    dose_instruction: '',
    frequency_label: '',
    indication: '',
    prescribed_by: profile.pediatrician_name || '',
    weight_ref_kg: profile.latest_weight_kg ? String(profile.latest_weight_kg) : '',
    total_doses: '',
    stock_units: '',
    daily_units: '1',
    start_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  // Modal Sinais Vitais (Adulto)
  const [vitalOpen, setVitalOpen] = useState(false);
  const [vitalForm, setVitalForm] = useState({
    measured_at: new Date().toISOString().slice(0, 16),
    systolic: '',
    diastolic: '',
    heart_rate: '',
    glucose_mgdl: '',
    weight_kg: '',
    pain_or_symptom: '',
    notes: '',
  });

  const { data: medsData } = useQuery({
    queryKey: ['health-medications', profile.id],
    queryFn: () => api.get<{ medications: HealthMedication[] }>(`/api/health/medications?profile_id=${profile.id}`),
  });

  const { data: vitalsData } = useQuery({
    queryKey: ['health-vitals', profile.id],
    queryFn: () => api.get<{ vitals: HealthVital[] }>(`/api/health/vitals?profile_id=${profile.id}`),
    enabled: isAdult,
  });

  const meds = medsData?.medications || [];
  const pediatricGuides = meds.filter((m) => m.med_mode === 'pediatric_guide');
  const continuousMeds = meds.filter((m) => m.med_mode === 'continuous');
  const courses = meds.filter((m) => m.med_mode === 'course');
  const vitals = vitalsData?.vitals || [];

  const bpChartData = [...vitals]
    .filter((v) => v.systolic && v.diastolic)
    .reverse()
    .slice(-14)
    .map((v) => ({
      data: formatDateBR(v.measured_at.slice(0, 10)).slice(0, 5),
      sistolica: v.systolic,
      diastolica: v.diastolic,
    }));

  const saveMedMutation = useMutation({
    mutationFn: () =>
      editingMedId
        ? api.put(`/api/health/medications/${editingMedId}`, medForm)
        : api.post('/api/health/medications', { ...medForm, profile_id: profile.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-medications', profile.id] });
      toast.success(editingMedId ? 'Medicação atualizada!' : 'Medicação registrada!');
      setMedOpen(false);
      setEditingMedId(null);
      setMedForm((p) => ({
        ...p,
        name: '',
        dose_instruction: '',
        frequency_label: '',
        indication: '',
        total_doses: '',
        stock_units: '',
        notes: '',
      }));
    },
    onError: (err: any) => toast.error(err.message),
  });

  const toShoppingMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/health/medications/${id}/to-shopping`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      toast.success('Enviado para a Lista de Compras (Farmácia)!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const patchMedMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) =>
      api.patch(`/api/health/medications/${id}`, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-medications', profile.id] }),
  });

  const deleteMedMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/medications/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-medications', profile.id] }),
  });

  const addVitalMutation = useMutation({
    mutationFn: () => api.post('/api/health/vitals', { ...vitalForm, profile_id: profile.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-vitals', profile.id] });
      toast.success('Sinal vital registrado!');
      setVitalOpen(false);
      setVitalForm((p) => ({ ...p, systolic: '', diastolic: '', heart_rate: '', glucose_mgdl: '', pain_or_symptom: '', notes: '' }));
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteVitalMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/vitals/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-vitals', profile.id] }),
  });

  const openAddMed = (mode: HealthMedication['med_mode']) => {
    setEditingMedId(null);
    setMedForm({
      med_mode: mode,
      name: '',
      dose_instruction: '',
      frequency_label: mode === 'pediatric_guide' ? '6/6h se febre > 37,8°C' : mode === 'continuous' ? '1x ao dia' : '8/8h por 7 dias',
      indication: '',
      prescribed_by: profile.pediatrician_name || '',
      weight_ref_kg: profile.latest_weight_kg ? String(profile.latest_weight_kg) : '',
      total_doses: mode === 'course' ? '21' : '',
      stock_units: mode === 'continuous' ? '30' : '',
      daily_units: '1',
      start_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setMedOpen(true);
  };

  const openEditMed = (m: HealthMedication) => {
    setEditingMedId(m.id);
    setMedForm({
      med_mode: m.med_mode,
      name: m.name,
      dose_instruction: m.dose_instruction,
      frequency_label: m.frequency_label || '',
      indication: m.indication || '',
      prescribed_by: m.prescribed_by || '',
      weight_ref_kg: m.weight_ref_kg !== null ? String(m.weight_ref_kg) : '',
      total_doses: m.total_doses !== null ? String(m.total_doses) : '',
      stock_units: m.stock_units !== null ? String(m.stock_units) : '',
      daily_units: m.daily_units !== null ? String(m.daily_units) : '1',
      start_date: m.start_date || new Date().toISOString().slice(0, 10),
      notes: m.notes || '',
    });
    setMedOpen(true);
  };

  const confirmDeleteMed = async (m: HealthMedication) => {
    const ok = await confirmDialog({
      title: 'Remover medicação?',
      description: `Deseja remover "${m.name}" do prontuário de ${profile.name}?`,
      confirmText: 'Remover',
      variant: 'destructive',
    });
    if (ok) deleteMedMutation.mutate(m.id);
  };

  return (
    <div className="space-y-6">
      {/* ==================== CRIANÇA: TABELA DE DOSES PRESCRITAS PELO PEDIATRA ==================== */}
      {isChild && (
        <Card className="border-b-[3px] border-cyan-500/30">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Pill className="w-5 h-5 text-cyan-600" />
                Tabela de Medicações &amp; Doses Prescritas ({profile.name})
              </CardTitle>
              <CardDescription>
                Doses orientadas pelo pediatra para consulta rápida
                {profile.latest_weight_kg ? (
                  <> • Peso atual registrado: <strong className="text-foreground">{profile.latest_weight_kg} kg</strong></>
                ) : (
                  <> • Registre o peso em <em>Crescimento</em> para receber alerta de revisão de dose</>
                )}
              </CardDescription>
            </div>
            <Button size="sm" onClick={() => openAddMed('pediatric_guide')} className="bg-cyan-600 hover:bg-cyan-700 text-white gap-1.5 font-bold">
              <Plus className="w-4 h-4" /> Adicionar à Tabela
            </Button>
          </CardHeader>
          <CardContent>
            {pediatricGuides.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground">
                Cadastre aqui as medicações de uso habitual orientadas pelo pediatra (ex.: Dipirona gotas, Paracetamol, Ibuprofeno, Antialérgico, Soro nasal) com a dose exata prescrita.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="py-2.5 px-3">Medicamento</th>
                      <th className="py-2.5 px-3">Dose Prescrita</th>
                      <th className="py-2.5 px-3">Intervalo / Quando usar</th>
                      <th className="py-2.5 px-3">Peso Ref.</th>
                      <th className="py-2.5 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-card">
                    {pediatricGuides.map((m) => {
                      const weightDrifted =
                        Boolean(profile.latest_weight_kg && m.weight_ref_kg) &&
                        Math.abs((profile.latest_weight_kg! - m.weight_ref_kg!) / m.weight_ref_kg!) >= 0.15;
                      return (
                        <tr key={m.id} className={cn(weightDrifted && 'bg-amber-500/[0.06]')}>
                          <td className="py-2.5 px-3">
                            <p className="font-extrabold text-foreground">{m.name}</p>
                            {m.indication && <p className="text-[10.5px] text-muted-foreground">{m.indication}</p>}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-black text-teal-800 dark:text-teal-300 text-sm">{m.dose_instruction}</span>
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground">{m.frequency_label || '—'}</td>
                          <td className="py-2.5 px-3">
                            {m.weight_ref_kg ? (
                              <div className="space-y-0.5">
                                <span className="tabular-nums font-semibold">{m.weight_ref_kg} kg</span>
                                {weightDrifted && (
                                  <Badge className="block w-fit bg-amber-500/20 text-amber-900 dark:text-amber-300 border-amber-500/40 text-[9.5px] gap-1">
                                    <AlertTriangle className="w-2.5 h-2.5 inline mr-0.5" /> Revisar c/ pediatra
                                  </Badge>
                                )}
                              </div>
                            ) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEditMed(m)} title="Editar dose">
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => confirmDeleteMed(m)}>
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ==================== USO CONTÍNUO / SUPLEMENTOS (ADULTO & CRIANÇA) ==================== */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="w-5 h-5 text-indigo-600" />
              Medicações de Uso Contínuo &amp; Suplementos
            </CardTitle>
            <CardDescription>
              Controle de dose diária e quantos dias restam na caixa para nunca ficar sem
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={() => openAddMed('continuous')} className="gap-1.5 font-bold">
            <Plus className="w-4 h-4" /> Novo Uso Contínuo
          </Button>
        </CardHeader>
        <CardContent>
          {continuousMeds.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              Nenhuma medicação contínua ou vitamina cadastrada para {profile.name}.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {continuousMeds.map((m) => {
                const daysLeft =
                  m.stock_units !== null && m.daily_units && m.daily_units > 0
                    ? Math.floor(m.stock_units / m.daily_units)
                    : null;
                const lowBox = daysLeft !== null && daysLeft <= 7;
                return (
                  <div key={m.id} className={cn('p-3.5 rounded-xl border bg-card space-y-2', lowBox && 'border-amber-500/50 bg-amber-500/[0.04]')}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold">{m.name}</p>
                        <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          {m.dose_instruction}{m.frequency_label ? ` • ${m.frequency_label}` : ''}
                        </p>
                        {m.indication && <p className="text-[11px] text-muted-foreground">{m.indication}</p>}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-teal-600"
                          title="Enviar para Lista de Compras (Farmácia)"
                          onClick={() => toShoppingMutation.mutate(m.id)}
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Editar medicação"
                          onClick={() => openEditMed(m)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => confirmDeleteMed(m)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                    {m.stock_units !== null && (
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t text-xs">
                        <span className={cn('font-bold', lowBox ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>
                          Caixa: {m.stock_units} un {daysLeft !== null ? `(~${daysLeft} dias)` : ''}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {lowBox && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] px-2 border-amber-500/50 text-amber-800 dark:text-amber-300 gap-1 font-bold"
                              onClick={() => toShoppingMutation.mutate(m.id)}
                            >
                              <ShoppingCart className="w-3 h-3" /> Repor
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] px-2"
                            onClick={() =>
                              patchMedMutation.mutate({
                                id: m.id,
                                payload: { stock_units: Math.max(0, m.stock_units! - Math.ceil(m.daily_units || 1)) },
                              })
                            }
                          >
                            -1 dia
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] px-2"
                            onClick={() => patchMedMutation.mutate({ id: m.id, payload: { stock_units: m.stock_units! + 30 } })}
                          >
                            +30 un
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ==================== TRATAMENTOS ATIVOS COM CHECKLIST (EX: ANTIBIÓTICO) ==================== */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Tratamentos Temporários (Checklist de Doses)
            </CardTitle>
            <CardDescription>
              Ex.: Antibiótico 7 ou 10 dias — acompanhe quantas doses já foram tomadas sem perder a conta
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={() => openAddMed('course')} className="gap-1.5 font-bold">
            <Plus className="w-4 h-4" /> Novo Tratamento
          </Button>
        </CardHeader>
        <CardContent>
          {courses.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              Nenhum tratamento temporário em andamento.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {courses.map((c) => {
                const total = c.total_doses || 1;
                const pct = Math.min(100, Math.round((c.taken_doses / total) * 100));
                const done = c.taken_doses >= total;
                return (
                  <div key={c.id} className={cn('p-4 rounded-xl border bg-card space-y-2.5', done && 'bg-emerald-500/[0.04] border-emerald-500/35')}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold">{c.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.dose_instruction}{c.frequency_label ? ` • ${c.frequency_label}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEditMed(c)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => confirmDeleteMed(c)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                    <Progress value={pct} className="h-2" />
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold tabular-nums">
                        {done ? '✅ Tratamento concluído!' : `Dose ${c.taken_doses} de ${total} (${pct}%)`}
                      </span>
                      {!done && (
                        <Button
                          size="sm"
                          onClick={() => patchMedMutation.mutate({ id: c.id, payload: { taken_doses: c.taken_doses + 1 } })}
                          className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                        >
                          +1 Dose Tomada
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ==================== DIÁRIO DE FEBRE & REMÉDIOS CONTEXTUALIZADO (CRIANÇA & ADULTO) ==================== */}
      {!isPet && <HealthFeverTracker profile={profile} prescribedGuides={pediatricGuides} />}

      {/* ==================== ADULTO: MONITOR DE SINAIS VITAIS (PRESSÃO, GLICEMIA, ENXAQUECA) ==================== */}
      {isAdult && (
        <Card className="border-b-[3px] border-rose-500/25">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="w-5 h-5 text-rose-600" />
                Monitor de Sinais Vitais &amp; Sintomas
              </CardTitle>
              <CardDescription>
                Pressão arterial, frequência cardíaca, glicemia, peso e episódios de enxaqueca/dor
              </CardDescription>
            </div>
            <Button size="sm" onClick={() => setVitalOpen(true)} className="bg-rose-600 hover:bg-rose-700 text-white gap-1.5 font-bold">
              <Plus className="w-4 h-4" /> Registrar Medição
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {bpChartData.length >= 2 && (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={bpChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="data" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="sistolica" name="Sistólica (mmHg)" stroke="#e11d48" strokeWidth={2.5} dot={{ r: 3.5 }} />
                    <Line type="monotone" dataKey="diastolica" name="Diastólica (mmHg)" stroke="#0284c7" strokeWidth={2.5} dot={{ r: 3.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {vitals.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">
                Nenhuma medição registrada ainda para {profile.name}.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-xl border overflow-hidden">
                {vitals.slice(0, 15).map((v) => {
                  const bp = classifyBP(v.systolic, v.diastolic);
                  return (
                    <div key={v.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-card">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-bold tabular-nums">{formatDateTimeBR(v.measured_at)}</span>
                        {v.systolic && v.diastolic && (
                          <span className="font-extrabold tabular-nums">
                            ❤️ {v.systolic}/{v.diastolic} mmHg
                          </span>
                        )}
                        {bp && <Badge className={cn('text-[10px]', bp.cls)}>{bp.label}</Badge>}
                        {v.heart_rate && <span className="text-muted-foreground">{v.heart_rate} bpm</span>}
                        {v.glucose_mgdl && <span className="font-semibold">🩸 {v.glucose_mgdl} mg/dL</span>}
                        {v.weight_kg && (
                          <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                            <Scale className="w-3 h-3" /> {v.weight_kg} kg
                          </span>
                        )}
                        {v.pain_or_symptom && <Badge variant="outline" className="text-[10px]">{v.pain_or_symptom}</Badge>}
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive shrink-0"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: 'Excluir sinal vital?',
                            description: 'Esta aferição será removida do histórico.',
                            confirmText: 'Excluir',
                            variant: 'destructive',
                          });
                          if (ok) deleteVitalMutation.mutate(v.id);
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
      )}

      {/* Modal Medicação */}
      <Dialog open={medOpen} onOpenChange={setMedOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {medForm.med_mode === 'pediatric_guide'
                ? 'Adicionar à Tabela de Doses'
                : medForm.med_mode === 'continuous'
                  ? 'Medicação de Uso Contínuo'
                  : 'Novo Tratamento Temporário'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label>Medicamento *</Label>
              <Input
                value={medForm.name}
                onChange={(e) => setMedForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ex: Dipirona 500mg/mL, Puran T4, Amoxicilina..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Dose Prescrita *</Label>
                <Input
                  value={medForm.dose_instruction}
                  onChange={(e) => setMedForm((p) => ({ ...p, dose_instruction: e.target.value }))}
                  placeholder="Ex: 12 gotas / 5 mL / 1 comp."
                />
              </div>
              <div className="space-y-1">
                <Label>Frequência / Intervalo</Label>
                <Input
                  value={medForm.frequency_label}
                  onChange={(e) => setMedForm((p) => ({ ...p, frequency_label: e.target.value }))}
                  placeholder="Ex: 6/6h, 1x ao dia"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Indicação</Label>
                <Input value={medForm.indication} onChange={(e) => setMedForm((p) => ({ ...p, indication: e.target.value }))} placeholder="Ex: Febre, Alergia, Otite" />
              </div>
              <div className="space-y-1">
                <Label>Prescrito por</Label>
                <Input value={medForm.prescribed_by} onChange={(e) => setMedForm((p) => ({ ...p, prescribed_by: e.target.value }))} />
              </div>
            </div>

            {medForm.med_mode === 'pediatric_guide' && (
              <div className="space-y-1">
                <Label>Peso de referência na prescrição (kg)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={medForm.weight_ref_kg}
                  onChange={(e) => setMedForm((p) => ({ ...p, weight_ref_kg: e.target.value }))}
                  placeholder="Ex: 12.5"
                />
              </div>
            )}

            {medForm.med_mode === 'continuous' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Unidades na caixa</Label>
                  <Input type="number" value={medForm.stock_units} onChange={(e) => setMedForm((p) => ({ ...p, stock_units: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label>Unidades por dia</Label>
                  <Input type="number" step="0.5" value={medForm.daily_units} onChange={(e) => setMedForm((p) => ({ ...p, daily_units: e.target.value }))} />
                </div>
              </div>
            )}

            {medForm.med_mode === 'course' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Total de doses do tratamento</Label>
                  <Input type="number" value={medForm.total_doses} onChange={(e) => setMedForm((p) => ({ ...p, total_doses: e.target.value }))} placeholder="Ex: 21 (7d x 3)" />
                </div>
                <div className="space-y-1">
                  <Label>Início</Label>
                  <Input type="date" value={medForm.start_date} onChange={(e) => setMedForm((p) => ({ ...p, start_date: e.target.value }))} />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMedOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => saveMedMutation.mutate()}
              disabled={!medForm.name.trim() || !medForm.dose_instruction.trim() || saveMedMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              {editingMedId ? 'Salvar Alterações' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Sinal Vital */}
      <Dialog open={vitalOpen} onOpenChange={setVitalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Sinal Vital — {profile.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label>Data e Hora</Label>
              <Input type="datetime-local" value={vitalForm.measured_at} onChange={(e) => setVitalForm((p) => ({ ...p, measured_at: e.target.value }))} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Sistólica</Label>
                <Input type="number" value={vitalForm.systolic} onChange={(e) => setVitalForm((p) => ({ ...p, systolic: e.target.value }))} placeholder="120" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Diastólica</Label>
                <Input type="number" value={vitalForm.diastolic} onChange={(e) => setVitalForm((p) => ({ ...p, diastolic: e.target.value }))} placeholder="80" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">FC (bpm)</Label>
                <Input type="number" value={vitalForm.heart_rate} onChange={(e) => setVitalForm((p) => ({ ...p, heart_rate: e.target.value }))} placeholder="72" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Glicemia (mg/dL)</Label>
                <Input type="number" value={vitalForm.glucose_mgdl} onChange={(e) => setVitalForm((p) => ({ ...p, glucose_mgdl: e.target.value }))} placeholder="Ex: 92" />
              </div>
              <div className="space-y-1">
                <Label>Peso (kg)</Label>
                <Input type="number" step="0.1" value={vitalForm.weight_kg} onChange={(e) => setVitalForm((p) => ({ ...p, weight_kg: e.target.value }))} placeholder="Ex: 74.5" />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Sintoma / Dor / Enxaqueca (opcional)</Label>
              <Input value={vitalForm.pain_or_symptom} onChange={(e) => setVitalForm((p) => ({ ...p, pain_or_symptom: e.target.value }))} placeholder="Ex: Enxaqueca leve, tontura..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVitalOpen(false)}>Cancelar</Button>
            <Button onClick={() => addVitalMutation.mutate()} disabled={addVitalMutation.isPending} className="bg-rose-600 hover:bg-rose-700 text-white font-bold">
              Salvar Medição
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
