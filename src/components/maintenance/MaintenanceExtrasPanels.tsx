import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Pencil,
  Wrench,
  CheckCircle2,
  Clock,
  Package,
  FileSpreadsheet,
  Award,
  Wallet,
  Upload,
  ExternalLink,
  Boxes,
  Zap,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatDateBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

// ==============================================================================
// 1. PEQUENOS REPAROS DA CASA
// ==============================================================================
interface HomeRepair {
  id: string;
  title: string;
  location_area: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'waiting_parts' | 'done';
  assigned_provider: string | null;
  estimated_cost: number | null;
  notes: string | null;
}

const REPAIR_STATUS_META = {
  open: { label: 'Aberto', badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
  waiting_parts: { label: 'Aguardando material', badge: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30' },
  done: { label: 'Concluído', badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
};

export function RepairsPanel() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [quickTitle, setQuickTitle] = useState('');
  const [quickArea, setQuickArea] = useState('Casa');
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'waiting_parts' | 'done'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeRepair | null>(null);
  const [form, setForm] = useState({
    title: '',
    location_area: 'Casa',
    priority: 'medium' as 'low' | 'medium' | 'high',
    status: 'open' as 'open' | 'waiting_parts' | 'done',
    assigned_provider: '',
    estimated_cost: '',
    notes: '',
  });

  const { data } = useQuery({
    queryKey: ['maintenance-repairs'],
    queryFn: () => api.get<{ repairs: HomeRepair[] }>('/api/maintenance/repairs'),
  });

  const repairs = data?.repairs || [];
  const visible = useMemo(
    () => (filterStatus === 'all' ? repairs : repairs.filter((r) => r.status === filterStatus)),
    [repairs, filterStatus]
  );

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['maintenance-repairs'] });

  const quickAddMutation = useMutation({
    mutationFn: () =>
      api.post('/api/maintenance/repairs', {
        title: quickTitle.trim(),
        location_area: quickArea,
        priority: 'medium',
      }),
    onSuccess: () => {
      invalidate();
      setQuickTitle('');
      toast.success('Reparo adicionado à fila!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.put(`/api/maintenance/repairs/${editing.id}`, form)
        : api.post('/api/maintenance/repairs', form),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      setEditing(null);
      toast.success(editing ? 'Reparo atualizado!' : 'Reparo cadastrado!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: HomeRepair['status'] }) =>
      api.put(`/api/maintenance/repairs/${id}`, { status }),
    onSuccess: () => invalidate(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/maintenance/repairs/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success('Reparo removido.');
    },
  });

  const openEdit = (r: HomeRepair) => {
    setEditing(r);
    setForm({
      title: r.title,
      location_area: r.location_area || 'Casa',
      priority: r.priority,
      status: r.status,
      assigned_provider: r.assigned_provider || '',
      estimated_cost: r.estimated_cost ? String(r.estimated_cost) : '',
      notes: r.notes || '',
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickTitle.trim()) return;
              quickAddMutation.mutate();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <Input
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Ex: Torneira da cozinha pingando, fechadura do portão travando..."
              className="flex-1"
            />
            <Select value={quickArea} onValueChange={setQuickArea}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Casa">Casa</SelectItem>
                <SelectItem value="Cozinha">Cozinha</SelectItem>
                <SelectItem value="Banheiro">Banheiro</SelectItem>
                <SelectItem value="Área Externa">Área Externa</SelectItem>
                <SelectItem value="Elétrica">Elétrica</SelectItem>
                <SelectItem value="Hidráulica">Hidráulica</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="submit"
              disabled={!quickTitle.trim() || quickAddMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
            >
              <Plus className="w-4 h-4" /> Adicionar Reparo
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `Todos (${repairs.length})` },
              { id: 'open', label: `Abertos (${repairs.filter((r) => r.status === 'open').length})` },
              { id: 'waiting_parts', label: `Aguardando material (${repairs.filter((r) => r.status === 'waiting_parts').length})` },
              { id: 'done', label: `Concluídos (${repairs.filter((r) => r.status === 'done').length})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterStatus(f.id as any)}
                className={cn(
                  'touch-compact px-3 py-1 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                  filterStatus === f.id
                    ? 'bg-teal-600 text-white border-teal-700'
                    : 'bg-card text-muted-foreground hover:text-foreground border-border'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {visible.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-2">
            <Wrench className="w-9 h-9 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Nenhum pequeno reparo pendente 🎉</p>
            <p className="text-xs text-muted-foreground">
              Anote aqui os consertos do dia a dia para não esquecer quando chamar um prestador ou passar na loja de material.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 divide-y divide-border">
            {visible.map((r) => {
              const meta = REPAIR_STATUS_META[r.status] || REPAIR_STATUS_META.open;
              return (
                <div key={r.id} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className={cn('text-[10px] font-bold border', meta.badge)}>
                        {meta.label}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {r.location_area}
                      </Badge>
                      {r.priority === 'high' && (
                        <Badge variant="destructive" className="text-[10px]">
                          Urgente
                        </Badge>
                      )}
                    </div>
                    <p className={cn('font-bold text-sm', r.status === 'done' && 'line-through text-muted-foreground')}>
                      {r.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        r.assigned_provider ? `Prestador: ${r.assigned_provider}` : '',
                        r.estimated_cost ? `Estimado: ${formatCurrency(r.estimated_cost)}` : '',
                        r.notes || '',
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {r.status !== 'waiting_parts' && r.status !== 'done' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1"
                        onClick={() => updateStatusMutation.mutate({ id: r.id, status: 'waiting_parts' })}
                      >
                        <Package className="w-3.5 h-3.5 text-amber-600" /> Falta peça
                      </Button>
                    )}
                    {r.status !== 'done' ? (
                      <Button
                        size="sm"
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1"
                        onClick={() => updateStatusMutation.mutate({ id: r.id, status: 'done' })}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Consertado
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1"
                        onClick={() => updateStatusMutation.mutate({ id: r.id, status: 'open' })}
                      >
                        <Clock className="w-3.5 h-3.5" /> Reabrir
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      onClick={async () => {
                        if (await confirmDialog({ title: `Excluir "${r.title}"?`, confirmText: 'Excluir', variant: 'destructive' })) {
                          deleteMutation.mutate(r.id);
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Reparo' : 'Novo Reparo'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Descrição do reparo *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Local / Área</Label>
                <Input value={form.location_area} onChange={(e) => setForm({ ...form, location_area: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Prioridade</Label>
                <Select value={form.priority} onValueChange={(v: any) => setForm({ ...form, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Baixa</SelectItem>
                    <SelectItem value="medium">Média</SelectItem>
                    <SelectItem value="high">Urgente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Prestador (opcional)</Label>
                <Input value={form.assigned_provider} onChange={(e) => setForm({ ...form, assigned_provider: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Custo Estimado (R$)</Label>
                <CurrencyInput value={form.estimated_cost} onChange={(v) => setForm({ ...form, estimated_cost: v })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Observações</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ==============================================================================
// 2. ORÇAMENTOS COMPARATIVOS
// ==============================================================================
interface MaintenanceQuote {
  id: string;
  service_group: string;
  provider_name: string;
  provider_phone: string | null;
  description: string | null;
  amount: number;
  delivery_deadline: string | null;
  payment_terms: string | null;
  status: 'pending' | 'approved' | 'rejected';
  attachment_url: string | null;
  notes: string | null;
}

export function QuotesPanel({ scope = 'home' }: { scope?: 'home' | 'vehicle' } = {}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MaintenanceQuote | null>(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    service_group: '',
    provider_name: '',
    provider_phone: '',
    description: '',
    amount: '',
    delivery_deadline: '',
    payment_terms: '',
    attachment_url: '',
    notes: '',
  });

  const { data } = useQuery({
    queryKey: ['maintenance-quotes', scope],
    queryFn: () => api.get<{ quotes: MaintenanceQuote[] }>(`/api/maintenance/quotes?scope=${scope}`),
  });

  const quotes = data?.quotes || [];
  const grouped = useMemo(() => {
    const map = new Map<string, MaintenanceQuote[]>();
    for (const q of quotes) {
      const list = map.get(q.service_group) || [];
      list.push(q);
      map.set(q.service_group, list);
    }
    return Array.from(map.entries()).map(([group, items]) => {
      const sorted = [...items].sort((a, b) => a.amount - b.amount);
      const lowestAmount = sorted[0]?.amount ?? 0;
      return { group, items: sorted, lowestAmount };
    });
  }, [quotes]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['maintenance-quotes'] });
    queryClient.invalidateQueries({ queryKey: ['transactions-hub'] });
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post<{ url: string }>('/api/uploads', fd);
      setForm((p) => ({ ...p, attachment_url: res.url }));
      toast.success('Proposta anexada!');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.put(`/api/maintenance/quotes/${editing.id}`, { ...form, scope })
        : api.post('/api/maintenance/quotes', { ...form, scope }),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      setEditing(null);
      toast.success(editing ? 'Orçamento atualizado!' : 'Cotação adicionada!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, createExpense }: { id: string; createExpense: boolean }) =>
      api.post<{ transactionId: string | null }>(`/api/maintenance/quotes/${id}/approve`, {
        create_expense: createExpense,
      }),
    onSuccess: (res) => {
      invalidate();
      toast.success(
        res.transactionId
          ? 'Orçamento aprovado e lançado como despesa em Finanças!'
          : 'Orçamento aprovado!'
      );
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/maintenance/quotes/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success('Cotação removida.');
    },
  });

  const openNewForGroup = (group = '') => {
    setEditing(null);
    setForm({
      service_group: group,
      provider_name: '',
      provider_phone: '',
      description: '',
      amount: '',
      delivery_deadline: '',
      payment_terms: '',
      attachment_url: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (q: MaintenanceQuote) => {
    setEditing(q);
    setForm({
      service_group: q.service_group,
      provider_name: q.provider_name,
      provider_phone: q.provider_phone || '',
      description: q.description || '',
      amount: String(q.amount || ''),
      delivery_deadline: q.delivery_deadline || '',
      payment_terms: q.payment_terms || '',
      attachment_url: q.attachment_url || '',
      notes: q.notes || '',
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold">Compare cotações de serviços, peças ou reformas lado a lado</p>
          <p className="text-xs text-muted-foreground">
            Use o mesmo nome de serviço (ex.: "Troca de 4 pneus") para agrupar e destacar o menor preço.
          </p>
        </div>
        <Button onClick={() => openNewForGroup('')} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
          <Plus className="w-4 h-4" /> Nova Cotação
        </Button>
      </div>

      {grouped.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-2">
            <FileSpreadsheet className="w-10 h-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Nenhum orçamento cadastrado ainda</p>
            <p className="text-xs text-muted-foreground">
              Cadastre cotações de mecânicos, eletricistas, pintura ou compra de aparelhos para escolher a melhor opção.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {grouped.map(({ group, items, lowestAmount }) => (
            <Card key={group}>
              <CardHeader className="pb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-base truncate">{group}</CardTitle>
                  <CardDescription className="text-xs">
                    {items.length} cotação(ões) • Menor valor: <strong>{formatCurrency(lowestAmount)}</strong>
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" className="h-8 text-xs gap-1 font-bold" onClick={() => openNewForGroup(group)}>
                  <Plus className="w-3.5 h-3.5" /> + Cotação
                </Button>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {items.map((q) => {
                  const isCheapest = items.length > 1 && q.amount === lowestAmount && q.status !== 'rejected';
                  return (
                    <div
                      key={q.id}
                      className={cn(
                        'rounded-2xl border p-3.5 space-y-2.5 flex flex-col justify-between',
                        q.status === 'approved'
                          ? 'border-emerald-500/60 bg-emerald-500/[0.06]'
                          : q.status === 'rejected'
                          ? 'opacity-60 bg-muted/30'
                          : isCheapest
                          ? 'border-teal-500/60 bg-teal-500/[0.04]'
                          : 'bg-card'
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-extrabold text-sm truncate">{q.provider_name}</p>
                            {q.provider_phone && (
                              <p className="text-[11px] text-muted-foreground">{q.provider_phone}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(q)}>
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive"
                              onClick={async () => {
                                if (await confirmDialog({ title: `Excluir cotação de "${q.provider_name}"?`, confirmText: 'Excluir', variant: 'destructive' })) {
                                  deleteMutation.mutate(q.id);
                                }
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xl font-black tabular-nums text-foreground">
                            {formatCurrency(q.amount)}
                          </span>
                          {q.status === 'approved' && (
                            <Badge className="bg-emerald-600 text-white text-[10px]">✓ Aprovado</Badge>
                          )}
                          {isCheapest && q.status === 'pending' && (
                            <Badge className="bg-teal-600 text-white text-[10px] gap-0.5">
                              <Award className="w-3 h-3" /> Menor preço
                            </Badge>
                          )}
                        </div>

                        {q.description && <p className="text-xs text-muted-foreground">{q.description}</p>}
                        <div className="text-[11px] text-muted-foreground space-y-0.5">
                          {q.delivery_deadline && <p>⏱️ Prazo: {q.delivery_deadline}</p>}
                          {q.payment_terms && <p>💳 Pagamento: {q.payment_terms}</p>}
                        </div>
                        {q.attachment_url && (
                          <a
                            href={q.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline"
                          >
                            Ver proposta <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      {q.status !== 'approved' && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border/60">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] font-bold flex-1"
                            onClick={() => approveMutation.mutate({ id: q.id, createExpense: false })}
                          >
                            Aprovar
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 text-[11px] font-bold bg-teal-600 hover:bg-teal-700 text-white gap-1 flex-1"
                            onClick={() => approveMutation.mutate({ id: q.id, createExpense: true })}
                          >
                            <Wallet className="w-3 h-3" /> Aprovar &amp; Lançar
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Cotação' : 'Nova Cotação / Orçamento'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Serviço / Grupo de Comparação *</Label>
              <Input
                value={form.service_group}
                onChange={(e) => setForm({ ...form, service_group: e.target.value })}
                placeholder="Ex: Troca de 4 pneus, Pintura da sala, Instalação Ar 12k"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Prestador / Loja *</Label>
                <Input
                  value={form.provider_name}
                  onChange={(e) => setForm({ ...form, provider_name: e.target.value })}
                  placeholder="Ex: Auto Center Silva"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Valor (R$) *</Label>
                <CurrencyInput value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} required />
              </div>
              <div className="space-y-1">
                <Label>Telefone / WhatsApp</Label>
                <Input value={form.provider_phone} onChange={(e) => setForm({ ...form, provider_phone: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Prazo de Entrega / Execução</Label>
                <Input value={form.delivery_deadline} onChange={(e) => setForm({ ...form, delivery_deadline: e.target.value })} placeholder="Ex: 3 dias úteis" />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Condições de Pagamento</Label>
              <Input value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} placeholder="Ex: 10% Pix ou 6x sem juros" />
            </div>
            <div className="space-y-1">
              <Label>O que está incluso</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Anexar PDF / Foto do Orçamento</Label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border bg-background hover:bg-muted text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-teal-600" />
                  <span>{uploading ? 'Enviando...' : form.attachment_url ? 'Trocar arquivo' : 'Anexar arquivo'}</span>
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleUpload} disabled={uploading} />
                </label>
                {form.attachment_url && <Badge variant="secondary">✓ Anexado</Badge>}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
                Salvar Cotação
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ==============================================================================
// 3. INVENTÁRIO DE BENS & ELETRODOMÉSTICOS
// ==============================================================================
interface HomeAsset {
  id: string;
  name: string;
  category: string;
  brand_model: string | null;
  voltage: '110V' | '220V' | 'Bivolt' | 'N/A';
  serial_number: string | null;
  location_room: string | null;
  purchase_date: string | null;
  purchase_price: number | null;
  warranty_until: string | null;
  notes: string | null;
}

export function AssetsInventoryPanel() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeAsset | null>(null);
  const [form, setForm] = useState({
    name: '',
    category: 'Eletrodoméstico',
    brand_model: '',
    voltage: 'Bivolt' as HomeAsset['voltage'],
    serial_number: '',
    location_room: '',
    purchase_date: '',
    purchase_price: '',
    warranty_until: '',
    notes: '',
  });

  const { data } = useQuery({
    queryKey: ['maintenance-assets'],
    queryFn: () => api.get<{ assets: HomeAsset[] }>('/api/maintenance/assets'),
  });

  const assets = (data?.assets || []).filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [a.name, a.brand_model, a.location_room, a.serial_number, a.category]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['maintenance-assets'] });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.put(`/api/maintenance/assets/${editing.id}`, form)
        : api.post('/api/maintenance/assets', form),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      setEditing(null);
      toast.success(editing ? 'Bem atualizado!' : 'Bem cadastrado no inventário!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/maintenance/assets/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success('Item removido do inventário.');
    },
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      category: 'Eletrodoméstico',
      brand_model: '',
      voltage: 'Bivolt',
      serial_number: '',
      location_room: '',
      purchase_date: '',
      purchase_price: '',
      warranty_until: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (a: HomeAsset) => {
    setEditing(a);
    setForm({
      name: a.name,
      category: a.category || 'Eletrodoméstico',
      brand_model: a.brand_model || '',
      voltage: a.voltage || 'Bivolt',
      serial_number: a.serial_number || '',
      location_room: a.location_room || '',
      purchase_date: a.purchase_date ? String(a.purchase_date).slice(0, 10) : '',
      purchase_price: a.purchase_price ? String(a.purchase_price) : '',
      warranty_until: a.warranty_until ? String(a.warranty_until).slice(0, 10) : '',
      notes: a.notes || '',
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar geladeira, ar-condicionado, TV, modelo, série..."
            className="pl-9 h-9 text-xs"
          />
        </div>
        <Button onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
          <Plus className="w-4 h-4" /> Cadastrar Bem
        </Button>
      </div>

      {assets.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-2">
            <Boxes className="w-10 h-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Inventário de Bens &amp; Eletrodomésticos</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Guarde modelo exato, voltagem (110V/220V), número de série e garantia dos seus aparelhos para facilitar assistência técnica e peças.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {assets.map((a) => (
            <Card key={a.id}>
              <CardContent className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <Badge variant="secondary" className="text-[10px]">
                        {a.category}
                      </Badge>
                      {a.voltage !== 'N/A' && (
                        <Badge variant="outline" className="text-[10px] gap-0.5">
                          <Zap className="w-2.5 h-2.5 text-amber-500" /> {a.voltage}
                        </Badge>
                      )}
                    </div>
                    <p className="font-extrabold text-sm truncate">{a.name}</p>
                    {a.brand_model && <p className="text-xs text-muted-foreground truncate">{a.brand_model}</p>}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(a)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive"
                      onClick={async () => {
                        if (await confirmDialog({ title: `Remover "${a.name}"?`, confirmText: 'Remover', variant: 'destructive' })) {
                          deleteMutation.mutate(a.id);
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground space-y-0.5 pt-1 border-t border-border/60">
                  {a.location_room && <p>📍 Cômodo: <strong>{a.location_room}</strong></p>}
                  {a.serial_number && <p className="font-mono text-[11px]">S/N: {a.serial_number}</p>}
                  {a.warranty_until && (
                    <p className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" /> Garantia até {formatDateBR(String(a.warranty_until).slice(0, 10))}
                    </p>
                  )}
                  {a.purchase_price && <p>Valor: {formatCurrency(a.purchase_price)}</p>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Bem' : 'Cadastrar Bem / Eletrodoméstico'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Nome *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Geladeira Frost Free" required />
              </div>
              <div className="space-y-1">
                <Label>Categoria</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Eletrodoméstico">Eletrodoméstico</SelectItem>
                    <SelectItem value="Climatização">Climatização</SelectItem>
                    <SelectItem value="Eletrônico">Eletrônico</SelectItem>
                    <SelectItem value="Imóvel / Estrutura">Imóvel / Estrutura</SelectItem>
                    <SelectItem value="Ferramenta">Ferramenta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Marca / Modelo</Label>
                <Input value={form.brand_model} onChange={(e) => setForm({ ...form, brand_model: e.target.value })} placeholder="Ex: Brastemp BRM56" />
              </div>
              <div className="space-y-1">
                <Label>Voltagem</Label>
                <Select value={form.voltage} onValueChange={(v: any) => setForm({ ...form, voltage: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="110V">110V</SelectItem>
                    <SelectItem value="220V">220V</SelectItem>
                    <SelectItem value="Bivolt">Bivolt</SelectItem>
                    <SelectItem value="N/A">Não se aplica</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Número de Série</Label>
                <Input value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Cômodo</Label>
                <Input value={form.location_room} onChange={(e) => setForm({ ...form, location_room: e.target.value })} placeholder="Ex: Cozinha" />
              </div>
              <div className="space-y-1">
                <Label>Data da Compra</Label>
                <Input type="date" value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Garantia até</Label>
                <Input type="date" value={form.warranty_until} onChange={(e) => setForm({ ...form, warranty_until: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Valor Pago (R$)</Label>
              <CurrencyInput value={form.purchase_price} onChange={(v) => setForm({ ...form, purchase_price: v })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
                Salvar Bem
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
