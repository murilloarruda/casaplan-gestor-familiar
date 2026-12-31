import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Pencil, Trash2, Shield, Wallet, Mail, Tablet, KeyRound, Copy, ShieldCheck, Loader2, Check, Link2 } from 'lucide-react';
import { api, Member } from '@/lib/api';
import { formatCurrency, getInitials } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#ca8a04', '#dc2626'];

export default function MembersPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [tabletModalOpen, setTabletModalOpen] = useState(false);
  const [tabletPinInput, setTabletPinInput] = useState('');
  const [pairResult, setPairResult] = useState<{ code: string; formatted_code: string; expires_at: string } | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: '', email: '', relationship: 'Cônjuge / Familiar', role: 'member' as 'member' | 'admin' });
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState('');
  const [createMode, setCreateMode] = useState<'invite' | 'password'>('invite');
  const [memberLinkUrl, setMemberLinkUrl] = useState('');

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'member' as 'admin' | 'member' | 'tablet',
    relationship: 'Membro',
    monthly_income: '',
    color: '#2563eb',
  });

  const { data } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
    enabled: tabletModalOpen,
  });

  const { data: invitesData } = useQuery({
    queryKey: ['family-invites'],
    queryFn: () => api.get<{ invites: any[] }>('/api/invites'),
    enabled: isAdmin && inviteModalOpen,
  });

  const createInviteMutation = useMutation({
    mutationFn: () => api.post<{ id: string; inviteUrl: string; expires_at: string }>('/api/invites', inviteForm),
    onSuccess: (res) => {
      setGeneratedInviteUrl(res.inviteUrl);
      queryClient.invalidateQueries({ queryKey: ['family-invites'] });
      toast.success('Link de convite criado!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao criar convite.'),
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/invites/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['family-invites'] });
      toast.success('Convite revogado.');
    },
  });

  const configuredPin = (settingsData?.settings?.parental_pin || '').trim();
  const members = data?.members || [];
  const adultMembers = members.filter((m) => m.role !== 'tablet');
  const totalFamilyIncome = adultMembers.reduce((sum, m) => sum + Number(m.monthly_income || 0), 0);

  const generatePairCodeMutation = useMutation({
    mutationFn: () =>
      api.post<{ code: string; formatted_code: string; expires_at: string }>('/api/auth/tablet/pair-code', {
        parental_pin: tabletPinInput.replace(/\D/g, '').slice(0, 4) || undefined,
      }),
    onSuccess: (res) => {
      setPairResult(res);
      queryClient.invalidateQueries({ queryKey: ['members'] });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success(
        tabletPinInput.length === 4
          ? 'PIN salvo e código de pareamento gerado!'
          : 'Código de pareamento gerado (válido por 10 min)!'
      );
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao gerar código do Tablet.'),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        return api.put(`/api/members/${editing.id}`, {
          name: form.name,
          role: form.role,
          relationship: form.relationship,
          monthly_income: Number(form.monthly_income || 0),
          color: form.color,
          ...(form.password ? { password: form.password } : {}),
        });
      }
      if (createMode === 'invite' && form.role !== 'tablet') {
        return api.post<{ id: string; inviteUrl: string }>('/api/invites', {
          name: form.name,
          email: form.email || undefined,
          role: form.role === 'admin' ? 'admin' : 'member',
          relationship: form.relationship,
        });
      }
      return api.post('/api/members', {
        ...form,
        monthly_income: Number(form.monthly_income || 0),
      });
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['members'] });
      queryClient.invalidateQueries({ queryKey: ['family-invites'] });
      if (!editing && createMode === 'invite' && res?.inviteUrl) {
        setMemberLinkUrl(res.inviteUrl);
        toast.success('Convite gerado! Copie o link abaixo e envie para a pessoa.');
        return;
      }
      toast.success(editing ? 'Membro atualizado!' : 'Membro adicionado à família!');
      setOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const accessLinkMutation = useMutation({
    mutationFn: (memberId: string) => api.post<{ accessUrl: string }>(`/api/members/${memberId}/access-link`, {}),
    onSuccess: (res) => {
      setMemberLinkUrl(res.accessUrl);
      toast.success('Link de acesso / nova senha gerado!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao gerar link de acesso.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/members/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] });
      toast.success('Membro removido.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openNew = () => {
    setEditing(null);
    setCreateMode('invite');
    setMemberLinkUrl('');
    setForm({
      name: '',
      email: '',
      password: '',
      role: 'member',
      relationship: 'Cônjuge',
      monthly_income: '',
      color: COLORS[members.length % COLORS.length],
    });
    setOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setMemberLinkUrl('');
    setForm({
      name: m.name,
      email: m.email,
      password: '',
      role: m.role,
      relationship: m.relationship || 'Membro',
      monthly_income: String(m.monthly_income || ''),
      color: m.color || '#0f766e',
    });
    setOpen(true);
  };

  const openNewTabletCredentials = () => {
    setTabletModalOpen(false);
    setEditing(null);
    setForm({
      name: 'Tablet da Casa',
      email: 'tablet@casa.local',
      password: '',
      role: 'tablet',
      relationship: 'Tablet da Casa',
      monthly_income: '0',
      color: '#0d9488',
    });
    setOpen(true);
  };

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Membros da Família"
          subtitle="Gerencie acessos, cores de identificação, Tablet da Casa e renda base para o rateio proporcional"
          actions={
            isAdmin && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setPairResult(null);
                    setTabletPinInput('');
                    setTabletModalOpen(true);
                  }}
                  className="gap-2 border-teal-600/40 text-teal-700 dark:text-teal-300"
                >
                  <Tablet className="w-4 h-4" />
                  <span className="hidden sm:inline">Conectar Tablet</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setGeneratedInviteUrl('');
                    setInviteForm({ name: '', email: '', relationship: 'Cônjuge / Familiar', role: 'member' });
                    setInviteModalOpen(true);
                  }}
                  className="gap-2 border-indigo-600/40 text-indigo-700 dark:text-indigo-300"
                >
                  <Link2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Convidar por Link</span>
                </Button>
                <Button onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-2">
                  <UserPlus className="w-4 h-4" />
                  <span className="hidden sm:inline">Novo Membro</span>
                </Button>
              </div>
            )
          }
        />
      ) : (
        isAdmin && (
          <div className="flex flex-wrap justify-end gap-2 mb-4">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setPairResult(null);
                setTabletPinInput('');
                setTabletModalOpen(true);
              }}
              className="gap-2 border-teal-600/40 text-teal-700 dark:text-teal-300 font-bold"
            >
              <Tablet className="w-4 h-4" />
              <span>Conectar Tablet da Casa</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setGeneratedInviteUrl('');
                setInviteForm({ name: '', email: '', relationship: 'Cônjuge / Familiar', role: 'member' });
                setInviteModalOpen(true);
              }}
              className="gap-2 border-indigo-600/40 text-indigo-700 dark:text-indigo-300 font-bold"
            >
              <Link2 className="w-4 h-4" />
              <span>Convidar por Link</span>
            </Button>
            <Button size="sm" onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-2">
              <UserPlus className="w-4 h-4" />
              <span>Novo Membro</span>
            </Button>
          </div>
        )
      )}

      <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-6'}>
        {/* Resumo de Renda Base */}
        <Card className="bg-teal-600/5 border-teal-600/20">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Renda Base Somada da Família ({adultMembers.length} adultos)</p>
                <p className="text-xl font-bold text-teal-700 dark:text-teal-300">{formatCurrency(totalFamilyIncome)}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground max-w-md">
              A renda base de cada membro é usada automaticamente quando você escolhe a opção de <strong>Rateio Proporcional ao Salário</strong> em uma despesa compartilhada.
            </p>
          </CardContent>
        </Card>

        {/* Grid de Membros */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((m) => {
            const sharePct = totalFamilyIncome > 0
              ? ((Number(m.monthly_income || 0) / totalFamilyIncome) * 100).toFixed(1)
              : '0.0';
            return (
              <Card key={m.id}>
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar className="w-12 h-12">
                        {m.avatar_url && <AvatarImage src={m.avatar_url} alt={m.name} />}
                        <AvatarFallback style={{ backgroundColor: m.color }} className="text-white font-bold">
                          {getInitials(m.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold truncate">{m.name}</p>
                          {m.role === 'admin' && (
                            <Badge variant="secondary" className="text-[10px] gap-1">
                              <Shield className="w-2.5 h-2.5" /> Admin
                            </Badge>
                          )}
                          {m.role === 'tablet' && (
                            <Badge className="bg-teal-600/15 text-teal-700 dark:text-teal-300 border-teal-500/30 text-[10px] gap-1">
                              <Tablet className="w-2.5 h-2.5" /> Tablet
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{m.relationship}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 truncate mt-0.5">
                          <Mail className="w-3 h-3" /> {m.email}
                        </p>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(m)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        {m.id !== user?.id && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={async () => {
                              if (await confirmDialog({ title: `Remover ${m.name} da família?`, description: 'O acesso deste membro será removido.', confirmText: 'Remover', variant: 'destructive' })) {
                                deleteMutation.mutate(m.id);
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {m.role === 'tablet' ? (
                    <div className="pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5 font-medium text-teal-700 dark:text-teal-300">
                        <ShieldCheck className="w-3.5 h-3.5" /> Painel Fixo • Protegido por PIN
                      </span>
                      <Badge variant="outline" className="text-[10px]">Sem rateio</Badge>
                    </div>
                  ) : (
                    <div className="pt-3 border-t flex items-center justify-between text-xs">
                      <div>
                        <span className="text-muted-foreground block">Renda Base</span>
                        <span className="font-semibold text-sm">{formatCurrency(m.monthly_income)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-muted-foreground block">Peso no Rateio</span>
                        <Badge variant="outline">{sharePct}%</Badge>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Modal Criar / Editar Membro */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Membro' : 'Adicionar Membro da Família'}</DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nome Completo</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Parentesco</Label>
                <Input value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} placeholder="Ex: Esposa, Filho" />
              </div>
            </div>

            {!editing && form.role !== 'tablet' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-muted/60 border text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setCreateMode('invite');
                    setMemberLinkUrl('');
                  }}
                  className={`py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    createMode === 'invite' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" /> Convite por Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMode('password');
                    setMemberLinkUrl('');
                  }}
                  className={`py-1.5 px-2 rounded-lg font-bold transition-all cursor-pointer ${
                    createMode === 'password' ? 'bg-teal-600 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Definir Senha Agora
                </button>
              </div>
            )}

            {!editing && (
              <div className="space-y-1.5">
                <Label>
                  {createMode === 'invite' && form.role !== 'tablet'
                    ? 'E-mail (opcional — envia automático se SMTP ativo)'
                    : 'E-mail de Acesso'}
                </Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required={createMode === 'password' || form.role === 'tablet'}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(editing || createMode === 'password' || form.role === 'tablet') && (
                <div className="space-y-1.5">
                  <Label>{editing ? 'Nova Senha (opcional)' : 'Senha Inicial (mín. 6)'}</Label>
                  <Input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required={!editing && (createMode === 'password' || form.role === 'tablet')}
                    minLength={6}
                  />
                </div>
              )}
              <div className={`space-y-1.5 ${!editing && createMode === 'invite' && form.role !== 'tablet' ? 'sm:col-span-2' : ''}`}>
                <Label>Permissão</Label>
                <Select value={form.role} onValueChange={(v: any) => setForm({ ...form, role: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Membro (Adulto)</SelectItem>
                    <SelectItem value="admin">Administrador</SelectItem>
                    <SelectItem value="tablet">Tablet da Casa (Painel Fixo)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {form.role !== 'tablet' && (
              <div className="space-y-1.5">
                <Label htmlFor="member-income">Salário / Renda Mensal Base (R$)</Label>
                <CurrencyInput
                  id="member-income"
                  value={form.monthly_income}
                  onValueChange={(v) => setForm({ ...form, monthly_income: v })}
                  placeholder="0,00"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Cor de Identificação</Label>
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Cor ${c}`}
                    aria-pressed={form.color === c}
                    onClick={() => setForm({ ...form, color: c })}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform ${form.color === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  >
                    {form.color === c && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                  </button>
                ))}
              </div>
            </div>

            {editing && editing.role !== 'tablet' && (
              <div className="p-3 rounded-xl border bg-muted/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold">Convite / Link de Acesso</p>
                    <p className="text-[11px] text-muted-foreground">
                      Gere um link para {editing.name} definir a própria senha e entrar.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={accessLinkMutation.isPending}
                    onClick={() => accessLinkMutation.mutate(editing.id)}
                    className="gap-1.5 shrink-0 text-xs font-bold"
                  >
                    <Link2 className="w-3.5 h-3.5" /> Gerar Link
                  </Button>
                </div>
              </div>
            )}

            {memberLinkUrl && (
              <div className="p-3 rounded-xl border border-teal-500/35 bg-teal-500/10 space-y-2">
                <p className="text-xs font-bold text-teal-800 dark:text-teal-200">
                  Link pronto para enviar no WhatsApp:
                </p>
                <div className="flex gap-2">
                  <Input readOnly value={memberLinkUrl} className="text-xs font-mono h-8" />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0 gap-1"
                    onClick={() => {
                      navigator.clipboard.writeText(memberLinkUrl);
                      toast.success('Link copiado!');
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" /> Copiar
                  </Button>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {memberLinkUrl && !editing ? 'Fechar' : 'Cancelar'}
              </Button>
              {!(memberLinkUrl && !editing) && (
                <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white" disabled={saveMutation.isPending}>
                  {!editing && createMode === 'invite' && form.role !== 'tablet' ? 'Gerar Link de Convite' : 'Salvar'}
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Conectar Tablet da Casa (Escolha do método + PIN de Proteção) */}
      <Dialog open={tabletModalOpen} onOpenChange={setTabletModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tablet className="w-5 h-5 text-teal-600" /> Conectar Tablet da Casa
            </DialogTitle>
            <DialogDescription className="text-xs">
              Conecte um tablet sem expor dados sigilosos (bancos, finanças ou documentos) para visitantes.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* PIN de Proteção do Tablet */}
            <div className="p-3.5 rounded-2xl border bg-amber-500/[0.06] border-amber-500/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-extrabold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <ShieldCheck className="w-4 h-4" /> PIN de Proteção (4 dígitos)
                </Label>
                <Badge variant="outline" className="text-[10px]">
                  {configuredPin ? 'PIN ativo' : 'Sem PIN ainda'}
                </Badge>
              </div>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={tabletPinInput}
                onChange={(e) => setTabletPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder={configuredPin ? 'Deixe vazio para manter o PIN atual' : 'Crie um PIN (ex: 1234)'}
                className="h-9 text-sm bg-background"
              />
              <p className="text-[11px] text-muted-foreground leading-snug">
                No Tablet: Finanças, Open Finance, Cofre e Configurações ficam trancados e só abrem com este PIN (voltando a trancar após 3 min sem uso).
              </p>
            </div>

            {/* Opção 1: Código de 6 dígitos (estilo Smart TV) */}
            <div className="p-3.5 rounded-2xl border bg-card space-y-3">
              <div>
                <p className="text-xs font-extrabold flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-teal-600" /> Opção 1: Código de 6 dígitos (Recomendado)
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Gere um código válido por 10 minutos e digite na aba <strong>Tablet</strong> da tela de login.
                </p>
              </div>

              {pairResult ? (
                <div className="p-3 rounded-xl bg-teal-600/10 border border-teal-600/30 text-center space-y-2">
                  <p className="text-3xl font-mono font-black tracking-[0.2em] text-teal-700 dark:text-teal-300">
                    {pairResult.formatted_code}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Expira às {new Date(pairResult.expires_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                  <div className="flex gap-2 justify-center pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1"
                      onClick={() => {
                        const url = `${window.location.origin}/login?pair=${pairResult.code}`;
                        navigator.clipboard.writeText(url);
                        toast.success('Link direto de conexão copiado! Abra este link no Tablet.');
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" /> Copiar Link Direto
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs"
                      disabled={generatePairCodeMutation.isPending}
                      onClick={() => generatePairCodeMutation.mutate()}
                    >
                      Gerar Novo
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  disabled={generatePairCodeMutation.isPending}
                  onClick={() => generatePairCodeMutation.mutate()}
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold gap-2"
                >
                  {generatePairCodeMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Gerar Código de Pareamento
                </Button>
              )}
            </div>

            {/* Opção 2: Criar usuário Tablet com e-mail e senha */}
            <div className="p-3.5 rounded-2xl border bg-muted/20 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold">Opção 2: Login com E-mail e Senha</p>
                <p className="text-[11px] text-muted-foreground">
                  Prefere digitar um usuário e senha fixos no Tablet?
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" className="shrink-0 text-xs font-bold" onClick={openNewTabletCredentials}>
                Criar Acesso
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Convidar Familiar por Link Único */}
      <Dialog open={inviteModalOpen} onOpenChange={setInviteModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="w-5 h-5 text-indigo-600" /> Convidar Familiar por Link
            </DialogTitle>
            <DialogDescription>
              Envie o link pelo WhatsApp ou e-mail para a pessoa escolher a própria senha e entrar na casa.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createInviteMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label>Nome da pessoa *</Label>
              <Input
                value={inviteForm.name}
                onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
                placeholder="Ex: Maria"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Papel na casa</Label>
                <Input
                  value={inviteForm.relationship}
                  onChange={(e) => setInviteForm({ ...inviteForm, relationship: e.target.value })}
                  placeholder="Cônjuge, Filho..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Permissão</Label>
                <Select
                  value={inviteForm.role}
                  onValueChange={(v) => setInviteForm({ ...inviteForm, role: v as 'member' | 'admin' })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Membro</SelectItem>
                    <SelectItem value="admin">Administrador</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>E-mail (opcional — envia automático se SMTP ativo)</Label>
              <Input
                type="email"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                placeholder="maria@email.com"
              />
            </div>

            <Button type="submit" disabled={createInviteMutation.isPending} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-2">
              {createInviteMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Gerar Link de Convite
            </Button>
          </form>

          {generatedInviteUrl && (
            <div className="p-3 rounded-xl border border-teal-500/30 bg-teal-500/10 space-y-2">
              <p className="text-xs font-bold text-teal-800 dark:text-teal-200">Link pronto (válido por 7 dias):</p>
              <div className="flex gap-2">
                <Input readOnly value={generatedInviteUrl} className="text-xs font-mono h-8" />
                <Button
                  type="button"
                  size="sm"
                  className="h-8 shrink-0 gap-1"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedInviteUrl);
                    toast.success('Link copiado! Cole no WhatsApp da pessoa.');
                  }}
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar
                </Button>
              </div>
            </div>
          )}

          {(invitesData?.invites || []).filter((i) => !i.accepted_at).length > 0 && (
            <div className="pt-2 border-t space-y-1.5 max-h-40 overflow-y-auto">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Convites pendentes</p>
              {(invitesData?.invites || [])
                .filter((i) => !i.accepted_at)
                .map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between text-xs p-2 rounded-lg bg-muted/40 border">
                    <div className="truncate">
                      <span className="font-semibold">{inv.name}</span>
                      <span className="text-muted-foreground ml-1.5">({inv.relationship || inv.role})</span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-rose-600"
                      onClick={() => revokeInviteMutation.mutate(inv.id)}
                      title="Revogar convite"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
