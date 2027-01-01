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
  BookOpen,
  Layers,
  History,
  Info,
  ChevronRight,
  ChevronDown,
  Thermometer,
  GraduationCap,
  RotateCcw,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR, getInitials, buildGoogleCalendarUrl } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { VaccineBatchModal } from '@/components/health/VaccineBatchModal';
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  GOV_BR_CALENDARIO_URL,
  GOV_BR_CRIANCA_URL,
  VACCINE_CATALOG,
  QUICK_MANUFACTURERS,
  QUICK_SITES,
  QUICK_REACTIONS,
  computeVaccinationPlan,
  computeNextDoseSuggestion,
  findCatalogEntryByScheduleCode,
  findCatalogEntryByNameAndDose,
  buildPrintableBookletRows,
  formatChildAge,
  getAgeInMonths,
  formatRelativeDaysBR,
  getTodayDateOnly,
  addDaysDateOnly,
  diffDaysDateOnly,
  type VaccineProfile,
  type VaccineDoseRecord,
  type ComputedDoseItem,
  type PlannedVisit,
  type PlannedVisitDose,
  type PrintableCellData,
} from '@/lib/vaccines-pni';

const PROFILE_COLORS = ['#0d9488', '#0284c7', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#2563eb'];
const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Não informado'];
const CUSTOM_VACCINE_ID = '__custom__';

function getAppliedAgeText(birthDate?: string | null, appliedDate?: string | null): string | null {
  if (!birthDate || !appliedDate) return null;
  const cleanBirth = String(birthDate).slice(0, 10);
  const cleanApplied = String(appliedDate).slice(0, 10);
  if (!cleanBirth || !cleanApplied || cleanApplied < cleanBirth) return null;
  return formatChildAge(cleanBirth, cleanApplied);
}

interface DoseFormState {
  id: string | null;
  catalog_id: string; // id em VACCINE_CATALOG ou CUSTOM_VACCINE_ID ou ''
  dose_option_id: string; // id dentro de entry.doses
  schedule_code: string | null;
  vaccine_name: string;
  dose_label: string;
  applied_date: string;
  next_due_date: string;
  next_date_manual: boolean;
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
  catalog_id: '',
  dose_option_id: '',
  schedule_code: null,
  vaccine_name: '',
  dose_label: '',
  applied_date: getTodayDateOnly(),
  next_due_date: '',
  next_date_manual: false,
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

function formatShortPrintDate(dateStr?: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y.slice(2)}`;
}

function RadialProgress({ percentage, label }: { percentage: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const r = 38;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
        <circle cx="48" cy="48" r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="8" />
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

function PrintableDoseCell({ cell }: { cell: PrintableCellData }) {
  if (cell.status === 'na') {
    return (
      <td className="border border-slate-400/80 bg-slate-100/90 text-center text-[8.5px] text-slate-400 py-1 px-1 select-none">
        —
      </td>
    );
  }

  if (cell.status === 'applied') {
    return (
      <td className="border border-slate-400/80 bg-emerald-50/90 py-0.5 px-1 text-center align-middle leading-tight">
        <div className="text-[9.5px] font-extrabold text-emerald-950 tabular-nums">
          ✓ {formatShortPrintDate(cell.date)}
        </div>
        <div className="text-[7.5px] text-slate-700 truncate max-w-[92px] mx-auto">
          {cell.lot ? `L:${cell.lot}` : cell.subLabel || ''}
          {cell.network === 'private' ? ' • Priv.' : ' • SUS'}
        </div>
      </td>
    );
  }

  if (cell.status === 'overdue') {
    return (
      <td className="border border-slate-400/80 bg-rose-50/90 py-0.5 px-1 text-center align-middle leading-tight">
        <div className="text-[8px] font-extrabold text-rose-700 uppercase">Atraso</div>
        <div className="text-[8.5px] font-bold text-rose-900 tabular-nums">{formatShortPrintDate(cell.date)}</div>
      </td>
    );
  }

  if (cell.status === 'window_closed') {
    return (
      <td className="border border-slate-400/80 bg-slate-50 py-0.5 px-1 text-center text-[7.5px] text-slate-400 italic">
        Encerrada
      </td>
    );
  }

  return (
    <td className="border border-slate-400/80 bg-white py-0.5 px-1 text-center align-middle leading-tight">
      <div className="text-[7.5px] text-slate-500">{cell.subLabel ? `${cell.subLabel} • ` : ''}Prev.</div>
      <div className="text-[8.5px] font-semibold text-slate-700 tabular-nums">{formatShortPrintDate(cell.date)}</div>
    </td>
  );
}

export default function VaccinesPage({
  embedded = false,
  forcedProfileId,
}: {
  embedded?: boolean;
  forcedProfileId?: string;
} = {}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>('schedule');
  const [bookletMode, setBookletMode] = useState<'age' | 'series'>('age');
  const [preadolescentOverride, setPreadolescentOverride] = useState<boolean | null>(null);
  const [showAllFutureVisits, setShowAllFutureVisits] = useState<boolean>(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState<boolean>(false);
  const [includePrivateSbim, setIncludePrivateSbim] = useState<boolean>(() => {
    try {
      return localStorage.getItem('casaplan_vaccine_sbim_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [expandedCompletedKeys, setExpandedCompletedKeys] = useState<Record<string, boolean>>({});
  const [expandAllCompleted, setExpandAllCompleted] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'applied' | 'overdue' | 'due_soon' | 'upcoming'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'sus' | 'private' | 'extra'>('all');

  // Modal Pós-Vacina (Reação + Diário de Febre integrado)
  const [reactionTarget, setReactionTarget] = useState<VaccineDoseRecord | null>(null);
  const [reactionForm, setReactionForm] = useState({
    reactions: '',
    logToFeverDiary: false,
    temperature: '',
    medication_name: '',
    medication_dose: '',
    interval_hours: '6',
  });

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

  // Modal Registrar / Editar Vacina
  const [doseOpen, setDoseOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [doseForm, setDoseForm] = useState<DoseFormState>(EMPTY_DOSE_FORM);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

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
    if (forcedProfileId) {
      setSelectedProfileId(forcedProfileId);
      return;
    }
    if (profiles.length > 0 && (!selectedProfileId || !profiles.some((p) => p.id === selectedProfileId))) {
      setSelectedProfileId(profiles[0].id);
    } else if (profiles.length === 0) {
      setSelectedProfileId('');
    }
  }, [profiles, selectedProfileId, forcedProfileId]);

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

  // Ativa 9-14 anos automaticamente apenas se a criança tiver >= 8 anos (96 meses) ou já possuir dose adolescente registrada
  const includePreadolescent = useMemo(() => {
    if (preadolescentOverride !== null) return preadolescentOverride;
    if (!activeProfile?.birth_date) return false;
    const ageM = getAgeInMonths(activeProfile.birth_date);
    if (ageM >= 96) return true;
    return doses.some((d) =>
      ['hpv_du', 'hpv9_d2', 'dengue_d1', 'dengue_d2', 'meningo_acwy_ref'].includes(d.schedule_code || '')
    );
  }, [preadolescentOverride, activeProfile?.birth_date, doses]);

  const setIncludePreadolescent = (val: boolean) => setPreadolescentOverride(val);

  const togglePrivateSbim = (next: boolean) => {
    setIncludePrivateSbim(next);
    try {
      localStorage.setItem('casaplan_vaccine_sbim_mode', String(next));
    } catch {
      // ignore
    }
  };

  const plan = useMemo(() => {
    if (!activeProfile?.birth_date) return null;
    return computeVaccinationPlan(activeProfile.birth_date, doses, {
      includePreadolescent,
      includePrivateSbim,
    });
  }, [activeProfile?.birth_date, doses, includePreadolescent, includePrivateSbim]);

  const printableData = useMemo(() => {
    if (!plan) return null;
    return buildPrintableBookletRows(plan, doses);
  }, [plan, doses]);

  // Catálogo inteligente ordenado conforme a Rede selecionada no modal
  const selectedCatalogEntry = useMemo(
    () => VACCINE_CATALOG.find((e) => e.id === doseForm.catalog_id) || null,
    [doseForm.catalog_id]
  );

  const selectedCatalogDose = useMemo(
    () => selectedCatalogEntry?.doses.find((d) => d.id === doseForm.dose_option_id) || null,
    [selectedCatalogEntry, doseForm.dose_option_id]
  );

  const primaryCatalogOptions = useMemo(() => {
    if (doseForm.network_type === 'private') {
      return VACCINE_CATALOG.filter((e) => e.network === 'private' || e.network === 'both');
    }
    return VACCINE_CATALOG.filter((e) => e.network === 'sus' || e.network === 'both');
  }, [doseForm.network_type]);

  const secondaryCatalogOptions = useMemo(() => {
    if (doseForm.network_type === 'private') {
      return VACCINE_CATALOG.filter((e) => e.network === 'sus');
    }
    return VACCINE_CATALOG.filter((e) => e.network === 'private');
  }, [doseForm.network_type]);

  const nextDoseSuggestion = useMemo(
    () => computeNextDoseSuggestion(selectedCatalogDose, doseForm.applied_date, activeProfile?.birth_date),
    [selectedCatalogDose, doseForm.applied_date, activeProfile?.birth_date]
  );

  // Recalcula automaticamente a data da próxima dose sempre que vacina/dose/data mudar (se usuário não alterou manualmente)
  useEffect(() => {
    if (!doseOpen || doseForm.next_date_manual) return;
    if (selectedCatalogDose) {
      setDoseForm((prev) => ({
        ...prev,
        next_due_date: nextDoseSuggestion.suggestedDate || '',
      }));
    }
  }, [doseOpen, doseForm.next_date_manual, selectedCatalogDose, nextDoseSuggestion.suggestedDate]);

  // Helper: verifica se uma dose do catálogo já foi registrada para esta criança
  const isCatalogDoseRegistered = (scheduleCode: string | null, vaccineName: string, doseLabel: string) => {
    return doses.some((d) => {
      if (doseForm.id && d.id === doseForm.id) return false;
      if (scheduleCode && d.schedule_code === scheduleCode) return true;
      return (
        d.vaccine_name.trim().toLowerCase() === vaccineName.trim().toLowerCase() &&
        d.dose_label.trim().toLowerCase() === doseLabel.trim().toLowerCase()
      );
    });
  };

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
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success(
        doseForm.id
          ? 'Registro de vacina atualizado!'
          : 'Vacina registrada e próximas datas organizadas automaticamente!'
      );
      setDoseOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteDoseMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/vaccines/doses/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-doses', activeProfile?.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success('Registro removido. Cronograma atualizado.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const scheduleCalendarMutation = useMutation({
    mutationFn: (visit: PlannedVisit) => {
      const vacList = visit.doses.map((d) => `• ${d.vaccineName} (${d.doseLabel})`).join('\n');
      return api.post('/api/vaccines/schedule-calendar', {
        title: `Vacinação ${activeProfile?.name}: ${visit.doses
          .map((d) => d.shortName)
          .slice(0, 3)
          .join(', ')}${visit.doses.length > 3 ? ` +${visit.doses.length - 3}` : ''}`,
        date: visit.date,
        description: `Carteira de Vacinação — ${activeProfile?.name}\n${visit.title}\n\nVacinas previstas:\n${vacList}`,
        location: 'UBS / Clínica de Vacinação',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
      toast.success('Lembrete adicionado à Agenda do CasaPlan!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Handlers de seleção inteligente no modal Registrar Vacina
  const handleSelectVaccine = (catalogId: string) => {
    if (catalogId === CUSTOM_VACCINE_ID) {
      setDoseForm((prev) => ({
        ...prev,
        catalog_id: CUSTOM_VACCINE_ID,
        dose_option_id: '',
        schedule_code: null,
        vaccine_name: '',
        dose_label: '1ª dose',
        next_date_manual: false,
        next_due_date: '',
      }));
      return;
    }

    const entry = VACCINE_CATALOG.find((e) => e.id === catalogId);
    if (!entry) return;

    // Escolhe automaticamente a primeira dose ainda não registrada deste imunizante
    const nextPendingDose =
      entry.doses.find((d) => !isCatalogDoseRegistered(d.scheduleCode, entry.name, d.label)) ||
      entry.doses[0];

    const suggestion = computeNextDoseSuggestion(
      nextPendingDose,
      doseForm.applied_date || getTodayDateOnly(),
      activeProfile?.birth_date
    );

    setDoseForm((prev) => ({
      ...prev,
      catalog_id: entry.id,
      dose_option_id: nextPendingDose.id,
      schedule_code: nextPendingDose.scheduleCode,
      vaccine_name: entry.name,
      dose_label: nextPendingDose.label,
      network_type:
        entry.network === 'sus' ? 'sus' : entry.network === 'private' ? 'private' : prev.network_type,
      application_site: prev.application_site || entry.defaultSite,
      next_date_manual: false,
      next_due_date: suggestion.suggestedDate || '',
    }));
  };

  const handleSelectDoseOption = (doseOptionId: string) => {
    if (!selectedCatalogEntry) return;
    const doseOpt = selectedCatalogEntry.doses.find((d) => d.id === doseOptionId);
    if (!doseOpt) return;

    const suggestion = computeNextDoseSuggestion(
      doseOpt,
      doseForm.applied_date || getTodayDateOnly(),
      activeProfile?.birth_date
    );

    setDoseForm((prev) => ({
      ...prev,
      dose_option_id: doseOpt.id,
      schedule_code: doseOpt.scheduleCode,
      dose_label: doseOpt.label,
      next_date_manual: false,
      next_due_date: suggestion.suggestedDate || '',
    }));
  };

  const handleChangeNetwork = (network: 'sus' | 'private') => {
    setDoseForm((prev) => {
      // Se a vacina atual for exclusiva da outra rede, limpa para o usuário escolher o equivalente da nova rede
      const currentEntry = VACCINE_CATALOG.find((e) => e.id === prev.catalog_id);
      if (currentEntry && currentEntry.network !== 'both' && currentEntry.network !== network) {
        return {
          ...prev,
          network_type: network,
          catalog_id: '',
          dose_option_id: '',
          schedule_code: null,
          vaccine_name: '',
          dose_label: '',
          next_date_manual: false,
          next_due_date: '',
        };
      }
      return { ...prev, network_type: network };
    });
  };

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

  const openPostVaccineModal = (rec: VaccineDoseRecord) => {
    setReactionTarget(rec);
    setReactionForm({
      reactions: rec.reactions && rec.reactions !== 'Sem reações' ? rec.reactions : 'Dor/vermelhidão local',
      logToFeverDiary: false,
      temperature: '',
      medication_name: '',
      medication_dose: '',
      interval_hours: '6',
    });
  };

  const savePostVaccineMutation = useMutation({
    mutationFn: async () => {
      if (!reactionTarget || !activeProfile) return;
      await api.put(`/api/vaccines/doses/${reactionTarget.id}`, {
        profile_id: reactionTarget.profile_id,
        schedule_code: reactionTarget.schedule_code,
        vaccine_name: reactionTarget.vaccine_name,
        dose_label: reactionTarget.dose_label,
        applied_date: reactionTarget.applied_date,
        next_due_date: reactionTarget.next_due_date,
        lot_number: reactionTarget.lot_number,
        manufacturer: reactionTarget.manufacturer,
        network_type: reactionTarget.network_type,
        location_name: reactionTarget.location_name,
        professional_name: reactionTarget.professional_name,
        application_site: reactionTarget.application_site,
        reactions: reactionForm.reactions.trim() || 'Sem reações',
        attachment_url: reactionTarget.attachment_url,
        notes: reactionTarget.notes,
      });

      const hasFeverData =
        reactionForm.logToFeverDiary &&
        (reactionForm.temperature.trim() !== '' || reactionForm.medication_name.trim() !== '');

      if (hasFeverData) {
        const now = new Date();
        const localIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        await api.post('/api/fever-logs', {
          patient_name: activeProfile.name,
          measured_at: localIso,
          temperature: reactionForm.temperature
            ? Number(String(reactionForm.temperature).replace(',', '.'))
            : null,
          medication_name: reactionForm.medication_name.trim() || null,
          medication_dose: reactionForm.medication_dose.trim() || null,
          interval_hours: reactionForm.medication_name.trim()
            ? Number(reactionForm.interval_hours || 6)
            : null,
          symptoms: `Pós-vacina: ${reactionTarget.vaccine_name} (${reactionTarget.dose_label}) — ${reactionForm.reactions}`,
          notes: 'Registrado a partir da Carteira de Vacinação',
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vaccine-doses', activeProfile?.id] });
      queryClient.invalidateQueries({ queryKey: ['fever-logs'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success(
        reactionForm.logToFeverDiary
          ? 'Reação atualizada e registrada no Diário de Febre!'
          : 'Reação pós-vacinal registrada na carteira!'
      );
      setReactionTarget(null);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openRegisterPniDose = (item: ComputedDoseItem) => {
    if (item.record) {
      openEditRecord(item.record);
      return;
    }

    const isSbimExtra = item.schedule.networkScope === 'sbim_extra';
    const catalogHit = findCatalogEntryByScheduleCode(item.schedule.code);
    const suggestedDate = item.scheduledDate <= getTodayDateOnly() ? item.scheduledDate : getTodayDateOnly();
    const nextSug = computeNextDoseSuggestion(
      catalogHit?.dose || null,
      suggestedDate,
      activeProfile?.birth_date
    );

    setDoseForm({
      ...EMPTY_DOSE_FORM,
      catalog_id: catalogHit?.entry.id || CUSTOM_VACCINE_ID,
      dose_option_id: catalogHit?.dose.id || '',
      schedule_code: isSbimExtra ? null : item.schedule.code,
      vaccine_name: catalogHit?.entry.name || item.schedule.vaccineName,
      dose_label: catalogHit?.dose.label || item.schedule.doseLabel,
      applied_date: suggestedDate,
      next_due_date: nextSug.suggestedDate || '',
      next_date_manual: false,
      network_type: isSbimExtra ? 'private' : 'sus',
      application_site: item.schedule.defaultSite,
    });
    setShowOptionalDetails(false);
    setDoseOpen(true);
  };

  const openRegisterFollowUpExtra = (planned: PlannedVisitDose) => {
    const entry = planned.catalogId ? VACCINE_CATALOG.find((e) => e.id === planned.catalogId) : null;
    if (entry) {
      const nextDoseOpt =
        entry.doses.find((d) => planned.doseLabel.toLowerCase().includes(d.label.toLowerCase())) ||
        entry.doses.find((d) => !isCatalogDoseRegistered(d.scheduleCode, entry.name, d.label)) ||
        entry.doses[0];

      const today = getTodayDateOnly();
      const nextSug = computeNextDoseSuggestion(nextDoseOpt, today, activeProfile?.birth_date);

      setDoseForm({
        ...EMPTY_DOSE_FORM,
        catalog_id: entry.id,
        dose_option_id: nextDoseOpt.id,
        schedule_code: nextDoseOpt.scheduleCode,
        vaccine_name: entry.name,
        dose_label: nextDoseOpt.label,
        applied_date: today,
        next_due_date: nextSug.suggestedDate || '',
        next_date_manual: false,
        network_type: planned.sourceRecord?.network_type || (entry.network === 'private' ? 'private' : 'sus'),
        application_site: entry.defaultSite,
      });
    } else {
      setDoseForm({
        ...EMPTY_DOSE_FORM,
        catalog_id: CUSTOM_VACCINE_ID,
        vaccine_name: planned.vaccineName,
        dose_label: planned.doseLabel,
        applied_date: getTodayDateOnly(),
        network_type: planned.sourceRecord?.network_type || 'private',
      });
    }
    setShowOptionalDetails(false);
    setDoseOpen(true);
  };

  const openRegisterNewVaccine = () => {
    setDoseForm({
      ...EMPTY_DOSE_FORM,
      applied_date: getTodayDateOnly(),
    });
    setShowOptionalDetails(false);
    setDoseOpen(true);
  };

  const openEditRecord = (record: VaccineDoseRecord) => {
    const byCode = findCatalogEntryByScheduleCode(record.schedule_code);
    const byName = !byCode
      ? findCatalogEntryByNameAndDose(record.vaccine_name, record.dose_label, record.network_type)
      : null;
    const hitEntry = byCode?.entry || byName?.entry || null;
    const hitDose = byCode?.dose || byName?.dose || null;

    const hasDetails = Boolean(
      record.lot_number ||
        record.manufacturer ||
        record.location_name ||
        record.professional_name ||
        record.attachment_url ||
        record.notes ||
        (record.reactions && record.reactions !== 'Sem reações')
    );
    setShowOptionalDetails(hasDetails);

    setDoseForm({
      id: record.id,
      catalog_id: hitEntry ? hitEntry.id : CUSTOM_VACCINE_ID,
      dose_option_id: hitDose ? hitDose.id : '',
      schedule_code: record.schedule_code,
      vaccine_name: record.vaccine_name,
      dose_label: record.dose_label,
      applied_date: record.applied_date,
      next_due_date: record.next_due_date || '',
      next_date_manual: true, // preserva a data já salva ao editar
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
    setDoseOpen(true);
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

    const overdueVisit = plan.plannedVisits.find((v) => v.urgency === 'overdue');
    if (overdueVisit) {
      lines.push(`🚨 *Regularizar as seguintes vacinas (${overdueVisit.doses.length}):*`);
      overdueVisit.doses.forEach((d) =>
        lines.push(`• ${d.vaccineName} (${d.doseLabel}) — prevista p/ ${formatDateBR(d.scheduledDate)}`)
      );
      lines.push('');
    }

    const upcomingVisits = plan.plannedVisits.filter((v) => v.urgency !== 'overdue').slice(0, 3);
    if (upcomingVisits.length > 0) {
      lines.push(`📅 *Próximas Vacinas Organizadas:*`);
      upcomingVisits.forEach((v) => {
        lines.push(
          `• *${formatDateBR(v.date)}* (${v.title}): ${v.doses.map((d) => `${d.shortName} ${d.doseLabel}`).join(', ')}`
        );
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
    const title = `Vacinação ${activeProfile?.name || ''}: ${visit.doses
      .map((d) => d.shortName)
      .slice(0, 3)
      .join(', ')}`;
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
      location: 'UBS / Clínica de Vacinação',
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
    <div className={cn(embedded ? 'pb-4' : 'min-h-screen pb-10', 'print:min-h-0 print:pb-0')}>
      {!embedded && (
        <PageHeader
          title="Carteira de Vacinação"
          subtitle="Calendário Nacional da Criança (SUS / PNI) e Rede Privada (SBIm / SBP) com organização automática das próximas doses"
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
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setBatchOpen(true)}
                    className="gap-1.5 text-xs font-bold h-8 border-teal-600/40 text-teal-700 dark:text-teal-300"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Preencher em Lote</span>
                  </Button>
                  <Button
                    size="sm"
                    onClick={openRegisterNewVaccine}
                    className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 text-xs font-bold h-8 shadow-xs"
                  >
                    <Syringe className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Registrar Vacina</span>
                  </Button>
                </>
              )}
            </div>
          }
        />
      )}

      {/* ========================================================================
          VERSÃO DE IMPRESSÃO EM 1 FOLHA A4 — MODELO CADERNETA DO POSTO DE SAÚDE
          (Exibida SOMENTE ao imprimir; oculta na tela normal)
         ======================================================================== */}
      {activeProfile && plan && printableData && (
        <section className="hidden print:block vaccine-print-sheet bg-white text-slate-900 w-full">
          {/* Cabeçalho Estilo Caderneta SUS */}
          <div className="border-2 border-teal-800 rounded-md overflow-hidden mb-2">
            <div className="bg-teal-800 text-white px-3 py-1.5 flex items-center justify-between">
              <div>
                <h1 className="text-[13px] font-black tracking-wide uppercase leading-none">
                  Carteira de Vacinação da Criança
                </h1>
                <p className="text-[8.5px] text-teal-100 mt-0.5">
                  Referência: Calendário Nacional PNI (Ministério da Saúde) &amp; Rede Privada (SBIm/SBP) • CasaPlan
                </p>
              </div>
              <div className="text-right leading-tight">
                <div className="text-[10px] font-black">
                  Cobertura p/ idade: {plan.stats.upToAgeCoveragePct}%
                </div>
                <div className="text-[8px] text-teal-100">
                  Emitida em {formatDateBR(plan.today)}
                </div>
              </div>
            </div>

            {/* Faixa de Identificação */}
            <div className="grid grid-cols-12 gap-x-2 gap-y-0.5 px-3 py-1.5 bg-teal-50/70 text-[9px] border-t border-teal-800/30">
              <div className="col-span-5">
                <span className="font-bold text-slate-600 uppercase text-[7.5px]">Nome: </span>
                <span className="font-black text-slate-950 text-[10px]">{activeProfile.name}</span>
              </div>
              <div className="col-span-4">
                <span className="font-bold text-slate-600 uppercase text-[7.5px]">Nascimento: </span>
                <span className="font-bold">{formatDateBR(activeProfile.birth_date)}</span>{' '}
                <span className="text-slate-700">({plan.ageFormatted})</span>
              </div>
              <div className="col-span-3 text-right">
                <span className="font-bold text-slate-600 uppercase text-[7.5px]">Tipo Sang.: </span>
                <span className="font-extrabold">{activeProfile.blood_type || '—'}</span>
              </div>
              <div className="col-span-4">
                <span className="font-bold text-slate-600 uppercase text-[7.5px]">Cartão SUS (CNS): </span>
                <span className="font-bold">{activeProfile.cns_sus || 'Não informado'}</span>
              </div>
              <div className="col-span-4">
                <span className="font-bold text-slate-600 uppercase text-[7.5px]">Pediatra: </span>
                <span className="font-semibold">{activeProfile.pediatrician_name || '—'}</span>
              </div>
              <div className="col-span-4 text-right">
                <span className="font-bold text-slate-600 uppercase text-[7.5px]">Alergias: </span>
                <span className="font-bold text-rose-800">{activeProfile.allergies || 'Nenhuma informada'}</span>
              </div>
            </div>
          </div>

          {/* Tabela Principal — Matriz Modelo Caderneta do Posto */}
          <table className="w-full border-collapse table-fixed mb-2">
            <thead>
              <tr className="bg-slate-800 text-white text-[8.5px] uppercase tracking-wide">
                <th className="border border-slate-600 py-1 px-1.5 text-left w-[26%]">Vacina / Imunizante</th>
                <th className="border border-slate-600 py-1 px-1 text-center w-[14.8%]">1ª Dose / Única</th>
                <th className="border border-slate-600 py-1 px-1 text-center w-[14.8%]">2ª Dose</th>
                <th className="border border-slate-600 py-1 px-1 text-center w-[14.8%]">3ª Dose</th>
                <th className="border border-slate-600 py-1 px-1 text-center w-[14.8%]">1º Reforço</th>
                <th className="border border-slate-600 py-1 px-1 text-center w-[14.8%]">2º Reforço</th>
              </tr>
            </thead>
            <tbody>
              {printableData.matrixRows.map((row) => (
                <tr key={row.vaccineLabel}>
                  <td className="border border-slate-400/80 py-0.5 px-1.5 bg-slate-50/70 leading-tight">
                    <div className="text-[9.5px] font-extrabold text-slate-900 truncate">{row.vaccineLabel}</div>
                    <div className="text-[7.5px] text-slate-600 truncate">{row.ageHint}</div>
                  </td>
                  <PrintableDoseCell cell={row.d1} />
                  <PrintableDoseCell cell={row.d2} />
                  <PrintableDoseCell cell={row.d3} />
                  <PrintableDoseCell cell={row.ref1} />
                  <PrintableDoseCell cell={row.ref2} />
                </tr>
              ))}
            </tbody>
          </table>

          {/* Rodapé Inteligente em 2 Colunas (Vacinas Adicionais + Próximas Datas) */}
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-7 border border-slate-400 rounded-sm overflow-hidden">
              <div className="bg-slate-200 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-slate-800 border-b border-slate-400">
                Outras Vacinas / Rede Privada / Campanhas (Meningo B, Gripe Anual, etc.)
              </div>
              {printableData.additionalDoses.length === 0 ? (
                <div className="p-2 text-[8px] text-slate-500 italic">
                  Nenhuma vacina adicional registrada fora do quadro básico acima.
                </div>
              ) : printableData.additionalDoses.length <= 6 ? (
                <table className="w-full border-collapse text-[8px]">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700">
                      <th className="border-b border-slate-300 px-1.5 py-0.5 text-left">Vacina</th>
                      <th className="border-b border-slate-300 px-1 py-0.5 text-left">Dose</th>
                      <th className="border-b border-slate-300 px-1 py-0.5 text-center">Data</th>
                      <th className="border-b border-slate-300 px-1 py-0.5 text-center">Lote / Rede</th>
                      <th className="border-b border-slate-300 px-1 py-0.5 text-center">Próx.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printableData.additionalDoses.map((d) => (
                      <tr key={d.id} className="border-t border-slate-200">
                        <td className="px-1.5 py-0.5 font-bold truncate max-w-[130px]">{d.vaccine_name}</td>
                        <td className="px-1 py-0.5 truncate max-w-[65px]">{d.dose_label}</td>
                        <td className="px-1 py-0.5 text-center tabular-nums font-semibold">
                          {formatShortPrintDate(d.applied_date)}
                        </td>
                        <td className="px-1 py-0.5 text-center truncate max-w-[75px]">
                          {d.lot_number || '—'} ({d.network_type === 'private' ? 'Priv.' : 'SUS'})
                        </td>
                        <td className="px-1 py-0.5 text-center tabular-nums">
                          {d.next_due_date ? formatShortPrintDate(d.next_due_date) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="grid grid-cols-2 divide-x divide-slate-300 text-[7.5px]">
                  {printableData.additionalDoses.map((d) => (
                    <div key={d.id} className="px-1.5 py-0.5 border-t border-slate-200 flex items-center justify-between gap-1">
                      <span className="truncate">
                        <strong>{d.vaccine_name}</strong> ({d.dose_label})
                      </span>
                      <span className="tabular-nums shrink-0 font-semibold">
                        ✓ {formatShortPrintDate(d.applied_date)}{' '}
                        <span className="text-slate-500 font-normal">
                          {d.network_type === 'private' ? 'Priv' : 'SUS'}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="col-span-5 border border-slate-400 rounded-sm overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-slate-200 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-slate-800 border-b border-slate-400">
                  Próximas Vacinas Previstas
                </div>
                <div className="p-1.5 space-y-1">
                  {plan.plannedVisits.length === 0 ? (
                    <p className="text-[8px] text-emerald-800 font-bold">✓ Calendário 100% em dia!</p>
                  ) : (
                    plan.plannedVisits.slice(0, 3).map((v) => (
                      <div key={v.id} className="text-[8px] leading-snug border-b border-slate-200 pb-1 last:border-0 last:pb-0">
                        <span className={cn('font-black', v.urgency === 'overdue' ? 'text-rose-700' : 'text-teal-800')}>
                          {v.urgency === 'overdue' ? 'REGULARIZAR:' : `${formatShortPrintDate(v.date)}:`}
                        </span>{' '}
                        <span className="text-slate-800">
                          {v.doses.map((d) => `${d.shortName} (${d.doseLabel})`).join(', ')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="px-1.5 py-1 bg-slate-50 border-t border-slate-300 text-[7px] text-slate-600 flex items-center justify-between">
                <span>Legenda: ✓ Aplicada | Prev. Prevista | — Não aplicável</span>
                <span className="font-bold">Doses: {plan.stats.appliedTotal}</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ========================================================================
          INTERFACE INTERATIVA DE TELA (OCULTA NA IMPRESSÃO)
         ======================================================================== */}
      <div className={cn(embedded ? 'space-y-5' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-5', 'print:hidden')}>
        {/* ZERO STATE */}
        {!loadingProfiles && profiles.length === 0 ? (
          <Card className="border-b-[3px] border-teal-500/30 overflow-hidden shadow-md">
            <div className="bg-gradient-to-br from-teal-600 via-cyan-700 to-sky-700 text-white p-6 sm:p-10 relative overflow-hidden">
              <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />
              <div className="absolute right-10 bottom-2 opacity-15 pointer-events-none hidden sm:block">
                <ShieldCheck className="w-36 h-36" />
              </div>
              <div className="relative z-10 max-w-2xl space-y-4">
                <Badge className="bg-white/20 hover:bg-white/25 text-white border-white/30 backdrop-blur-xs gap-1.5 text-xs">
                  <Sparkles className="w-3.5 h-3.5" /> Calendário PNI (SUS) + Rede Privada (SBIm / SBP)
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Caderneta Digital de Vacinação da Família
                </h2>
                <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                  Cadastre a data de nascimento da criança e registre as vacinas que ela já tomou na rede pública (SUS) ou privada. O CasaPlan calcula e organiza automaticamente as datas das próximas doses e reforços.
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
          </Card>
        ) : null}

        {/* BARRA DE SELEÇÃO DE CRIANÇAS (oculta quando controlado pelo Hub Pessoal) */}
        {profiles.length > 0 && !forcedProfileId && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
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

        {/* HERO DIGITAL DA CARTEIRINHA (compacto sem duplicar cabeçalho quando integrado ao Hub de Saúde) */}
        {activeProfile && plan && (
          <>
            <Card className="overflow-hidden border-b-[3px] border-teal-600/30 shadow-xs">
              {forcedProfileId ? (
                /* BARRA COMPACTA EM 1 ANDAR QUANDO INTEGRADO AO HUB DE SAÚDE (sem porcentagens concorrentes) */
                <div className="p-3.5 sm:px-4 bg-gradient-to-r from-teal-500/[0.08] via-card to-card flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div
                      className={cn(
                        'inline-flex items-center gap-2 px-3 py-1.5 rounded-xl font-extrabold text-xs border',
                        plan.stats.overdueCount > 0
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                          : 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                      )}
                    >
                      {plan.stats.overdueCount > 0 ? (
                        <>
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            {plan.stats.overdueCount}{' '}
                            {plan.stats.overdueCount === 1 ? 'vacina em atraso' : 'vacinas em atraso'}
                          </span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Em dia para a idade ({plan.ageFormatted})</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setActiveTab('history')}
                        className="px-2.5 py-1 rounded-lg bg-muted/60 hover:bg-muted text-foreground font-semibold transition-colors cursor-pointer tabular-nums"
                      >
                        <strong>{plan.stats.appliedTotal}</strong> aplicadas
                      </button>
                      {plan.stats.dueSoonCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('schedule')}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-900 dark:text-amber-300 font-bold transition-colors cursor-pointer tabular-nums"
                        >
                          {plan.stats.dueSoonCount} nos próx. 30d
                        </button>
                      )}
                      {plan.stats.nextVisit && plan.stats.nextVisit.urgency !== 'overdue' && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('schedule')}
                          className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-800 dark:text-sky-300 font-semibold transition-colors cursor-pointer tabular-nums"
                        >
                          Próx. ida: <strong>{formatDateBR(plan.stats.nextVisit.date)}</strong>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      onClick={openRegisterNewVaccine}
                      className="h-8 bg-teal-600 hover:bg-teal-700 text-white font-extrabold gap-1.5 shadow-xs text-xs"
                    >
                      <Syringe className="w-3.5 h-3.5" /> Registrar Vacina
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setBatchOpen(true)}
                      className="h-8 font-bold gap-1.5 text-xs border-teal-600/40 text-teal-700 dark:text-teal-300"
                    >
                      <Layers className="w-3.5 h-3.5" /> Preencher em Lote
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={copyWhatsAppSummary}
                      className="h-8 font-bold gap-1.5 text-xs"
                      title="Copiar resumo para WhatsApp ou pediatra"
                    >
                      <Copy className="w-3.5 h-3.5" /> Resumo
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.print()}
                      className="h-8 font-bold gap-1.5 text-xs"
                      title="Imprimir caderneta matricial em 1 folha A4"
                    >
                      <Printer className="w-3.5 h-3.5" /> Imprimir (1 folha)
                    </Button>
                  </div>
                </div>
              ) : (
                <>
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
                              <ShieldCheck className="w-3 h-3" />{' '}
                              {includePrivateSbim ? 'Calendário SUS + SBIm' : 'Calendário SUS (PNI)'}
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
                              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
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

                          <p className="text-xs text-white/90 font-semibold pt-0.5">
                            {plan.stats.appliedUpToNow} de {plan.stats.expectedUpToNow} doses esperadas até a idade atual concluídas
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={openRegisterNewVaccine}
                          className="bg-white text-teal-900 hover:bg-teal-50 font-extrabold gap-1.5 shadow-sm"
                        >
                          <Syringe className="w-4 h-4" /> Registrar Vacina
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setBatchOpen(true)}
                          className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold gap-1.5"
                        >
                          <Layers className="w-3.5 h-3.5" /> Preencher em Lote
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={copyWhatsAppSummary}
                          className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold gap-1.5"
                        >
                          <Copy className="w-3.5 h-3.5" /> Resumo
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => window.print()}
                          className="bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" /> Imprimir (1 folha)
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* 4 KPIs TÁTEIS CLICÁVEIS (somente na tela standalone) */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border bg-card">
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className="p-4 flex items-center gap-3 text-left hover:bg-muted/40 transition-colors cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Aplicadas</p>
                        <p className="text-xl font-black tabular-nums leading-tight">{plan.stats.appliedTotal}</p>
                        <p className="text-[11px] text-muted-foreground">registradas na carteira</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('schedule')}
                      className={cn(
                        'p-4 flex items-center gap-3 text-left hover:bg-muted/40 transition-colors cursor-pointer',
                        plan.stats.overdueCount > 0 && 'bg-rose-500/5'
                      )}
                    >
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
                            plan.stats.overdueCount > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {plan.stats.overdueCount}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {plan.stats.overdueCount > 0 ? 'pendentes de regularização' : 'tudo em dia! 🎉'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('schedule')}
                      className="p-4 flex items-center gap-3 text-left hover:bg-muted/40 transition-colors cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Próx. 30 dias</p>
                        <p className="text-xl font-black tabular-nums leading-tight">{plan.stats.dueSoonCount}</p>
                        <p className="text-[11px] text-muted-foreground">doses para agendar</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('schedule')}
                      className="p-4 flex items-center gap-3 text-left hover:bg-muted/40 transition-colors cursor-pointer"
                    >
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
                    </button>
                  </div>
                </>
              )}
            </Card>

            {/* ABAS PRINCIPAIS (3 ABAS LIMPAS SEM SOBREPOSIÇÃO) */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <TabsList className="grid grid-cols-3 w-full sm:w-auto sm:inline-grid h-auto gap-1 p-1">
                  <TabsTrigger value="schedule" className="gap-1.5 py-2 text-xs font-bold">
                    <CalendarClock className="w-4 h-4" /> Próximas
                    {plan.plannedVisits.length > 0 && (
                      <Badge variant="secondary" className="ml-0.5 text-[10px] px-1.5 py-0 h-4">
                        {plan.plannedVisits.length}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="booklet" className="gap-1.5 py-2 text-xs font-bold">
                    <BookOpen className="w-4 h-4" /> Caderneta
                  </TabsTrigger>
                  <TabsTrigger value="history" className="gap-1.5 py-2 text-xs font-bold">
                    <History className="w-4 h-4" /> Histórico ({doses.length})
                  </TabsTrigger>
                </TabsList>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Seletor de Escopo do Calendário: SUS (PNI) vs Completo (+ SBIm Privada) */}
                  <div className="inline-flex items-center rounded-xl border bg-card p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => togglePrivateSbim(false)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer',
                        !includePrivateSbim
                          ? 'bg-teal-600 text-white shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      SUS (PNI)
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePrivateSbim(true)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer',
                        includePrivateSbim
                          ? 'bg-violet-600 text-white shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      + Privada (SBIm)
                    </button>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer select-none">
                    <Switch checked={includePreadolescent} onCheckedChange={setIncludePreadolescent} />
                    <span>9–14 anos</span>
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
                    {(() => {
                      const immediateCount = plan.plannedVisits.some((v) => v.urgency === 'overdue') ? 3 : 2;
                      const visibleVisits = showAllFutureVisits
                        ? plan.plannedVisits
                        : plan.plannedVisits.slice(0, immediateCount);
                      const hiddenCount = plan.plannedVisits.length - visibleVisits.length;

                      return (
                        <>
                          {visibleVisits.map((visit) => {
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

                                  <div className="flex flex-wrap items-center gap-1.5">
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
                                                {fullComputed?.schedule.networkScope === 'sbim_extra' && (
                                                  <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30 text-[10px]">
                                                    SBIm Privada
                                                  </Badge>
                                                )}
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

                                        <div className="pl-2 pt-1 flex items-center justify-end gap-2 border-t border-border/50">
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                              fullComputed
                                                ? openRegisterPniDose(fullComputed)
                                                : openRegisterFollowUpExtra(dose)
                                            }
                                            className="h-7 text-xs font-bold gap-1 border-teal-500/40 text-teal-700 dark:text-teal-300 hover:bg-teal-500/10"
                                          >
                                            <Syringe className="w-3.5 h-3.5" /> Registrar aplicação
                                          </Button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </CardContent>
                              </Card>
                            );
                          })}

                          {plan.plannedVisits.length > immediateCount && (
                            <div className="flex justify-center pt-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setShowAllFutureVisits((v) => !v)}
                                className="h-8 text-xs font-bold gap-1.5"
                              >
                                <ChevronDown
                                  className={cn('w-3.5 h-3.5 transition-transform', showAllFutureVisits && 'rotate-180')}
                                />
                                {showAllFutureVisits
                                  ? 'Recolher visitas dos próximos anos'
                                  : `Ver mais ${hiddenCount} ${hiddenCount === 1 ? 'visita futura' : 'visitas futuras'} do calendário`}
                              </Button>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </TabsContent>

              {/* ==================== ABA 2: CADERNETA UNIFICADA (POR IDADE | POR VACINA) ==================== */}
              <TabsContent value="booklet" className="space-y-4">
                <Card>
                  <CardContent className="p-3.5 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 flex-1">
                        {/* Alternador Por Idade | Por Vacina */}
                        <div className="inline-flex items-center rounded-xl border bg-muted/40 p-0.5 text-xs shrink-0">
                          <button
                            type="button"
                            onClick={() => setBookletMode('age')}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer',
                              bookletMode === 'age'
                                ? 'bg-card text-foreground shadow-2xs border border-border/60'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            <BookOpen className="w-3.5 h-3.5 text-teal-600" /> Por Idade
                          </button>
                          <button
                            type="button"
                            onClick={() => setBookletMode('series')}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer',
                              bookletMode === 'series'
                                ? 'bg-card text-foreground shadow-2xs border border-border/60'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            <Layers className="w-3.5 h-3.5 text-cyan-600" /> Por Vacina
                          </button>
                        </div>

                        {bookletMode === 'age' && (
                          <div className="relative flex-1 min-w-[200px] max-w-md">
                            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Buscar vacina ou doença (ex: meningite, sarampo)..."
                              className="pl-9 h-9 text-xs"
                            />
                          </div>
                        )}
                      </div>

                      {bookletMode === 'age' &&
                        filteredMilestones.some((m) => m.appliedCount === m.totalCount && m.totalCount > 0) &&
                        statusFilter === 'all' &&
                        !searchQuery.trim() && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const next = !expandAllCompleted;
                              setExpandAllCompleted(next);
                              setExpandedCompletedKeys({});
                            }}
                            className="h-8 text-xs font-bold text-muted-foreground hover:text-foreground gap-1 self-start md:self-auto"
                          >
                            <ChevronDown
                              className={cn('w-3.5 h-3.5 transition-transform', expandAllCompleted && 'rotate-180')}
                            />
                            {expandAllCompleted ? 'Recolher concluídos' : 'Expandir concluídos'}
                          </Button>
                        )}
                    </div>

                    {bookletMode === 'age' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'all', label: `Todas (${plan.items.length})` },
                            { id: 'applied', label: `Aplicadas (${plan.stats.appliedPni})` },
                            { id: 'overdue', label: `Em atraso (${plan.items.filter((i) => i.status === 'overdue').length})` },
                            { id: 'due_soon', label: `Próximas (${plan.items.filter((i) => i.status === 'due_soon').length})` },
                            { id: 'upcoming', label: `Previstas (${plan.items.filter((i) => i.status === 'upcoming').length})` },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setStatusFilter(f.id)}
                            className={cn(
                              'px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border',
                              statusFilter === f.id
                                ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                                : 'bg-background text-muted-foreground hover:text-foreground border-border'
                            )}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {bookletMode === 'age' ? (
                  <div className="space-y-3.5">
                    {filteredMilestones.map((milestone) => {
                      const allDone = milestone.appliedCount === milestone.totalCount && milestone.totalCount > 0;
                      const forceOpen = statusFilter !== 'all' || Boolean(searchQuery.trim());
                      const isExpanded =
                        !allDone ||
                        forceOpen ||
                        (expandedCompletedKeys[milestone.key] ?? expandAllCompleted);

                      return (
                        <Card key={milestone.key} className="overflow-hidden border-b-[3px]">
                          <div
                            role={allDone && !forceOpen ? 'button' : undefined}
                            tabIndex={allDone && !forceOpen ? 0 : undefined}
                            onClick={() => {
                              if (!allDone || forceOpen) return;
                              setExpandedCompletedKeys((prev) => ({
                                ...prev,
                                [milestone.key]: !(prev[milestone.key] ?? expandAllCompleted),
                              }));
                            }}
                            onKeyDown={(e) => {
                              if ((e.key === 'Enter' || e.key === ' ') && allDone && !forceOpen) {
                                e.preventDefault();
                                setExpandedCompletedKeys((prev) => ({
                                  ...prev,
                                  [milestone.key]: !(prev[milestone.key] ?? expandAllCompleted),
                                }));
                              }
                            }}
                            className={cn(
                              'px-4 sm:px-5 py-3 bg-muted/40 flex flex-wrap items-center justify-between gap-2 transition-colors',
                              isExpanded && 'border-b',
                              allDone && !forceOpen && 'cursor-pointer hover:bg-muted/70 select-none'
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={cn(
                                  'w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border',
                                  allDone
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : milestone.overdueCount > 0
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                      : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30'
                                )}
                              >
                                {allDone ? <CheckCircle2 className="w-4.5 h-4.5" /> : milestone.key.toUpperCase()}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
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
                              {allDone && !forceOpen && (
                                <ChevronDown
                                  className={cn(
                                    'w-4 h-4 text-muted-foreground transition-transform duration-200',
                                    isExpanded && 'rotate-180'
                                  )}
                                />
                              )}
                            </div>
                          </div>

                          {isExpanded && (
                            <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                              {milestone.items.map((item) => {
                                const rec = item.record;
                                const appliedAge = rec ? getAppliedAgeText(activeProfile.birth_date, rec.applied_date) : null;
                                const daysSinceApplied = rec ? diffDaysDateOnly(rec.applied_date, plan.today) : null;
                                const isRecentPostVaccine = daysSinceApplied !== null && daysSinceApplied >= 0 && daysSinceApplied <= 2;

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
                                            {item.schedule.networkScope === 'sbim_extra' && (
                                              <Badge className="text-[10px] font-bold bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30">
                                                SBIm Privada
                                              </Badge>
                                            )}
                                            {isRecentPostVaccine && (
                                              <Badge className="text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                                Pós-vacina (48h)
                                              </Badge>
                                            )}
                                          </div>
                                        </div>
                                        {rec ? (
                                          <Badge
                                            variant="outline"
                                            className={cn(
                                              'text-[10px] font-bold shrink-0',
                                              rec.network_type === 'private'
                                                ? 'border-violet-500/40 text-violet-700 dark:text-violet-300 bg-violet-500/10'
                                                : 'border-teal-500/40 text-teal-700 dark:text-teal-300 bg-teal-500/10'
                                            )}
                                          >
                                            {rec.network_type === 'private' ? 'Rede Privada' : 'SUS'}
                                          </Badge>
                                        ) : (
                                          statusBadge(item.status)
                                        )}
                                      </div>

                                      <p className="text-xs text-muted-foreground leading-relaxed">
                                        <strong className="text-foreground/80">Previne:</strong>{' '}
                                        {item.schedule.diseasesPrevented}
                                      </p>

                                      {rec ? (
                                        <div className="rounded-xl bg-emerald-500/10 border border-dashed border-emerald-600/35 p-2.5 space-y-1">
                                          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center gap-1">
                                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                            <span>Aplicada em {formatDateBR(rec.applied_date)}</span>
                                            {appliedAge && (
                                              <span className="font-normal normal-case tracking-normal text-muted-foreground">
                                                ({appliedAge})
                                              </span>
                                            )}
                                          </span>

                                          {item.coveredByEquivalent && (
                                            <p className="text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                              ✓ Coberta via {rec.vaccine_name} ({rec.dose_label})
                                            </p>
                                          )}

                                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-foreground/85">
                                            {rec.lot_number && (
                                              <span className="truncate">
                                                <strong>Lote:</strong> {rec.lot_number}
                                              </span>
                                            )}
                                            {rec.manufacturer && (
                                              <span className="truncate">
                                                <strong>Fabricante:</strong> {rec.manufacturer}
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
                                              Data prevista:{' '}
                                              <span className="tabular-nums">{formatDateBR(item.scheduledDate)}</span>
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
                                          <p className="text-[11px] text-muted-foreground leading-snug">{item.dateReason}</p>
                                        </div>
                                      )}

                                      {!rec && (
                                        <p className="text-[11px] text-muted-foreground/90 italic leading-snug">
                                          💡 {item.schedule.clinicalNote}
                                        </p>
                                      )}
                                    </div>

                                    <div className="pl-2 pt-2 border-t border-border/50 flex flex-wrap items-center justify-between gap-1.5">
                                      {rec ? (
                                        <>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => openPostVaccineModal(rec)}
                                            className="h-7 text-xs gap-1 border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
                                            title="Registrar reação pós-vacinal ou febre/antitérmico"
                                          >
                                            <Thermometer className="w-3 h-3" /> Reação / Febre
                                          </Button>
                                          <div className="flex items-center gap-1 ml-auto">
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              onClick={() => openEditRecord(rec)}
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
                                          </div>
                                        </>
                                      ) : (
                                        <Button
                                          size="sm"
                                          onClick={() => openRegisterPniDose(item)}
                                          className="h-8 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white gap-1.5 ml-auto"
                                        >
                                          <Syringe className="w-3.5 h-3.5" /> Registrar aplicação
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </CardContent>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                ) : (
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
                )}
              </TabsContent>

              {/* ==================== ABA 4: HISTÓRICO & VACINAS EXTRAS / REDE PRIVADA ==================== */}
              <TabsContent value="history" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: `Todas (${doses.length})` },
                        { id: 'sus', label: `SUS (${doses.filter((d) => d.network_type === 'sus').length})` },
                        { id: 'private', label: `Rede Privada (${doses.filter((d) => d.network_type === 'private').length})` },
                        { id: 'extra', label: `Fora do PNI (${plan.extraDoses.length})` },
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
                    onClick={openRegisterNewVaccine}
                    className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
                  >
                    <Syringe className="w-4 h-4" /> Registrar Vacina
                  </Button>
                </div>

                {filteredHistory.length === 0 ? (
                  <Card>
                    <CardContent className="p-10 text-center space-y-2">
                      <Syringe className="w-10 h-10 text-muted-foreground/40 mx-auto" />
                      <p className="text-sm font-bold">Nenhuma vacina registrada neste filtro ainda</p>
                      <p className="text-xs text-muted-foreground">
                        Clique em "Registrar Vacina" para cadastrar doses aplicadas na rede pública (SUS) ou privada.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {filteredHistory.map((d) => {
                      const appliedAge = getAppliedAgeText(activeProfile.birth_date, d.applied_date);
                      return (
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
                                {appliedAge && (
                                  <span className="font-normal text-muted-foreground"> ({appliedAge})</span>
                                )}
                                {d.next_due_date && (
                                  <>
                                    {' '}
                                    • Próx. dose:{' '}
                                    <strong className="text-teal-700 dark:text-teal-400">
                                      {formatDateBR(d.next_due_date)}
                                    </strong>
                                  </>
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
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-xs text-muted-foreground bg-muted/40 rounded-xl p-2.5">
                            <span>
                              <strong>Lote:</strong> {d.lot_number || '—'}
                            </span>
                            <span>
                              <strong>Fabricante:</strong> {d.manufacturer || '—'}
                            </span>
                            <span className="col-span-2">
                              <Building2 className="w-3 h-3 inline mr-1" />
                              <strong>Local:</strong> {d.location_name || '—'}
                            </span>
                            {d.professional_name && (
                              <span>
                                <strong>Profissional:</strong> {d.professional_name}
                              </span>
                            )}
                            {d.application_site && (
                              <span>
                                <strong>Via/Local:</strong> {d.application_site}
                              </span>
                            )}
                            {d.reactions && (
                              <span className="col-span-2">
                                <strong>Reações:</strong> {d.reactions}
                              </span>
                            )}
                            {d.notes && <span className="col-span-2 italic">"{d.notes}"</span>}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openPostVaccineModal(d)}
                                className="h-7 text-xs gap-1 border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
                              >
                                <Thermometer className="w-3 h-3" /> Reação / Febre
                              </Button>
                              {d.attachment_url && (
                                <Button
                                  size="sm"
                                  variant="link"
                                  onClick={() => setPreviewPhotoUrl(d.attachment_url!)}
                                  className="h-7 px-0 text-xs text-teal-700 dark:text-teal-300 gap-1"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" /> Etiqueta
                                </Button>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openEditRecord(d)}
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
                      );
                    })}
                  </div>
                )}
              </TabsContent>
            </Tabs>

            {/* RODAPÉ DE REFERÊNCIA OFICIAL */}
            <Card className="bg-muted/35 border-dashed">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-foreground">Referências Oficiais:</strong> Esquemas públicos baseados no{' '}
                    <strong>Calendário Nacional de Vacinação da Criança (PNI — Ministério da Saúde)</strong> e esquemas da rede privada alinhados à{' '}
                    <strong>SBIm / SBP</strong> (Hexavalente, Pneumo 15/20, Rotavírus Pentavalente, Meningo ACWY/B, Hepatite A 2 doses e HPV9).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                  onValueChange={(v) =>
                    setProfileForm((p) => ({ ...p, sex: v === 'none' ? '' : (v as 'F' | 'M' | 'O') }))
                  }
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
                      <SelectItem key={bt} value={bt}>
                        {bt}
                      </SelectItem>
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

          <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-between gap-2">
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
              <Button variant="outline" onClick={() => setProfileOpen(false)}>
                Cancelar
              </Button>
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

      {/* ==================== MODAL INTELIGENTE: REGISTRAR VACINA ==================== */}
      <Dialog open={doseOpen} onOpenChange={setDoseOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Syringe className="w-5 h-5 text-teal-600" />
              {doseForm.id ? 'Editar Vacina' : 'Registrar Vacina'}
            </DialogTitle>
            <DialogDescription>Cadastro de vacinas</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 1. REDE (adapta automaticamente o catálogo SUS vs Privada) */}
              <div className="space-y-1.5">
                <Label>Rede *</Label>
                <Select
                  value={doseForm.network_type}
                  onValueChange={(v) => handleChangeNetwork(v as 'sus' | 'private')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sus">SUS (Rede Pública — PNI)</SelectItem>
                    <SelectItem value="private">Rede Privada (Clínica — SBIm/SBP)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* 2. DATA DA APLICAÇÃO */}
              <div className="space-y-1.5">
                <Label>Data da Aplicação *</Label>
                <Input
                  type="date"
                  value={doseForm.applied_date}
                  onChange={(e) =>
                    setDoseForm((p) => ({
                      ...p,
                      applied_date: e.target.value,
                      next_date_manual: false,
                    }))
                  }
                />
              </div>

              {/* 3. SELECT INTELIGENTE DE VACINA (SUS/PNI + REDE PRIVADA) */}
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Vacina *</Label>
                <Select value={doseForm.catalog_id || undefined} onValueChange={handleSelectVaccine}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a vacina do esquema..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectGroup>
                      <SelectLabel className="text-[11px] font-extrabold text-teal-700 dark:text-teal-400">
                        {doseForm.network_type === 'private'
                          ? 'Esquema Rede Privada (SBIm / SBP)'
                          : 'Calendário Nacional SUS (PNI)'}
                      </SelectLabel>
                      {primaryCatalogOptions.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>
                          {entry.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>

                    <SelectGroup>
                      <SelectLabel className="text-[11px] font-extrabold text-muted-foreground pt-2">
                        {doseForm.network_type === 'private'
                          ? 'Outras Vacinas do SUS (PNI)'
                          : 'Vacinas Específicas da Rede Privada (SBIm)'}
                      </SelectLabel>
                      {secondaryCatalogOptions.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>
                          {entry.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>

                    <SelectGroup>
                      <SelectLabel className="text-[11px] font-extrabold text-muted-foreground pt-2">
                        Personalizado
                      </SelectLabel>
                      <SelectItem value={CUSTOM_VACCINE_ID}>Outra vacina (digitar manualmente)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>

                {selectedCatalogEntry && (
                  <div className="rounded-xl bg-teal-500/[0.06] border border-teal-500/20 px-3 py-2 text-[11px] space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] font-bold bg-background">
                        {selectedCatalogEntry.schemeBadge}
                      </Badge>
                      <span className="font-semibold text-foreground/90">{selectedCatalogEntry.schemeSummary}</span>
                    </div>
                    <p className="text-muted-foreground">
                      <strong>Previne:</strong> {selectedCatalogEntry.diseasesPrevented}
                    </p>
                  </div>
                )}

                {doseForm.catalog_id === CUSTOM_VACCINE_ID && (
                  <Input
                    value={doseForm.vaccine_name}
                    onChange={(e) => setDoseForm((p) => ({ ...p, vaccine_name: e.target.value }))}
                    placeholder="Digite o nome da vacina..."
                    className="mt-1.5"
                  />
                )}
              </div>

              {/* 4. SEGUNDO SELECT INTELIGENTE DE DOSE (HABILITADO CONFORME A VACINA) */}
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Dose *</Label>
                {selectedCatalogEntry ? (
                  <Select value={doseForm.dose_option_id || undefined} onValueChange={handleSelectDoseOption}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a dose..." />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedCatalogEntry.doses.map((d) => {
                        const alreadyTaken = isCatalogDoseRegistered(
                          d.scheduleCode,
                          selectedCatalogEntry.name,
                          d.label
                        );
                        return (
                          <SelectItem key={d.id} value={d.id}>
                            {d.label} — {d.milestoneHint}
                            {alreadyTaken ? ' (✓ já registrada)' : ''}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                ) : doseForm.catalog_id === CUSTOM_VACCINE_ID ? (
                  <Input
                    value={doseForm.dose_label}
                    onChange={(e) => setDoseForm((p) => ({ ...p, dose_label: e.target.value }))}
                    placeholder="Ex: 1ª dose, 2ª dose, Reforço, Dose única..."
                  />
                ) : (
                  <Select disabled>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione uma vacina primeiro para habilitar as doses" />
                    </SelectTrigger>
                    <SelectContent />
                  </Select>
                )}
              </div>

              {/* 5. CARD INTELIGENTE DE PRÓXIMA DOSE / REFORÇO (exibido apenas se a vacina tiver mais de 1 dose / reforço ou for personalizada) */}
              {((selectedCatalogEntry && (selectedCatalogEntry.doses.length > 1 || nextDoseSuggestion.hasNext)) ||
                doseForm.catalog_id === CUSTOM_VACCINE_ID ||
                Boolean(doseForm.next_due_date)) && (
              <div className="space-y-2 sm:col-span-2 p-3.5 rounded-xl bg-violet-500/[0.06] border border-violet-500/25">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-extrabold text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                    Próxima dose / reforço (calculado automaticamente)
                  </Label>
                  {doseForm.next_date_manual && nextDoseSuggestion.suggestedDate && (
                    <button
                      type="button"
                      onClick={() =>
                        setDoseForm((p) => ({
                          ...p,
                          next_date_manual: false,
                          next_due_date: nextDoseSuggestion.suggestedDate || '',
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Recalcular ({formatDateBR(nextDoseSuggestion.suggestedDate)})
                    </button>
                  )}
                </div>

                {nextDoseSuggestion.hasNext ? (
                  <div className="text-[11px] text-foreground/85 bg-background/80 rounded-lg px-2.5 py-1.5 border border-violet-500/20">
                    <strong>Próxima prevista:</strong> {nextDoseSuggestion.nextDoseLabel}
                    {doseForm.next_due_date && (
                      <>
                        {' '}
                        em <strong className="text-violet-700 dark:text-violet-300">{formatDateBR(doseForm.next_due_date)}</strong>
                      </>
                    )}
                    <p className="text-[10.5px] text-muted-foreground mt-0.5">{nextDoseSuggestion.reason}</p>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">{nextDoseSuggestion.reason}</p>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <Input
                    type="date"
                    value={doseForm.next_due_date}
                    onChange={(e) =>
                      setDoseForm((p) => ({
                        ...p,
                        next_due_date: e.target.value,
                        next_date_manual: true,
                      }))
                    }
                    className="w-40 h-8 text-xs bg-background"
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
                      className="h-8 text-xs px-2"
                      onClick={() =>
                        setDoseForm((p) => ({
                          ...p,
                          next_due_date: addDaysDateOnly(p.applied_date || getTodayDateOnly(), opt.days),
                          next_date_manual: true,
                        }))
                      }
                    >
                      {opt.label}
                    </Button>
                  ))}
                  {doseForm.next_due_date && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs px-2 text-muted-foreground"
                      onClick={() =>
                        setDoseForm((p) => ({
                          ...p,
                          next_due_date: '',
                          next_date_manual: true,
                        }))
                      }
                    >
                      Limpar
                    </Button>
                  )}
                </div>
                {doseForm.next_due_date && (
                  <p className="text-[10.5px] text-teal-700 dark:text-teal-400 font-semibold">
                    ✓ Ao salvar, esta próxima dose aparecerá automaticamente na agenda de vacinas pendentes/futuras.
                  </p>
                )}
              </div>
              )}

              {/* 6. CAMADA OPCIONAL RECOLHÍVEL (Lote, Local/UBS, Fabricante, Foto, Observações) */}
              <div className="sm:col-span-2 border rounded-xl overflow-hidden bg-muted/20">
                <button
                  type="button"
                  onClick={() => setShowOptionalDetails((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-foreground hover:bg-muted/50 transition-colors cursor-pointer select-none"
                >
                  <span>
                    {showOptionalDetails
                      ? 'Ocultar detalhes do comprovante (opcional)'
                      : '+ Detalhes do comprovante, lote, local e foto (opcional)'}
                  </span>
                  <ChevronDown
                    className={cn('w-4 h-4 text-muted-foreground transition-transform', showOptionalDetails && 'rotate-180')}
                  />
                </button>

                {showOptionalDetails && (
                  <div className="p-3.5 pt-2 border-t grid grid-cols-1 sm:grid-cols-2 gap-3 bg-card">
                    <div className="space-y-1.5">
                      <Label>Número do Lote</Label>
                      <Input
                        value={doseForm.lot_number}
                        onChange={(e) => setDoseForm((p) => ({ ...p, lot_number: e.target.value }))}
                        placeholder="Ex: 240182B"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Local (UBS / Posto / Clínica)</Label>
                      <Input
                        value={doseForm.location_name}
                        onChange={(e) => setDoseForm((p) => ({ ...p, location_name: e.target.value }))}
                        placeholder="Ex: UBS Centro, Clínica Vacinar"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>Fabricante</Label>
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
                      <Label>Profissional / Coren</Label>
                      <Input
                        value={doseForm.professional_name}
                        onChange={(e) => setDoseForm((p) => ({ ...p, professional_name: e.target.value }))}
                        placeholder="Nome do vacinador"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Local de Aplicação / Via</Label>
                      <Input
                        value={doseForm.application_site}
                        onChange={(e) => setDoseForm((p) => ({ ...p, application_site: e.target.value }))}
                        placeholder="Ex: Coxa esquerda, Via oral"
                      />
                    </div>

                    <div className="sm:col-span-2 flex flex-wrap gap-1 -mt-1.5">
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

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>Foto da Etiqueta / Carimbo da Caderneta</Label>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-input bg-background hover:bg-muted text-xs font-bold cursor-pointer transition-colors">
                          <Upload className="w-3.5 h-3.5 text-teal-600" />
                          <span>
                            {uploadingPhoto ? 'Enviando...' : doseForm.attachment_url ? 'Trocar foto' : 'Anexar foto'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleUploadPhoto}
                            disabled={uploadingPhoto}
                          />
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
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDoseOpen(false)}>
              Cancelar
            </Button>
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

      {/* ==================== MODAL: PÓS-VACINA (REAÇÃO & DIÁRIO DE FEBRE) ==================== */}
      <Dialog open={Boolean(reactionTarget)} onOpenChange={(o) => !o && setReactionTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Thermometer className="w-5 h-5 text-rose-600" />
              Pós-Vacina: Reação ou Febre
            </DialogTitle>
            <DialogDescription>
              {reactionTarget
                ? `${reactionTarget.vaccine_name} (${reactionTarget.dose_label}) • aplicada em ${formatDateBR(reactionTarget.applied_date)}`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label>Reação observada na criança</Label>
              <Input
                value={reactionForm.reactions}
                onChange={(e) => setReactionForm((p) => ({ ...p, reactions: e.target.value }))}
                placeholder="Ex: Febre 38.2°C, dor local na coxa..."
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {QUICK_REACTIONS.map((rx) => (
                  <button
                    key={rx}
                    type="button"
                    onClick={() =>
                      setReactionForm((p) => ({
                        ...p,
                        reactions: rx,
                        logToFeverDiary: rx.toLowerCase().includes('febre') ? true : p.logToFeverDiary,
                      }))
                    }
                    className={cn(
                      'px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer border transition-colors',
                      reactionForm.reactions === rx
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-muted/80 hover:bg-muted border-transparent'
                    )}
                  >
                    {rx}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl border bg-rose-500/[0.04] border-rose-500/20 space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                <span className="text-xs font-bold text-foreground">
                  Registrar temperatura / antitérmico no Diário de Febre
                </span>
                <Switch
                  checked={reactionForm.logToFeverDiary}
                  onCheckedChange={(v) => setReactionForm((p) => ({ ...p, logToFeverDiary: v }))}
                />
              </label>

              {reactionForm.logToFeverDiary && (
                <div className="space-y-2.5 pt-1 border-t border-rose-500/15">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">Temperatura (°C)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={reactionForm.temperature}
                        onChange={(e) => setReactionForm((p) => ({ ...p, temperature: e.target.value }))}
                        placeholder="Ex: 38.1"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Intervalo próx. dose</Label>
                      <Select
                        value={reactionForm.interval_hours}
                        onValueChange={(v) => setReactionForm((p) => ({ ...p, interval_hours: v }))}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="4">A cada 4h</SelectItem>
                          <SelectItem value="6">A cada 6h</SelectItem>
                          <SelectItem value="8">A cada 8h</SelectItem>
                          <SelectItem value="12">A cada 12h</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">Antitérmico (opcional)</Label>
                      <Input
                        value={reactionForm.medication_name}
                        onChange={(e) => setReactionForm((p) => ({ ...p, medication_name: e.target.value }))}
                        placeholder="Dipirona / Paracetamol"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Dose dada</Label>
                      <Input
                        value={reactionForm.medication_dose}
                        onChange={(e) => setReactionForm((p) => ({ ...p, medication_dose: e.target.value }))}
                        placeholder="Ex: 10 gotas / 3 mL"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {['Dipirona', 'Paracetamol', 'Ibuprofeno'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setReactionForm((p) => ({ ...p, medication_name: m }))}
                        className="px-2 py-0.5 rounded-md bg-background border text-[10px] font-semibold hover:bg-muted cursor-pointer"
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setReactionTarget(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => savePostVaccineMutation.mutate()}
              disabled={savePostVaccineMutation.isPending}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              {savePostVaccineMutation.isPending ? 'Salvando...' : 'Salvar Pós-Vacina'}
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

      {activeProfile && (
        <VaccineBatchModal
          open={batchOpen}
          onOpenChange={setBatchOpen}
          profile={activeProfile}
          existingDoses={doses}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ['vaccine-doses'] });
            queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
            queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
          }}
        />
      )}
    </div>
  );
}
