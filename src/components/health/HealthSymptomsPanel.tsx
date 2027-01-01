import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Thermometer,
  Activity,
  Droplets,
  HeartPulse,
  Wind,
  AlertCircle,
  Pill,
  Plus,
  Trash2,
  Copy,
  Clock,
  ArrowLeft,
  Zap,
  Stethoscope,
  ClipboardList,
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
import { useConfirm } from '@/components/ConfirmDialog';
import type { HealthProfile, HealthMedication, HealthVital } from '@/lib/health-standards';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

type SymptomCategory =
  | 'temperature'
  | 'ssvv'
  | 'glucose'
  | 'pain'
  | 'gi'
  | 'respiratory'
  | 'skin'
  | 'other';

interface FeverLog {
  id: string;
  patient_name: string;
  measured_at: string;
  temperature: number | null;
  medication_name: string | null;
  medication_dose: string | null;
  interval_hours: number | null;
  next_dose_at: string | null;
  symptoms: string | null;
  notes: string | null;
}

const SYMPTOM_CATEGORIES: Array<{
  id: SymptomCategory;
  label: string;
  shortDesc: string;
  emoji: string;
  color: string;
  pillCls: string;
}> = [
  {
    id: 'temperature',
    label: 'Temperatura / Febre',
    shortDesc: 'Termometria e antitérmico',
    emoji: '🌡️',
    color: 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200 hover:bg-rose-500/18',
    pillCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  {
    id: 'ssvv',
    label: 'SSVV (PA / FC / SatO₂)',
    shortDesc: 'Pressão, pulso e oxigenação',
    emoji: '💓',
    color: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-500/18',
    pillCls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  {
    id: 'glucose',
    label: 'Glicemia',
    shortDesc: 'Jejum, pós-refeição, mg/dL',
    emoji: '🩸',
    color: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-500/18',
    pillCls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  },
  {
    id: 'pain',
    label: 'Dor',
    shortDesc: 'Local, escala 1–10 e tipo',
    emoji: '😣',
    color: 'border-orange-500/40 bg-orange-500/10 text-orange-800 dark:text-orange-200 hover:bg-orange-500/18',
    pillCls: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30',
  },
  {
    id: 'gi',
    label: 'Náusea / Vômito / Diarreia',
    shortDesc: 'Episódios e hidratação',
    emoji: '🤢',
    color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/18',
    pillCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  {
    id: 'respiratory',
    label: 'Respiratório / Tosse',
    shortDesc: 'Tosse, coriza, chiado, SatO₂',
    emoji: '🫁',
    color: 'border-sky-500/40 bg-sky-500/10 text-sky-800 dark:text-sky-200 hover:bg-sky-500/18',
    pillCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  {
    id: 'skin',
    label: 'Pele / Alergia',
    shortDesc: 'Manchas, placas, coceira',
    emoji: '🔴',
    color: 'border-pink-500/40 bg-pink-500/10 text-pink-800 dark:text-pink-200 hover:bg-pink-500/18',
    pillCls: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30',
  },
  {
    id: 'other',
    label: 'Outro Sintoma',
    shortDesc: 'Mal-estar, tontura, sono...',
    emoji: '📝',
    color: 'border-slate-400/50 bg-slate-500/10 text-slate-800 dark:text-slate-200 hover:bg-slate-500/18',
    pillCls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  },
];

const QUICK_MEDS = ['Dipirona', 'Paracetamol', 'Ibuprofeno', 'Ondansetrona', 'Antialérgico'];
const QUICK_INTERVALS = [4, 6, 8, 12];
const PAIN_LOCATIONS = ['Cabeça / Enxaqueca', 'Garganta', 'Ouvido', 'Abdômen / Barriga', 'Peito', 'Lombar / Costas', 'Corpo todo'];
const PET_PAIN_LOCATIONS = ['Pata / Articulação', 'Ouvido / Otite', 'Pele / Coceira', 'Abdômen / Barriga', 'Boca / Dentes', 'Coluna / Costas', 'Geral / Apatia'];

function getLocalDateTimeValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${mi}`;
}

function detectIntervalHours(freqLabel?: string | null): string {
  if (!freqLabel) return '6';
  const m = freqLabel.match(/(\d+)\s*[/h]/i);
  if (m && ['4', '6', '8', '12', '24'].includes(m[1])) return m[1];
  return '6';
}

function classifyTemp(temp: number | null, isPet = false) {
  if (temp === null) return null;
  if (isPet) {
    // Temperatura retal normal em cães e gatos: 37.8°C a 39.2°C
    if (temp >= 39.5) return { label: 'Febre (Vet)', cls: 'bg-rose-600 text-white' };
    if (temp < 37.5) return { label: 'Hipotermia', cls: 'bg-sky-600 text-white' };
    return { label: 'Normal (Pet)', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
  }
  if (temp >= 37.8) return { label: 'Febre', cls: 'bg-rose-600 text-white' };
  if (temp >= 37.3) return { label: 'Febrícula', cls: 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40' };
  return { label: 'Normal', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
}

function classifyBP(sys: number | null, dia: number | null) {
  if (!sys || !dia) return null;
  if (sys >= 140 || dia >= 90) return { label: 'PA Elevada', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
  if (sys >= 130 || dia >= 85) return { label: 'Limítrofe', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' };
  return { label: 'PA Normal', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
}

function classifyGlucose(val: number | null) {
  if (!val) return null;
  if (val < 70) return { label: 'Hipoglicemia', cls: 'bg-rose-600 text-white' };
  if (val >= 140) return { label: 'Elevada', cls: 'bg-amber-500/20 text-amber-800 dark:text-amber-300' };
  return { label: 'Normal', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
}

export function HealthSymptomsPanel({
  profile,
  prescribedGuides = [],
}: {
  profile: HealthProfile;
  prescribedGuides?: HealthMedication[];
}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const isPet = profile.profile_type === 'pet';

  const [viewLayout, setViewLayout] = useState<'chart' | 'chronological'>('chart');
  const [catFilter, setCatFilter] = useState<'all' | SymptomCategory>('all');

  // Wizard Modal em 2 passos
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedCat, setSelectedCat] = useState<SymptomCategory>('temperature');
  const [measuredAt, setMeasuredAt] = useState(getLocalDateTimeValue());

  // Campos dinâmicos do Passo 2
  const [tempForm, setTempForm] = useState({
    temperature: '',
    chills: false,
    prostration: false,
    medication_name: '',
    medication_dose: '',
    interval_hours: '6',
  });
  const [ssvvForm, setSsvvForm] = useState({ systolic: '', diastolic: '', heart_rate: '', spo2: '', resp_rate: '' });
  const [glucoseForm, setGlucoseForm] = useState({ glucose_mgdl: '', context: 'Jejum' });
  const [painForm, setPainForm] = useState({ location: 'Cabeça / Enxaqueca', intensity: '5', character: 'Contínua', medication_name: '', medication_dose: '' });
  const [giForm, setGiForm] = useState({ subtype: 'Náusea', episodes: '1', hydration: 'Boa aceitação' });
  const [respForm, setRespForm] = useState({ subtype: 'Tosse seca', spo2: '', dyspnea: false });
  const [skinForm, setSkinForm] = useState({ subtype: 'Manchas vermelhas', body_area: '' });
  const [otherForm, setOtherForm] = useState({ description: '', intensity: 'Moderada' });
  const [notes, setNotes] = useState('');

  const { data: feverData } = useQuery({
    queryKey: ['fever-logs'],
    queryFn: () => api.get<{ logs: FeverLog[] }>('/api/fever-logs'),
    refetchInterval: 60_000,
  });

  const { data: vitalsData } = useQuery({
    queryKey: ['health-vitals', profile.id],
    queryFn: () => api.get<{ vitals: HealthVital[] }>(`/api/health/vitals?profile_id=${profile.id}`),
  });

  const profileFeverLogs = useMemo(() => {
    const target = profile.name.trim().toLowerCase();
    return (feverData?.logs || []).filter((l) => l.patient_name.trim().toLowerCase() === target);
  }, [feverData, profile.name]);

  const vitals = vitalsData?.vitals || [];

  // Separa registros de SSVV/Glicemia vs Queixas Clínicas (Dor, GI, Respiratório, Pele, Outro)
  const { ssvvEntries, complaintEntries } = useMemo(() => {
    const ssvv: HealthVital[] = [];
    const complaints: HealthVital[] = [];
    for (const v of vitals) {
      const cat = v.symptom_category as SymptomCategory | undefined;
      if (
        cat === 'ssvv' ||
        cat === 'glucose' ||
        (!cat && (v.systolic || v.diastolic || v.heart_rate || v.glucose_mgdl || v.spo2))
      ) {
        ssvv.push(v);
      } else {
        complaints.push(v);
      }
    }
    return { ssvvEntries: ssvv, complaintEntries: complaints };
  }, [vitals]);

  const bpChartData = useMemo(
    () =>
      [...vitals]
        .filter((v) => v.systolic && v.diastolic)
        .reverse()
        .slice(-14)
        .map((v) => ({
          data: formatDateBR(String(v.measured_at).slice(0, 10)).slice(0, 5),
          sistolica: v.systolic,
          diastolica: v.diastolic,
        })),
    [vitals]
  );

  const glucoseChartData = useMemo(
    () =>
      [...vitals]
        .filter((v) => v.glucose_mgdl)
        .reverse()
        .slice(-14)
        .map((v) => ({
          data: formatDateBR(String(v.measured_at).slice(0, 10)).slice(0, 5),
          glicemia: v.glucose_mgdl,
        })),
    [vitals]
  );

  const latestTemp = profileFeverLogs.find((l) => l.temperature !== null) || null;
  const activeNextDose = profileFeverLogs.find(
    (l) => l.next_dose_at && new Date(l.next_dose_at.replace(' ', 'T')) > new Date()
  );
  const latestBP = ssvvEntries.find((v) => v.systolic && v.diastolic) || null;
  const latestGlucose = ssvvEntries.find((v) => v.glucose_mgdl) || null;

  const recent48hCount = useMemo(() => {
    const cutoff = Date.now() - 48 * 3600 * 1000;
    const fCount = profileFeverLogs.filter((l) => new Date(l.measured_at.replace(' ', 'T')).getTime() >= cutoff).length;
    const vCount = vitals.filter((v) => new Date(v.measured_at.replace(' ', 'T')).getTime() >= cutoff).length;
    return fCount + vCount;
  }, [profileFeverLogs, vitals]);

  const resetWizard = (initialCat?: SymptomCategory) => {
    setMeasuredAt(getLocalDateTimeValue());
    setTempForm({ temperature: '', chills: false, prostration: false, medication_name: '', medication_dose: '', interval_hours: '6' });
    setSsvvForm({ systolic: '', diastolic: '', heart_rate: '', spo2: '', resp_rate: '' });
    setGlucoseForm({ glucose_mgdl: '', context: 'Jejum' });
    setPainForm({ location: 'Cabeça / Enxaqueca', intensity: '5', character: 'Contínua', medication_name: '', medication_dose: '' });
    setGiForm({ subtype: 'Náusea', episodes: '1', hydration: 'Boa aceitação' });
    setRespForm({ subtype: 'Tosse seca', spo2: '', dyspnea: false });
    setSkinForm({ subtype: 'Manchas vermelhas', body_area: '' });
    setOtherForm({ description: '', intensity: 'Moderada' });
    setNotes('');
    if (initialCat) {
      setSelectedCat(initialCat);
      setStep(2);
    } else {
      setStep(1);
    }
    setModalOpen(true);
  };

  const saveFeverMutation = useMutation({
    mutationFn: (payload: any) => api.post('/api/fever-logs', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fever-logs'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success('Temperatura / medicação registrada no prontuário!');
      setModalOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const saveVitalMutation = useMutation({
    mutationFn: (payload: any) => api.post('/api/health/vitals', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-vitals', profile.id] });
      toast.success('Registro salvo no prontuário!');
      setModalOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteFeverMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/fever-logs/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fever-logs'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success('Registro removido.');
    },
  });

  const deleteVitalMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/vitals/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-vitals', profile.id] });
      toast.success('Registro removido.');
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCat === 'temperature') {
      const symParts = [
        tempForm.chills ? 'Calafrios' : '',
        tempForm.prostration ? 'Prostração' : '',
      ].filter(Boolean);
      saveFeverMutation.mutate({
        patient_name: profile.name,
        measured_at: measuredAt,
        temperature: tempForm.temperature || null,
        medication_name: tempForm.medication_name || null,
        medication_dose: tempForm.medication_dose || null,
        interval_hours: tempForm.medication_name ? Number(tempForm.interval_hours) : null,
        symptoms: symParts.join(', ') || null,
        notes: notes || null,
      });
      return;
    }

    if (selectedCat === 'ssvv') {
      saveVitalMutation.mutate({
        profile_id: profile.id,
        symptom_category: 'ssvv',
        measured_at: measuredAt,
        systolic: ssvvForm.systolic || null,
        diastolic: ssvvForm.diastolic || null,
        heart_rate: ssvvForm.heart_rate || null,
        spo2: ssvvForm.spo2 || null,
        clinical_details: ssvvForm.resp_rate ? { resp_rate: Number(ssvvForm.resp_rate) } : null,
        notes: notes || null,
      });
      return;
    }

    if (selectedCat === 'glucose') {
      saveVitalMutation.mutate({
        profile_id: profile.id,
        symptom_category: 'glucose',
        measured_at: measuredAt,
        glucose_mgdl: glucoseForm.glucose_mgdl || null,
        pain_or_symptom: `Glicemia (${glucoseForm.context})`,
        clinical_details: { context: glucoseForm.context },
        notes: notes || null,
      });
      return;
    }

    if (selectedCat === 'pain') {
      const medSuffix = painForm.medication_name
        ? ` • 💊 ${painForm.medication_name}${painForm.medication_dose ? ` (${painForm.medication_dose})` : ''}`
        : '';
      saveVitalMutation.mutate({
        profile_id: profile.id,
        symptom_category: 'pain',
        measured_at: measuredAt,
        pain_or_symptom: `Dor: ${painForm.location} (EVA ${painForm.intensity}/10)${medSuffix}`,
        clinical_details: painForm,
        notes: notes || null,
      });
      return;
    }

    if (selectedCat === 'gi') {
      saveVitalMutation.mutate({
        profile_id: profile.id,
        symptom_category: 'gi',
        measured_at: measuredAt,
        pain_or_symptom: `${giForm.subtype} (${giForm.episodes}x) • ${giForm.hydration}`,
        clinical_details: giForm,
        notes: notes || null,
      });
      return;
    }

    if (selectedCat === 'respiratory') {
      saveVitalMutation.mutate({
        profile_id: profile.id,
        symptom_category: 'respiratory',
        measured_at: measuredAt,
        spo2: respForm.spo2 || null,
        pain_or_symptom: `${respForm.subtype}${respForm.dyspnea ? ' + Cansaço/Chiado' : ''}`,
        clinical_details: respForm,
        notes: notes || null,
      });
      return;
    }

    if (selectedCat === 'skin') {
      saveVitalMutation.mutate({
        profile_id: profile.id,
        symptom_category: 'skin',
        measured_at: measuredAt,
        pain_or_symptom: `${skinForm.subtype}${skinForm.body_area ? ` (${skinForm.body_area})` : ''}`,
        clinical_details: skinForm,
        notes: notes || null,
      });
      return;
    }

    saveVitalMutation.mutate({
      profile_id: profile.id,
      symptom_category: 'other',
      measured_at: measuredAt,
      pain_or_symptom: `${otherForm.description || 'Sintoma geral'} (${otherForm.intensity})`,
      clinical_details: otherForm,
      notes: notes || null,
    });
  };

  const copyDoctorSummary = () => {
    const lines = [`🩺 *Resumo Clínico — ${profile.name}*`];
    if (profileFeverLogs.length > 0) {
      lines.push('\n*Termometria & Antitérmicos:*');
      for (const l of profileFeverLogs.slice(0, 6)) {
        lines.push(
          `• ${formatDateTimeBR(l.measured_at)}: ${l.temperature !== null ? `${l.temperature.toFixed(1)}°C` : '—'}${l.medication_name ? ` | ${l.medication_name} ${l.medication_dose || ''}` : ''}`
        );
      }
    }
    if (vitals.length > 0) {
      lines.push('\n*SSVV & Queixas:*');
      for (const v of vitals.slice(0, 8)) {
        const parts = [
          v.systolic && v.diastolic ? `PA ${v.systolic}x${v.diastolic}` : '',
          v.heart_rate ? `FC ${v.heart_rate}bpm` : '',
          v.spo2 ? `SatO₂ ${v.spo2}%` : '',
          v.glucose_mgdl ? `Glicemia ${v.glucose_mgdl}mg/dL` : '',
          v.pain_or_symptom || '',
        ].filter(Boolean);
        lines.push(`• ${formatDateTimeBR(v.measured_at)}: ${parts.join(' • ')}`);
      }
    }
    navigator.clipboard.writeText(lines.join('\n'));
    toast.success('Resumo clínico copiado para enviar ao médico!');
  };

  // Lista unificada cronológica (quando usuário escolhe Ordem Cronológica)
  const chronologicalItems = useMemo(() => {
    const all: Array<
      | { kind: 'fever'; date: string; cat: SymptomCategory; raw: FeverLog }
      | { kind: 'vital'; date: string; cat: SymptomCategory; raw: HealthVital }
    > = [
      ...profileFeverLogs.map((raw) => ({ kind: 'fever' as const, date: raw.measured_at, cat: 'temperature' as SymptomCategory, raw })),
      ...vitals.map((raw) => {
        const inferred: SymptomCategory =
          (raw.symptom_category as SymptomCategory) ||
          (raw.glucose_mgdl ? 'glucose' : raw.systolic || raw.heart_rate || raw.spo2 ? 'ssvv' : 'other');
        return { kind: 'vital' as const, date: raw.measured_at, cat: inferred, raw };
      }),
    ];
    return all
      .filter((it) => catFilter === 'all' || it.cat === catFilter)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [profileFeverLogs, vitals, catFilter]);

  const activeCatMeta = SYMPTOM_CATEGORIES.find((c) => c.id === selectedCat)!;

  return (
    <div className="space-y-4">
      {/* ==================== FAIXA DE TELEMETRIA CLÍNICA (PRONTUÁRIO) ==================== */}
      <div className={cn('grid gap-3', isPet ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-4')}>
        <Card>
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Thermometer className="w-3.5 h-3.5 text-rose-500" /> Última Temperatura
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black tabular-nums">
                {latestTemp?.temperature !== null && latestTemp?.temperature !== undefined
                  ? `${latestTemp.temperature.toFixed(1)}°C`
                  : '--'}
              </span>
              {latestTemp?.temperature && classifyTemp(latestTemp.temperature, isPet) && (
                <Badge className={cn('text-[10px]', classifyTemp(latestTemp.temperature, isPet)!.cls)}>
                  {classifyTemp(latestTemp.temperature, isPet)!.label}
                </Badge>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground truncate">
              {latestTemp ? formatDateTimeBR(latestTemp.measured_at) : isPet ? 'Normal cão/gato: 37.8–39.2°C' : 'Sem aferição'}
            </p>
          </CardContent>
        </Card>

        {!isPet && (
        <Card>
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <HeartPulse className="w-3.5 h-3.5 text-indigo-500" /> Última PA / FC
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black tabular-nums">
                {latestBP ? `${latestBP.systolic}×${latestBP.diastolic}` : '--'}
              </span>
              {latestBP && classifyBP(latestBP.systolic, latestBP.diastolic) && (
                <Badge className={cn('text-[10px]', classifyBP(latestBP.systolic, latestBP.diastolic)!.cls)}>
                  {classifyBP(latestBP.systolic, latestBP.diastolic)!.label}
                </Badge>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground truncate">
              {latestBP?.heart_rate ? `FC ${latestBP.heart_rate} bpm` : latestBP ? formatDateTimeBR(latestBP.measured_at) : 'Sem aferição'}
            </p>
          </CardContent>
        </Card>
        )}

        {!isPet && (
        <Card>
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-amber-500" /> Última Glicemia
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black tabular-nums">
                {latestGlucose?.glucose_mgdl ? `${latestGlucose.glucose_mgdl}` : '--'}
              </span>
              {latestGlucose?.glucose_mgdl && classifyGlucose(latestGlucose.glucose_mgdl) && (
                <Badge className={cn('text-[10px]', classifyGlucose(latestGlucose.glucose_mgdl)!.cls)}>
                  {classifyGlucose(latestGlucose.glucose_mgdl)!.label}
                </Badge>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground truncate">
              {latestGlucose ? `${latestGlucose.clinical_details?.context || 'mg/dL'} • ${formatDateTimeBR(latestGlucose.measured_at)}` : 'mg/dL'}
            </p>
          </CardContent>
        </Card>
        )}

        <Card>
          <CardContent className="p-3.5 flex flex-col justify-between h-full gap-1.5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                Últimas 48h
              </p>
              <Badge variant="secondary" className="text-[10px] font-black">{recent48hCount} reg.</Badge>
            </div>
            <Button
              size="sm"
              onClick={() => resetWizard()}
              className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold gap-1.5 h-9"
            >
              <Plus className="w-4 h-4" /> Registrar Sintoma
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* ALERTA DE PRÓXIMA DOSE DE ANTITÉRMICO ATIVA */}
      {activeNextDose && (
        <div className="rounded-2xl border border-amber-500/45 bg-amber-500/12 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Última dose: <strong>{activeNextDose.medication_name}</strong> ({activeNextDose.medication_dose || 'dose padrão'}) — próxima liberada às{' '}
              <strong className="underline">{String(activeNextDose.next_dose_at).slice(11, 16)}</strong>
            </span>
          </div>
          <Button size="sm" variant="outline" className="h-7 text-[11px] font-bold" onClick={() => resetWizard('temperature')}>
            + Nova aferição
          </Button>
        </div>
      )}

      {/* BARRA DE CONTROLE: VISÃO PRONTUÁRIO vs CRONOLÓGICA + FILTROS + COPIAR P/ MÉDICO */}
      <Card>
        <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#dbe3ee] dark:bg-slate-900 border border-slate-400/50 dark:border-slate-700 p-0.5 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setViewLayout('chart')}
                className={cn(
                  'touch-compact px-3 py-1.5 rounded-lg cursor-pointer transition-colors inline-flex items-center gap-1.5',
                  viewLayout === 'chart' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <ClipboardList className="w-3.5 h-3.5" /> Prontuário
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('chronological')}
                className={cn(
                  'touch-compact px-3 py-1.5 rounded-lg cursor-pointer transition-colors inline-flex items-center gap-1.5',
                  viewLayout === 'chronological' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Clock className="w-3.5 h-3.5" /> Cronológico
              </button>
            </div>

            {viewLayout === 'chronological' && (
              <Select value={catFilter} onValueChange={(v: any) => setCatFilter(v)}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as categorias</SelectItem>
                  {SYMPTOM_CATEGORIES.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.emoji} {c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <Button size="sm" variant="outline" className="h-8 text-xs font-bold gap-1.5" onClick={copyDoctorSummary}>
            <Copy className="w-3.5 h-3.5 text-teal-600" /> {isPet ? 'Copiar Resumo p/ Vet' : 'Copiar Resumo p/ Médico'}
          </Button>
        </CardContent>
      </Card>

      {/* GRÁFICOS DE TENDÊNCIA DE PA E GLICEMIA (ADULTO / HUMANO) */}
      {!isPet && viewLayout === 'chart' && (bpChartData.length >= 2 || glucoseChartData.length >= 2) && (
        <div className={cn('grid gap-4', bpChartData.length >= 2 && glucoseChartData.length >= 2 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1')}>
          {bpChartData.length >= 2 && (
            <Card className="border-b-[3px] border-indigo-500/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <HeartPulse className="w-4 h-4 text-indigo-600" /> Tendência de Pressão Arterial (mmHg)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={bpChartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="data" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="sistolica" name="Sistólica" stroke="#e11d48" strokeWidth={2.5} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="diastolica" name="Diastólica" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          {glucoseChartData.length >= 2 && (
            <Card className="border-b-[3px] border-amber-500/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Droplets className="w-4 h-4 text-amber-600" /> Tendência de Glicemia (mg/dL)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={glucoseChartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="data" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="glicemia" name="Glicemia (mg/dL)" stroke="#d97706" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ==================== CORPO DO PRONTUÁRIO ==================== */}
      {profileFeverLogs.length === 0 && vitals.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-3">
            <Stethoscope className="w-10 h-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Prontuário de Sintomas &amp; SSVV de {profile.name} vazio</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Clique em <strong>+ Registrar Sintoma</strong> para abrir o assistente dinâmico (Temperatura, Pressão/FC, Glicemia, Dor, Náusea/Vômito, Tosse ou Pele).
            </p>
            <Button size="sm" onClick={() => resetWizard()} className="bg-rose-600 hover:bg-rose-700 text-white font-bold gap-1.5">
              <Plus className="w-4 h-4" /> Registrar Primeiro Sintoma
            </Button>
          </CardContent>
        </Card>
      ) : viewLayout === 'chronological' ? (
        <Card>
          <CardContent className="p-0 divide-y divide-border">
            {chronologicalItems.map((entry) => {
              const meta = SYMPTOM_CATEGORIES.find((c) => c.id === entry.cat) || SYMPTOM_CATEGORIES[7];
              if (entry.kind === 'fever') {
                const l = entry.raw;
                return (
                  <div key={`f-${l.id}`} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge className={cn('text-[10px] border', meta.pillCls)}>{meta.emoji} Termometria</Badge>
                        {l.temperature !== null && (
                          <Badge className={cn('text-[10px]', classifyTemp(l.temperature)?.cls)}>
                            {l.temperature.toFixed(1)}°C
                          </Badge>
                        )}
                        <span className="text-[11px] text-muted-foreground">{formatDateTimeBR(l.measured_at)}</span>
                      </div>
                      <p className="text-xs font-semibold">
                        {[
                          l.medication_name ? `💊 ${l.medication_name} ${l.medication_dose || ''}` : '',
                          l.symptoms || '',
                          l.notes || '',
                        ].filter(Boolean).join(' • ') || 'Aferição registrada'}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive shrink-0"
                      onClick={async () => {
                        if (await confirmDialog({ title: 'Remover registro de febre?', confirmText: 'Excluir', variant: 'destructive' })) {
                          deleteFeverMutation.mutate(l.id);
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                );
              }
              const v = entry.raw;
              return (
                <div key={`v-${v.id}`} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className={cn('text-[10px] border', meta.pillCls)}>{meta.emoji} {meta.label}</Badge>
                      <span className="text-[11px] text-muted-foreground">{formatDateTimeBR(v.measured_at)}</span>
                    </div>
                    <p className="text-xs font-semibold">
                      {[
                        v.systolic && v.diastolic ? `PA ${v.systolic}×${v.diastolic} mmHg` : '',
                        v.heart_rate ? `FC ${v.heart_rate} bpm` : '',
                        v.spo2 ? `SatO₂ ${v.spo2}%` : '',
                        v.glucose_mgdl ? `Glicemia ${v.glucose_mgdl} mg/dL` : '',
                        v.pain_or_symptom || '',
                        v.notes || '',
                      ].filter(Boolean).join(' • ')}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive shrink-0"
                    onClick={async () => {
                      if (await confirmDialog({ title: 'Remover registro?', confirmText: 'Excluir', variant: 'destructive' })) {
                        deleteVitalMutation.mutate(v.id);
                      }
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : (
        /* ==================== VISÃO PRONTUÁRIO HOSPITALAR (CATEGORIZADA) ==================== */
        <div className="space-y-4">
          {/* BLOCO 1: TERMOMETRIA & ANTITÉRMICOS */}
          <Card>
            <CardHeader className="pb-2.5 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-rose-600" />
                  Termometria &amp; Antitérmicos ({profileFeverLogs.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Histórico de temperatura e controle de intervalo entre antitérmicos
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" className="h-8 text-xs font-bold gap-1" onClick={() => resetWizard('temperature')}>
                <Plus className="w-3.5 h-3.5" /> Temperatura
              </Button>
            </CardHeader>
            <CardContent>
              {profileFeverLogs.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">Nenhuma aferição de temperatura registrada.</p>
              ) : (
                <div className="divide-y divide-border rounded-xl border overflow-hidden">
                  {profileFeverLogs.slice(0, 10).map((l) => (
                    <div key={l.id} className="p-3 flex items-center justify-between gap-2 bg-card">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-sm tabular-nums">
                            {l.temperature !== null ? `${l.temperature.toFixed(1)}°C` : 'Sem temp.'}
                          </span>
                          {l.temperature !== null && classifyTemp(l.temperature) && (
                            <Badge className={cn('text-[10px]', classifyTemp(l.temperature)!.cls)}>
                              {classifyTemp(l.temperature)!.label}
                            </Badge>
                          )}
                          <span className="text-[11px] text-muted-foreground">{formatDateTimeBR(l.measured_at)}</span>
                        </div>
                        {(l.medication_name || l.symptoms || l.notes) && (
                          <p className="text-xs text-muted-foreground truncate">
                            {[
                              l.medication_name ? `💊 ${l.medication_name} ${l.medication_dose || ''}` : '',
                              l.symptoms || '',
                              l.notes || '',
                            ].filter(Boolean).join(' • ')}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive shrink-0"
                        onClick={async () => {
                          if (await confirmDialog({ title: 'Remover aferição?', confirmText: 'Excluir', variant: 'destructive' })) {
                            deleteFeverMutation.mutate(l.id);
                          }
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

          {/* BLOCO 2: SINAIS VITAIS (SSVV & GLICEMIA) */}
          {!isPet && (
          <Card>
            <CardHeader className="pb-2.5 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-600" />
                  Sinais Vitais — SSVV &amp; Glicemia ({ssvvEntries.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Pressão arterial, frequência cardíaca, saturação de oxigênio e glicemia capilar
                </CardDescription>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" className="h-8 text-xs font-bold gap-1" onClick={() => resetWizard('ssvv')}>
                  <Plus className="w-3.5 h-3.5" /> SSVV
                </Button>
                <Button size="sm" variant="outline" className="h-8 text-xs font-bold gap-1" onClick={() => resetWizard('glucose')}>
                  <Plus className="w-3.5 h-3.5" /> Glicemia
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {bpChartData.length >= 2 && (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={bpChartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="data" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="sistolica" name="Sistólica" stroke="#e11d48" strokeWidth={2.5} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="diastolica" name="Diastólica" stroke="#0284c7" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {ssvvEntries.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">Nenhuma aferição de SSVV ou glicemia registrada.</p>
              ) : (
                <div className="divide-y divide-border rounded-xl border overflow-hidden">
                  {ssvvEntries.slice(0, 10).map((v) => {
                    const bpCls = classifyBP(v.systolic, v.diastolic);
                    const gluCls = classifyGlucose(v.glucose_mgdl);
                    return (
                      <div key={v.id} className="p-3 flex items-center justify-between gap-2 bg-card">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                            {v.systolic && v.diastolic && (
                              <span className="tabular-nums">PA {v.systolic}×{v.diastolic} mmHg</span>
                            )}
                            {bpCls && <Badge className={cn('text-[10px]', bpCls.cls)}>{bpCls.label}</Badge>}
                            {v.heart_rate && <span className="tabular-nums">❤️ {v.heart_rate} bpm</span>}
                            {v.spo2 && <span className="tabular-nums">🫁 SatO₂ {v.spo2}%</span>}
                            {v.glucose_mgdl && <span className="tabular-nums">🩸 {v.glucose_mgdl} mg/dL</span>}
                            {gluCls && <Badge className={cn('text-[10px]', gluCls.cls)}>{gluCls.label}</Badge>}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTimeBR(v.measured_at)}
                            {v.clinical_details?.context ? ` • ${v.clinical_details.context}` : ''}
                            {v.notes ? ` • ${v.notes}` : ''}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive shrink-0"
                          onClick={async () => {
                            if (await confirmDialog({ title: 'Remover aferição?', confirmText: 'Excluir', variant: 'destructive' })) {
                              deleteVitalMutation.mutate(v.id);
                            }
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

          {/* BLOCO 3: QUEIXAS & SINTOMAS CLÍNICOS (DOR, GI, RESPIRATÓRIO, PELE) */}
          <Card>
            <CardHeader className="pb-2.5 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Wind className="w-4 h-4 text-orange-600" />
                  Queixas &amp; Sintomas Clínicos ({complaintEntries.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Dor (EVA), náusea/vômito, tosse/respiratório, alergias de pele e observações
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" className="h-8 text-xs font-bold gap-1" onClick={() => resetWizard('pain')}>
                <Plus className="w-3.5 h-3.5" /> Nova Queixa
              </Button>
            </CardHeader>
            <CardContent>
              {complaintEntries.length === 0 ? (
                <p className="text-xs text-muted-foreground py-3 text-center">Nenhuma queixa clínica registrada.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {complaintEntries.map((v) => {
                    const cat = (v.symptom_category as SymptomCategory) || 'other';
                    const meta = SYMPTOM_CATEGORIES.find((c) => c.id === cat) || SYMPTOM_CATEGORIES[7];
                    return (
                      <div key={v.id} className="rounded-xl border p-3 flex items-start justify-between gap-2 bg-card">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge className={cn('text-[10px] border', meta.pillCls)}>{meta.emoji} {meta.label}</Badge>
                            <span className="text-[11px] text-muted-foreground">{formatDateTimeBR(v.measured_at)}</span>
                          </div>
                          <p className="text-xs sm:text-sm font-bold leading-snug">{v.pain_or_symptom}</p>
                          {v.spo2 && <p className="text-[11px] text-sky-700 dark:text-sky-300 font-semibold">SatO₂: {v.spo2}%</p>}
                          {v.notes && <p className="text-[11px] text-muted-foreground">{v.notes}</p>}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive shrink-0"
                          onClick={async () => {
                            if (await confirmDialog({ title: 'Remover queixa?', confirmText: 'Excluir', variant: 'destructive' })) {
                              deleteVitalMutation.mutate(v.id);
                            }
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
        </div>
      )}

      {/* ==================== MODAL WIZARD DINÂMICO (PASSO 1 -> PASSO 2) ==================== */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {step === 1
                ? `Registrar Sintoma / SSVV — ${profile.name}`
                : `${activeCatMeta.emoji} ${activeCatMeta.label} — ${profile.name}`}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {step === 1
                ? 'Selecione o que deseja registrar para abrir os campos específicos:'
                : 'Preencha os detalhes clínicos abaixo para organizar no prontuário.'}
            </DialogDescription>
          </DialogHeader>

          {step === 1 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 py-2">
              {SYMPTOM_CATEGORIES.filter((c) => !isPet || (c.id !== 'ssvv' && c.id !== 'glucose')).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCat(cat.id);
                    setStep(2);
                  }}
                  className={cn(
                    'text-left rounded-2xl border border-b-[3px] p-3.5 transition-all cursor-pointer active:translate-y-[1px]',
                    cat.color
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl leading-none">{cat.emoji}</span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold leading-tight">{cat.label}</p>
                      <p className="text-[11px] opacity-80 truncate mt-0.5">{cat.shortDesc}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-3.5 py-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-border/60">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs gap-1 px-2 self-start"
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Trocar tipo
                </Button>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                  <Label className="text-xs shrink-0">Data e Hora:</Label>
                  <Input
                    type="datetime-local"
                    value={measuredAt}
                    onChange={(e) => setMeasuredAt(e.target.value)}
                    className="h-9 text-xs w-full sm:w-52"
                  />
                </div>
              </div>

              {/* CAMPOS DINÂMICOS POR CATEGORIA */}
              {selectedCat === 'temperature' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Temperatura (°C)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="Ex: 38.4"
                      value={tempForm.temperature}
                      onChange={(e) => setTempForm((p) => ({ ...p, temperature: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setTempForm((p) => ({ ...p, chills: !p.chills }))}
                      className={cn(
                        'px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer',
                        tempForm.chills ? 'bg-rose-600 text-white border-rose-700' : 'bg-card border-border'
                      )}
                    >
                      Calafrios
                    </button>
                    <button
                      type="button"
                      onClick={() => setTempForm((p) => ({ ...p, prostration: !p.prostration }))}
                      className={cn(
                        'px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer',
                        tempForm.prostration ? 'bg-rose-600 text-white border-rose-700' : 'bg-card border-border'
                      )}
                    >
                      Prostração / Moleza
                    </button>
                  </div>

                  {/* Opcional: Já administrou antitérmico? */}
                  <div className="rounded-xl border bg-muted/35 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <Pill className="w-3.5 h-3.5 text-teal-600" /> Administrou antitérmico? (opcional)
                      </p>
                      {profile.latest_weight_kg && (
                        <Badge variant="outline" className="text-[10px] font-bold bg-card">
                          ⚖️ Peso atual: {profile.latest_weight_kg} kg
                        </Badge>
                      )}
                    </div>
                    {prescribedGuides.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {prescribedGuides.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() =>
                              setTempForm((p) => ({
                                ...p,
                                medication_name: g.name,
                                medication_dose: g.dose_instruction,
                                interval_hours: detectIntervalHours(g.frequency_label),
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-[11px] font-bold text-cyan-900 dark:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Zap className="w-3 h-3" /> {g.name} ({g.dose_instruction})
                          </button>
                        ))}
                      </div>
                    )}
                    {isPet ? (
                      <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                        ⚠️ Nunca administre Paracetamol, Ibuprofeno ou Dipirona sem prescrição veterinária — são tóxicos para cães e gatos.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_MEDS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setTempForm((p) => ({ ...p, medication_name: m }))}
                            className={cn(
                              'px-2 py-0.5 rounded-lg text-[11px] font-bold border cursor-pointer',
                              tempForm.medication_name === m ? 'bg-teal-600 text-white border-teal-700' : 'bg-card border-border'
                            )}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                      <Input
                        placeholder="Medicação"
                        value={tempForm.medication_name}
                        onChange={(e) => setTempForm((p) => ({ ...p, medication_name: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        placeholder="Dose (ex: 12 gts)"
                        value={tempForm.medication_dose}
                        onChange={(e) => setTempForm((p) => ({ ...p, medication_dose: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Select value={tempForm.interval_hours} onValueChange={(v) => setTempForm((p) => ({ ...p, interval_hours: v }))}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {QUICK_INTERVALS.map((h) => (
                            <SelectItem key={h} value={String(h)}>A cada {h}h</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {selectedCat === 'ssvv' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>PA Sistólica (máx)</Label>
                    <Input type="number" placeholder="120" value={ssvvForm.systolic} onChange={(e) => setSsvvForm((p) => ({ ...p, systolic: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>PA Diastólica (mín)</Label>
                    <Input type="number" placeholder="80" value={ssvvForm.diastolic} onChange={(e) => setSsvvForm((p) => ({ ...p, diastolic: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Freq. Cardíaca (bpm)</Label>
                    <Input type="number" placeholder="78" value={ssvvForm.heart_rate} onChange={(e) => setSsvvForm((p) => ({ ...p, heart_rate: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Saturação O₂ (%)</Label>
                    <Input type="number" placeholder="98" value={ssvvForm.spo2} onChange={(e) => setSsvvForm((p) => ({ ...p, spo2: e.target.value }))} />
                  </div>
                </div>
              )}

              {selectedCat === 'glucose' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Glicemia (mg/dL) *</Label>
                    <Input type="number" placeholder="Ex: 94" value={glucoseForm.glucose_mgdl} onChange={(e) => setGlucoseForm((p) => ({ ...p, glucose_mgdl: e.target.value }))} required />
                  </div>
                  <div className="space-y-1">
                    <Label>Momento</Label>
                    <Select value={glucoseForm.context} onValueChange={(v) => setGlucoseForm((p) => ({ ...p, context: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Jejum">Jejum</SelectItem>
                        <SelectItem value="2h Pós-refeição">2h Pós-refeição</SelectItem>
                        <SelectItem value="Antes de dormir">Antes de dormir</SelectItem>
                        <SelectItem value="Aleatório">Aleatório</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {selectedCat === 'pain' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>{isPet ? 'Onde parece incomodar / doer?' : 'Onde é a dor?'}</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {(isPet ? PET_PAIN_LOCATIONS : PAIN_LOCATIONS).map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => setPainForm((p) => ({ ...p, location: loc }))}
                          className={cn(
                            'px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer',
                            painForm.location === loc ? 'bg-orange-600 text-white border-orange-700' : 'bg-card border-border'
                          )}
                        >
                          {loc}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Intensidade (1 a 10)</Label>
                      <Input type="number" min="1" max="10" value={painForm.intensity} onChange={(e) => setPainForm((p) => ({ ...p, intensity: e.target.value }))} />
                    </div>
                    <div className="space-y-1">
                      <Label>Tipo</Label>
                      <Select value={painForm.character} onValueChange={(v) => setPainForm((p) => ({ ...p, character: v }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Contínua">Contínua</SelectItem>
                          <SelectItem value="Latejante">Latejante</SelectItem>
                          <SelectItem value="Cólica">Cólica</SelectItem>
                          <SelectItem value="Pontada">Pontada</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Medicação vinculada (opcional) */}
                  <div className="rounded-xl border bg-muted/35 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <Pill className="w-3.5 h-3.5 text-teal-600" /> Tomou analgésico / medicação? (opcional)
                      </p>
                      {profile.latest_weight_kg && (
                        <Badge variant="outline" className="text-[10px] font-bold bg-card">
                          ⚖️ Peso: {profile.latest_weight_kg} kg
                        </Badge>
                      )}
                    </div>
                    {prescribedGuides.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {prescribedGuides.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() =>
                              setPainForm((p) => ({
                                ...p,
                                medication_name: g.name,
                                medication_dose: g.dose_instruction,
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-[11px] font-bold text-cyan-900 dark:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Zap className="w-3 h-3" /> {g.name} ({g.dose_instruction})
                          </button>
                        ))}
                      </div>
                    )}
                    {isPet ? (
                      <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                        ⚠️ Use apenas analgésico veterinário prescrito para {profile.name}.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_MEDS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPainForm((p) => ({ ...p, medication_name: m }))}
                            className={cn(
                              'px-2 py-0.5 rounded-lg text-[11px] font-bold border cursor-pointer',
                              painForm.medication_name === m ? 'bg-teal-600 text-white border-teal-700' : 'bg-card border-border'
                            )}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="Medicação"
                        value={painForm.medication_name}
                        onChange={(e) => setPainForm((p) => ({ ...p, medication_name: e.target.value }))}
                        className="h-8 text-xs"
                      />
                      <Input
                        placeholder="Dose (ex: 1 cp / 10 gts)"
                        value={painForm.medication_dose}
                        onChange={(e) => setPainForm((p) => ({ ...p, medication_dose: e.target.value }))}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {selectedCat === 'gi' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label>Tipo</Label>
                    <Select value={giForm.subtype} onValueChange={(v) => setGiForm((p) => ({ ...p, subtype: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Náusea">Náusea</SelectItem>
                        <SelectItem value="Vômito">Vômito</SelectItem>
                        <SelectItem value="Diarreia">Diarreia</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Nº de episódios</Label>
                    <Input type="number" min="1" value={giForm.episodes} onChange={(e) => setGiForm((p) => ({ ...p, episodes: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Hidratação</Label>
                    <Select value={giForm.hydration} onValueChange={(v) => setGiForm((p) => ({ ...p, hydration: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Boa aceitação">Boa aceitação</SelectItem>
                        <SelectItem value="Pouca aceitação">Pouca aceitação</SelectItem>
                        <SelectItem value="Recusando líquidos">Recusando líquidos</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {selectedCat === 'respiratory' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Sintoma principal</Label>
                      <Select value={respForm.subtype} onValueChange={(v) => setRespForm((p) => ({ ...p, subtype: v }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Tosse seca">Tosse seca</SelectItem>
                          <SelectItem value="Tosse produtiva (catarro)">Tosse produtiva</SelectItem>
                          <SelectItem value="Coriza / Nariz entupido">Coriza / Congestão</SelectItem>
                          <SelectItem value="Chiado no peito">Chiado no peito</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Saturação O₂ % (opcional)</Label>
                      <Input type="number" placeholder="98" value={respForm.spo2} onChange={(e) => setRespForm((p) => ({ ...p, spo2: e.target.value }))} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRespForm((p) => ({ ...p, dyspnea: !p.dyspnea }))}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer',
                      respForm.dyspnea ? 'bg-rose-600 text-white border-rose-700' : 'bg-card border-border'
                    )}
                  >
                    <AlertCircle className="w-3.5 h-3.5 inline mr-1" /> Apresenta falta de ar / cansaço ao respirar
                  </button>
                </div>
              )}

              {selectedCat === 'skin' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Aspecto</Label>
                    <Select value={skinForm.subtype} onValueChange={(v) => setSkinForm((p) => ({ ...p, subtype: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Manchas vermelhas">Manchas vermelhas</SelectItem>
                        <SelectItem value="Placas / Urticária">Placas / Urticária</SelectItem>
                        <SelectItem value="Coceira intensa">Coceira intensa</SelectItem>
                        <SelectItem value="Inchaço localizado">Inchaço localizado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Região do corpo</Label>
                    <Input placeholder="Ex: Rosto, braços, tronco" value={skinForm.body_area} onChange={(e) => setSkinForm((p) => ({ ...p, body_area: e.target.value }))} />
                  </div>
                </div>
              )}

              {selectedCat === 'other' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Descrição do sintoma *</Label>
                    <Input placeholder="Ex: Tontura ao levantar, sonolência..." value={otherForm.description} onChange={(e) => setOtherForm((p) => ({ ...p, description: e.target.value }))} required />
                  </div>
                  <div className="space-y-1">
                    <Label>Intensidade</Label>
                    <Select value={otherForm.intensity} onValueChange={(v) => setOtherForm((p) => ({ ...p, intensity: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Leve">Leve</SelectItem>
                        <SelectItem value="Moderada">Moderada</SelectItem>
                        <SelectItem value="Forte">Forte</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label>Observações clínicas (opcional)</Label>
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Evolução, gatilho alimentar, orientação médica..." />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
                <Button
                  type="submit"
                  disabled={saveFeverMutation.isPending || saveVitalMutation.isPending}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
                >
                  Salvar no Prontuário
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
