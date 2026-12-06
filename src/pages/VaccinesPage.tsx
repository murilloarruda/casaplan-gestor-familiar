import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Syringe,
  ShieldCheck,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  Pencil,
  Trash2,
  Baby,
  Sparkles,
  ExternalLink,
  Copy,
  Printer,
  Search,
  Upload,
  Image as ImageIcon,
  Building2,
  Stethoscope,
  Droplets,
  ListChecks,
  BookOpen,
  Layers,
  History,
  Info,
  Check,
  ChevronRight,
  GraduationCap,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR, getInitials, buildGoogleCalendarUrl } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  GOV_BR_CALENDARIO_URL,
  GOV_BR_CRIANCA_URL,
  EXTRA_VACCINE_PRESETS,
  QUICK_MANUFACTURERS,
  QUICK_SITES,
  QUICK_REACTIONS,
  computeVaccinationPlan,
  formatChildAge,
  formatRelativeDaysBR,
  getTodayDateOnly,
  addDaysDateOnly,
  type VaccineProfile,
  type VaccineDoseRecord,
  type PniScheduleItem,
  type ComputedDoseItem,
  type PlannedVisit,
} from '@/lib/vaccines-pni';

const PROFILE_COLORS = ['#0d9488', '#0284c7', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#2563eb'];
const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Não informado'];

interface DoseFormState {
  id: string | null;
  schedule_code: string | null;
  vaccine_name: string;
  dose_label: string;
  applied_date: string;
  next_due_date: string;
  lot_number: string;
  manufacturer: string;
  network_type: 'sus' | 'private';
  location_name: string;
  professional_name: string;
  application_site: string;
  reactions: string;
  attachment_url: string;
  notes: string;
}

const EMPTY_DOSE_FORM: DoseFormState = {
  id: null,
  schedule_code: null,
  vaccine_name: '',
  dose_label: '1ª dose',
  applied_date: getTodayDateOnly(),
  next_due_date: '',
  lot_number: '',
  manufacturer: '',
  network_type: 'sus',
  location_name: '',
  professional_name: '',
  application_site: '',
  reactions: 'Sem reações',
  attachment_url: '',
  notes: '',
};

interface BatchItemRow {
  schedule_code: string;
  vaccine_name: string;
  dose_label: string;
  milestone_label: string;
  selected: boolean;
  lot_number: string;
  manufacturer: string;
  application_site: string;
}

function RadialProgress({ percentage, label }: { percentage: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const r = 38;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="8"
        />
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="white"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span className="text-xl font-black leading-none tabular-nums">{clamped}%</span>
        <span className="text-[9px] font-bold uppercase tracking-wider text-white/80 mt-0.5 text-center px-1">
          {label}
        </span>
      </div>
    </div>
  );
}

export default function VaccinesPage() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>('schedule');
  const [includePreadolescent, setIncludePreadolescent] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'applied' | 'overdue' | 'due_soon' | 'upcoming'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'sus' | 'private' | 'extra'>('all');

  // Modal Perfil da Criança
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    name: '',
    birth_date: '',
    sex: '' as '' | 'F' | 'M' | 'O',
    cns_sus: '',
    blood_type: '',
    pediatrician_name: '',
    allergies: '',
    avatar_color: '#0d9488',
    notes: '',
  });

  // Modal Registrar / Editar Dose
  const [doseOpen, setDoseOpen] = useState(false);
  const [doseForm, setDoseForm] = useState<DoseFormState>(EMPTY_DOSE_FORM);
  const [doseContextItem, setDoseContextItem] = useState<PniScheduleItem | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Modal Visita em Lote
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchDate, setBatchDate] = useState(getTodayDateOnly());
  const [batchNetwork, setBatchNetwork] = useState<'sus' | 'private'>('sus');
  const [batchLocation, setBatchLocation] = useState('');
  const [batchProfessional, setBatchProfessional] = useState('');
  const [batchNotes, setBatchNotes] = useState('');
  const [batchRows, setBatchRows] = useState<BatchItemRow[]>([]);

  // Modal Foto do Carimbo/Etiqueta
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  // Queries
  const { data: profilesData, isLoading: loadingProfiles } = useQuery({
    queryKey: ['vaccine-profiles'],
    queryFn: () => api.get<{ profiles: VaccineProfile[] }>('/api/vaccines/profiles'),
  });

  const { data: studentsData } = useQuery({
    queryKey: ['school-students'],
    queryFn: () => api.get<{ students: Array<{ id: string; name: string; color?: string }> }>('/api/school/students'),
  });

  const profiles = profilesData?.profiles || [];
  const schoolStudents = studentsData?.students || [];

  useEffect(() => {
    if (profiles.length > 0 && (!selectedProfileId || !profiles.some((p) => p.id === selectedProfileId))) {
      setSelectedProfileId(profiles[0].id);
    } else if (profiles.length === 0) {
      setSelectedProfileId('');
    }
  }, [profiles, selectedProfileId]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  const { data: dosesData, isLoading: loadingDoses } = useQuery({
    queryKey: ['vaccine-doses', activeProfile?.id],
    queryFn: () =>
      api.get<{ doses: VaccineDoseRecord[] }>(`/api/vaccines/doses?profile_id=${activeProfile?.id}`),
    enabled: Boolean(activeProfile?.id),
  });

  const doses = dosesData?.doses || [];

  const plan = useMemo(() => {
    if (!activeProfile?.birth_date) return null;
    return computeVaccinationPlan(activeProfile.birth_date, doses, {
      includePreadolescent,
    });
  }, [activeProfile?.birth_date, doses, includePreadolescent]);

  // Mutations
  const saveProfileMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...profileForm,
        sex: profileForm.sex || null,
        blood_type: profileForm.blood_type === 'Não informado' ? null : profileForm.blood_type || null,
      };
      return editingProfileId
        ? api.put(`/api/vaccines/profiles/${editingProfileId}`, payload)
        : api.post<{ id: string }>('/api/vaccines/profiles', payload);
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      if (!editingProfileId && res?.id) {
        setSelectedProfileId(res.id);
      }
      toast.success(editingProfileId ? 'Carteira atualizada!' : 'Carteira da criança criada com sucesso!');
      setProfileOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteProfileMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/vaccines/profiles/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-doses'] });
      toast.success('Carteira removida.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const saveDoseMutation = useMutation({
    mutationFn: () => {
      const payload = {
        profile_id: activeProfile?.id,
        schedule_code: doseForm.schedule_code || null,
        vaccine_name: doseForm.vaccine_name,
        dose_label: doseForm.dose_label,
        applied_date: doseForm.applied_date,
        next_due_date: doseForm.next_due_date || null,
        lot_number: doseForm.lot_number || null,
        manufacturer: doseForm.manufacturer || null,
        network_type: doseForm.network_type,
        location_name: doseForm.location_name || null,
        professional_name: doseForm.professional_name || null,
        application_site: doseForm.application_site || null,
        reactions: doseForm.reactions || null,
        attachment_url: doseForm.attachment_url || null,
        notes: doseForm.notes || null,
      };
      return doseForm.id
        ? api.put(`/api/vaccines/doses/${doseForm.id}`, payload)
        : api.post('/api/vaccines/doses', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-doses', activeProfile?.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success(doseForm.id ? 'Registro de vacina atualizado!' : 'Vacina registrada e próximas datas recalculadas!');
      setDoseOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteDoseMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/vaccines/doses/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-doses', activeProfile?.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success('Registro removido. Cronograma atualizado.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const batchSaveMutation = useMutation({
    mutationFn: () => {
      const selectedItems = batchRows.filter((r) => r.selected);
      return api.post<{ saved: number }>('/api/vaccines/doses/batch', {
        profile_id: activeProfile?.id,
        applied_date: batchDate,
        network_type: batchNetwork,
        location_name: batchLocation || null,
        professional_name: batchProfessional || null,
        notes: batchNotes || null,
        items: selectedItems,
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-doses', activeProfile?.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success(`${res.saved} vacina(s) registradas na visita! Próximas datas atualizadas.`);
      setBatchOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const scheduleCalendarMutation = useMutation({
    mutationFn: (visit: PlannedVisit) => {
      const vacList = visit.doses.map((d) => `• ${d.vaccineName} (${d.doseLabel})`).join('\n');
      return api.post('/api/vaccines/schedule-calendar', {
        title: `Vacinação ${activeProfile?.name}: ${visit.doses.map((d) => d.shortName).slice(0, 3).join(', ')}${visit.doses.length > 3 ? ` +${visit.doses.length - 3}` : ''}`,
        date: visit.date,
        description: `Carteira de Vacinação — ${activeProfile?.name}\n${visit.title}\n\nVacinas previstas:\n${vacList}`,
        location: 'UBS / Posto de Saúde',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
      toast.success('Lembrete adicionado à Agenda do CasaPlan!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Handlers de abertura de modais
  const openCreateProfile = (prefillName = '', prefillColor?: string) => {
    setEditingProfileId(null);
    setProfileForm({
      name: prefillName,
      birth_date: '',
      sex: '',
      cns_sus: '',
      blood_type: '',
      pediatrician_name: '',
      allergies: '',
      avatar_color: prefillColor || PROFILE_COLORS[profiles.length % PROFILE_COLORS.length],
      notes: '',
    });
    setProfileOpen(true);
  };

  const openEditProfile = (profile: VaccineProfile) => {
    setEditingProfileId(profile.id);
    setProfileForm({
      name: profile.name,
      birth_date: profile.birth_date || '',
      sex: profile.sex || '',
      cns_sus: profile.cns_sus || '',
      blood_type: profile.blood_type || '',
      pediatrician_name: profile.pediatrician_name || '',
      allergies: profile.allergies || '',
      avatar_color: profile.avatar_color || '#0d9488',
      notes: profile.notes || '',
    });
    setProfileOpen(true);
  };

  const openRegisterPniDose = (item: ComputedDoseItem) => {
    setDoseContextItem(item.schedule);
    if (item.record) {
      setDoseForm({
        id: item.record.id,
        schedule_code: item.schedule.code,
        vaccine_name: item.record.vaccine_name,
        dose_label: item.record.dose_label,
        applied_date: item.record.applied_date,
        next_due_date: item.record.next_due_date || '',
        lot_number: item.record.lot_number || '',
        manufacturer: item.record.manufacturer || '',
        network_type: item.record.network_type || 'sus',
        location_name: item.record.location_name || '',
        professional_name: item.record.professional_name || '',
        application_site: item.record.application_site || item.schedule.defaultSite,
        reactions: item.record.reactions || 'Sem reações',
        attachment_url: item.record.attachment_url || '',
        notes: item.record.notes || '',
      });
    } else {
      // Sugere a data de hoje se já passou da data prevista, ou a data alvo se for registro retroativo
      const suggestedDate = item.scheduledDate <= getTodayDateOnly() ? item.scheduledDate : getTodayDateOnly();
      setDoseForm({
        ...EMPTY_DOSE_FORM,
        schedule_code: item.schedule.code,
        vaccine_name: item.schedule.vaccineName,
        dose_label: item.schedule.doseLabel,
        applied_date: suggestedDate,
        application_site: item.schedule.defaultSite,
      });
    }
    setDoseOpen(true);
  };

  const openRegisterExtraDose = (record?: VaccineDoseRecord) => {
    setDoseContextItem(null);
    if (record) {
      setDoseForm({
        id: record.id,
        schedule_code: record.schedule_code,
        vaccine_name: record.vaccine_name,
        dose_label: record.dose_label,
        applied_date: record.applied_date,
        next_due_date: record.next_due_date || '',
        lot_number: record.lot_number || '',
        manufacturer: record.manufacturer || '',
        network_type: record.network_type || 'sus',
        location_name: record.location_name || '',
        professional_name: record.professional_name || '',
        application_site: record.application_site || '',
        reactions: record.reactions || 'Sem reações',
        attachment_url: record.attachment_url || '',
        notes: record.notes || '',
      });
    } else {
      setDoseForm({
        ...EMPTY_DOSE_FORM,
        applied_date: getTodayDateOnly(),
      });
    }
    setDoseOpen(true);
  };

  const openBatchModal = (preselectedCodes?: string[]) => {
    if (!plan) return;
    const pendingItems = plan.items.filter((i) => i.status !== 'applied');
    const codeSet = new Set(preselectedCodes || []);
    const rows: BatchItemRow[] = pendingItems.map((it) => ({
      schedule_code: it.schedule.code,
      vaccine_name: it.schedule.vaccineName,
      dose_label: it.schedule.doseLabel,
      milestone_label: it.schedule.milestoneLabel,
      selected: codeSet.size > 0 ? codeSet.has(it.schedule.code) : it.status === 'overdue',
      lot_number: '',
      manufacturer: '',
      application_site: it.schedule.defaultSite,
    }));
    setBatchRows(rows);
    setBatchDate(getTodayDateOnly());
    setBatchNetwork('sus');
    setBatchLocation('');
    setBatchProfessional('');
    setBatchNotes('');
    setBatchOpen(true);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post<{ url: string }>('/api/uploads', fd);
      setDoseForm((prev) => ({ ...prev, attachment_url: res.url }));
      toast.success('Foto do selo/carimbo anexada!');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao enviar foto.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const copyWhatsAppSummary = () => {
    if (!activeProfile || !plan) return;
    const lines: string[] = [
      `💉 *Carteira Digital de Vacinação — ${activeProfile.name}*`,
      `🎂 Nascimento: ${formatDateBR(activeProfile.birth_date)} (${plan.ageFormatted})`,
    ];
    if (activeProfile.cns_sus) lines.push(`🪪 Cartão SUS: ${activeProfile.cns_sus}`);
    lines.push(
      `🛡️ Cobertura até a idade: ${plan.stats.upToAgeCoveragePct}% (${plan.stats.appliedUpToNow}/${plan.stats.expectedUpToNow} doses esperadas)`,
      ''
    );

    if (plan.stats.overdueCount > 0) {
      lines.push(`🚨 *Em atraso (${plan.stats.overdueCount}):*`);
      plan.items
        .filter((i) => i.status === 'overdue')
        .forEach((i) => lines.push(`• ${i.schedule.vaccineName} (${i.schedule.doseLabel}) — prevista p/ ${formatDateBR(i.scheduledDate)}`));
      lines.push('');
    }

    const upcomingVisits = plan.plannedVisits.filter((v) => v.urgency !== 'overdue').slice(0, 3);
    if (upcomingVisits.length > 0) {
      lines.push(`📅 *Próximas Vacinas Organizadas:*`);
      upcomingVisits.forEach((v) => {
        lines.push(`• *${formatDateBR(v.date)}* (${v.title}): ${v.doses.map((d) => `${d.shortName} ${d.doseLabel}`).join(', ')}`);
      });
      lines.push('');
    }

    if (doses.length > 0) {
      lines.push(`✅ *Últimas Doses Aplicadas (${doses.length} no total):*`);
      doses.slice(0, 10).forEach((d) => {
        const lot = d.lot_number ? ` | Lote: ${d.lot_number}` : '';
        lines.push(`• ${formatDateBR(d.applied_date)} — ${d.vaccine_name} (${d.dose_label})${lot}`);
      });
    }

    navigator.clipboard.writeText(lines.join('\n'));
    toast.success('Resumo da carteira copiado! Pronto para colar no WhatsApp ou enviar ao pediatra.');
  };

  const openGoogleCalendarVisit = (visit: PlannedVisit) => {
    const title = `Vacinação ${activeProfile?.name || ''}: ${visit.doses.map((d) => d.shortName).slice(0, 3).join(', ')}`;
    const desc = [
      `Carteira de Vacinação — ${activeProfile?.name || ''}`,
      visit.title,
      '',
      'Vacinas previstas:',
      ...visit.doses.map((d) => `• ${d.vaccineName} (${d.doseLabel}) — ${d.dateReason}`),
    ].join('\n');
    const url = buildGoogleCalendarUrl({
      title,
      start: visit.date,
      end: addDaysDateOnly(visit.date, 1),
      allDay: true,
      description: desc,
      location: 'UBS / Posto de Saúde',
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Filtros da aba Caderneta PNI
  const filteredMilestones = useMemo(() => {
    if (!plan) return [];
    const q = searchQuery.trim().toLowerCase();
    return plan.milestones
      .map((m) => {
        const filtered = m.items.filter((it) => {
          if (statusFilter !== 'all' && it.status !== statusFilter) return false;
          if (!q) return true;
          return (
            it.schedule.vaccineName.toLowerCase().includes(q) ||
            it.schedule.shortName.toLowerCase().includes(q) ||
            it.schedule.diseasesPrevented.toLowerCase().includes(q) ||
            it.schedule.milestoneLabel.toLowerCase().includes(q) ||
            (it.record?.lot_number || '').toLowerCase().includes(q)
          );
        });
        return { ...m, items: filtered };
      })
      .filter((m) => m.items.length > 0);
  }, [plan, statusFilter, searchQuery]);

  const filteredHistory = useMemo(() => {
    return doses.filter((d) => {
      if (historyFilter === 'sus') return d.network_type === 'sus';
      if (historyFilter === 'private') return d.network_type === 'private';
      if (historyFilter === 'extra') return !d.schedule_code;
      return true;
    });
  }, [doses, historyFilter]);

  const statusBadge = (status: ComputedDoseItem['status']) => {
    switch (status) {
      case 'applied':
        return (
          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 gap-1 font-bold">
            <CheckCircle2 className="w-3 h-3" /> Aplicada
          </Badge>
        );
      case 'overdue':
        return (
          <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 gap-1 font-bold">
            <AlertTriangle className="w-3 h-3" /> Em atraso
          </Badge>
        );
      case 'due_soon':
        return (
          <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 gap-1 font-bold">
            <Clock className="w-3 h-3" /> Próxima
          </Badge>
        );
      case 'window_closed':
        return (
          <Badge variant="outline" className="text-muted-foreground border-dashed gap-1">
            <Info className="w-3 h-3" /> Janela encerrada
          </Badge>
        );
      default:
        return (
          <Badge className="bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25 gap-1 font-semibold">
            <CalendarClock className="w-3 h-3" /> Prevista
          </Badge>
        );
    }
  };

  return (
    <div className="min-h-screen pb-10">
      <PageHeader
        title="Carteira de Vacinação"
        subtitle="Calendário Nacional da Criança (Ministério da Saúde / PNI) com cálculo automático das próximas doses"
        actions={
          <div className="flex items-center gap-1.5 print:hidden">
            <Button
              size="sm"
              variant="outline"
              onClick={() => openCreateProfile()}
              className="gap-1.5 text-xs font-bold h-8"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nova Criança</span>
            </Button>
            {activeProfile && (
              <Button
                size="sm"
                onClick={() => openRegisterExtraDose()}
                className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 text-xs font-bold h-8 shadow-xs"
              >
                <Syringe className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Registrar Vacina</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {/* ZERO STATE: NENHUMA CRIANÇA CADASTRADA */}
        {!loadingProfiles && profiles.length === 0 ? (
          <Card className="border-b-[3px] border-teal-500/30 overflow-hidden shadow-md">
            <div className="bg-gradient-to-br from-teal-600 via-cyan-700 to-sky-700 text-white p-6 sm:p-10 relative overflow-hidden">
              <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />
              <div className="absolute right-10 bottom-2 opacity-15 pointer-events-none hidden sm:block">
                <ShieldCheck className="w-36 h-36" />
              </div>
              <div className="relative z-10 max-w-2xl space-y-4">
                <Badge className="bg-white/20 hover:bg-white/25 text-white border-white/30 backdrop-blur-xs gap-1.5 text-xs">
                  <Sparkles className="w-3.5 h-3.5" /> Baseado no Calendário Nacional PNI — Ministério da Saúde
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Caderneta Digital de Vacinação da Família
                </h2>
                <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                  Cadastre a data de nascimento da criança e marque as vacinas que ela já tomou (com data, lote, UBS e foto da etiqueta). O CasaPlan calcula e organiza automaticamente as datas de todas as próximas doses e reforços seguindo o esquema oficial do SUS.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <Button
                    size="lg"
                    onClick={() => openCreateProfile()}
                    className="bg-white text-teal-800 hover:bg-teal-50 font-extrabold gap-2 shadow-md"
                  >
                    <Baby className="w-5 h-5" /> Cadastrar Primeira Criança
                  </Button>
                  <a
                    href={GOV_BR_CALENDARIO_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Ver Calendário Oficial (gov.br)
                  </a>
                </div>
              </div>
            </div>

            {schoolStudents.length > 0 && (
              <CardContent className="p-5 bg-muted/30 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Crianças encontradas na Gestão Escolar</p>
                    <p className="text-xs text-muted-foreground">
                      Clique para abrir o cadastro da carteirinha já preenchido com o nome:
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {schoolStudents.map((st) => (
                    <Button
                      key={st.id}
                      variant="outline"
                      size="sm"
                      onClick={() => openCreateProfile(st.name, st.color)}
                      className="gap-1.5 font-bold"
                    >
                      <Plus className="w-3.5 h-3.5" /> Criar para {st.name}
                    </Button>
                  ))}
                </div>
              </CardContent>
            )}

            <CardContent className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-1.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-bold">Esquema Oficial Completo</p>
                <p className="text-xs text-muted-foreground">
                  Do nascimento (BCG e Hepatite B) até os 14 anos (Penta, VIP, Pneumo 10, Rotavírus, Meningo, Febre Amarela, Tríplice/Tetra Viral, DTP, Varicela, Covid, Gripe, HPV e Dengue).
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-sky-500/5 border border-sky-500/20 space-y-1.5">
                <CalendarClock className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <p className="text-sm font-bold">Recálculo Inteligente de Datas</p>
                <p className="text-xs text-muted-foreground">
                  Se uma dose atrasou, o sistema recalcula automaticamente as doses seguintes respeitando os intervalos do PNI e agrupa as próximas idas à UBS.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-violet-500/5 border border-violet-500/20 space-y-1.5">
                <Syringe className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                <p className="text-sm font-bold">SUS + Rede Privada & Lotes</p>
                <p className="text-xs text-muted-foreground">
                  Guarde lote, fabricante, UBS/clínica, vacinador, reações e foto da etiqueta da caderneta — além de vacinas extras como Meningo B e Hexavalente.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* BARRA DE SELEÇÃO DE CRIANÇAS */}
        {profiles.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 print:hidden">
            {profiles.map((p) => {
              const isSelected = p.id === activeProfile?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedProfileId(p.id)}
                  className={cn(
                    'flex items-center gap-2.5 pl-2 pr-3.5 py-2 rounded-2xl border transition-all shrink-0 cursor-pointer',
                    isSelected
                      ? 'bg-card border-teal-500/60 border-b-[3px] shadow-sm ring-1 ring-teal-500/20'
                      : 'bg-card/70 hover:bg-card border-border/80 opacity-85 hover:opacity-100'
                  )}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-xs shadow-2xs shrink-0"
                    style={{ backgroundColor: p.avatar_color || '#0d9488' }}
                  >
                    {getInitials(p.name)}
                  </div>
                  <div className="text-left min-w-0">
                    <p className="text-xs font-extrabold text-foreground leading-tight truncate max-w-[140px]">
                      {p.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground font-medium leading-tight mt-0.5">
                      {formatChildAge(p.birth_date)} • {p.doses_count || 0} doses
                    </p>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => openCreateProfile()}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-dashed border-border hover:border-teal-500/60 hover:bg-teal-500/5 text-xs font-bold text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Adicionar Criança
            </button>
          </div>
        )}

        {/* HERO DIGITAL DA CARTEIRINHA */}
        {activeProfile && plan && (
          <>
            <Card className="overflow-hidden border-b-[3px] border-teal-600/30 shadow-md">
              <div
                className="p-5 sm:p-6 text-white relative overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${activeProfile.avatar_color || '#0d9488'} 0%, #0e7490 55%, #0369a1 100%)`,
                }}
              >
                <div className="absolute -right-12 -top-12 w-60 h-60 rounded-full bg-white/10 blur-2xl pointer-events-none" />
                <div className="absolute left-1/3 -bottom-16 w-52 h-52 rounded-full bg-black/10 blur-2xl pointer-events-none" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="flex items-start sm:items-center gap-4">
                    <RadialProgress percentage={plan.stats.upToAgeCoveragePct} label="p/ idade" />
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase tracking-wider">
                          <ShieldCheck className="w-3 h-3" /> Caderneta PNI / SUS
                        </span>
                        {activeProfile.blood_type && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/30 border border-white/25 text-[10px] font-extrabold">
                            <Droplets className="w-3 h-3" /> {activeProfile.blood_type}
                          </span>
                        )}
                        {activeProfile.allergies && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/30 border border-amber-200/40 text-[10px] font-extrabold">
                            <AlertTriangle className="w-3 h-3" /> Alergia: {activeProfile.allergies}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <h2 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                          {activeProfile.name}
                        </h2>
                        <button
                          type="button"
                          onClick={() => openEditProfile(activeProfile)}
                          title="Editar dados da criança"
                          className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer print:hidden"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/90 font-medium">
                        <span>🎂 Nasc.: <strong>{formatDateBR(activeProfile.birth_date)}</strong> ({plan.ageFormatted})</span>
                        {activeProfile.cns_sus && <span>🪪 CNS/SUS: <strong>{activeProfile.cns_sus}</strong></span>}
                        {activeProfile.pediatrician_name && (
                          <span className="inline-flex items-center gap-1">
                            <Stethoscope className="w-3.5 h-3.5" /> {activeProfile.pediatrician_name}
                          </span>
                        )}
                      </div>

                      {/* Barra de progresso total do calendário */}
                      <div className="pt-1.5 max-w-md">
                        <div className="flex items-center justify-between text-[11px] text-white/85 font-semibold mb-1">
                          <span>Esquema completo do calendário</span>
                          <span className="tabular-nums font-extrabold">
                            {plan.stats.appliedPni} / {plan.stats.totalPni} doses PNI ({plan.stats.overallPct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-black/20 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-white transition-all duration-700"
                            style={{ width: `${plan.stats.overallPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Ações Rápidas */}
                  <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <Button
                      size="sm"
                      onClick={() => openBatchModal()}
                      className="bg-white text-teal-900 hover:bg-teal-50 font-extrabold gap-1.5 shadow-sm"
                    >
                      <ListChecks className="w-4 h-4" /> Registrar Visita em Lote
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openRegisterExtraDose()}
                      className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold gap-1.5"
                    >
                      <Plus className="w-4 h-4" /> Vacina Extra / Privada
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={copyWhatsAppSummary}
                      className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold gap-1.5"
                      title="Copiar resumo completo para enviar no WhatsApp ou ao pediatra"
                    >
                      <Copy className="w-3.5 h-3.5" /> Resumo
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => window.print()}
                      className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold gap-1.5"
                      title="Imprimir ou salvar em PDF"
                    >
                      <Printer className="w-3.5 h-3.5" /> Imprimir
                    </Button>
                  </div>
                </div>
              </div>

              {/* 4 KPIs TÁTEIS */}
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border bg-card">
                <div className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Aplicadas</p>
                    <p className="text-xl font-black tabular-nums leading-tight">{plan.stats.appliedTotal}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {plan.extraDoses.length > 0 ? `${plan.stats.appliedPni} PNI + ${plan.extraDoses.length} extras` : 'registradas na carteira'}
                    </p>
                  </div>
                </div>

                <div className={cn('p-4 flex items-center gap-3', plan.stats.overdueCount > 0 && 'bg-rose-500/5')}>
                  <div
                    className={cn(
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                      plan.stats.overdueCount > 0
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    )}
                  >
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Em Atraso</p>
                    <p
                      className={cn(
                        'text-xl font-black tabular-nums leading-tight',
                        plan.stats.overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                      )}
                    >
                      {plan.stats.overdueCount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {plan.stats.overdueCount > 0 ? 'regularizar na UBS' : 'tudo em dia! 🎉'}
                    </p>
                  </div>
                </div>

                <div className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Próx. 30 dias</p>
                    <p className="text-xl font-black tabular-nums leading-tight">{plan.stats.dueSoonCount}</p>
                    <p className="text-[11px] text-muted-foreground">doses para agendar</p>
                  </div>
                </div>

                <div className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <CalendarClock className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Próxima Ida</p>
                    {plan.stats.nextVisit ? (
                      <>
                        <p className="text-base font-black tabular-nums leading-tight truncate">
                          {plan.stats.nextVisit.urgency === 'overdue'
                            ? 'O quanto antes'
                            : formatDateBR(plan.stats.nextVisit.date)}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {plan.stats.nextVisit.doses.length}{' '}
                          {plan.stats.nextVisit.doses.length === 1 ? 'vacina' : 'vacinas'} •{' '}
                          {plan.stats.nextVisit.urgency === 'overdue'
                            ? 'em atraso'
                            : formatRelativeDaysBR(plan.stats.nextVisit.daysUntil)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-base font-black text-emerald-600 leading-tight">Completo!</p>
                        <p className="text-[11px] text-muted-foreground">Esquema concluído</p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            {/* BANNER DESTAQUE DA PRÓXIMA VISITA RECOMENDADA */}
            {plan.stats.nextVisit && (
              <Card
                className={cn(
                  'border-b-[3px] shadow-xs print:hidden',
                  plan.stats.nextVisit.urgency === 'overdue'
                    ? 'border-rose-500/40 bg-rose-500/[0.04]'
                    : plan.stats.nextVisit.urgency === 'due_soon'
                      ? 'border-amber-500/40 bg-amber-500/[0.04]'
                      : 'border-sky-500/35 bg-sky-500/[0.03]'
                )}
              >
                <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        className={cn(
                          'font-extrabold text-[11px] gap-1',
                          plan.stats.nextVisit.urgency === 'overdue'
                            ? 'bg-rose-600 text-white'
                            : plan.stats.nextVisit.urgency === 'due_soon'
                              ? 'bg-amber-500 text-amber-950'
                              : 'bg-sky-600 text-white'
                        )}
                      >
                        <Sparkles className="w-3 h-3" />
                        {plan.stats.nextVisit.urgency === 'overdue'
                          ? 'Atenção • Próxima Ação'
                          : `Próxima Visita • ${formatDateBR(plan.stats.nextVisit.date)}`}
                      </Badge>
                      <span className="text-sm font-extrabold text-foreground">
                        {plan.stats.nextVisit.title}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        ({plan.stats.nextVisit.subtitle})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {plan.stats.nextVisit.doses.map((d) => (
                        <span
                          key={d.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-card border border-border text-xs font-semibold shadow-2xs"
                        >
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.accent }} />
                          <span>{d.shortName}</span>
                          <span className="text-[10px] text-muted-foreground font-bold">({d.doseLabel})</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {plan.stats.nextVisit.doses.some((d) => !d.isExtra) && (
                      <Button
                        size="sm"
                        onClick={() =>
                          openBatchModal(
                            plan.stats.nextVisit!.doses
                              .filter((d) => d.scheduleCode)
                              .map((d) => d.scheduleCode!)
                          )
                        }
                        className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
                      >
                        <Check className="w-4 h-4" /> Registrar Visita
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => scheduleCalendarMutation.mutate(plan.stats.nextVisit!)}
                      disabled={scheduleCalendarMutation.isPending}
                      className="gap-1.5 font-bold"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-teal-600" /> Agenda CasaPlan
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openGoogleCalendarVisit(plan.stats.nextVisit!)}
                      className="gap-1.5 font-bold"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-sky-600" /> Google Calendar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* ABAS PRINCIPAIS */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <TabsList className="flex overflow-x-auto no-scrollbar sm:inline-grid sm:grid-cols-4 h-auto gap-1 p-1">
                  <TabsTrigger value="schedule" className="gap-1.5 py-2 text-xs font-bold">
                    <CalendarClock className="w-4 h-4" /> Próximas & Agenda
                    {plan.plannedVisits.length > 0 && (
                      <Badge variant="secondary" className="ml-0.5 text-[10px] px-1.5 py-0 h-4">
                        {plan.plannedVisits.length}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="booklet" className="gap-1.5 py-2 text-xs font-bold">
                    <BookOpen className="w-4 h-4" /> Caderneta PNI
                  </TabsTrigger>
                  <TabsTrigger value="series" className="gap-1.5 py-2 text-xs font-bold">
                    <Layers className="w-4 h-4" /> Esquemas por Vacina
                  </TabsTrigger>
                  <TabsTrigger value="history" className="gap-1.5 py-2 text-xs font-bold">
                    <History className="w-4 h-4" /> Histórico & Extras ({doses.length})
                  </TabsTrigger>
                </TabsList>

                <div className="flex items-center gap-3 self-end sm:self-auto">
                  <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer select-none">
                    <Switch checked={includePreadolescent} onCheckedChange={setIncludePreadolescent} />
                    <span>Incluir 9 a 14 anos (HPV/Dengue/ACWY)</span>
                  </label>
                </div>
              </div>

              {/* ==================== ABA 1: PRÓXIMAS & AGENDA AUTOMÁTICA ==================== */}
              <TabsContent value="schedule" className="space-y-4">
                {plan.plannedVisits.length === 0 ? (
                  <Card className="border-b-[3px] border-emerald-500/30">
                    <CardContent className="p-10 text-center space-y-2">
                      <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                      <h3 className="text-lg font-black">Todas as vacinas do calendário estão em dia!</h3>
                      <p className="text-sm text-muted-foreground max-w-md mx-auto">
                        Parabéns! Não há nenhuma dose pendente ou em atraso no esquema selecionado para {activeProfile.name}.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {plan.plannedVisits.map((visit) => {
                      const isOverdue = visit.urgency === 'overdue';
                      const isSoon = visit.urgency === 'due_soon';

                      return (
                        <Card
                          key={visit.id}
                          className={cn(
                            'overflow-hidden border-b-[3px] transition-all',
                            isOverdue
                              ? 'border-rose-500/40'
                              : isSoon
                                ? 'border-amber-500/40'
                                : 'border-border'
                          )}
                        >
                          <div
                            className={cn(
                              'px-4 sm:px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                              isOverdue
                                ? 'bg-rose-500/10'
                                : isSoon
                                  ? 'bg-amber-500/10'
                                  : 'bg-muted/40'
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={cn(
                                  'px-3 py-2 rounded-xl text-center shrink-0 min-w-[82px] border',
                                  isOverdue
                                    ? 'bg-rose-600 text-white border-rose-700'
                                    : isSoon
                                      ? 'bg-amber-500 text-amber-950 border-amber-600/30'
                                      : 'bg-card text-foreground border-border'
                                )}
                              >
                                <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
                                  {isOverdue ? 'Atraso' : 'Data'}
                                </p>
                                <p className="text-xs sm:text-sm font-black tabular-nums leading-tight mt-0.5">
                                  {isOverdue ? 'Agora' : formatDateBR(visit.date)}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-extrabold text-foreground leading-tight">
                                  {visit.title}
                                </h3>
                                <p className="text-xs text-muted-foreground mt-0.5">{visit.subtitle}</p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                              {visit.doses.some((d) => !d.isExtra) && (
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    openBatchModal(
                                      visit.doses.filter((d) => d.scheduleCode).map((d) => d.scheduleCode!)
                                    )
                                  }
                                  className="bg-teal-600 hover:bg-teal-700 text-white h-8 text-xs font-bold gap-1.5"
                                >
                                  <ListChecks className="w-3.5 h-3.5" /> Registrar todas ({visit.doses.filter((d) => !d.isExtra).length})
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => scheduleCalendarMutation.mutate(visit)}
                                className="h-8 text-xs font-bold gap-1"
                              >
                                <CalendarPlus className="w-3.5 h-3.5 text-teal-600" /> Agenda
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openGoogleCalendarVisit(visit)}
                                className="h-8 text-xs font-bold gap-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-sky-600" /> Google
                              </Button>
                            </div>
                          </div>

                          <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                            {visit.doses.map((dose) => {
                              const fullComputed = dose.scheduleCode
                                ? plan.items.find((i) => i.schedule.code === dose.scheduleCode)
                                : null;

                              return (
                                <div
                                  key={dose.id}
                                  className="p-3.5 rounded-xl border bg-background/60 hover:bg-card transition-colors flex flex-col justify-between gap-2.5 relative overflow-hidden"
                                >
                                  <div
                                    className="absolute left-0 top-0 bottom-0 w-1"
                                    style={{ backgroundColor: dose.accent }}
                                  />
                                  <div className="pl-2 space-y-1.5">
                                    <div className="flex items-start justify-between gap-2">
                                      <div>
                                        <p className="text-sm font-extrabold text-foreground leading-tight">
                                          {dose.vaccineName}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                          <Badge variant="secondary" className="text-[10px] font-bold">
                                            {dose.doseLabel}
                                          </Badge>
                                          <Badge variant="outline" className="text-[10px]">
                                            {dose.milestoneLabel}
                                          </Badge>
                                          {fullComputed?.wasRecalculatedByInterval && (
                                            <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30 text-[10px] gap-1">
                                              <Sparkles className="w-2.5 h-2.5" /> Intervalo recalculado
                                            </Badge>
                                          )}
                                        </div>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <p className="text-xs font-black tabular-nums">
                                          {formatDateBR(dose.scheduledDate)}
                                        </p>
                                        <p
                                          className={cn(
                                            'text-[10px] font-bold',
                                            dose.status === 'overdue'
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : dose.status === 'due_soon'
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : 'text-muted-foreground'
                                          )}
                                        >
                                          {formatRelativeDaysBR(dose.daysUntilDue)}
                                        </p>
                                      </div>
                                    </div>

                                    <p className="text-[11px] text-muted-foreground leading-snug">
                                      <strong className="text-foreground/80">Previne:</strong> {dose.diseasesPrevented}
                                    </p>
                                    <p className="text-[11px] text-teal-700 dark:text-teal-400 font-medium flex items-start gap-1">
                                      <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span>{dose.dateReason}</span>
                                    </p>
                                  </div>

                                  <div className="pl-2 pt-1 flex items-center justify-end gap-2 border-t border-border/50 print:hidden">
                                    {fullComputed ? (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => openRegisterPniDose(fullComputed)}
                                        className="h-7 text-xs font-bold gap-1 border-teal-500/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Marcar como tomada
                                      </Button>
                                    ) : (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                          setDoseContextItem(null);
                                          setDoseForm({
                                            ...EMPTY_DOSE_FORM,
                                            vaccine_name: dose.vaccineName,
                                            dose_label: 'Reforço / Próxima dose',
                                            applied_date: getTodayDateOnly(),
                                          });
                                          setDoseOpen(true);
                                        }}
                                        className="h-7 text-xs font-bold gap-1"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Registrar reforço
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              {/* ==================== ABA 2: CADERNETA COMPLETA POR IDADE (PNI) ==================== */}
              <TabsContent value="booklet" className="space-y-4">
                {/* Barra de Filtro & Busca */}
                <Card className="print:hidden">
                  <CardContent className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar por vacina ou doença (ex: meningite, sarampo, pólio)..."
                        className="pl-9 h-9 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: `Todas (${plan.items.length})` },
                          { id: 'applied', label: `Aplicadas (${plan.stats.appliedPni})` },
                          { id: 'overdue', label: `Em atraso (${plan.stats.overdueCount})` },
                          { id: 'due_soon', label: `Próximas (${plan.stats.dueSoonCount})` },
                          { id: 'upcoming', label: `Previstas (${plan.stats.upcomingCount})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setStatusFilter(f.id)}
                          className={cn(
                            'px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border',
                            statusFilter === f.id
                              ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                              : 'bg-background text-muted-foreground hover:text-foreground border-border'
                          )}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Linha do Tempo por Idade */}
                <div className="space-y-5">
                  {filteredMilestones.map((milestone) => {
                    const allDone = milestone.appliedCount === milestone.totalCount && milestone.totalCount > 0;
                    const pendingCodes = milestone.items
                      .filter((i) => i.status !== 'applied')
                      .map((i) => i.schedule.code);

                    return (
                      <Card key={milestone.key} className="overflow-hidden border-b-[3px]">
                        <div className="px-4 sm:px-5 py-3.5 bg-muted/40 border-b flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div
                              className={cn(
                                'w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border',
                                allDone
                                  ? 'bg-emerald-600 text-white border-emerald-700'
                                  : milestone.overdueCount > 0
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30'
                              )}
                            >
                              {allDone ? <CheckCircle2 className="w-5 h-5" /> : milestone.key.toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-sm sm:text-base font-black text-foreground">
                                  {milestone.label}
                                </h3>
                                <Badge variant="outline" className="text-[10px] font-bold tabular-nums">
                                  Ref.: {formatDateBR(milestone.targetDate)}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">{milestone.subtitle}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <Badge
                              className={cn(
                                'font-extrabold text-xs tabular-nums',
                                allDone
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                  : 'bg-secondary text-secondary-foreground'
                              )}
                            >
                              {milestone.appliedCount}/{milestone.totalCount} concluídas
                            </Badge>
                            {pendingCodes.length > 1 && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openBatchModal(pendingCodes)}
                                className="h-7 text-[11px] font-bold gap-1 print:hidden"
                              >
                                <ListChecks className="w-3.5 h-3.5" /> Marcar marco
                              </Button>
                            )}
                          </div>
                        </div>

                        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {milestone.items.map((item) => {
                            const rec = item.record;
                            return (
                              <div
                                key={item.schedule.code}
                                className={cn(
                                  'rounded-2xl border p-4 flex flex-col justify-between gap-3 relative overflow-hidden transition-all',
                                  item.status === 'applied'
                                    ? 'bg-emerald-500/[0.03] border-emerald-500/30'
                                    : item.status === 'overdue'
                                      ? 'bg-rose-500/[0.03] border-rose-500/35'
                                      : 'bg-card border-border hover:border-teal-500/40'
                                )}
                              >
                                <div
                                  className="absolute left-0 top-0 bottom-0 w-1.5"
                                  style={{ backgroundColor: item.schedule.accent }}
                                />

                                <div className="pl-2 space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <h4 className="text-sm font-extrabold text-foreground leading-snug">
                                        {item.schedule.vaccineName}
                                      </h4>
                                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                        <Badge variant="secondary" className="text-[10px] font-bold">
                                          {item.schedule.doseLabel}
                                        </Badge>
                                        <Badge variant="outline" className="text-[10px]">
                                          Via {item.schedule.route}
                                        </Badge>
                                      </div>
                                    </div>
                                    {statusBadge(item.status)}
                                  </div>

                                  <p className="text-xs text-muted-foreground leading-relaxed">
                                    <strong className="text-foreground/80">Previne:</strong>{' '}
                                    {item.schedule.diseasesPrevented}
                                  </p>

                                  {/* CARIMBO DA CADERNETA QUANDO APLICADA */}
                                  {rec ? (
                                    <div className="rounded-xl bg-emerald-500/10 border border-dashed border-emerald-600/35 p-3 space-y-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                                          <ShieldCheck className="w-3.5 h-3.5" /> Aplicada em {formatDateBR(rec.applied_date)}
                                        </span>
                                        <Badge
                                          variant="outline"
                                          className={cn(
                                            'text-[10px] font-bold',
                                            rec.network_type === 'private'
                                              ? 'border-violet-500/40 text-violet-700 dark:text-violet-300 bg-violet-500/10'
                                              : 'border-teal-500/40 text-teal-700 dark:text-teal-300 bg-teal-500/10'
                                          )}
                                        >
                                          {rec.network_type === 'private' ? 'Rede Privada' : 'SUS'}
                                        </Badge>
                                      </div>

                                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-foreground/85">
                                        {rec.lot_number && (
                                          <span className="truncate">
                                            <strong>Lote:</strong> {rec.lot_number}
                                          </span>
                                        )}
                                        {rec.manufacturer && (
                                          <span className="truncate">
                                            <strong>Lab.:</strong> {rec.manufacturer}
                                          </span>
                                        )}
                                        {rec.location_name && (
                                          <span className="truncate col-span-2">
                                            <strong>Local:</strong> {rec.location_name}
                                          </span>
                                        )}
                                        {rec.professional_name && (
                                          <span className="truncate">
                                            <strong>Prof.:</strong> {rec.professional_name}
                                          </span>
                                        )}
                                        {rec.application_site && (
                                          <span className="truncate">
                                            <strong>Local apl.:</strong> {rec.application_site}
                                          </span>
                                        )}
                                        {rec.reactions && rec.reactions !== 'Sem reações' && (
                                          <span className="col-span-2 text-amber-700 dark:text-amber-300 font-medium">
                                            <strong>Reação:</strong> {rec.reactions}
                                          </span>
                                        )}
                                      </div>

                                      {rec.attachment_url && (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewPhotoUrl(rec.attachment_url!)}
                                          className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline pt-1 cursor-pointer"
                                        >
                                          <ImageIcon className="w-3.5 h-3.5" /> Ver foto do carimbo/etiqueta
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="rounded-xl bg-muted/50 border border-border/70 p-2.5 space-y-1">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-foreground">
                                          Data prevista: <span className="tabular-nums">{formatDateBR(item.scheduledDate)}</span>
                                        </span>
                                        <span
                                          className={cn(
                                            'text-[11px] font-bold',
                                            item.status === 'overdue'
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : item.status === 'due_soon'
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : 'text-muted-foreground'
                                          )}
                                        >
                                          {formatRelativeDaysBR(item.daysUntilDue)}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-muted-foreground leading-snug">
                                        {item.dateReason}
                                      </p>
                                    </div>
                                  )}

                                  <p className="text-[11px] text-muted-foreground/90 italic leading-snug">
                                    💡 {item.schedule.clinicalNote}
                                  </p>
                                </div>

                                <div className="pl-2 pt-2 border-t border-border/50 flex items-center justify-end gap-1.5 print:hidden">
                                  {rec ? (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => openRegisterPniDose(item)}
                                        className="h-7 text-xs gap-1"
                                      >
                                        <Pencil className="w-3 h-3" /> Editar
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={async () => {
                                          const ok = await confirmDialog({
                                            title: 'Remover registro de vacina?',
                                            description: `Isso apagará o registro de ${rec.vaccine_name} (${rec.dose_label}) e recalculará o cronograma.`,
                                            confirmText: 'Remover',
                                            variant: 'destructive',
                                          });
                                          if (ok) deleteDoseMutation.mutate(rec.id);
                                        }}
                                        className="h-7 text-xs gap-1 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                                      >
                                        <Trash2 className="w-3 h-3" /> Excluir
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      size="sm"
                                      onClick={() => openRegisterPniDose(item)}
                                      className="h-8 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
                                    >
                                      <Syringe className="w-3.5 h-3.5" /> Registrar Dose Tomada
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </TabsContent>

              {/* ==================== ABA 3: MATRIZ POR VACINA (ESQUEMAS VACINAIS) ==================== */}
              <TabsContent value="series" className="space-y-3.5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {plan.series.map((s) => {
                    const isComplete = s.appliedCount === s.totalCount;
                    return (
                      <Card key={s.groupId} className="overflow-hidden border-b-[3px]">
                        <CardHeader className="pb-3 pt-4 px-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-3.5 h-3.5 rounded-full shrink-0 ring-4 ring-black/5 dark:ring-white/10"
                                style={{ backgroundColor: s.accent }}
                              />
                              <div className="min-w-0">
                                <CardTitle className="text-sm font-black truncate">{s.groupName}</CardTitle>
                                <CardDescription className="text-[11px] line-clamp-1 mt-0.5">
                                  {s.diseasesPrevented}
                                </CardDescription>
                              </div>
                            </div>
                            <Badge
                              className={cn(
                                'text-[11px] font-extrabold tabular-nums shrink-0',
                                isComplete
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                  : 'bg-muted text-foreground'
                              )}
                            >
                              {s.appliedCount}/{s.totalCount}
                            </Badge>
                          </div>
                        </CardHeader>

                        <CardContent className="px-4 pb-4 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {s.doses.map((dose, idx) => (
                              <div key={dose.schedule.code} className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openRegisterPniDose(dose)}
                                  className={cn(
                                    'px-3 py-2 rounded-xl border text-left transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]',
                                    dose.status === 'applied'
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                                      : dose.status === 'overdue'
                                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-900 dark:text-rose-200'
                                        : dose.status === 'due_soon'
                                          ? 'bg-amber-500/10 border-amber-500/40 text-amber-900 dark:text-amber-200'
                                          : 'bg-muted/50 border-border text-foreground'
                                  )}
                                >
                                  <div className="flex items-center gap-1 text-[11px] font-extrabold">
                                    {dose.status === 'applied' ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    ) : dose.status === 'overdue' ? (
                                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                    ) : (
                                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                    )}
                                    <span>{dose.schedule.doseLabel}</span>
                                  </div>
                                  <p className="text-[10px] opacity-80 tabular-nums mt-0.5 font-semibold">
                                    {dose.record
                                      ? formatDateBR(dose.record.applied_date)
                                      : `${dose.schedule.milestoneLabel} • ${formatDateBR(dose.scheduledDate)}`}
                                  </p>
                                </button>
                                {idx < s.doses.length - 1 && (
                                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0" />
                                )}
                              </div>
                            ))}
                          </div>

                          {s.nextPending && (
                            <p className="text-[11px] text-muted-foreground bg-muted/40 rounded-lg px-2.5 py-1.5">
                              <strong>Próxima ({s.nextPending.schedule.doseLabel}):</strong>{' '}
                              {formatDateBR(s.nextPending.scheduledDate)} — {s.nextPending.dateReason}
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </TabsContent>

              {/* ==================== ABA 4: HISTÓRICO & VACINAS EXTRAS / REDE PRIVADA ==================== */}
              <TabsContent value="history" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: `Todas (${doses.length})` },
                        { id: 'sus', label: `SUS (${doses.filter((d) => d.network_type === 'sus').length})` },
                        { id: 'private', label: `Rede Privada (${doses.filter((d) => d.network_type === 'private').length})` },
                        { id: 'extra', label: `Extras / Fora PNI (${plan.extraDoses.length})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setHistoryFilter(f.id)}
                        className={cn(
                          'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                          historyFilter === f.id
                            ? 'bg-teal-600 text-white border-teal-700'
                            : 'bg-card text-muted-foreground hover:text-foreground border-border'
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    onClick={() => openRegisterExtraDose()}
                    className="bg-violet-600 hover:bg-violet-700 text-white font-bold gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Adicionar Vacina Extra / Privada
                  </Button>
                </div>

                {filteredHistory.length === 0 ? (
                  <Card>
                    <CardContent className="p-10 text-center space-y-2">
                      <Syringe className="w-10 h-10 text-muted-foreground/40 mx-auto" />
                      <p className="text-sm font-bold">Nenhuma vacina registrada neste filtro ainda</p>
                      <p className="text-xs text-muted-foreground">
                        Registre as doses na Caderneta PNI ou adicione vacinas extras/particulares (como Meningo B, Hexavalente ou Gripe Anual).
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {filteredHistory.map((d) => (
                      <Card key={d.id} className="border-b-[3px] overflow-hidden">
                        <CardContent className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h4 className="text-sm font-extrabold">{d.vaccine_name}</h4>
                                <Badge variant="secondary" className="text-[10px] font-bold">
                                  {d.dose_label}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                Aplicada em <strong className="text-foreground">{formatDateBR(d.applied_date)}</strong>
                                {d.next_due_date && (
                                  <> • Próx. dose: <strong className="text-teal-700 dark:text-teal-400">{formatDateBR(d.next_due_date)}</strong></>
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Badge
                                variant="outline"
                                className={cn(
                                  'text-[10px] font-bold',
                                  d.network_type === 'private'
                                    ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30'
                                    : 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30'
                                )}
                              >
                                {d.network_type === 'private' ? 'Privada' : 'SUS'}
                              </Badge>
                              {!d.schedule_code && (
                                <Badge variant="outline" className="text-[10px]">Extra</Badge>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-xs text-muted-foreground bg-muted/40 rounded-xl p-2.5">
                            <span><strong>Lote:</strong> {d.lot_number || '—'}</span>
                            <span><strong>Lab.:</strong> {d.manufacturer || '—'}</span>
                            <span className="col-span-2">
                              <Building2 className="w-3 h-3 inline mr-1" />
                              <strong>Local:</strong> {d.location_name || '—'}
                            </span>
                            {d.professional_name && (
                              <span><strong>Profissional:</strong> {d.professional_name}</span>
                            )}
                            {d.application_site && (
                              <span><strong>Via/Local:</strong> {d.application_site}</span>
                            )}
                            {d.reactions && (
                              <span className="col-span-2"><strong>Reações:</strong> {d.reactions}</span>
                            )}
                            {d.notes && (
                              <span className="col-span-2 italic">"{d.notes}"</span>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-1 print:hidden">
                            <div>
                              {d.attachment_url && (
                                <Button
                                  size="sm"
                                  variant="link"
                                  onClick={() => setPreviewPhotoUrl(d.attachment_url!)}
                                  className="h-7 px-0 text-xs text-teal-700 dark:text-teal-300 gap-1"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" /> Ver etiqueta/carimbo
                                </Button>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openRegisterExtraDose(d)}
                                className="h-7 text-xs gap-1"
                              >
                                <Pencil className="w-3 h-3" /> Editar
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={async () => {
                                  const ok = await confirmDialog({
                                    title: 'Excluir vacina do histórico?',
                                    description: `Remover "${d.vaccine_name} (${d.dose_label})" de ${activeProfile.name}?`,
                                    confirmText: 'Excluir',
                                    variant: 'destructive',
                                  });
                                  if (ok) deleteDoseMutation.mutate(d.id);
                                }}
                                className="h-7 text-xs text-rose-600 hover:bg-rose-500/10 gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> Excluir
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>

            {/* RODAPÉ DE REFERÊNCIA OFICIAL DO MINISTÉRIO DA SAÚDE */}
            <Card className="bg-muted/35 border-dashed">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-foreground">Referência Oficial:</strong> Esquemas vacinais baseados no{' '}
                    <strong>Calendário Nacional de Vacinação da Criança (PNI — Ministério da Saúde)</strong>. Sempre apresente a caderneta física na UBS ou ao pediatra para conferência clínica e atualização em campanhas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
                  <a
                    href={GOV_BR_CALENDARIO_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-card border border-border hover:border-teal-500/50 text-foreground font-bold transition-colors"
                  >
                    <ExternalLink className="w-3 h-3 text-teal-600" /> Portal Vacinação (gov.br)
                  </a>
                  <a
                    href={GOV_BR_CRIANCA_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-card border border-border hover:border-teal-500/50 text-foreground font-bold transition-colors"
                  >
                    <ExternalLink className="w-3 h-3 text-sky-600" /> Calendário Criança (MS)
                  </a>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {loadingDoses && activeProfile && (
          <p className="text-center text-xs text-muted-foreground py-4">Carregando registros da carteira...</p>
        )}
      </div>

      {/* ==================== MODAL: CADASTRAR / EDITAR CRIANÇA ==================== */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Baby className="w-5 h-5 text-teal-600" />
              {editingProfileId ? 'Editar Carteira da Criança' : 'Nova Carteira de Vacinação'}
            </DialogTitle>
            <DialogDescription>
              A data de nascimento é usada para calcular automaticamente todas as datas do Calendário Nacional PNI.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Nome completo / Apelido *</Label>
                <Input
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Laura, Miguel, Sofia..."
                />
              </div>

              <div className="space-y-1.5">
                <Label>Data de Nascimento *</Label>
                <Input
                  type="date"
                  value={profileForm.birth_date}
                  onChange={(e) => setProfileForm((p) => ({ ...p, birth_date: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Sexo</Label>
                <Select
                  value={profileForm.sex || 'none'}
                  onValueChange={(v) => setProfileForm((p) => ({ ...p, sex: v === 'none' ? '' : (v as 'F' | 'M' | 'O') }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Opcional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Não informado</SelectItem>
                    <SelectItem value="F">Feminino</SelectItem>
                    <SelectItem value="M">Masculino</SelectItem>
                    <SelectItem value="O">Outro</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Cartão SUS (CNS)</Label>
                <Input
                  value={profileForm.cns_sus}
                  onChange={(e) => setProfileForm((p) => ({ ...p, cns_sus: e.target.value }))}
                  placeholder="000 0000 0000 0000"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Tipo Sanguíneo</Label>
                <Select
                  value={profileForm.blood_type || 'Não informado'}
                  onValueChange={(v) => setProfileForm((p) => ({ ...p, blood_type: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {BLOOD_TYPES.map((bt) => (
                      <SelectItem key={bt} value={bt}>{bt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Pediatra</Label>
                <Input
                  value={profileForm.pediatrician_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, pediatrician_name: e.target.value }))}
                  placeholder="Ex: Dra. Camila"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Alergias / Observação Médica</Label>
                <Input
                  value={profileForm.allergies}
                  onChange={(e) => setProfileForm((p) => ({ ...p, allergies: e.target.value }))}
                  placeholder="Ex: Ovo, dipirona, nenhuma..."
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Cor da Carteirinha</Label>
              <div className="flex items-center gap-2">
                {PROFILE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setProfileForm((p) => ({ ...p, avatar_color: color }))}
                    className={cn(
                      'w-8 h-8 rounded-full transition-transform cursor-pointer',
                      profileForm.avatar_color === color && 'ring-2 ring-offset-2 ring-foreground scale-110'
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Observações Gerais</Label>
              <Textarea
                rows={2}
                value={profileForm.notes}
                onChange={(e) => setProfileForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Ex: Prematuridade, UBS de referência, plano de saúde..."
              />
            </div>
          </div>

          <DialogFooter className="flex-row justify-between sm:justify-between gap-2">
            <div>
              {editingProfileId && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-rose-600 hover:bg-rose-500/10"
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: 'Excluir esta carteira?',
                      description: `Todos os registros de vacinas de ${profileForm.name} também serão removidos.`,
                      confirmText: 'Excluir',
                      variant: 'destructive',
                    });
                    if (ok) {
                      deleteProfileMutation.mutate(editingProfileId);
                      setProfileOpen(false);
                    }
                  }}
                >
                  <Trash2 className="w-4 h-4 mr-1" /> Excluir
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setProfileOpen(false)}>Cancelar</Button>
              <Button
                onClick={() => saveProfileMutation.mutate()}
                disabled={!profileForm.name.trim() || !profileForm.birth_date || saveProfileMutation.isPending}
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
              >
                {saveProfileMutation.isPending ? 'Salvando...' : 'Salvar Carteira'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: REGISTRAR / EDITAR VACINA ==================== */}
      <Dialog open={doseOpen} onOpenChange={setDoseOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Syringe className="w-5 h-5 text-teal-600" />
              {doseForm.id
                ? 'Editar Registro de Vacina'
                : doseContextItem
                  ? `Registrar ${doseContextItem.shortName} (${doseContextItem.doseLabel})`
                  : 'Registrar Vacina Extra / Rede Privada'}
            </DialogTitle>
            <DialogDescription>
              {doseContextItem
                ? `Marco: ${doseContextItem.milestoneLabel} • Previne: ${doseContextItem.diseasesPrevented}`
                : 'Cadastre vacinas de clínicas particulares ou campanhas anuais (Meningo B, Hexavalente, Gripe, Dengue, etc.).'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* Atalhos rápidos para vacinas extras/privadas */}
            {!doseContextItem && !doseForm.id && (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Atalhos comuns (Rede Privada / Campanhas):</Label>
                <div className="flex flex-wrap gap-1.5">
                  {EXTRA_VACCINE_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setDoseForm((prev) => ({
                          ...prev,
                          vaccine_name: preset.name,
                          dose_label: preset.dose,
                          network_type: preset.network,
                          next_due_date: addDaysDateOnly(prev.applied_date || getTodayDateOnly(), preset.defaultIntervalDays),
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-muted hover:bg-teal-500/15 hover:text-teal-800 dark:hover:text-teal-300 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      + {preset.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Vacina *</Label>
                <Input
                  value={doseForm.vaccine_name}
                  onChange={(e) => setDoseForm((p) => ({ ...p, vaccine_name: e.target.value }))}
                  placeholder="Ex: Penta, Meningocócica B..."
                />
              </div>

              <div className="space-y-1.5">
                <Label>Dose *</Label>
                <Input
                  value={doseForm.dose_label}
                  onChange={(e) => setDoseForm((p) => ({ ...p, dose_label: e.target.value }))}
                  placeholder="Ex: 1ª dose, Reforço, Dose única"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Data da Aplicação *</Label>
                <Input
                  type="date"
                  value={doseForm.applied_date}
                  onChange={(e) => setDoseForm((p) => ({ ...p, applied_date: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Rede / Origem</Label>
                <Select
                  value={doseForm.network_type}
                  onValueChange={(v) => setDoseForm((p) => ({ ...p, network_type: v as 'sus' | 'private' }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sus">SUS (Posto / UBS)</SelectItem>
                    <SelectItem value="private">Rede Privada (Clínica)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Número do Lote</Label>
                <Input
                  value={doseForm.lot_number}
                  onChange={(e) => setDoseForm((p) => ({ ...p, lot_number: e.target.value }))}
                  placeholder="Ex: 240182B"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Laboratório / Fabricante</Label>
                <Input
                  value={doseForm.manufacturer}
                  onChange={(e) => setDoseForm((p) => ({ ...p, manufacturer: e.target.value }))}
                  placeholder="Ex: Fiocruz, Butantan, GSK, Sanofi..."
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {QUICK_MANUFACTURERS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDoseForm((p) => ({ ...p, manufacturer: m }))}
                      className="px-2 py-0.5 rounded-md bg-muted/80 hover:bg-muted text-[10px] font-semibold cursor-pointer"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Local (UBS / Posto / Clínica)</Label>
                <Input
                  value={doseForm.location_name}
                  onChange={(e) => setDoseForm((p) => ({ ...p, location_name: e.target.value }))}
                  placeholder="Ex: UBS Centro, Clínica Vacinar"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Profissional / Coren</Label>
                <Input
                  value={doseForm.professional_name}
                  onChange={(e) => setDoseForm((p) => ({ ...p, professional_name: e.target.value }))}
                  placeholder="Nome do vacinador"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Local de Aplicação / Via</Label>
                <Input
                  value={doseForm.application_site}
                  onChange={(e) => setDoseForm((p) => ({ ...p, application_site: e.target.value }))}
                  placeholder="Ex: Coxa esquerda, Braço direito, Via oral"
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {QUICK_SITES.map((site) => (
                    <button
                      key={site}
                      type="button"
                      onClick={() => setDoseForm((p) => ({ ...p, application_site: site }))}
                      className="px-2 py-0.5 rounded-md bg-muted/80 hover:bg-muted text-[10px] font-semibold cursor-pointer"
                    >
                      {site}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Reações Pós-Vacinais</Label>
                <Input
                  value={doseForm.reactions}
                  onChange={(e) => setDoseForm((p) => ({ ...p, reactions: e.target.value }))}
                  placeholder="Ex: Sem reações, febre leve à noite..."
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {QUICK_REACTIONS.map((rx) => (
                    <button
                      key={rx}
                      type="button"
                      onClick={() => setDoseForm((p) => ({ ...p, reactions: rx }))}
                      className="px-2 py-0.5 rounded-md bg-muted/80 hover:bg-muted text-[10px] font-semibold cursor-pointer"
                    >
                      {rx}
                    </button>
                  ))}
                </div>
              </div>

              {/* Próxima dose manual (para vacinas extras/particulares) */}
              {!doseForm.schedule_code && (
                <div className="space-y-1.5 sm:col-span-2 p-3 rounded-xl bg-violet-500/5 border border-violet-500/20">
                  <Label className="text-xs font-bold text-violet-800 dark:text-violet-300">
                    Próxima dose / reforço desta vacina extra (opcional)
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="date"
                      value={doseForm.next_due_date}
                      onChange={(e) => setDoseForm((p) => ({ ...p, next_due_date: e.target.value }))}
                      className="w-44 h-8 text-xs"
                    />
                    {[
                      { label: '+30d', days: 30 },
                      { label: '+60d', days: 60 },
                      { label: '+90d', days: 90 },
                      { label: '+6m', days: 180 },
                      { label: '+1 ano', days: 365 },
                    ].map((opt) => (
                      <Button
                        key={opt.label}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs px-2.5"
                        onClick={() =>
                          setDoseForm((p) => ({
                            ...p,
                            next_due_date: addDaysDateOnly(p.applied_date || getTodayDateOnly(), opt.days),
                          }))
                        }
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {/* Foto da Etiqueta / Carimbo */}
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Foto da Etiqueta / Carimbo da Caderneta (opcional)</Label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-input bg-background hover:bg-muted text-xs font-bold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-teal-600" />
                    <span>{uploadingPhoto ? 'Enviando...' : doseForm.attachment_url ? 'Trocar foto' : 'Anexar foto'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleUploadPhoto} disabled={uploadingPhoto} />
                  </label>
                  {doseForm.attachment_url && (
                    <button
                      type="button"
                      onClick={() => setPreviewPhotoUrl(doseForm.attachment_url)}
                      className="text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> Visualizar anexo
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Observações</Label>
                <Textarea
                  rows={2}
                  value={doseForm.notes}
                  onChange={(e) => setDoseForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Observações extras sobre esta aplicação..."
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDoseOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => saveDoseMutation.mutate()}
              disabled={
                !doseForm.vaccine_name.trim() ||
                !doseForm.dose_label.trim() ||
                !doseForm.applied_date ||
                saveDoseMutation.isPending
              }
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              {saveDoseMutation.isPending ? 'Salvando...' : 'Salvar Registro'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: REGISTRAR VISITA EM LOTE ==================== */}
      <Dialog open={batchOpen} onOpenChange={setBatchOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-teal-600" />
              Registrar Visita à UBS / Clínica em Lote
            </DialogTitle>
            <DialogDescription>
              Marque todas as vacinas que {activeProfile?.name} tomou na mesma visita. As datas das próximas doses serão recalculadas automaticamente!
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/40 border">
              <div className="space-y-1">
                <Label className="text-xs">Data da Visita *</Label>
                <Input type="date" value={batchDate} onChange={(e) => setBatchDate(e.target.value)} className="h-9" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Rede</Label>
                <Select value={batchNetwork} onValueChange={(v) => setBatchNetwork(v as 'sus' | 'private')}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sus">SUS (Posto / UBS)</SelectItem>
                    <SelectItem value="private">Rede Privada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Local (UBS / Clínica)</Label>
                <Input
                  value={batchLocation}
                  onChange={(e) => setBatchLocation(e.target.value)}
                  placeholder="Ex: UBS Jardim Flores"
                  className="h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Profissional</Label>
                <Input
                  value={batchProfessional}
                  onChange={(e) => setBatchProfessional(e.target.value)}
                  placeholder="Nome do vacinador"
                  className="h-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Selecione as vacinas aplicadas ({batchRows.filter((r) => r.selected).length} selecionadas)
                </Label>
              </div>
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {batchRows.map((row, idx) => (
                  <div
                    key={row.schedule_code}
                    className={cn(
                      'p-3 rounded-xl border transition-colors space-y-2',
                      row.selected ? 'bg-teal-500/10 border-teal-500/40' : 'bg-card border-border/80'
                    )}
                  >
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, selected: e.target.checked } : r))
                            )
                          }
                          className="w-4 h-4 accent-teal-600 rounded"
                        />
                        <div>
                          <p className="text-xs font-extrabold">{row.vaccine_name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {row.dose_label} • {row.milestone_label}
                          </p>
                        </div>
                      </div>
                    </label>

                    {row.selected && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
                        <Input
                          value={row.lot_number}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, lot_number: e.target.value } : r))
                            )
                          }
                          placeholder="Lote (opcional)"
                          className="h-8 text-xs bg-background"
                        />
                        <Input
                          value={row.manufacturer}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, manufacturer: e.target.value } : r))
                            )
                          }
                          placeholder="Fabricante (opcional)"
                          className="h-8 text-xs bg-background"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Observações da visita</Label>
              <Input
                value={batchNotes}
                onChange={(e) => setBatchNotes(e.target.value)}
                placeholder="Ex: Criança reagiu bem, sem febre..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => batchSaveMutation.mutate()}
              disabled={batchRows.filter((r) => r.selected).length === 0 || !batchDate || batchSaveMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              {batchSaveMutation.isPending
                ? 'Salvando...'
                : `Registrar ${batchRows.filter((r) => r.selected).length} Vacina(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: PREVIEW FOTO ETIQUETA ==================== */}
      <Dialog open={Boolean(previewPhotoUrl)} onOpenChange={(o) => !o && setPreviewPhotoUrl(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Foto do Carimbo / Etiqueta da Vacina</DialogTitle>
          </DialogHeader>
          {previewPhotoUrl && (
            <div className="rounded-xl overflow-hidden border bg-muted/40">
              <img src={previewPhotoUrl} alt="Etiqueta da vacina" className="w-full max-h-[65vh] object-contain" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
