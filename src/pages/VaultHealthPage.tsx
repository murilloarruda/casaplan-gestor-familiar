import { useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Car,
  HeartPulse,
  Plus,
  Trash2,
  ExternalLink,
  Upload,
  AlertTriangle,
  PawPrint,
  Wrench,
  Thermometer,
  Pill,
  Clock,
  Copy,
  MessageCircle,
  Syringe,
  Pencil,
  Search,
  CheckCircle2,
  Lock,
  Unlock,
  FileText,
  KeyRound,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatDateBR, formatDateTimeBR } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const QUICK_MEDS = ['Dipirona', 'Paracetamol', 'Ibuprofeno', 'Antialérgico', 'Antibiótico'];
const QUICK_INTERVALS = [4, 6, 8, 12];

function getLocalDateTimeValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${mi}`;
}

export default function VaultHealthPage({
  embeddedSection,
}: {
  embeddedSection?: 'vault' | 'maintenance' | 'health' | 'fever';
} = {}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [searchParams] = useSearchParams();
  const initialTab = embeddedSection || searchParams.get('tab') || 'vault';

  const [vaultOpen, setVaultOpen] = useState(false);
  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultCatFilter, setVaultCatFilter] = useState('all');
  const [vaultProtectedFilter, setVaultProtectedFilter] = useState<'all' | 'protected' | 'expiring'>('all');
  const [vaultForm, setVaultForm] = useState({
    title: '',
    category: 'Documento',
    file_url: '',
    warranty_expiry: '',
    notes: '',
    visibility: 'family',
    is_protected: false,
  });
  const [uploading, setUploading] = useState(false);

  // Proteção por PIN em documentos individuais do Arquivo
  const [unlockedDocIds, setUnlockedDocIds] = useState<Record<string, boolean>>({});
  const [pinPrompt, setPinPrompt] = useState<{
    doc: any;
    action: 'view' | 'edit' | 'delete';
  } | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [setupPinOpen, setSetupPinOpen] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');
  const [newPinConfirm, setNewPinConfirm] = useState('');
  const [savingNewPin, setSavingNewPin] = useState(false);
  const [noPinAdminWarning, setNoPinAdminWarning] = useState(false);

  const [maintOpen, setMaintOpen] = useState(false);
  const [editingMaintId, setEditingMaintId] = useState<string | null>(null);
  const [maintSearch, setMaintSearch] = useState('');
  const [maintTypeFilter, setMaintTypeFilter] = useState('all');
  const [doneMaintItem, setDoneMaintItem] = useState<any | null>(null);
  const [doneForm, setDoneForm] = useState({ next_months: '6', current_km: '', actual_cost: '', launch_expense: false });
  const [maintForm, setMaintForm] = useState({
    asset_name: '', asset_type: 'vehicle', service_title: '', last_done_date: '', next_due_date: '',
    current_km: '', next_due_km: '', estimated_cost: '', notes: '',
  });

  const [healthOpen, setHealthOpen] = useState(false);
  const [healthForm, setHealthForm] = useState({
    subject_name: '', subject_type: 'member', record_type: 'vaccine', title: '',
    schedule_info: '', record_date: '', next_due_date: '', provider_name: '', notes: '',
  });

  // Diário de Febre & Remédios
  const [feverOpen, setFeverOpen] = useState(false);
  const [patientFilter, setPatientFilter] = useState('all');
  const [feverForm, setFeverForm] = useState({
    patient_name: '',
    measured_at: getLocalDateTimeValue(),
    temperature: '',
    medication_name: '',
    medication_dose: '',
    interval_hours: '6',
    symptoms: '',
    notes: '',
  });

  const { data: vaultData } = useQuery({
    queryKey: ['vault'],
    queryFn: () => api.get<{ documents: any[] }>('/api/vault'),
    enabled: !embeddedSection || embeddedSection === 'vault',
  });
  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
    enabled: !embeddedSection || embeddedSection === 'vault',
  });
  const hasFamilyPin = settingsData?.settings?.has_parental_pin === '1';
  const { data: maintData } = useQuery({
    queryKey: ['maintenance'],
    queryFn: () => api.get<{ items: any[] }>('/api/maintenance'),
    enabled: !embeddedSection || embeddedSection === 'maintenance',
  });
  const { data: healthData } = useQuery({
    queryKey: ['health-records'],
    queryFn: () => api.get<{ records: any[] }>('/api/health-records'),
    enabled: !embeddedSection || embeddedSection === 'health',
  });
  const { data: feverData } = useQuery({
    queryKey: ['fever-logs'],
    queryFn: () => api.get<{ logs: any[] }>('/api/fever-logs'),
    enabled: !embeddedSection || embeddedSection === 'fever',
    refetchInterval: 60_000,
  });

  const docs = vaultData?.documents || [];
  const maintItems = maintData?.items || [];
  const healthRecords = healthData?.records || [];
  const allFeverLogs = feverData?.logs || [];

  const patients = useMemo(
    () => Array.from(new Set(allFeverLogs.map((l) => l.patient_name))).sort(),
    [allFeverLogs]
  );

  const feverLogs = useMemo(
    () => (patientFilter === 'all' ? allFeverLogs : allFeverLogs.filter((l) => l.patient_name === patientFilter)),
    [allFeverLogs, patientFilter]
  );

  // Última dose por paciente para o cartão de Próxima Dose
  const nextDoseByPatient = useMemo(() => {
    const map = new Map<string, any>();
    for (const l of allFeverLogs) {
      if (l.medication_name && l.next_dose_at && !map.has(l.patient_name)) {
        map.set(l.patient_name, l);
      }
    }
    return Array.from(map.values());
  }, [allFeverLogs]);

  const createFeverMutation = useMutation({
    mutationFn: () => api.post('/api/fever-logs', feverForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fever-logs'] });
      toast.success('Registro salvo no Diário de Febre!');
      setFeverOpen(false);
      setFeverForm({
        patient_name: feverForm.patient_name,
        measured_at: getLocalDateTimeValue(),
        temperature: '',
        medication_name: '',
        medication_dose: '',
        interval_hours: '6',
        symptoms: '',
        notes: '',
      });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteFeverMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/fever-logs/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fever-logs'] }),
  });

  const buildPediatricianReport = () => {
    const target = patientFilter === 'all' ? 'Família' : patientFilter;
    const lines = [`🤒 *Diário de Febre & Remédios — ${target}*`, ''];
    for (const l of feverLogs.slice(0, 25)) {
      const parts = [`• ${formatDateTimeBR(l.measured_at)} (${l.patient_name})`];
      if (l.temperature !== null) parts.push(`Temp: ${l.temperature.toFixed(1)}°C`);
      if (l.medication_name) parts.push(`Remédio: ${l.medication_name}${l.medication_dose ? ` (${l.medication_dose})` : ''}`);
      if (l.symptoms) parts.push(`Sintomas: ${l.symptoms}`);
      lines.push(parts.join(' | '));
    }
    return lines.join('\n');
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post<{ url: string }>('/api/uploads', fd);
      setVaultForm((p) => ({ ...p, file_url: res.url }));
      toast.success('Arquivo anexado!');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const createVaultMutation = useMutation({
    mutationFn: () =>
      editingVaultId
        ? api.put(`/api/vault/${editingVaultId}`, vaultForm)
        : api.post('/api/vault', vaultForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault'] });
      toast.success(editingVaultId ? 'Documento atualizado!' : 'Documento adicionado ao Arquivo!');
      setVaultOpen(false);
      setEditingVaultId(null);
      setNoPinAdminWarning(false);
      setVaultForm({
        title: '',
        category: 'Documento',
        file_url: '',
        warranty_expiry: '',
        notes: '',
        visibility: 'family',
        is_protected: false,
      });
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar documento.'),
  });

  const deleteVaultMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/vault/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault'] });
      toast.success('Documento removido do arquivo.');
    },
  });

  const handleToggleProtectDoc = (checked: boolean) => {
    setNoPinAdminWarning(false);
    if (!checked) {
      setVaultForm((p) => ({ ...p, is_protected: false }));
      return;
    }
    if (hasFamilyPin) {
      setVaultForm((p) => ({ ...p, is_protected: true }));
      return;
    }
    if (isAdmin) {
      setNewPinInput('');
      setNewPinConfirm('');
      setSetupPinOpen(true);
    } else {
      setNoPinAdminWarning(true);
      toast.error('Nenhum PIN cadastrado no sistema. Procure o administrador da família para cadastrar o PIN.');
    }
  };

  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPinInput.replace(/\D/g, '').slice(0, 4);
    if (clean.length < 4) {
      toast.error('O PIN deve ter exatamente 4 dígitos.');
      return;
    }
    if (clean !== newPinConfirm.replace(/\D/g, '').slice(0, 4)) {
      toast.error('Os dois campos do PIN não coincidem.');
      return;
    }
    setSavingNewPin(true);
    try {
      await api.put('/api/settings', { parental_pin: clean });
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      setSetupPinOpen(false);
      setVaultForm((p) => ({ ...p, is_protected: true }));
      toast.success('PIN da família cadastrado! Proteção do documento ativada.');
    } catch (err: any) {
      toast.error(err.message || 'Não foi possível cadastrar o PIN.');
    } finally {
      setSavingNewPin(false);
    }
  };

  const openEditVaultDoc = (d: any) => {
    setEditingVaultId(d.id);
    setNoPinAdminWarning(false);
    setVaultForm({
      title: d.title,
      category: d.category || 'Documento',
      file_url: d.file_url || '',
      warranty_expiry: d.warranty_expiry ? String(d.warranty_expiry).slice(0, 10) : '',
      notes: d.notes || '',
      visibility: d.visibility || 'family',
      is_protected: Boolean(d.is_protected),
    });
    setVaultOpen(true);
  };

  const requestDeleteVaultDoc = async (d: any) => {
    const ok = await confirmDialog({
      title: 'Excluir documento do Arquivo?',
      description: `Remover "${d.title}" permanentemente?`,
      confirmText: 'Excluir',
      variant: 'destructive',
    });
    if (ok) deleteVaultMutation.mutate(d.id);
  };

  const handleVerifyDocPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinPrompt) return;
    const clean = pinInput.replace(/\D/g, '').slice(0, 4);
    if (clean.length < 4) {
      toast.error('Digite o PIN de 4 dígitos.');
      return;
    }
    setVerifyingPin(true);
    try {
      const res = await api.post<{ valid: boolean; hasPin: boolean }>('/api/auth/verify-pin', { pin: clean });
      if (res.valid) {
        const { doc, action } = pinPrompt;
        setUnlockedDocIds((prev) => ({ ...prev, [doc.id]: true }));
        setPinPrompt(null);
        setPinInput('');
        toast.success('Documento desbloqueado!');
        if (action === 'edit') {
          openEditVaultDoc(doc);
        } else if (action === 'delete') {
          requestDeleteVaultDoc(doc);
        }
      }
    } catch (err: any) {
      toast.error(err.message || 'PIN incorreto.');
    } finally {
      setVerifyingPin(false);
    }
  };

  const createMaintMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...maintForm,
        current_km: maintForm.current_km ? Number(maintForm.current_km) : null,
        next_due_km: maintForm.next_due_km ? Number(maintForm.next_due_km) : null,
        estimated_cost: Number(maintForm.estimated_cost || 0),
      };
      return editingMaintId
        ? api.put(`/api/maintenance/${editingMaintId}`, payload)
        : api.post('/api/maintenance', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] });
      toast.success(editingMaintId ? 'Manutenção atualizada!' : 'Manutenção registrada!');
      setMaintOpen(false);
      setEditingMaintId(null);
      setMaintForm({ asset_name: '', asset_type: 'vehicle', service_title: '', last_done_date: '', next_due_date: '', current_km: '', next_due_km: '', estimated_cost: '', notes: '' });
    },
  });

  const markMaintDoneMutation = useMutation({
    mutationFn: () => {
      if (!doneMaintItem) return Promise.resolve();
      return api.patch(`/api/maintenance/${doneMaintItem.id}/done`, {
        next_months: Number(doneForm.next_months || 6),
        current_km: doneForm.current_km || null,
        actual_cost: Number(String(doneForm.actual_cost || '0').replace(',', '.')),
        launch_expense: doneForm.launch_expense,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['transactions-hub'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      toast.success(
        doneForm.launch_expense && Number(doneForm.actual_cost) > 0
          ? 'Revisão concluída, próxima agendada e gasto lançado no Financeiro!'
          : 'Revisão marcada como feita hoje e próxima agendada!'
      );
      setDoneMaintItem(null);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMaintMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/maintenance/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] });
      toast.success('Manutenção removida.');
    },
  });

  const createHealthMutation = useMutation({
    mutationFn: () => api.post('/api/health-records', healthForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-records'] });
      toast.success('Registro de saúde salvo!');
      setHealthOpen(false);
      setHealthForm({ subject_name: '', subject_type: 'member', record_type: 'vaccine', title: '', schedule_info: '', record_date: '', next_due_date: '', provider_name: '', notes: '' });
    },
  });

  const deleteHealthMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health-records/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-records'] }),
  });

  const isExpiringSoon = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const diffDays = (new Date(dateStr).getTime() - Date.now()) / 86400000;
    return diffDays <= 30;
  };

  return (
    <div className={embeddedSection ? '' : 'min-h-screen'}>
      {!embeddedSection && (
        <PageHeader
          title="Cofre, Garagem & Saúde"
          subtitle="Documentos e garantias da casa, manutenção preventiva de veículos/imóveis e saúde da família & pets"
        />
      )}

      <div className={embeddedSection ? '' : 'max-w-7xl mx-auto p-4 sm:p-6'}>
        <Tabs value={embeddedSection || undefined} defaultValue={initialTab} className="space-y-5">
          {!embeddedSection && (
            <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 w-full h-auto gap-1 p-1">
              <TabsTrigger value="vault" className="gap-1.5 py-2"><ShieldCheck className="w-4 h-4" /> Cofre & Garantias</TabsTrigger>
              <TabsTrigger value="maintenance" className="gap-1.5 py-2"><Car className="w-4 h-4" /> Garagem & Casa</TabsTrigger>
              <TabsTrigger value="health" className="gap-1.5 py-2"><HeartPulse className="w-4 h-4" /> Saúde & Pets</TabsTrigger>
              <TabsTrigger value="fever" className="gap-1.5 py-2"><Thermometer className="w-4 h-4" /> Febre & Remédios</TabsTrigger>
            </TabsList>
          )}

          {/* ABA 1: ARQUIVO DE DOCUMENTOS (BUSCA + FILTROS + PROTEÇÃO POR PIN) */}
          <TabsContent value="vault" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[200px] max-w-md flex-1">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                  <Input
                    value={vaultSearch}
                    onChange={(e) => setVaultSearch(e.target.value)}
                    placeholder="Buscar documento, nota fiscal, seguro, contrato..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <Select value={vaultCatFilter} onValueChange={setVaultCatFilter}>
                  <SelectTrigger className="w-40 h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas categorias</SelectItem>
                    <SelectItem value="Documento">Documento Pessoal</SelectItem>
                    <SelectItem value="Garantia">Nota Fiscal / Garantia</SelectItem>
                    <SelectItem value="Contrato">Contrato / Imóvel</SelectItem>
                    <SelectItem value="Seguro">Apólice de Seguro</SelectItem>
                    <SelectItem value="Casa">Casa / Wi-Fi</SelectItem>
                    <SelectItem value="Outro">Outro</SelectItem>
                  </SelectContent>
                </Select>
                <div className="inline-flex flex-wrap rounded-xl border bg-muted/40 p-0.5 text-xs font-bold gap-0.5">
                  {(
                    [
                      { id: 'all', label: `Todos (${docs.length})` },
                      { id: 'protected', label: `Protegidos (${docs.filter((d) => Boolean(d.is_protected)).length})` },
                      { id: 'expiring', label: 'Vencendo' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setVaultProtectedFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${vaultProtectedFilter === f.id
                        ? 'bg-card text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground'
                        }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <Button
                onClick={() => {
                  setEditingVaultId(null);
                  setNoPinAdminWarning(false);
                  setVaultForm({
                    title: '',
                    category: 'Documento',
                    file_url: '',
                    warranty_expiry: '',
                    notes: '',
                    visibility: 'family',
                    is_protected: false,
                  });
                  setVaultOpen(true);
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold"
              >
                <Plus className="w-4 h-4" /> Adicionar Documento
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {docs.filter((d) => {
                if (vaultCatFilter !== 'all' && d.category !== vaultCatFilter) return false;
                if (vaultProtectedFilter === 'protected' && !d.is_protected) return false;
                if (vaultProtectedFilter === 'expiring' && !isExpiringSoon(d.warranty_expiry)) return false;
                if (!vaultSearch.trim()) return true;
                const q = vaultSearch.toLowerCase();
                return d.title.toLowerCase().includes(q) || (!d.is_protected && (d.notes || '').toLowerCase().includes(q));
              }).length === 0 ? (
                <Card className="col-span-full border-dashed">
                  <CardContent className="p-10 text-center space-y-2 text-muted-foreground">
                    <FileText className="w-9 h-9 mx-auto opacity-35" />
                    <p className="text-sm font-bold text-foreground">Nenhum documento encontrado</p>
                    <p className="text-xs max-w-md mx-auto">
                      Adicione documentos pessoais, notas fiscais com garantia, contratos, apólices de seguro ou informações importantes da casa.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                docs
                  .filter((d) => {
                    if (vaultCatFilter !== 'all' && d.category !== vaultCatFilter) return false;
                    if (vaultProtectedFilter === 'protected' && !d.is_protected) return false;
                    if (vaultProtectedFilter === 'expiring' && !isExpiringSoon(d.warranty_expiry)) return false;
                    if (!vaultSearch.trim()) return true;
                    const q = vaultSearch.toLowerCase();
                    return d.title.toLowerCase().includes(q) || (!d.is_protected && (d.notes || '').toLowerCase().includes(q));
                  })
                  .map((d) => {
                    const isProtected = Boolean(d.is_protected);
                    const isUnlocked = !isProtected || Boolean(unlockedDocIds[d.id]);
                    return (
                      <Card
                        key={d.id}
                        className={`border-b-[3px] ${isProtected && !isUnlocked ? 'border-amber-500/40 bg-amber-500/[0.02]' : ''}`}
                      >
                        <CardContent className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <Badge variant="outline" className="text-[10px]">{d.category}</Badge>
                                {isProtected && (
                                  <Badge
                                    className={`text-[10px] gap-1 border-0 ${isUnlocked
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      }`}
                                  >
                                    {isUnlocked ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                                    {isUnlocked ? 'Desbloqueado' : 'Protegido por PIN'}
                                  </Badge>
                                )}
                              </div>
                              <p className="font-bold text-sm truncate">{d.title}</p>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              {isProtected && isUnlocked && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-amber-600 hover:text-amber-700"
                                  title="Trancar documento novamente"
                                  onClick={() =>
                                    setUnlockedDocIds((prev) => {
                                      const next = { ...prev };
                                      delete next[d.id];
                                      return next;
                                    })
                                  }
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              {isUnlocked && d.notes && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-teal-600"
                                  title="Copiar informações"
                                  onClick={() => {
                                    navigator.clipboard.writeText(d.notes);
                                    toast.success('Informação copiada!');
                                  }}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground"
                                title="Editar documento"
                                onClick={() => {
                                  if (isProtected && !isUnlocked) {
                                    setPinInput('');
                                    setPinPrompt({ doc: d, action: 'edit' });
                                  } else {
                                    openEditVaultDoc(d);
                                  }
                                }}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive"
                                title="Excluir documento"
                                onClick={() => {
                                  if (isProtected && !isUnlocked) {
                                    setPinInput('');
                                    setPinPrompt({ doc: d, action: 'delete' });
                                  } else {
                                    requestDeleteVaultDoc(d);
                                  }
                                }}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>

                          {!isUnlocked ? (
                            <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/[0.06] p-3 flex flex-col items-start gap-2">
                              <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                                Conteúdo protegido, informe o PIN de segurança.
                              </p>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setPinInput('');
                                  setPinPrompt({ doc: d, action: 'view' });
                                }}
                                className="h-7 text-xs font-bold gap-1.5 border-amber-500/50 text-amber-800 dark:text-amber-200 hover:bg-amber-500/15"
                              >
                                <KeyRound className="w-3.5 h-3.5" /> PIN
                              </Button>
                            </div>
                          ) : (
                            <>
                              {d.notes && (
                                <p className="text-xs text-muted-foreground whitespace-pre-wrap bg-muted/35 p-2.5 rounded-xl">
                                  {d.notes}
                                </p>
                              )}
                              {d.warranty_expiry && (
                                <div className="flex items-center gap-1.5 text-xs">
                                  {isExpiringSoon(d.warranty_expiry) && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                                  <span>
                                    Validade / Garantia: <strong>{formatDateBR(d.warranty_expiry)}</strong>
                                  </span>
                                </div>
                              )}
                              {d.file_url && (
                                <a
                                  href={d.file_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 text-xs font-bold transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" /> Abrir anexo (PDF / Foto)
                                </a>
                              )}
                            </>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })
              )}
            </div>
          </TabsContent>

          {/* ABA 2: GARAGEM & MANUTENÇÃO PREVENTIVA (FILTRO + FIZ HOJE + EDITAR + CONFIRMAÇÃO) */}
          <TabsContent value="maintenance" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[180px] max-w-md flex-1">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                  <Input
                    value={maintSearch}
                    onChange={(e) => setMaintSearch(e.target.value)}
                    placeholder="Buscar carro, ar-condicionado, troca de óleo..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                {embeddedSection !== 'maintenance' && (
                  <Select value={maintTypeFilter} onValueChange={setMaintTypeFilter}>
                    <SelectTrigger className="w-36 h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os bens</SelectItem>
                      <SelectItem value="vehicle">🚗 Veículos</SelectItem>
                      <SelectItem value="home">🏠 Casa / Imóvel</SelectItem>
                      <SelectItem value="appliance">❄️ Eletrodomésticos</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
              <Button
                onClick={() => {
                  setEditingMaintId(null);
                  setMaintForm({ asset_name: '', asset_type: 'vehicle', service_title: '', last_done_date: '', next_due_date: '', current_km: '', next_due_km: '', estimated_cost: '', notes: '' });
                  setMaintOpen(true);
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold"
              >
                <Plus className="w-4 h-4" /> Nova Manutenção
              </Button>
            </div>

            {/* Preventivas Prontas (1 clique para agendar rotinas que todo mundo esquece) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-muted-foreground mr-1">Preventivas prontas:</span>
              {(embeddedSection === 'maintenance'
                ? [
                  { label: 'Troca de óleo (6m)', asset: 'Carro', type: 'vehicle', months: 6 },
                  { label: 'Alinhamento e balanceamento (6m)', asset: 'Carro', type: 'vehicle', months: 6 },
                  { label: 'Revisão geral / freios (12m)', asset: 'Carro', type: 'vehicle', months: 12 },
                ]
                : [
                  { label: 'Limpar filtro Ar-condicionado (3m)', asset: 'Ar-condicionado', type: 'appliance', months: 3 },
                  { label: "Limpar caixa d'água (6m)", asset: 'Casa', type: 'home', months: 6 },
                  { label: 'Filtro do purificador (6m)', asset: 'Purificador de Água', type: 'appliance', months: 6 },
                  { label: 'Dedetização (12m)', asset: 'Casa', type: 'home', months: 12 },
                  { label: 'Troca de óleo (6m)', asset: 'Carro', type: 'vehicle', months: 6 },
                ]
              ).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const today = new Date();
                    const next = new Date(today.getFullYear(), today.getMonth() + preset.months, today.getDate());
                    const fmt = (d: Date) =>
                      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setEditingMaintId(null);
                    setMaintForm({
                      asset_name: preset.asset,
                      asset_type: preset.type,
                      service_title: preset.label.replace(/\s*\(\d+m\)$/, ''),
                      last_done_date: fmt(today),
                      next_due_date: fmt(next),
                      current_km: '',
                      next_due_km: '',
                      estimated_cost: '',
                      notes: '',
                    });
                    setMaintOpen(true);
                  }}
                  className="touch-compact px-2.5 py-1 rounded-xl border border-border bg-card hover:border-teal-600/50 hover:text-teal-700 dark:hover:text-teal-300 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {maintItems.filter((m) => {
                if (embeddedSection === 'maintenance' && m.asset_type !== 'vehicle') return false;
                if (embeddedSection !== 'maintenance' && maintTypeFilter !== 'all' && m.asset_type !== maintTypeFilter) return false;
                if (!maintSearch.trim()) return true;
                const q = maintSearch.toLowerCase();
                return m.asset_name.toLowerCase().includes(q) || m.service_title.toLowerCase().includes(q);
              }).length === 0 ? (
                <Card className="col-span-full"><CardContent className="p-10 text-center text-sm text-muted-foreground">Controle troca de óleo, IPVA, seguro do carro, limpeza do ar-condicionado e revisões da casa.</CardContent></Card>
              ) : (
                maintItems
                  .filter((m) => {
                    if (maintTypeFilter !== 'all' && m.asset_type !== maintTypeFilter) return false;
                    if (!maintSearch.trim()) return true;
                    const q = maintSearch.toLowerCase();
                    return m.asset_name.toLowerCase().includes(q) || m.service_title.toLowerCase().includes(q);
                  })
                  .map((m) => (
                    <Card key={m.id} className={`border-b-[3px] flex flex-col justify-between ${isExpiringSoon(m.next_due_date) ? 'border-amber-500/60 bg-amber-500/[0.03]' : ''}`}>
                      <CardContent className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Badge variant="secondary" className="text-[10px] gap-1 mb-1">
                                {m.asset_type === 'vehicle' ? <Car className="w-3 h-3" /> : <Wrench className="w-3 h-3" />}
                                {m.asset_name}
                              </Badge>
                              <p className="font-bold text-sm">{m.service_title}</p>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground"
                                title="Editar manutenção"
                                onClick={() => {
                                  setEditingMaintId(m.id);
                                  setMaintForm({
                                    asset_name: m.asset_name,
                                    asset_type: m.asset_type || 'vehicle',
                                    service_title: m.service_title,
                                    last_done_date: m.last_done_date ? String(m.last_done_date).slice(0, 10) : '',
                                    next_due_date: m.next_due_date ? String(m.next_due_date).slice(0, 10) : '',
                                    current_km: m.current_km ? String(m.current_km) : '',
                                    next_due_km: m.next_due_km ? String(m.next_due_km) : '',
                                    estimated_cost: m.estimated_cost ? String(m.estimated_cost) : '',
                                    notes: m.notes || '',
                                  });
                                  setMaintOpen(true);
                                }}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive"
                                onClick={async () => {
                                  const ok = await confirmDialog({
                                    title: 'Excluir manutenção?',
                                    description: `Remover "${m.service_title}" (${m.asset_name})?`,
                                    confirmText: 'Excluir',
                                    variant: 'destructive',
                                  });
                                  if (ok) deleteMaintMutation.mutate(m.id);
                                }}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                          <div className="text-xs text-muted-foreground space-y-1">
                            {m.last_done_date && <p>Última vez: <strong>{formatDateBR(String(m.last_done_date).slice(0, 10))}</strong></p>}
                            {m.next_due_date && <p>Próxima data: <strong className="text-foreground">{formatDateBR(String(m.next_due_date).slice(0, 10))}</strong></p>}
                            {m.next_due_km && <p>Próxima revisão KM: <strong className="text-foreground">{Number(m.next_due_km).toLocaleString('pt-BR')} km</strong></p>}
                            {m.estimated_cost > 0 && <p>Custo estimado: <strong>{formatCurrency(m.estimated_cost)}</strong></p>}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t flex items-center justify-between">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1 font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                            onClick={() => {
                              setDoneMaintItem(m);
                              setDoneForm({
                                next_months: '6',
                                current_km: m.current_km ? String(m.current_km) : '',
                                actual_cost: m.estimated_cost ? String(m.estimated_cost) : '',
                                launch_expense: false,
                              });
                            }}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Fiz hoje ✓
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))
              )}
            </div>
          </TabsContent>

          {/* ABA 3: SAÚDE & PETS */}
          <TabsContent value="health" className="space-y-4">
            {!embeddedSection && (
              <Card className="border-cyan-500/30 bg-cyan-500/[0.04]">
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <Syringe className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">Gestor Completo da Carteira de Vacinação Infantil (PNI)</p>
                      <p className="text-xs text-muted-foreground">
                        Controle oficial do Ministério da Saúde com cálculo automático das próximas doses, lotes e alertas.
                      </p>
                    </div>
                  </div>
                  <Link to="/saude?tab=vacinas">
                    <Button size="sm" className="bg-cyan-600 hover:bg-cyan-700 text-white gap-1.5 font-bold">
                      <Syringe className="w-4 h-4" /> Abrir Carteira de Vacinação
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}
            <div className="flex justify-end">
              <Button onClick={() => setHealthOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                <Plus className="w-4 h-4" /> Novo Registro de Saúde / Pet
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {healthRecords.length === 0 ? (
                <Card className="col-span-full"><CardContent className="p-10 text-center text-sm text-muted-foreground">Registre vacinas, medicações de uso contínuo, exames e cuidados veterinários dos pets.</CardContent></Card>
              ) : (
                healthRecords.map((r) => (
                  <Card key={r.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 mb-1">
                            <Badge variant="outline" className="text-[10px] gap-1">
                              {r.subject_type === 'pet' ? <PawPrint className="w-3 h-3 text-amber-600" /> : <HeartPulse className="w-3 h-3 text-rose-600" />}
                              {r.subject_name}
                            </Badge>
                            <Badge variant="secondary" className="text-[10px]">
                              {r.record_type === 'vaccine' ? 'Vacina' : r.record_type === 'medication' ? 'Medicação' : r.record_type === 'exam' ? 'Exame' : 'Consulta'}
                            </Badge>
                          </div>
                          <p className="font-semibold text-sm">{r.title}</p>
                        </div>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteHealthMutation.mutate(r.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                      {r.schedule_info && <p className="text-xs font-medium text-teal-700 dark:text-teal-300">Dose/Horário: {r.schedule_info}</p>}
                      <div className="text-xs text-muted-foreground space-y-0.5">
                        {r.next_due_date && <p>Próxima dose / retorno: <strong className="text-foreground">{formatDateBR(r.next_due_date)}</strong></p>}
                        {r.provider_name && <p>Médico / Vet: {r.provider_name}</p>}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          {/* ABA 4: DIÁRIO DE FEBRE & REMÉDIOS */}
          <TabsContent value="fever" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {patients.length > 0 && (
                  <Select value={patientFilter} onValueChange={setPatientFilter}>
                    <SelectTrigger className="w-44 h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos ({allFeverLogs.length})</SelectItem>
                      {patients.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
                {feverLogs.length > 0 && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 h-9"
                      onClick={() => {
                        navigator.clipboard.writeText(buildPediatricianReport());
                        toast.success('Histórico copiado para enviar ao pediatra!');
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" /> Copiar p/ Pediatra
                    </Button>
                    <a href={`https://wa.me/?text=${encodeURIComponent(buildPediatricianReport())}`} target="_blank" rel="noreferrer">
                      <Button variant="outline" size="sm" className="gap-1.5 h-9 text-emerald-700 dark:text-emerald-400">
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </Button>
                    </a>
                  </>
                )}
              </div>

              <Button
                onClick={() => {
                  setFeverForm((p) => ({ ...p, measured_at: getLocalDateTimeValue() }));
                  setFeverOpen(true);
                }}
                className="bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
              >
                <Plus className="w-4 h-4" /> Registrar Febre / Remédio
              </Button>
            </div>

            {/* Cartões de Próxima Dose */}
            {nextDoseByPatient.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {nextDoseByPatient.map((d) => {
                  const nextTime = new Date(String(d.next_dose_at).replace(' ', 'T')).getTime();
                  const diffMin = Math.round((nextTime - Date.now()) / 60000);
                  const isDue = diffMin <= 0;
                  const hrsLeft = Math.floor(Math.abs(diffMin) / 60);
                  const minsLeft = Math.abs(diffMin) % 60;
                  return (
                    <Card key={d.id} className={isDue ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-amber-500/40 bg-amber-500/5'}>
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Pill className="w-4 h-4 text-rose-600" />
                            <span className="font-bold text-sm">{d.patient_name} — {d.medication_name}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Última dose: {formatDateTimeBR(d.measured_at)} {d.medication_dose ? `(${d.medication_dose})` : ''}
                          </p>
                          <p className="text-xs font-semibold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            Próxima dose liberada às {formatDateTimeBR(d.next_dose_at)}
                          </p>
                        </div>
                        <Badge className={isDue ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}>
                          {isDue ? 'Liberada!' : `Faltam ${hrsLeft}h${String(minsLeft).padStart(2, '0')}`}
                        </Badge>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Linha do Tempo */}
            <Card>
              <CardContent className="p-0 divide-y divide-border">
                {feverLogs.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Thermometer className="w-10 h-10 mx-auto text-rose-500/50" />
                    <p className="font-semibold text-sm">Nenhum registro no Diário de Febre</p>
                    <p className="text-xs text-muted-foreground">
                      Anote a temperatura, o remédio dado e o intervalo (4h/6h/8h) para acompanhar de madrugada e levar o histórico pronto ao pediatra.
                    </p>
                  </div>
                ) : (
                  feverLogs.map((l) => {
                    const tempColor =
                      l.temperature === null
                        ? ''
                        : l.temperature >= 37.8
                          ? 'bg-rose-600 text-white'
                          : l.temperature >= 37.5
                            ? 'bg-amber-500 text-white'
                            : 'bg-emerald-600 text-white';
                    return (
                      <div key={l.id} className="p-4 flex items-start justify-between gap-3 hover:bg-muted/20">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm">{l.patient_name}</span>
                            <span className="text-xs text-muted-foreground">{formatDateTimeBR(l.measured_at)}</span>
                            {l.temperature !== null && (
                              <Badge className={`text-xs font-bold ${tempColor}`}>
                                🌡️ {l.temperature.toFixed(1)}°C
                              </Badge>
                            )}
                            {l.medication_name && (
                              <Badge variant="outline" className="text-xs gap-1">
                                <Pill className="w-3 h-3 text-rose-600" />
                                {l.medication_name} {l.medication_dose ? `(${l.medication_dose})` : ''}
                              </Badge>
                            )}
                          </div>
                          {l.next_dose_at && (
                            <p className="text-xs text-teal-700 dark:text-teal-300 font-medium">
                              ⏰ Próxima dose ({l.interval_hours}h): {formatDateTimeBR(l.next_dose_at)}
                            </p>
                          )}
                          {l.symptoms && <p className="text-xs text-muted-foreground">Sintomas: {l.symptoms}</p>}
                          {l.notes && <p className="text-xs text-muted-foreground">{l.notes}</p>}
                        </div>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive shrink-0" onClick={() => deleteFeverMutation.mutate(l.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal Adicionar / Editar Documento */}
      <Dialog open={vaultOpen} onOpenChange={setVaultOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-teal-600" />
              {editingVaultId ? 'Editar Documento' : 'Adicionar Documento'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Guarde documentos pessoais, notas fiscais, garantias e contratos no Arquivo da família.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createVaultMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Título *</Label>
                <Input value={vaultForm.title} onChange={(e) => setVaultForm({ ...vaultForm, title: e.target.value })} placeholder="Ex: RG, Nota TV Sala, Contrato Aluguel" required />
              </div>
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={vaultForm.category} onValueChange={(v) => setVaultForm({ ...vaultForm, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Documento">Documento Pessoal</SelectItem>
                    <SelectItem value="Garantia">Nota Fiscal / Garantia</SelectItem>
                    <SelectItem value="Contrato">Contrato / Imóvel</SelectItem>
                    <SelectItem value="Seguro">Apólice de Seguro</SelectItem>
                    <SelectItem value="Casa">Dados da Casa / Wi-Fi</SelectItem>
                    <SelectItem value="Outro">Outro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Validade / Fim da Garantia</Label>
                <Input type="date" value={vaultForm.warranty_expiry} onChange={(e) => setVaultForm({ ...vaultForm, warranty_expiry: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Anexar PDF / Foto</Label>
                <div className="flex items-center gap-2">
                  <Input type="file" onChange={handleUploadFile} disabled={uploading} />
                  {uploading && <Upload className="w-4 h-4 animate-bounce shrink-0" />}
                </div>
                {vaultForm.file_url && (
                  <p className="text-[11px] text-teal-600 font-semibold">✓ Arquivo anexado</p>
                )}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Informações / Notas</Label>
              <Textarea rows={3} value={vaultForm.notes} onChange={(e) => setVaultForm({ ...vaultForm, notes: e.target.value })} placeholder="Número do documento, apólice, senha do Wi-Fi, observações..." />
            </div>

            {/* Seletor Proteger documento por PIN */}
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.05] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="protect-doc-switch" className="text-xs font-extrabold flex items-center gap-1.5 cursor-pointer">
                    <Lock className="w-3.5 h-3.5 text-amber-600" /> Proteger documento
                  </Label>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Exige o PIN cadastrado no sistema para visualizar notas, abrir anexos ou editar este documento.
                  </p>
                </div>
                <Switch
                  id="protect-doc-switch"
                  checked={vaultForm.is_protected}
                  onCheckedChange={handleToggleProtectDoc}
                />
              </div>
              {!hasFamilyPin && (
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  {isAdmin
                    ? 'ℹ️ Nenhum PIN cadastrado ainda — ao ativar, você poderá criar o PIN de 4 dígitos agora mesmo.'
                    : '⚠️ Nenhum PIN cadastrado no sistema. Procure o administrador da família para cadastrar o PIN antes de proteger documentos.'}
                </p>
              )}
              {noPinAdminWarning && !isAdmin && (
                <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                  Você não tem permissão para cadastrar o PIN da família. Solicite ao administrador em Configurações.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setVaultOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createVaultMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
                {editingVaultId ? 'Salvar Alterações' : 'Adicionar Documento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Cadastrar PIN da Família (Admin, quando não houver PIN ao proteger documento) */}
      <Dialog open={setupPinOpen} onOpenChange={setSetupPinOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <KeyRound className="w-4 h-4 text-teal-600" /> Cadastrar PIN da Família
            </DialogTitle>
            <DialogDescription className="text-xs">
              Defina um PIN numérico de 4 dígitos para proteger documentos sensíveis no Arquivo.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveNewPin} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Novo PIN (4 dígitos)</Label>
              <Input
                autoFocus
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="text-center text-xl tracking-[0.5em] font-black h-11"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Confirmar PIN</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPinConfirm}
                onChange={(e) => setNewPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="text-center text-xl tracking-[0.5em] font-black h-11"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setSetupPinOpen(false)}>Cancelar</Button>
              <Button
                type="submit"
                size="sm"
                disabled={newPinInput.length < 4 || newPinConfirm.length < 4 || savingNewPin}
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
              >
                {savingNewPin ? 'Salvando...' : 'Cadastrar PIN'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Desbloquear Documento Protegido com PIN */}
      <Dialog open={Boolean(pinPrompt)} onOpenChange={(o) => { if (!o) { setPinPrompt(null); setPinInput(''); } }}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Lock className="w-4 h-4 text-amber-600" /> Documento Protegido
            </DialogTitle>
            <DialogDescription className="text-xs">
              Digite o PIN da família (4 dígitos) para abrir <strong>{pinPrompt?.doc?.title}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleVerifyDocPin} className="space-y-3">
            <Input
              autoFocus
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="text-center text-xl tracking-[0.5em] font-black h-11"
              required
            />
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => { setPinPrompt(null); setPinInput(''); }}>Cancelar</Button>
              <Button
                type="submit"
                size="sm"
                disabled={pinInput.length < 4 || verifyingPin}
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
              >
                {verifyingPin ? 'Verificando...' : 'Desbloquear'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Manutenção */}
      <Dialog open={maintOpen} onOpenChange={setMaintOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingMaintId ? 'Editar Manutenção Preventiva' : 'Nova Manutenção Preventiva'}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createMaintMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Veículo ou Bem</Label>
                <Input value={maintForm.asset_name} onChange={(e) => setMaintForm({ ...maintForm, asset_name: e.target.value })} placeholder="Ex: Honda Civic, Ar-Condicionado" required />
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={maintForm.asset_type} onValueChange={(v) => setMaintForm({ ...maintForm, asset_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vehicle">Veículo</SelectItem>
                    <SelectItem value="home">Casa / Imóvel</SelectItem>
                    <SelectItem value="appliance">Eletrodoméstico</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Serviço / Revisão</Label>
              <Input value={maintForm.service_title} onChange={(e) => setMaintForm({ ...maintForm, service_title: e.target.value })} placeholder="Ex: Troca de óleo, Renovação Seguro, Limpeza filtro" required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Próxima Data</Label>
                <Input type="date" value={maintForm.next_due_date} onChange={(e) => setMaintForm({ ...maintForm, next_due_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Próx. KM</Label>
                <Input type="number" value={maintForm.next_due_km} onChange={(e) => setMaintForm({ ...maintForm, next_due_km: e.target.value })} placeholder="60000" />
              </div>
              <div className="space-y-1.5">
                <Label>Custo Est. (R$)</Label>
                <Input type="number" step="0.01" value={maintForm.estimated_cost} onChange={(e) => setMaintForm({ ...maintForm, estimated_cost: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMaintOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Fiz Hoje ✓ (Manutenção) */}
      <Dialog open={Boolean(doneMaintItem)} onOpenChange={(o) => !o && setDoneMaintItem(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Concluir Revisão — {doneMaintItem?.service_title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Agendar próxima em (meses)</Label>
                <Input
                  type="number"
                  min="1"
                  value={doneForm.next_months}
                  onChange={(e) => setDoneForm({ ...doneForm, next_months: e.target.value })}
                />
              </div>
              {doneMaintItem?.asset_type === 'vehicle' && (
                <div className="space-y-1">
                  <Label>KM atual do veículo</Label>
                  <Input
                    type="number"
                    placeholder="Ex: 52000"
                    value={doneForm.current_km}
                    onChange={(e) => setDoneForm({ ...doneForm, current_km: e.target.value })}
                  />
                </div>
              )}
            </div>
            <div className="space-y-1">
              <Label>Valor pago (R$, opcional)</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="Ex: 380,00"
                value={doneForm.actual_cost}
                onChange={(e) => setDoneForm({ ...doneForm, actual_cost: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer p-2.5 rounded-xl border bg-muted/30">
              <Checkbox
                checked={doneForm.launch_expense}
                onCheckedChange={(v) => setDoneForm({ ...doneForm, launch_expense: Boolean(v) })}
              />
              <span>Lançar este valor automaticamente no Financeiro (conta compartilhada)</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDoneMaintItem(null)}>Cancelar</Button>
            <Button
              disabled={markMaintDoneMutation.isPending}
              onClick={() => markMaintDoneMutation.mutate()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" /> Confirmar Revisão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Saúde & Pets */}
      <Dialog open={healthOpen} onOpenChange={setHealthOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Registro de Saúde / Pet</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createHealthMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Pessoa ou Pet</Label>
                <Input value={healthForm.subject_name} onChange={(e) => setHealthForm({ ...healthForm, subject_name: e.target.value })} placeholder="Ex: Pedro, Thor (Cachorro)" required />
              </div>
              <div className="space-y-1.5">
                <Label>Quem?</Label>
                <Select value={healthForm.subject_type} onValueChange={(v) => setHealthForm({ ...healthForm, subject_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Membro da Família</SelectItem>
                    <SelectItem value="pet">Pet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo de Registro</Label>
                <Select value={healthForm.record_type} onValueChange={(v) => setHealthForm({ ...healthForm, record_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vaccine">Vacina / Vermífugo</SelectItem>
                    <SelectItem value="medication">Medicação Contínua</SelectItem>
                    <SelectItem value="exam">Exame</SelectItem>
                    <SelectItem value="appointment">Consulta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Título</Label>
                <Input value={healthForm.title} onChange={(e) => setHealthForm({ ...healthForm, title: e.target.value })} placeholder="Ex: Vacina V10, Vitamina D" required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Dose / Horário (opcional)</Label>
                <Input value={healthForm.schedule_info} onChange={(e) => setHealthForm({ ...healthForm, schedule_info: e.target.value })} placeholder="Ex: 1 comp. às 08h" />
              </div>
              <div className="space-y-1.5">
                <Label>Próxima Dose / Retorno</Label>
                <Input type="date" value={healthForm.next_due_date} onChange={(e) => setHealthForm({ ...healthForm, next_due_date: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setHealthOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Diário de Febre & Remédios */}
      <Dialog open={feverOpen} onOpenChange={setFeverOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar Febre / Medicação</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createFeverMutation.mutate(); }} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Criança / Membro</Label>
                <Input value={feverForm.patient_name} onChange={(e) => setFeverForm({ ...feverForm, patient_name: e.target.value })} placeholder="Ex: Pedro, Sofia" required />
              </div>
              <div className="space-y-1">
                <Label>Data e Hora</Label>
                <Input type="datetime-local" value={feverForm.measured_at} onChange={(e) => setFeverForm({ ...feverForm, measured_at: e.target.value })} required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Temperatura (°C, opcional)</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="34"
                  max="43"
                  value={feverForm.temperature}
                  onChange={(e) => setFeverForm({ ...feverForm, temperature: e.target.value })}
                  placeholder="Ex: 38.4"
                />
              </div>
              <div className="space-y-1">
                <Label>Dose (opcional)</Label>
                <Input value={feverForm.medication_dose} onChange={(e) => setFeverForm({ ...feverForm, medication_dose: e.target.value })} placeholder="Ex: 15 gotas, 5 ml" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Medicação Administrada (opcional)</Label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_MEDS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFeverForm({ ...feverForm, medication_name: m })}
                    className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${feverForm.medication_name === m ? 'bg-rose-600 text-white border-rose-600' : 'bg-muted/40 hover:bg-muted'
                      }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <Input value={feverForm.medication_name} onChange={(e) => setFeverForm({ ...feverForm, medication_name: e.target.value })} placeholder="Ou digite outro remédio..." />
            </div>

            {feverForm.medication_name.trim() && (
              <div className="space-y-1.5">
                <Label>Intervalo para próxima dose (calcula horário automático)</Label>
                <div className="flex gap-2">
                  {QUICK_INTERVALS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setFeverForm({ ...feverForm, interval_hours: String(h) })}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold border transition-colors ${feverForm.interval_hours === String(h) ? 'bg-teal-600 text-white border-teal-600' : 'bg-card hover:bg-muted'
                        }`}
                    >
                      {h} em {h}h
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label>Sintomas (opcional)</Label>
              <Input value={feverForm.symptoms} onChange={(e) => setFeverForm({ ...feverForm, symptoms: e.target.value })} placeholder="Ex: Coriza, tosse, dor de ouvido, sonolência" />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFeverOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-rose-600 hover:bg-rose-700 text-white" disabled={createFeverMutation.isPending}>
                Salvar Registro
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
