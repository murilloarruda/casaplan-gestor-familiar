import { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  HeartPulse,
  Syringe,
  Clock,
  FileText,
  Pill,
  Ruler,
  ShieldAlert,
  Plus,
  Pencil,
  Trash2,
  Baby,
  User,
  PawPrint,
  Droplets,
  AlertTriangle,
  Stethoscope,
  CreditCard,
  Copy,
  Printer,
  CalendarCheck2,
  RefreshCw,
  Dumbbell,
  Thermometer,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR, getInitials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { formatChildAge } from '@/lib/vaccines-pni';
import type { HealthProfile, TimelineEvent, HealthExam, HealthMedication } from '@/lib/health-standards';
import { HealthTimelinePanel } from '@/components/health/HealthTimelinePanel';
import { HealthExamsPanel } from '@/components/health/HealthExamsPanel';
import { HealthMedsVitalsPanel } from '@/components/health/HealthMedsVitalsPanel';
import { HealthGrowthCheckupsPanel } from '@/components/health/HealthGrowthCheckupsPanel';
import { HealthBodyFitnessPanel } from '@/components/health/HealthBodyFitnessPanel';
import { QuickMedicalCardModal } from '@/components/health/QuickMedicalCardModal';
import { GrowthAndCabinetPanel } from '@/components/health/GrowthAndCabinetPanel';

const VaccinesPage = lazy(() => import('@/pages/VaccinesPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const PROFILE_COLORS = ['#0d9488', '#0284c7', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#2563eb'];
const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Não informado'];

const TYPE_META = {
  child: { label: 'Criança', icon: Baby },
  adult: { label: 'Adulto', icon: User },
  pet: { label: 'Pet', icon: PawPrint },
} as const;

export default function HealthHubPage() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlTab = searchParams.get('tab') || '';

  const [cabinetView, setCabinetView] = useState<boolean>(() => urlTab === 'farmacinha');
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [memberTab, setMemberTab] = useState<string>(() => {
    if (urlTab === 'vacinas') return 'vacinas';
    if (urlTab === 'corpo') return 'corpo';
    if (urlTab === 'meds') return 'meds';
    if (urlTab === 'febre' || urlTab === 'sintomas' || urlTab === 'vitais') return 'sintomas';
    if (urlTab === 'crescimento' || urlTab === 'checkups') return 'crescimento';
    if (urlTab === 'exames') return 'exames';
    if (urlTab === 'timeline') return 'timeline';
    return 'timeline';
  });

  useEffect(() => {
    if (urlTab === 'farmacinha') {
      setCabinetView(true);
      return;
    }
    if (urlTab === 'vacinas') { setCabinetView(false); setMemberTab('vacinas'); }
    else if (urlTab === 'corpo') { setCabinetView(false); setMemberTab('corpo'); }
    else if (urlTab === 'meds') { setCabinetView(false); setMemberTab('meds'); }
    else if (urlTab === 'febre' || urlTab === 'sintomas' || urlTab === 'vitais') { setCabinetView(false); setMemberTab('sintomas'); }
    else if (urlTab === 'crescimento' || urlTab === 'checkups') { setCabinetView(false); setMemberTab('crescimento'); }
    else if (urlTab === 'exames') { setCabinetView(false); setMemberTab('exames'); }
    else if (urlTab === 'timeline') { setCabinetView(false); setMemberTab('timeline'); }
  }, [urlTab, searchParams]);

  // Modal Criar/Editar Perfil de Saúde
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    name: '',
    birth_date: '',
    sex: '' as '' | 'F' | 'M' | 'O',
    profile_type: 'child' as 'child' | 'adult' | 'pet',
    cns_sus: '',
    blood_type: '',
    pediatrician_name: '',
    allergies: '',
    health_plan: '',
    health_plan_card: '',
    emergency_contact: '',
    avatar_color: '#0d9488',
    notes: '',
  });

  // Modal Dossiê da Consulta & Ficha Rápida S.O.S.
  const [dossierOpen, setDossierOpen] = useState(false);
  const [quickCardOpen, setQuickCardOpen] = useState(false);

  const { data: profilesData, isLoading: loadingProfiles } = useQuery({
    queryKey: ['vaccine-profiles'],
    queryFn: () => api.get<{ profiles: HealthProfile[] }>('/api/vaccines/profiles'),
  });

  const { data: membersData } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Array<{ id: string; name: string; color?: string; role?: string }> }>('/api/members'),
  });

  const { data: healthPulse } = useQuery({
    queryKey: ['health-dashboard-pulse'],
    queryFn: () =>
      api.get<{
        vaccines: Array<{ profile_id: string; name: string; overdue_count: number; due_soon_count: number }>;
        activeFever: Array<{ id: string; patient_name: string }>;
        cabinetAlerts: Array<{ id: string; name: string }>;
        checkupAlerts?: Array<{ id: string; profile_id?: string; profile_name: string }>;
        lowContinuousMeds?: Array<{ id: string; profile_id?: string; profile_name: string }>;
      }>('/api/health/dashboard-pulse'),
  });

  const profiles = profilesData?.profiles || [];
  const familyMembers = (membersData?.members || []).filter((m) => m.role !== 'tablet');

  const pendingByProfile = useMemo(() => {
    const map: Record<string, { vaccines: number; fever: number; meds: number; checkups: number; total: number }> = {};
    for (const p of profiles) {
      const pName = (p.name || '').trim().toLowerCase();
      const vac = (healthPulse?.vaccines || []).find((v) => v.profile_id === p.id);
      const vaccines = (vac?.overdue_count || 0) + (vac?.due_soon_count || 0);
      const fever = (healthPulse?.activeFever || []).filter(
        (f) => (f.patient_name || '').trim().toLowerCase() === pName
      ).length;
      const meds = (healthPulse?.lowContinuousMeds || []).filter(
        (m) => (m.profile_id ? m.profile_id === p.id : (m.profile_name || '').trim().toLowerCase() === pName)
      ).length;
      const checkups = (healthPulse?.checkupAlerts || []).filter(
        (c) => (c.profile_id ? c.profile_id === p.id : (c.profile_name || '').trim().toLowerCase() === pName)
      ).length;
      map[p.id] = { vaccines, fever, meds, checkups, total: vaccines + fever + meds + checkups };
    }
    return map;
  }, [profiles, healthPulse]);

  const cabinetAlertsCount = healthPulse?.cabinetAlerts?.length || 0;

  useEffect(() => {
    if (profiles.length === 0) {
      setSelectedProfileId('');
      return;
    }
    if (urlTab === 'vacinas') {
      const current = profiles.find((p) => p.id === selectedProfileId);
      if (!current || (current.profile_type || 'child') !== 'child') {
        const firstChild = profiles.find((p) => (p.profile_type || 'child') === 'child');
        if (firstChild) {
          setSelectedProfileId(firstChild.id);
          setMemberTab('vacinas');
          return;
        }
      }
    }
    if (urlTab === 'corpo') {
      const current = profiles.find((p) => p.id === selectedProfileId);
      if (!current || current.profile_type !== 'adult') {
        const firstAdult = profiles.find((p) => p.profile_type === 'adult');
        if (firstAdult) {
          setSelectedProfileId(firstAdult.id);
          setMemberTab('corpo');
          return;
        }
      }
    }
    if (!selectedProfileId || !profiles.some((p) => p.id === selectedProfileId)) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles, selectedProfileId, urlTab]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  // Garantir que a aba selecionada existe para o tipo de perfil quando o usuário troca manualmente de membro
  useEffect(() => {
    if (!activeProfile) return;
    if ((activeProfile.profile_type || 'child') !== 'child' && memberTab === 'vacinas') {
      const hasChild = profiles.some((p) => (p.profile_type || 'child') === 'child');
      if (urlTab === 'vacinas' && hasChild) return;
      setMemberTab('crescimento');
    } else if (activeProfile.profile_type !== 'adult' && memberTab === 'corpo') {
      const hasAdult = profiles.some((p) => p.profile_type === 'adult');
      if (urlTab === 'corpo' && hasAdult) return;
      setMemberTab('crescimento');
    }
  }, [activeProfile, memberTab, profiles, urlTab]);

  // Dados para o Dossiê da Consulta
  const { data: dossierTl } = useQuery({
    queryKey: ['health-timeline', activeProfile?.id],
    queryFn: () => api.get<{ events: TimelineEvent[] }>(`/api/health/timeline?profile_id=${activeProfile?.id}`),
    enabled: Boolean(activeProfile?.id) && dossierOpen,
  });
  const { data: dossierExams } = useQuery({
    queryKey: ['health-exams', activeProfile?.id],
    queryFn: () => api.get<{ exams: HealthExam[] }>(`/api/health/exams?profile_id=${activeProfile?.id}`),
    enabled: Boolean(activeProfile?.id) && dossierOpen,
  });
  const { data: dossierMeds } = useQuery({
    queryKey: ['health-medications', activeProfile?.id],
    queryFn: () => api.get<{ medications: HealthMedication[] }>(`/api/health/medications?profile_id=${activeProfile?.id}`),
    enabled: Boolean(activeProfile?.id) && dossierOpen,
  });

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
      toast.success(editingProfileId ? 'Perfil de saúde atualizado!' : 'Perfil de saúde criado!');
      setProfileOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteProfileMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/vaccines/profiles/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success('Perfil removido.');
    },
  });

  const syncSosMutation = useMutation({
    mutationFn: (profile_id: string) => api.post('/api/health/sync-child-profile', { profile_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emergency-profiles'] });
      toast.success('Dados clínicos sincronizados com o Cartão S.O.S.!');
    },
    onError: (err: any) => toast.error(err.message || 'Não foi possível sincronizar com o Cartão S.O.S.'),
  });

  const openCreateProfile = (prefill?: { name?: string; type?: 'child' | 'adult' | 'pet'; color?: string }) => {
    setEditingProfileId(null);
    setProfileForm({
      name: prefill?.name || '',
      birth_date: '',
      sex: '',
      profile_type: prefill?.type || 'child',
      cns_sus: '',
      blood_type: '',
      pediatrician_name: '',
      allergies: '',
      health_plan: '',
      health_plan_card: '',
      emergency_contact: '',
      avatar_color: prefill?.color || PROFILE_COLORS[profiles.length % PROFILE_COLORS.length],
      notes: '',
    });
    setProfileOpen(true);
  };

  const openEditProfile = (p: HealthProfile) => {
    setEditingProfileId(p.id);
    setProfileForm({
      name: p.name,
      birth_date: p.birth_date || '',
      sex: p.sex || '',
      profile_type: p.profile_type || 'child',
      cns_sus: p.cns_sus || '',
      blood_type: p.blood_type || '',
      pediatrician_name: p.pediatrician_name || '',
      allergies: p.allergies || '',
      health_plan: p.health_plan || '',
      health_plan_card: p.health_plan_card || '',
      emergency_contact: p.emergency_contact || '',
      avatar_color: p.avatar_color || '#0d9488',
      notes: p.notes || '',
    });
    setProfileOpen(true);
  };

  const buildDossierText = () => {
    if (!activeProfile) return '';
    const isPetProfile = activeProfile.profile_type === 'pet';
    const lines = [
      `🩺 *Dossiê ${isPetProfile ? 'Veterinário' : 'Clínico'} — ${activeProfile.name}*`,
      `🎂 Nascimento: ${formatDateBR(activeProfile.birth_date)} (${formatChildAge(activeProfile.birth_date)})`,
    ];
    if (!isPetProfile && activeProfile.blood_type) lines.push(`🩸 Tipo Sanguíneo: ${activeProfile.blood_type}`);
    if (activeProfile.latest_weight_kg) lines.push(`⚖️ Último Peso: ${activeProfile.latest_weight_kg} kg`);
    if (activeProfile.allergies) lines.push(`⚠️ ALERGIAS: ${activeProfile.allergies}`);
    if (activeProfile.health_plan) {
      lines.push(
        `🏥 ${isPetProfile ? 'Clínica / Plano Pet' : 'Convênio'}: ${activeProfile.health_plan}${!isPetProfile && activeProfile.health_plan_card ? ` (${activeProfile.health_plan_card})` : ''}`
      );
    }
    if (!isPetProfile && activeProfile.cns_sus) lines.push(`🪪 Cartão SUS: ${activeProfile.cns_sus}`);
    if (activeProfile.pediatrician_name) {
      lines.push(`👨‍⚕️ ${isPetProfile ? 'Veterinário' : activeProfile.profile_type === 'child' ? 'Pediatra' : 'Médico'}: ${activeProfile.pediatrician_name}`);
    }
    lines.push('');

    const activeMeds = (dossierMeds?.medications || []).filter((m) => m.is_active);
    if (activeMeds.length > 0) {
      lines.push('💊 *Medicações / Doses Registradas:*');
      activeMeds.forEach((m) => lines.push(`• ${m.name}: ${m.dose_instruction}${m.frequency_label ? ` (${m.frequency_label})` : ''}`));
      lines.push('');
    }
    const recentTl = (dossierTl?.events || []).slice(0, 6);
    if (recentTl.length > 0) {
      lines.push('📜 *Histórico Clínico Recente:*');
      recentTl.forEach((e) => lines.push(`• ${formatDateBR(e.event_date)} — ${e.title}${e.diagnosis_or_outcome ? `: ${e.diagnosis_or_outcome}` : ''}`));
      lines.push('');
    }
    const recentEx = (dossierExams?.exams || []).slice(0, 5);
    if (recentEx.length > 0) {
      lines.push('📄 *Últimos Exames:*');
      recentEx.forEach((e) => lines.push(`• ${formatDateBR(e.exam_date)} — ${e.exam_name}${e.result_summary ? `: ${e.result_summary}` : ''}`));
    }
    return lines.join('\n');
  };

  return (
    <div className="min-h-screen print:min-h-0">
      <PageHeader
        title="Família"
        subtitle="Prontuários individuais (adulto, criança e pet) e farmacinha coletiva da casa"
        actions={
          <div className="flex items-center gap-1.5 print:hidden">
            <Button
              size="sm"
              onClick={() => openCreateProfile()}
              className="bg-teal-600 hover:bg-teal-700 text-white gap-1 h-8 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Novo Perfil</span>
            </Button>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5 print:max-w-none print:p-0 print:space-y-0">
        {/* ==================== SELETOR DE MEMBRO DA FAMÍLIA (TOPO FIXO) ==================== */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 print:hidden">
          {profiles.map((p) => {
            const isSelected = !cabinetView && p.id === activeProfile?.id;
            const meta = TYPE_META[p.profile_type || 'child'];
            const TypeIcon = meta.icon;
            const memberPending = pendingByProfile[p.id]?.total || 0;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setCabinetView(false);
                  setSelectedProfileId(p.id);
                  setSearchParams({ tab: memberTab }, { replace: true });
                }}
                className={cn(
                  'relative flex items-center gap-2.5 pl-2 pr-3.5 py-2 rounded-2xl border transition-all shrink-0 cursor-pointer',
                  isSelected
                    ? 'bg-card border-teal-500/70 border-b-[3px] shadow-sm ring-1 ring-teal-500/25'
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
                  <div className="flex items-center gap-1">
                    <p className="text-xs font-extrabold text-foreground leading-tight truncate max-w-[125px]">
                      {p.name}
                    </p>
                    <TypeIcon className="w-3 h-3 text-muted-foreground shrink-0" />
                  </div>
                  <p className="text-[10px] text-muted-foreground font-medium leading-tight mt-0.5">
                    {meta.label} • {formatChildAge(p.birth_date)}
                  </p>
                </div>
                {memberPending > 0 && (
                  <span
                    title={`${memberPending} pendência(s) de saúde`}
                    className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white border border-red-700 text-[10px] font-black tabular-nums shadow-xs shrink-0"
                  >
                    {memberPending}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setCabinetView(true);
              setSearchParams({ tab: 'farmacinha' }, { replace: true });
            }}
            className={cn(
              'flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border transition-all shrink-0 cursor-pointer',
              cabinetView
                ? 'bg-card border-rose-500/70 border-b-[3px] shadow-sm ring-1 ring-rose-500/25'
                : 'bg-card/70 hover:bg-card border-border/80 opacity-85 hover:opacity-100'
            )}
          >
            <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
              <Pill className="w-4 h-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-extrabold leading-tight">Farmacinha</p>
              <p className="text-[10px] text-muted-foreground leading-tight">Estoque da casa</p>
            </div>
            {cabinetAlertsCount > 0 && (
              <span
                title={`${cabinetAlertsCount} alerta(s) na farmacinha`}
                className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white border border-red-700 text-[10px] font-black tabular-nums shadow-xs shrink-0"
              >
                {cabinetAlertsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => openCreateProfile()}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-dashed border-border hover:border-teal-500/60 hover:bg-teal-500/5 text-xs font-bold text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Adicionar Membro / Pet
          </button>
        </div>

        {/* ==================== FARMACINHA COLETIVA OU PRONTUÁRIO INDIVIDUAL ==================== */}
        {cabinetView ? (
          <GrowthAndCabinetPanel onlyCabinet />
        ) : (
        <>
            {!loadingProfiles && profiles.length === 0 ? (
              <Card className="border-b-[3px] border-teal-500/30 overflow-hidden print:hidden">
                <div className="bg-gradient-to-br from-teal-600 via-cyan-700 to-sky-700 text-white p-6 sm:p-10 space-y-4">
                  <Badge className="bg-white/20 text-white border-white/30">Prontuário Pessoal da Família</Badge>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                    Hub de Saúde Individual para Crianças, Adultos e Pets
                  </h2>
                  <p className="text-sm text-white/90 max-w-2xl leading-relaxed">
                    Cada membro da família ganha um prontuário adaptado: crianças têm carteira de vacinação PNI/SBIm, curva de crescimento OMS, tabela de doses prescritas e diário de febre; adultos têm central de exames/laudos com evolução de marcadores, medicações contínuas, sinais vitais e check-ups — tudo conectado em uma Linha do Tempo da Saúde.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="lg" onClick={() => openCreateProfile({ type: 'child' })} className="bg-white text-teal-900 hover:bg-teal-50 font-extrabold gap-2">
                      <Baby className="w-5 h-5" /> Cadastrar Criança
                    </Button>
                    <Button size="lg" variant="secondary" onClick={() => openCreateProfile({ type: 'adult' })} className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold gap-2">
                      <User className="w-5 h-5" /> Cadastrar Adulto
                    </Button>
                  </div>
                </div>
                {familyMembers.length > 0 && (
                  <CardContent className="p-4 bg-muted/30 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Criar perfil rápido a partir dos membros cadastrados:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {familyMembers.map((m) => (
                        <Button key={m.id} size="sm" variant="outline" onClick={() => openCreateProfile({ name: m.name, type: 'adult', color: m.color })} className="h-7 text-xs gap-1">
                          <Plus className="w-3 h-3" /> {m.name}
                        </Button>
                      ))}
                    </div>
                  </CardContent>
                )}
              </Card>
            ) : activeProfile ? (
              <>
                {/* CARTÃO CLÍNICO FIXO DA PESSOA */}
                <Card className="overflow-hidden border-b-[3px] shadow-sm print:hidden">
                  <div
                    className="p-4 sm:p-5 text-white relative overflow-hidden"
                    style={{
                      background: `linear-gradient(135deg, ${activeProfile.avatar_color || '#0d9488'} 0%, #0e7490 60%, #1e293b 100%)`,
                    }}
                  >
                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start sm:items-center gap-3.5">
                        <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 flex items-center justify-center text-xl font-black shrink-0">
                          {getInitials(activeProfile.name)}
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase tracking-wider">
                              {TYPE_META[activeProfile.profile_type || 'child'].label}
                            </span>
                            {activeProfile.profile_type !== 'pet' && activeProfile.blood_type && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/40 border border-white/25 text-[10px] font-extrabold">
                                <Droplets className="w-3 h-3" /> {activeProfile.blood_type}
                              </span>
                            )}
                            {activeProfile.latest_weight_kg && (
                              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold">
                                ⚖️ {activeProfile.latest_weight_kg} kg
                              </span>
                            )}
                            {activeProfile.allergies && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-black">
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
                              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                              title="Editar ficha clínica"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/90">
                            <span>🎂 {formatDateBR(activeProfile.birth_date)} ({formatChildAge(activeProfile.birth_date)})</span>
                            {activeProfile.health_plan && (
                              <span className="inline-flex items-center gap-1">
                                <CreditCard className="w-3.5 h-3.5" /> {activeProfile.health_plan}
                                {activeProfile.profile_type !== 'pet' && activeProfile.health_plan_card
                                  ? ` • ${activeProfile.health_plan_card}`
                                  : ''}
                              </span>
                            )}
                            {activeProfile.profile_type !== 'pet' && activeProfile.cns_sus && (
                              <span>🪪 SUS: {activeProfile.cns_sus}</span>
                            )}
                            {activeProfile.pediatrician_name && (
                              <span className="inline-flex items-center gap-1">
                                <Stethoscope className="w-3.5 h-3.5" /> {activeProfile.pediatrician_name}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => setDossierOpen(true)}
                          className="bg-white text-slate-900 hover:bg-slate-100 font-extrabold gap-1.5 shadow-sm"
                        >
                          <FileText className="w-4 h-4 text-teal-700" /> Dossiê p/ Consulta
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* ABAS ADAPTADAS AO TIPO DE PERFIL */}
                <Tabs
                  value={memberTab}
                  onValueChange={(v) => {
                    setMemberTab(v);
                    setSearchParams({ tab: v }, { replace: true });
                  }}
                  className="space-y-5 print:space-y-0"
                >
                  {activeProfile.profile_type === 'child' ? (
                    <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-6 w-full h-auto gap-1 p-1 print:hidden">
                      <TabsTrigger value="timeline" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Clock className="w-4 h-4 text-teal-600" /> Linha do Tempo
                      </TabsTrigger>
                      <TabsTrigger value="vacinas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Syringe className="w-4 h-4 text-cyan-600" /> Vacinas
                        {(pendingByProfile[activeProfile.id]?.vaccines || 0) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {pendingByProfile[activeProfile.id].vaccines}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="meds" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Pill className="w-4 h-4 text-indigo-600" /> Medicações
                        {(pendingByProfile[activeProfile.id]?.meds || 0) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {pendingByProfile[activeProfile.id].meds}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="sintomas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Thermometer className="w-4 h-4 text-rose-600" /> Sintomas
                        {(pendingByProfile[activeProfile.id]?.fever || 0) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {pendingByProfile[activeProfile.id].fever}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="crescimento" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Ruler className="w-4 h-4 text-emerald-600" /> Crescimento OMS
                      </TabsTrigger>
                      <TabsTrigger value="exames" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <FileText className="w-4 h-4 text-sky-600" /> Exames &amp; Laudos
                      </TabsTrigger>
                    </TabsList>
                  ) : activeProfile.profile_type === 'adult' ? (
                    <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-6 w-full h-auto gap-1 p-1 print:hidden">
                      <TabsTrigger value="timeline" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Clock className="w-4 h-4 text-teal-600" /> Linha do Tempo
                      </TabsTrigger>
                      <TabsTrigger value="corpo" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Dumbbell className="w-4 h-4 text-orange-600" /> Corpo &amp; Treinos
                      </TabsTrigger>
                      <TabsTrigger value="exames" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <FileText className="w-4 h-4 text-sky-600" /> Exames &amp; Laudos
                      </TabsTrigger>
                      <TabsTrigger value="meds" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Pill className="w-4 h-4 text-indigo-600" /> Medicações
                        {(pendingByProfile[activeProfile.id]?.meds || 0) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {pendingByProfile[activeProfile.id].meds}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="sintomas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Thermometer className="w-4 h-4 text-rose-600" /> Sintomas
                        {(pendingByProfile[activeProfile.id]?.fever || 0) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {pendingByProfile[activeProfile.id].fever}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="crescimento" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <CalendarCheck2 className="w-4 h-4 text-emerald-600" /> Check-ups &amp; Vacinas
                        {((pendingByProfile[activeProfile.id]?.checkups || 0) + (pendingByProfile[activeProfile.id]?.vaccines || 0)) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {(pendingByProfile[activeProfile.id]?.checkups || 0) + (pendingByProfile[activeProfile.id]?.vaccines || 0)}
                          </span>
                        )}
                      </TabsTrigger>
                    </TabsList>
                  ) : (
                    <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-5 w-full h-auto gap-1 p-1 print:hidden">
                      <TabsTrigger value="timeline" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Clock className="w-4 h-4 text-teal-600" /> Linha do Tempo
                      </TabsTrigger>
                      <TabsTrigger value="meds" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Pill className="w-4 h-4 text-indigo-600" /> Medicações
                        {(pendingByProfile[activeProfile.id]?.meds || 0) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {pendingByProfile[activeProfile.id].meds}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="sintomas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <Thermometer className="w-4 h-4 text-rose-600" /> Sintomas
                        {(pendingByProfile[activeProfile.id]?.fever || 0) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {pendingByProfile[activeProfile.id].fever}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="crescimento" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <CalendarCheck2 className="w-4 h-4 text-emerald-600" /> Peso, Vacinas &amp; Vet
                        {((pendingByProfile[activeProfile.id]?.checkups || 0) + (pendingByProfile[activeProfile.id]?.vaccines || 0)) > 0 && (
                          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black tabular-nums">
                            {(pendingByProfile[activeProfile.id]?.checkups || 0) + (pendingByProfile[activeProfile.id]?.vaccines || 0)}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="exames" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                        <FileText className="w-4 h-4 text-sky-600" /> Exames &amp; Laudos
                      </TabsTrigger>
                    </TabsList>
                  )}

                  <TabsContent value="timeline" className="mt-0 print:hidden">
                    <HealthTimelinePanel profile={activeProfile} />
                  </TabsContent>

                  {activeProfile.profile_type === 'adult' && (
                    <TabsContent value="corpo" className="mt-0 print:hidden">
                      <HealthBodyFitnessPanel profile={activeProfile} />
                    </TabsContent>
                  )}

                  {activeProfile.profile_type === 'child' && (
                    <TabsContent value="vacinas" className="mt-0">
                      <Suspense fallback={<TabLoader />}>
                        <VaccinesPage embedded forcedProfileId={activeProfile.id} />
                      </Suspense>
                    </TabsContent>
                  )}

                  <TabsContent value="meds" className="mt-0 print:hidden">
                    <HealthMedsVitalsPanel profile={activeProfile} section="meds" />
                  </TabsContent>

                  <TabsContent value="sintomas" className="mt-0 print:hidden">
                    <HealthMedsVitalsPanel profile={activeProfile} section="symptoms" />
                  </TabsContent>

                  <TabsContent value="crescimento" className="mt-0 print:hidden">
                    <HealthGrowthCheckupsPanel profile={activeProfile} />
                  </TabsContent>

                  <TabsContent value="exames" className="mt-0 print:hidden">
                    <HealthExamsPanel profile={activeProfile} />
                  </TabsContent>
                </Tabs>
              </>
            ) : null}
          </>
        )}
      </div>

      {/* ==================== MODAL: CRIAR / EDITAR PERFIL DE SAÚDE ==================== */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-teal-600" />
              {editingProfileId ? 'Editar Prontuário' : 'Novo Perfil no Hub de Saúde'}
            </DialogTitle>
            <DialogDescription>
              Escolha se é Criança, Adulto ou Pet para adaptar automaticamente vacinas, crescimento, exames e check-ups.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-1">
            <div className="grid grid-cols-3 gap-2">
              {(['child', 'adult', 'pet'] as const).map((t) => {
                const M = TYPE_META[t];
                const Icon = M.icon;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setProfileForm((p) => ({ ...p, profile_type: t }))}
                    className={cn(
                      'p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all',
                      profileForm.profile_type === t
                        ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                        : 'bg-background hover:bg-muted border-border'
                    )}
                  >
                    <Icon className="w-4 h-4" /> {M.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Nome *</Label>
                <Input value={profileForm.name} onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))} placeholder="Ex: Laura, Ana, Murilo, Thor..." />
              </div>
              <div className="space-y-1">
                <Label>Data de Nascimento *</Label>
                <Input type="date" value={profileForm.birth_date} onChange={(e) => setProfileForm((p) => ({ ...p, birth_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Sexo</Label>
                <Select value={profileForm.sex || 'none'} onValueChange={(v) => setProfileForm((p) => ({ ...p, sex: v === 'none' ? '' : (v as any) }))}>
                  <SelectTrigger><SelectValue placeholder="Opcional" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Não informado</SelectItem>
                    <SelectItem value="F">Feminino</SelectItem>
                    <SelectItem value="M">Masculino</SelectItem>
                    <SelectItem value="O">Outro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {profileForm.profile_type !== 'pet' && (
                <>
                  <div className="space-y-1">
                    <Label>Tipo Sanguíneo</Label>
                    <Select value={profileForm.blood_type || 'Não informado'} onValueChange={(v) => setProfileForm((p) => ({ ...p, blood_type: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {BLOOD_TYPES.map((bt) => <SelectItem key={bt} value={bt}>{bt}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Cartão SUS (CNS)</Label>
                    <Input value={profileForm.cns_sus} onChange={(e) => setProfileForm((p) => ({ ...p, cns_sus: e.target.value }))} placeholder="Opcional" />
                  </div>
                </>
              )}
              <div className="space-y-1">
                <Label>{profileForm.profile_type === 'pet' ? 'Plano Pet / Clínica Habitual' : 'Plano de Saúde / Convênio'}</Label>
                <Input
                  value={profileForm.health_plan}
                  onChange={(e) => setProfileForm((p) => ({ ...p, health_plan: e.target.value }))}
                  placeholder={profileForm.profile_type === 'pet' ? 'Ex: Petlove, Clínica VetCare...' : 'Ex: Unimed, Bradesco...'}
                />
              </div>
              {profileForm.profile_type !== 'pet' && (
                <div className="space-y-1">
                  <Label>Nº Carteirinha Convênio</Label>
                  <Input value={profileForm.health_plan_card} onChange={(e) => setProfileForm((p) => ({ ...p, health_plan_card: e.target.value }))} placeholder="Opcional" />
                </div>
              )}
              <div className="space-y-1">
                <Label>{profileForm.profile_type === 'child' ? 'Pediatra' : profileForm.profile_type === 'pet' ? 'Veterinário de Referência' : 'Médico de Referência'}</Label>
                <Input value={profileForm.pediatrician_name} onChange={(e) => setProfileForm((p) => ({ ...p, pediatrician_name: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{profileForm.profile_type === 'pet' ? 'Alergias / Restrições do Pet' : 'Alergias / Alertas Médicos'}</Label>
                <Input
                  value={profileForm.allergies}
                  onChange={(e) => setProfileForm((p) => ({ ...p, allergies: e.target.value }))}
                  placeholder={profileForm.profile_type === 'pet' ? 'Ex: Frango, picada de pulga...' : 'Ex: Dipirona, APLV, nenhuma...'}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Cor do Perfil</Label>
              <div className="flex items-center gap-2">
                {PROFILE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setProfileForm((p) => ({ ...p, avatar_color: color }))}
                    className={cn('w-7 h-7 rounded-full cursor-pointer', profileForm.avatar_color === color && 'ring-2 ring-offset-2 ring-foreground scale-110')}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label>{profileForm.profile_type === 'pet' ? 'Espécie / Raça / Microchip / Notas' : 'Observações Clínicas'}</Label>
              <Textarea
                rows={2}
                value={profileForm.notes}
                onChange={(e) => setProfileForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder={profileForm.profile_type === 'pet' ? 'Ex: Cão Golden Retriever, castrado, microchip #...' : ''}
              />
            </div>
          </div>

          <DialogFooter className="flex-row justify-between sm:justify-between gap-2">
            <div>
              {editingProfileId && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-rose-600"
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: 'Excluir este prontuário?',
                      description: `Remover o perfil de saúde de ${profileForm.name} e seus registros vinculados?`,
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
                Salvar Perfil
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL: DOSSIÊ PARA CONSULTA MÉDICA ==================== */}
      <Dialog open={dossierOpen} onOpenChange={setDossierOpen}>
        <DialogContent className="max-w-xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-teal-600" />
              Dossiê para Consulta — {activeProfile?.name}
            </DialogTitle>
            <DialogDescription>
              Resumo clínico consolidado para levar a consultas novas ou pronto-socorro
            </DialogDescription>
          </DialogHeader>

          <pre className="whitespace-pre-wrap font-sans text-xs bg-muted/40 border rounded-xl p-4 leading-relaxed">
            {buildDossierText()}
          </pre>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(buildDossierText());
                toast.success('Dossiê copiado! Pronto para colar no WhatsApp.');
              }}
              className="gap-1.5 font-bold"
            >
              <Copy className="w-4 h-4" /> Copiar p/ WhatsApp
            </Button>
            <Button
              onClick={() => {
                const w = window.open('', '_blank', 'width=800,height=900');
                if (!w) return;
                w.document.write(
                  `<html><head><title>Dossiê Clínico — ${activeProfile?.name}</title><style>body{font-family:Inter,Arial,sans-serif;padding:24px;color:#0f172a;font-size:13px;line-height:1.55}pre{white-space:pre-wrap;font-family:inherit}</style></head><body><h2>CasaPlan — Dossiê Clínico</h2><pre>${buildDossierText().replace(/</g, '&lt;')}</pre></body></html>`
                );
                w.document.close();
                w.print();
              }}
              className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold"
            >
              <Printer className="w-4 h-4" /> Imprimir Dossiê
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <QuickMedicalCardModal
        open={quickCardOpen}
        onOpenChange={setQuickCardOpen}
        initialProfileId={activeProfile?.id}
      />
    </div>
  );
}
