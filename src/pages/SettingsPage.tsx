import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, Tag, Copy, RefreshCw, CalendarCheck2, Download, Upload, Lock, BellRing, HardDrive, ArrowRight, Bell, Trash2, AlertTriangle, Loader2, Mic } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { api, Category, getAuthToken } from '@/lib/api';
import { getLocalTodayISO } from '@/lib/format';
import { lockParentalPin } from '@/components/PinGuard';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function SettingsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user, isAdmin, refreshUser, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const { isTabletDevice, setIsTabletDevice, setIsKioskMode } = useAppSidebar();

  const [pushBusy, setPushBusy] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'member' | 'family'>('member');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const { data: pushStatus, refetch: refetchPush } = useQuery({
    queryKey: ['push-status'],
    queryFn: () => api.get<{ vapidReady: boolean; subscriptionsCount: number }>('/api/push/status'),
  });

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  };

  const handleEnablePush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      toast.error('Este navegador não suporta notificações Web Push.');
      return;
    }
    setPushBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        toast.error('Permissão de notificação negada pelo navegador.');
        return;
      }
      const { publicKey } = await api.get<{ publicKey: string }>('/api/push/vapid-public-key');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      await api.post('/api/push/subscribe', { subscription: sub.toJSON() });
      await refetchPush();
      toast.success('Notificações Push ativadas neste aparelho!');
    } catch (err: any) {
      toast.error(err.message || 'Não foi possível ativar as notificações.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await api.post('/api/push/unsubscribe', { endpoint: sub.endpoint });
          await sub.unsubscribe();
        } else {
          await api.post('/api/push/unsubscribe', {});
        }
      }
      await refetchPush();
      toast.success('Notificações Push desativadas neste aparelho.');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao desativar notificações.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    try {
      await api.post('/api/push/test', {});
      toast.success('Notificação de teste enviada!');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao enviar teste.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleDeleteAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeletingAccount(true);
    try {
      await api.post('/api/auth/delete-account', {
        password: deletePassword,
        mode: deleteMode,
        confirmText: deleteConfirmText,
      });
      toast.success(deleteMode === 'family' ? 'Casa e dados excluídos permanentemente.' : 'Sua conta foi excluída.');
      setDeleteModalOpen(false);
      signOut();
      navigate('/apresentacao', { replace: true });
    } catch (err: any) {
      toast.error(err.message || 'Não foi possível concluir a exclusão.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    relationship: user?.relationship || '',
    monthly_income: String(user?.monthly_income || ''),
    password: '',
  });

  const [familyForm, setFamilyForm] = useState({
    family_name: '',
    default_split_mode: 'proportional',
    weather_city: 'São Paulo',
    home_address: '',
    home_reference: '',
    parental_pin: '',
    weekly_spending_limit: '600',
    proactive_morning_enabled: '1',
    proactive_morning_time: '07:30',
    proactive_alerts_enabled: '1',
    auto_backup_enabled: '1',
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
  });

  const { data: gcalStatus } = useQuery({
    queryKey: ['google-calendar-status'],
    queryFn: () => api.get<{ oauthConfigured: boolean; connected: boolean; icsFeedUrl: string }>('/api/google-calendar/status'),
  });

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/categories'),
  });

  const { data: autoBackupsData } = useQuery({
    queryKey: ['auto-backups'],
    queryFn: () => api.get<{ files: Array<{ name: string; size_kb: number; updated_at: string }> }>('/api/admin/auto-backups'),
    enabled: isAdmin,
  });

  const runAutoBackupMutation = useMutation({
    mutationFn: () => api.post<{ fileName: string }>('/api/admin/auto-backups/run', {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['auto-backups'] });
      toast.success(`Backup automático gerado: ${res.fileName}`);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const downloadServerBackup = async (filename: string) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`/api/admin/auto-backups/download/${encodeURIComponent(filename)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Erro ao baixar backup.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  useEffect(() => {
    if (settingsData?.settings) {
      setFamilyForm({
        family_name: settingsData.settings.family_name || 'Nossa Família',
        default_split_mode: settingsData.settings.default_split_mode || 'proportional',
        weather_city: settingsData.settings.weather_city || 'São Paulo',
        home_address: settingsData.settings.home_address || '',
        home_reference: settingsData.settings.home_reference || '',
        parental_pin: settingsData.settings.parental_pin || '',
        weekly_spending_limit: settingsData.settings.weekly_spending_limit || '600',
        proactive_morning_enabled: settingsData.settings.proactive_morning_enabled ?? '1',
        proactive_morning_time: settingsData.settings.proactive_morning_time || '07:30',
        proactive_alerts_enabled: settingsData.settings.proactive_alerts_enabled ?? '1',
        auto_backup_enabled: settingsData.settings.auto_backup_enabled ?? '1',
      });
    }
  }, [settingsData]);

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await confirmDialog({
      title: 'Restaurar este backup?',
      description: 'Os dados existentes serão atualizados com os registros do arquivo selecionado.',
      confirmText: 'Restaurar',
      destructive: false,
    });
    if (!ok) {
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.post<{ restoredRows: number }>('/api/admin/restore', parsed);
      queryClient.invalidateQueries();
      toast.success(`Backup restaurado com sucesso! (${res.restoredRows} registros)`);
    } catch (err: any) {
      toast.error(err.message || 'Falha ao restaurar backup.');
    } finally {
      e.target.value = '';
    }
  };

  const downloadBackup = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/backup', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Falha ao gerar backup.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `casaplan-backup-${getLocalTodayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Backup completo baixado com sucesso!');
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const updateProfileMutation = useMutation({
    mutationFn: () => api.put('/api/auth/me', {
      name: profileForm.name,
      relationship: profileForm.relationship,
      monthly_income: Number(profileForm.monthly_income || 0),
      ...(profileForm.password ? { password: profileForm.password } : {}),
    }),
    onSuccess: async () => {
      await refreshUser();
      setProfileForm((p) => ({ ...p, password: '' }));
      toast.success('Perfil atualizado!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const updateFamilyMutation = useMutation({
    mutationFn: (extra?: any) => api.put('/api/settings', { ...familyForm, ...extra }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['weather'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      queryClient.invalidateQueries({ queryKey: ['finance-family-rule'] });
      queryClient.invalidateQueries({ queryKey: ['google-calendar-status'] });
      refreshUser();
      toast.success('Configurações da família salvas!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded && (
        <PageHeader title="Configurações" subtitle="Seu perfil, preferências da família, categorias e integração com Google Calendar" />
      )}

      <div className={embedded ? 'space-y-6' : 'max-w-5xl mx-auto p-4 sm:p-6 space-y-6'}>
        {/* Meu Perfil */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Meu Perfil</CardTitle>
            <CardDescription>Atualize seus dados pessoais e senha de acesso</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Nome</Label>
                <Input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Parentesco</Label>
                <Input value={profileForm.relationship} onChange={(e) => setProfileForm({ ...profileForm, relationship: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Renda Mensal Base (R$)</Label>
                <Input type="number" step="0.01" value={profileForm.monthly_income} onChange={(e) => setProfileForm({ ...profileForm, monthly_income: e.target.value })} />
              </div>
            </div>
            <div className="max-w-xs space-y-1.5">
              <Label>Alterar Senha (opcional)</Label>
              <Input type="password" placeholder="Nova senha (mín. 6 caracteres)" value={profileForm.password} onChange={(e) => setProfileForm({ ...profileForm, password: e.target.value })} />
            </div>
            <Button onClick={() => updateProfileMutation.mutate()} className="bg-teal-600 hover:bg-teal-700 text-white gap-2">
              <Save className="w-4 h-4" /> Salvar Perfil
            </Button>
          </CardContent>
        </Card>

        {/* Configurações da Família (Admin) */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Preferências da Família</CardTitle>
              <CardDescription>Configurações globais visíveis para todos os membros</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Nome da Família</Label>
                  <Input value={familyForm.family_name} onChange={(e) => setFamilyForm({ ...familyForm, family_name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Modo Padrão de Rateio</Label>
                  <Select value={familyForm.default_split_mode} onValueChange={(v) => setFamilyForm({ ...familyForm, default_split_mode: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="proportional">Proporcional ao Salário</SelectItem>
                      <SelectItem value="equal">Igualitário (50/50 ou por N membros)</SelectItem>
                      <SelectItem value="none">Sem divisão automática</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Cidade (Widget de Clima)</Label>
                  <Input value={familyForm.weather_city} onChange={(e) => setFamilyForm({ ...familyForm, weather_city: e.target.value })} placeholder="Ex: São Paulo, Curitiba" />
                </div>
                <div className="space-y-1.5">
                  <Label>Endereço Completo (Cartão de Emergência)</Label>
                  <Input value={familyForm.home_address} onChange={(e) => setFamilyForm({ ...familyForm, home_address: e.target.value })} placeholder="Rua, número, apto, bairro" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Referência / Portaria (Emergência)</Label>
                  <Input value={familyForm.home_reference} onChange={(e) => setFamilyForm({ ...familyForm, home_reference: e.target.value })} placeholder="Ex: Portão branco, interfone 42" />
                </div>
                <div className="space-y-1.5">
                  <Label>PIN Parental de 4 Dígitos (Protege Finanças/Cofre no Tablet)</Label>
                  <Input
                    maxLength={4}
                    inputMode="numeric"
                    value={familyForm.parental_pin}
                    onChange={(e) => setFamilyForm({ ...familyForm, parental_pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                    placeholder="Deixe vazio para desativar"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Limite Semanal de Gastos Extras — Semáforo do Painel (R$)</Label>
                  <Input
                    type="number"
                    step="10"
                    value={familyForm.weekly_spending_limit}
                    onChange={(e) => setFamilyForm({ ...familyForm, weekly_spending_limit: e.target.value })}
                    placeholder="Ex: 600"
                  />
                </div>
              </div>
              <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl border bg-teal-500/[0.04] border-teal-500/25">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold">Este dispositivo é o Tablet da Casa</p>
                  <p className="text-xs text-muted-foreground">
                    Neste navegador: abre sempre no Painel em tela cheia, mantém o Modo Tablet ao navegar, volta ao Painel após 2 min sem toque, entra no Relógio Noturno à noite e oculta valores em R$ (Modo Visitas). No computador, deixe desligado.
                  </p>
                </div>
                <Switch
                  checked={isTabletDevice}
                  onCheckedChange={(v) => {
                    setIsTabletDevice(v);
                    if (!v) setIsKioskMode(false);
                    toast.success(v ? 'Este dispositivo agora é o Tablet da Casa.' : 'Modo Tablet da Casa desativado neste dispositivo.');
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => updateFamilyMutation.mutate({})} className="bg-teal-600 hover:bg-teal-700 text-white gap-2">
                  <Save className="w-4 h-4" /> Salvar Preferências
                </Button>
                {familyForm.parental_pin.length === 4 && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      lockParentalPin(false);
                      toast.info('Áreas sensíveis travadas! O PIN será exigido no próximo acesso.');
                    }}
                    className="gap-2"
                  >
                    <Lock className="w-4 h-4" /> Travar PIN Agora
                  </Button>
                )}
                <Button variant="outline" onClick={downloadBackup} className="gap-2">
                  <Download className="w-4 h-4" /> Baixar Backup (.JSON)
                </Button>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md border text-sm font-medium cursor-pointer hover:bg-muted">
                  <Upload className="w-4 h-4" /> Restaurar Backup
                  <input type="file" accept=".json" onChange={handleRestoreBackup} className="hidden" />
                </label>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Agendador Proativo (WhatsApp) & Backup Automático Semanal */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BellRing className="w-4 h-4 text-teal-600" />
                Agendador Proativo (WhatsApp) &amp; Backup Automático
              </CardTitle>
              <CardDescription>
                O CasaPlan avisa automaticamente no WhatsApp da família e mantém backups semanais no servidor (últimas 8 cópias)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border bg-muted/20 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">Bom Dia Automático (WhatsApp)</p>
                      <p className="text-xs text-muted-foreground">Mochila escolar, contas do dia e tarefas</p>
                    </div>
                    <Switch
                      checked={familyForm.proactive_morning_enabled === '1'}
                      onCheckedChange={(v) => setFamilyForm((p) => ({ ...p, proactive_morning_enabled: v ? '1' : '0' }))}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-xs">Horário:</Label>
                    <Input
                      type="time"
                      value={familyForm.proactive_morning_time}
                      onChange={(e) => setFamilyForm((p) => ({ ...p, proactive_morning_time: e.target.value }))}
                      className="w-32 h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border bg-muted/20 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">Alertas Cirúrgicos de Saúde</p>
                      <p className="text-xs text-muted-foreground">Hora da próxima dose de febre, vacinas e validade de remédios</p>
                    </div>
                    <Switch
                      checked={familyForm.proactive_alerts_enabled === '1'}
                      onCheckedChange={(v) => setFamilyForm((p) => ({ ...p, proactive_alerts_enabled: v ? '1' : '0' }))}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
                    <div>
                      <p className="text-xs font-bold">Backup Automático Semanal no Servidor</p>
                      <p className="text-[11px] text-muted-foreground">Pasta <code>/backups</code> (mantém 8 cópias)</p>
                    </div>
                    <Switch
                      checked={familyForm.auto_backup_enabled === '1'}
                      onCheckedChange={(v) => setFamilyForm((p) => ({ ...p, auto_backup_enabled: v ? '1' : '0' }))}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => runAutoBackupMutation.mutate()}
                  disabled={runAutoBackupMutation.isPending}
                  className="gap-1.5 text-xs"
                >
                  <HardDrive className="w-3.5 h-3.5 text-teal-600" />
                  {runAutoBackupMutation.isPending ? 'Gerando...' : 'Gerar Backup no Servidor Agora'}
                </Button>
              </div>

              {(autoBackupsData?.files || []).length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-bold text-muted-foreground">Backups salvos automaticamente no servidor:</p>
                  <div className="divide-y rounded-xl border overflow-hidden">
                    {autoBackupsData!.files.slice(0, 5).map((f) => (
                      <div key={f.name} className="px-3 py-2 flex items-center justify-between text-xs bg-card">
                        <span className="font-mono">{f.name} <span className="text-muted-foreground">({f.size_kb} KB)</span></span>
                        <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => downloadServerBackup(f.name)}>
                          <Download className="w-3.5 h-3.5" /> Baixar
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Integração Google Calendar */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarCheck2 className="w-4 h-4 text-blue-600" />
              Integração com Google Calendar
            </CardTitle>
            <CardDescription>
              Assine a agenda familiar no Google Calendar via link iCalendar (.ics) ou configure o OAuth2 para sincronização bidirecional.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Link do Feed iCalendar (.ics) — Assinatura direta no Google Calendar</Label>
              <div className="flex gap-2">
                <Input readOnly value={gcalStatus?.icsFeedUrl || ''} className="font-mono text-xs min-w-0" />
                <Button
                  variant="outline"
                  className="shrink-0"
                  onClick={() => {
                    navigator.clipboard.writeText(gcalStatus?.icsFeedUrl || '');
                    toast.success('Link .ics copiado!');
                  }}
                >
                  <Copy className="w-4 h-4" />
                </Button>
                {isAdmin && (
                  <Button variant="outline" className="shrink-0" onClick={() => updateFamilyMutation.mutate({ regenerate_ics_token: true })} title="Gerar novo token de segurança">
                    <RefreshCw className="w-4 h-4" />
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                No Google Calendar web: clique em <strong>Outras agendas (+) → Do URL</strong> e cole o link acima.
              </p>
            </div>

            <div className="p-3 rounded-lg border bg-muted/30 text-xs space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold">Sincronização Bidirecional (OAuth2):</span>
                <Badge variant={gcalStatus?.oauthConfigured ? 'default' : 'secondary'}>
                  {gcalStatus?.oauthConfigured ? 'Credenciais configuradas' : 'Opcional — configure no .env'}
                </Badge>
              </div>
              {!gcalStatus?.oauthConfigured && (
                <p className="text-muted-foreground">
                  Para sincronizar eventos nos dois sentidos automaticamente, adicione <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code> no arquivo <code>.env</code> com a URL de redirecionamento <code className="break-all">http://localhost:8086/api/google-calendar/callback</code>.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Integração com Alexa (Skill Privada / Modo Desenvolvedor) */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Mic className="w-5 h-5 text-sky-600" /> Integração com Alexa (Skill de Voz)
              </CardTitle>
              <CardDescription>
                Conecte seus dispositivos Echo / Alexa para adicionar itens nas compras, criar tarefas, deixar recados e ouvir o resumo do dia por voz.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(() => {
                const alexaToken = settingsData?.settings?.alexa_skill_token || '';
                const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://casa.enfplus.com.br';
                const alexaUrl = alexaToken ? `${baseOrigin}/api/alexa/webhook?token=${alexaToken}` : '';
                return (
                  <div className="space-y-1.5">
                    <Label>URL do Endpoint HTTPS (para o Alexa Developer Console)</Label>
                    <div className="flex gap-2">
                      <Input readOnly value={alexaUrl || 'Clique em renovar para gerar o token'} className="font-mono text-xs" />
                      <Button
                        variant="outline"
                        disabled={!alexaUrl}
                        onClick={() => {
                          navigator.clipboard.writeText(alexaUrl);
                          toast.success('URL do webhook Alexa copiada!');
                        }}
                        title="Copiar URL do Endpoint"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => updateFamilyMutation.mutate({ regenerate_alexa_token: true })}
                        title="Gerar / renovar token da Alexa"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                );
              })()}

              <div className="p-3 rounded-xl border bg-muted/30 text-xs space-y-1.5">
                <p className="font-bold text-foreground">Exemplos de comandos de voz (após configurar a Skill em pt-BR):</p>
                <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                  <li><em>&ldquo;Alexa, peça ao Casa Plan para adicionar leite na lista de compras&rdquo;</em></li>
                  <li><em>&ldquo;Alexa, peça ao Casa Plan para anotar recado comprar gás&rdquo;</em></li>
                  <li><em>&ldquo;Alexa, peça ao Casa Plan para criar tarefa lavar o quintal&rdquo;</em></li>
                  <li><em>&ldquo;Alexa, pergunte ao Casa Plan qual o resumo de hoje&rdquo;</em></li>
                  <li><em>&ldquo;Alexa, pergunte ao Casa Plan como está o tempo&rdquo;</em></li>
                </ul>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Notificações Web Push Nativas (PWA) */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Bell className="w-5 h-5 text-teal-600" /> Notificações Push no Celular / Tablet (PWA)
                </CardTitle>
                <CardDescription>
                  Receba alertas nativos de horário de medicação, lembretes e avisos da casa sem precisar de WhatsApp.
                </CardDescription>
              </div>
              <Badge variant={pushStatus?.subscriptionsCount ? 'default' : 'secondary'}>
                {pushStatus?.subscriptionsCount ? `${pushStatus.subscriptionsCount} aparelho(s) ativo(s)` : 'Inativo neste usuário'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              size="sm"
              disabled={pushBusy}
              onClick={handleEnablePush}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
            >
              {pushBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <BellRing className="w-4 h-4" />}
              Ativar neste Aparelho
            </Button>
            {Boolean(pushStatus?.subscriptionsCount) && (
              <>
                <Button type="button" size="sm" variant="outline" disabled={pushBusy} onClick={handleTestPush}>
                  Enviar Teste
                </Button>
                <Button type="button" size="sm" variant="ghost" className="text-rose-600" disabled={pushBusy} onClick={handleDisablePush}>
                  Desativar
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        {/* Zona de Privacidade & Exclusão (LGPD) */}
        {user?.role !== 'tablet' && (
          <Card className="border-rose-500/35 bg-rose-500/[0.03]">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 text-rose-700 dark:text-rose-400">
                <AlertTriangle className="w-5 h-5" /> Privacidade &amp; Encerramento (LGPD)
              </CardTitle>
              <CardDescription>
                Recomendamos baixar o backup em JSON acima antes de excluir sua conta ou encerrar os dados da família.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 gap-1.5"
                onClick={() => {
                  setDeleteMode('member');
                  setDeletePassword('');
                  setDeleteConfirmText('');
                  setDeleteModalOpen(true);
                }}
              >
                <Trash2 className="w-4 h-4" /> Excluir minha Conta
              </Button>
              {isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="gap-1.5"
                  onClick={() => {
                    setDeleteMode('family');
                    setDeletePassword('');
                    setDeleteConfirmText('');
                    setDeleteModalOpen(true);
                  }}
                >
                  <Trash2 className="w-4 h-4" /> Encerrar e Excluir toda a Casa
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Modal de Confirmação de Exclusão LGPD */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
              {deleteMode === 'family' ? 'Encerrar e Excluir toda a Casa' : 'Excluir minha Conta'}
            </DialogTitle>
            <DialogDescription>
              {deleteMode === 'family'
                ? 'Esta ação é irreversível e apaga todos os membros, transações, documentos, exames, fotos e configurações desta família.'
                : 'Esta ação é irreversível e remove seu acesso pessoal desta família.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDeleteAccountSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Sua senha atual *</Label>
              <Input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Digite sua senha"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                Digite{' '}
                <code className="font-mono font-bold text-rose-600">
                  {deleteMode === 'family' ? 'EXCLUIR CASA' : 'EXCLUIR CONTA'}
                </code>{' '}
                para confirmar *
              </Label>
              <Input
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={deleteMode === 'family' ? 'EXCLUIR CASA' : 'EXCLUIR CONTA'}
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDeleteModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" disabled={deletingAccount} className="gap-1.5">
                {deletingAccount && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirmar Exclusão
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
