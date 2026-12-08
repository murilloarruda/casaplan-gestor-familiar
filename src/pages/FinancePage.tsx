import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Trash2,
  Pencil,
  Search,
  Repeat,
  Users,
  Lock,
  CreditCard as CreditCardIcon,
  FolderKanban,
  ArrowUpCircle,
  ArrowDownCircle,
  FileDown,
  Paperclip,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { api, Category, CreditCard, Member, Project, Transaction } from '@/lib/api';
import { formatCurrency, formatDateBR, formatMonthLabel, getCurrentMonth, shiftMonth } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { ListSkeleton } from '@/components/PageSkeleton';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export default function FinancePage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const [month, setMonth] = useState(getCurrentMonth());
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const defaultForm = () => ({
    title: '',
    description: '',
    type: 'expense' as 'expense' | 'income',
    amount: '',
    category_id: '',
    due_date: `${month}-${String(new Date().getDate()).padStart(2, '0')}`,
    status: 'pending' as 'pending' | 'paid',
    payment_method: 'pix',
    credit_card_id: '',
    project_id: '',
    owner_id: user?.id || '',
    visibility: 'family' as 'family' | 'selected' | 'private',
    shared_with: [] as string[],
    split_type: 'none' as 'none' | 'equal' | 'proportional',
    split_member_ids: [] as string[],
    is_recurring: false,
    recurrence_interval: 'monthly' as 'weekly' | 'monthly' | 'yearly',
    recurrence_count: '6',
    installment_total: '1',
    attachment_url: '',
    is_irpf_deductible: false,
    irpf_category: 'Saúde',
  });

  const [form, setForm] = useState(defaultForm);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post<{ url: string }>('/api/uploads', fd);
      setForm((p) => ({ ...p, attachment_url: res.url }));
      toast.success('Comprovante anexado!');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploadingReceipt(false);
    }
  };

  const { data: txData, isLoading } = useQuery({
    queryKey: ['transactions', month, typeFilter, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ month });
      if (typeFilter !== 'all') qs.set('type', typeFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      return api.get<{ transactions: Transaction[] }>(`/api/transactions?${qs.toString()}`);
    },
  });

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/categories'),
  });

  const { data: membersData } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
  });

  const { data: cardsData } = useQuery({
    queryKey: ['credit-cards-select', month],
    queryFn: () => api.get<{ cards: CreditCard[] }>(`/api/credit-cards?month=${month}`),
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects-select'],
    queryFn: () => api.get<{ projects: Project[] }>('/api/projects'),
  });

  const transactions = (txData?.transactions || []).filter((t) =>
    !search.trim() || t.title.toLowerCase().includes(search.toLowerCase()) || (t.category_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const categories = (catData?.categories || []).filter((c) => c.type === form.type);
  const members = membersData?.members || [];
  const cards = cardsData?.cards || [];
  const projects = projectsData?.projects || [];

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    queryClient.invalidateQueries({ queryKey: ['credit-cards'] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        amount: Number(form.amount),
        category_id: form.category_id || null,
        credit_card_id: form.payment_method === 'credito' && form.credit_card_id ? form.credit_card_id : null,
        project_id: form.project_id || null,
        owner_id: form.owner_id || user?.id,
        installment_total: Number(form.installment_total || 1),
        recurrence_count: Number(form.recurrence_count || 6),
        split_member_ids: form.split_member_ids.length > 0 ? form.split_member_ids : members.map((m) => m.id),
      };
      if (editing) {
        return api.put(`/api/transactions/${editing.id}`, payload);
      }
      return api.post('/api/transactions', payload);
    },
    onSuccess: () => {
      invalidateAll();
      toast.success(editing ? 'Lançamento atualizado!' : 'Lançamento salvo com sucesso!');
      setOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const togglePayMutation = useMutation({
    mutationFn: (tx: Transaction) =>
      api.patch(`/api/transactions/${tx.id}/pay`, {
        status: tx.status === 'paid' ? 'pending' : 'paid',
        paid_by_id: user?.id,
      }),
    onSuccess: (_d, tx) => {
      invalidateAll();
      toast.success(tx.status === 'paid' ? 'Marcado como pendente!' : 'Pagamento confirmado!', {
        action: {
          label: 'Desfazer',
          onClick: () => {
            api.patch(`/api/transactions/${tx.id}/pay`, { status: tx.status, paid_by_id: tx.paid_by_id }).then(invalidateAll);
          },
        },
      });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, deleteGroup }: { id: string; deleteGroup?: boolean }) =>
      api.delete(`/api/transactions/${id}${deleteGroup ? '?deleteGroup=true' : ''}`),
    onSuccess: () => {
      invalidateAll();
      toast.success('Lançamento excluído.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openNew = (type: 'expense' | 'income') => {
    setEditing(null);
    setForm({
      ...defaultForm(),
      type,
      split_member_ids: members.map((m) => m.id),
    });
    setOpen(true);
  };

  const openEdit = (tx: Transaction) => {
    setEditing(tx);
    setForm({
      title: tx.title,
      description: tx.description || '',
      type: tx.type,
      amount: String(tx.amount),
      category_id: tx.category_id || '',
      due_date: tx.due_date,
      status: tx.status === 'paid' ? 'paid' : 'pending',
      payment_method: tx.payment_method || 'pix',
      credit_card_id: tx.credit_card_id || '',
      project_id: tx.project_id || '',
      owner_id: tx.owner_id,
      visibility: tx.visibility,
      shared_with: tx.shared_with || [],
      split_type: (tx.split_type === 'custom' ? 'equal' : tx.split_type) as any,
      split_member_ids: tx.splits.length > 0 ? tx.splits.map((s) => s.member_id) : members.map((m) => m.id),
      is_recurring: tx.is_recurring,
      recurrence_interval: (tx.recurrence_interval as any) || 'monthly',
      recurrence_count: '6',
      installment_total: '1',
      attachment_url: tx.attachment_url || '',
      is_irpf_deductible: Boolean(tx.is_irpf_deductible),
      irpf_category: tx.irpf_category || 'Saúde',
    });
    setOpen(true);
  };

  const toggleMemberInList = (field: 'split_member_ids' | 'shared_with', memberId: string) => {
    setForm((prev) => {
      const list = prev[field];
      return {
        ...prev,
        [field]: list.includes(memberId) ? list.filter((id) => id !== memberId) : [...list, memberId],
      };
    });
  };

  const exportMonthlyPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`CasaPlan - Fechamento Financeiro (${formatMonthLabel(month)})`, 14, 18);
    doc.setFontSize(10);
    doc.text(`Receitas: ${formatCurrency(totalIncome)}   |   Despesas: ${formatCurrency(totalExpense)}   |   Saldo: ${formatCurrency(totalIncome - totalExpense)}`, 14, 28);

    let y = 40;
    doc.setFontSize(9);
    doc.text('Data', 14, y);
    doc.text('Descricao', 38, y);
    doc.text('Status', 132, y);
    doc.text('Valor', 170, y);
    y += 4;
    doc.line(14, y, 196, y);
    y += 6;

    for (const tx of transactions) {
      if (y > 278) {
        doc.addPage();
        y = 20;
      }
      doc.text(formatDateBR(tx.due_date), 14, y);
      doc.text(String(tx.title).slice(0, 44), 38, y);
      doc.text(tx.status === 'paid' ? 'Pago' : 'Pendente', 132, y);
      doc.text(`${tx.type === 'income' ? '+' : '-'} ${formatCurrency(tx.amount)}`, 170, y);
      y += 6.5;
    }

    doc.save(`casaplan-fechamento-${month}.pdf`);
    toast.success('Relatório mensal PDF gerado!');
  };

  const headerActions = (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={exportMonthlyPdf} className="gap-1.5" title="Exportar Fechamento Mensal em PDF">
        <FileDown className="w-4 h-4" />
        <span className="hidden md:inline">PDF</span>
      </Button>
      <Button variant="outline" size="sm" onClick={() => openNew('income')} className="gap-1.5 text-emerald-700 dark:text-emerald-400 border-emerald-500/40">
        <ArrowUpCircle className="w-4 h-4" />
        <span className="hidden sm:inline">Recebimento / Salário</span>
      </Button>
      <Button size="sm" onClick={() => openNew('expense')} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
        <Plus className="w-4 h-4" />
        <span>Nova Conta</span>
      </Button>
    </div>
  );

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Contas & Salários"
          subtitle="Centralize contas a pagar, salários, recorrências, parcelas e rateios da família"
          actions={headerActions}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
          {headerActions}
        </div>
      )}

      <div className={embedded ? 'space-y-5' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-5'}>
        {/* Navegação de Mês e Filtros */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-card border rounded-lg p-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setMonth(shiftMonth(month, -1))}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-sm font-semibold px-3 capitalize min-w-[140px] text-center">
              {formatMonthLabel(month)}
            </span>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setMonth(shiftMonth(month, 1))}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
            <div className="relative min-w-[180px] max-w-xs flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar conta ou categoria..." className="pl-9 h-9" />
            </div>
            <Select value={typeFilter} onValueChange={(v: any) => setTypeFilter(v)}>
              <SelectTrigger className="w-32 h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos tipos</SelectItem>
                <SelectItem value="expense">Contas/Desp.</SelectItem>
                <SelectItem value="income">Salários/Rec.</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-32 h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos status</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="paid">Pagos</SelectItem>
                <SelectItem value="overdue">Atrasados</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Barra de Totais com acabamento de Painel Digital */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Card className="border-b-emerald-600/45 dark:border-b-emerald-500/45">
            <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Receitas no mês
                </p>
                <p className="text-xl sm:text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatCurrency(totalIncome)}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-1 ring-inset ring-emerald-500/20 flex items-center justify-center shrink-0">
                <ArrowUpCircle className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-b-rose-600/45 dark:border-b-rose-500/45">
            <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Despesas no mês
                </p>
                <p className="text-xl sm:text-2xl font-black tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                  {formatCurrency(totalExpense)}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-1 ring-inset ring-rose-500/20 flex items-center justify-center shrink-0">
                <ArrowDownCircle className="w-6 h-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-b-teal-600/45 dark:border-b-teal-500/45">
            <CardContent className="p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Saldo líquido do filtro
                </p>
                <p
                  className={`text-xl sm:text-2xl font-black tabular-nums mt-0.5 ${
                    totalIncome - totalExpense >= 0
                      ? 'text-teal-700 dark:text-teal-300'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatCurrency(totalIncome - totalExpense)}
                </p>
              </div>
              <Badge variant="outline" className="font-bold px-2.5 py-1 rounded-xl bg-muted/60">
                {transactions.length} lançamentos
              </Badge>
            </CardContent>
          </Card>
        </div>

        {/* Lista de Lançamentos */}
        <Card>
          <CardContent className="p-0 divide-y divide-border">
            {isLoading ? (
              <ListSkeleton rows={6} />
            ) : transactions.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium">Nenhum lançamento encontrado para {formatMonthLabel(month)}.</p>
                <p className="text-xs text-muted-foreground">Clique em "Nova Conta" ou "Recebimento / Salário" para começar.</p>
              </div>
            ) : (
              transactions.map((tx) => (
                <div key={tx.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/30 transition-colors">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => togglePayMutation.mutate(tx)}
                      className="mt-0.5 shrink-0 transition-transform hover:scale-110"
                      title={tx.status === 'paid' ? 'Marcar como pendente' : 'Marcar como pago/recebido'}
                    >
                      {tx.status === 'paid' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Circle className="w-5 h-5 text-muted-foreground" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-semibold text-sm ${tx.status === 'paid' ? 'line-through text-muted-foreground' : ''}`}>
                          {tx.title}
                        </span>
                        {tx.category_name && (
                          <Badge variant="outline" className="text-[10px] gap-1 font-normal">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tx.category_color || '#64748b' }} />
                            {tx.category_name}
                          </Badge>
                        )}
                        {tx.computed_status === 'overdue' && (
                          <Badge variant="destructive" className="text-[10px]">Atrasada</Badge>
                        )}
                        {tx.is_recurring && (
                          <Badge variant="secondary" className="text-[10px] gap-1">
                            <Repeat className="w-2.5 h-2.5" /> Fixa
                          </Badge>
                        )}
                        {tx.card_name && (
                          <Badge variant="secondary" className="text-[10px] gap-1">
                            <CreditCardIcon className="w-2.5 h-2.5" /> {tx.card_name}
                          </Badge>
                        )}
                        {tx.project_title && (
                          <Badge variant="secondary" className="text-[10px] gap-1">
                            <FolderKanban className="w-2.5 h-2.5" /> {tx.project_title}
                          </Badge>
                        )}
                        {tx.visibility === 'private' ? (
                          <span title="Privado"><Lock className="w-3 h-3 text-muted-foreground" /></span>
                        ) : (
                          <span title="Compartilhado"><Users className="w-3 h-3 text-teal-600" /></span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>Venc.: <strong>{formatDateBR(tx.due_date)}</strong></span>
                        <span>Titular: {tx.owner_name}</span>
                        {tx.paid_by_name && <span>Pago por: {tx.paid_by_name}</span>}
                        {tx.splits.length > 0 && (
                          <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                            Rateado ({tx.split_type === 'proportional' ? 'Proporcional' : 'Igualitário'}): {tx.splits.map((s) => `${s.member_name.split(' ')[0]} ${formatCurrency(s.share_amount)}`).join(' • ')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-8 sm:pl-0">
                    {tx.attachment_url && (
                      <a
                        href={tx.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg bg-teal-600/10 text-teal-700 dark:text-teal-300 hover:bg-teal-600/20"
                        title="Ver comprovante / boleto anexado"
                      >
                        <Paperclip className="w-4 h-4" />
                      </a>
                    )}
                    <span className={`text-base font-bold ${tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {tx.type === 'income' ? '+' : '-'} {formatCurrency(tx.amount)}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(tx)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={async () => {
                          if (tx.installment_total || tx.is_recurring) {
                            const delAll = await confirmDialog({
                              title: `Excluir "${tx.title}" e futuras?`,
                              description: 'Confirme para excluir esta e todas as parcelas/recorrências futuras.',
                              confirmText: 'Excluir futuras',
                            });
                            if (delAll) deleteMutation.mutate({ id: tx.id, deleteGroup: true });
                          } else if (await confirmDialog({ title: `Excluir "${tx.title}"?`, confirmText: 'Excluir' })) {
                            deleteMutation.mutate({ id: tx.id });
                          }
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Criar / Editar Transação */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Editar Lançamento' : form.type === 'income' ? 'Novo Recebimento / Salário' : 'Nova Conta a Pagar'}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={form.type} onValueChange={(v: any) => setForm({ ...form, type: v, category_id: '' })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expense">Conta / Despesa</SelectItem>
                    <SelectItem value="income">Salário / Recebimento</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Descrição / Título</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={form.type === 'income' ? 'Ex: Salário Murilo, Vale Alimentação' : 'Ex: Conta de Energia, Aluguel, Mercado'}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>{Number(form.installment_total) > 1 && !editing ? 'Valor Total da Compra (R$)' : 'Valor (R$)'}</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>{form.type === 'income' ? 'Data Prevista' : 'Vencimento'}</Label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Forma de Pagamento</Label>
                <Select value={form.payment_method} onValueChange={(v) => setForm({ ...form, payment_method: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pix">PIX</SelectItem>
                    <SelectItem value="boleto">Boleto</SelectItem>
                    <SelectItem value="debito">Débito</SelectItem>
                    <SelectItem value="credito">Cartão de Crédito</SelectItem>
                    <SelectItem value="transferencia">Transferência</SelectItem>
                    <SelectItem value="dinheiro">Dinheiro</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {form.payment_method === 'credito' && (
                <div className="space-y-1.5">
                  <Label>Cartão</Label>
                  <Select value={form.credit_card_id} onValueChange={(v) => setForm({ ...form, credit_card_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Escolha o cartão" /></SelectTrigger>
                    <SelectContent>
                      {cards.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name} (final {c.last_four || '****'})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Membro Titular</Label>
                <Select value={form.owner_id} onValueChange={(v) => setForm({ ...form, owner_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Vincular a Projeto (opcional)</Label>
                <Select value={form.project_id || 'none'} onValueChange={(v) => setForm({ ...form, project_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum projeto</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Parcelamento ou Recorrência (na criação) */}
            {!editing && (
              <div className="p-3 rounded-lg border bg-muted/20 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Parcelas (1 = à vista)</Label>
                    <Input
                      type="number"
                      min="1"
                      max="60"
                      value={form.installment_total}
                      onChange={(e) => setForm({ ...form, installment_total: e.target.value, is_recurring: Number(e.target.value) > 1 ? false : form.is_recurring })}
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-6">
                    <Checkbox
                      id="is_recurring"
                      checked={form.is_recurring}
                      disabled={Number(form.installment_total) > 1}
                      onCheckedChange={(v) => setForm({ ...form, is_recurring: Boolean(v) })}
                    />
                    <Label htmlFor="is_recurring" className="cursor-pointer">Conta/Salário Recorrente (repetir automaticamente)</Label>
                  </div>
                </div>

                {form.is_recurring && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Frequência</Label>
                      <Select value={form.recurrence_interval} onValueChange={(v: any) => setForm({ ...form, recurrence_interval: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="monthly">Mensal</SelectItem>
                          <SelectItem value="weekly">Semanal</SelectItem>
                          <SelectItem value="yearly">Anual</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Gerar quantas ocorrências?</Label>
                      <Input type="number" min="2" max="24" value={form.recurrence_count} onChange={(e) => setForm({ ...form, recurrence_count: e.target.value })} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Visibilidade e Rateio */}
            <div className="p-3 rounded-lg border bg-muted/20 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Compartilhamento / Visibilidade</Label>
                  <Select value={form.visibility} onValueChange={(v: any) => setForm({ ...form, visibility: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="family">Toda a família</SelectItem>
                      <SelectItem value="selected">Membros específicos</SelectItem>
                      <SelectItem value="private">Somente eu (Privado)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {form.type === 'expense' && (
                  <div className="space-y-1.5">
                    <Label>Divisão / Rateio da Despesa</Label>
                    <Select value={form.split_type} onValueChange={(v: any) => setForm({ ...form, split_type: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem rateio (responsável único)</SelectItem>
                        <SelectItem value="equal">Dividir igualmente entre membros</SelectItem>
                        <SelectItem value="proportional">Proporcional ao salário de cada membro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {form.type === 'expense' && (
                <div className="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="is_irpf_deductible"
                      checked={form.is_irpf_deductible}
                      onCheckedChange={(v) => setForm({ ...form, is_irpf_deductible: Boolean(v) })}
                    />
                    <Label htmlFor="is_irpf_deductible" className="cursor-pointer text-xs font-semibold">
                      Dedutível no IRPF (gera relatório anual automático)
                    </Label>
                  </div>
                  {form.is_irpf_deductible && (
                    <Select value={form.irpf_category} onValueChange={(v) => setForm({ ...form, irpf_category: v })}>
                      <SelectTrigger className="w-40 h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Saúde">Saúde / Médico</SelectItem>
                        <SelectItem value="Educação">Educação / Escola</SelectItem>
                        <SelectItem value="Previdência">Previdência Privada</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              )}

              {form.visibility === 'selected' && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Quem pode visualizar?</Label>
                  <div className="flex flex-wrap gap-3">
                    {members.map((m) => (
                      <label key={m.id} className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <Checkbox checked={form.shared_with.includes(m.id)} onCheckedChange={() => toggleMemberInList('shared_with', m.id)} />
                        <span>{m.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {form.type === 'expense' && form.split_type !== 'none' && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Membros participantes do rateio:</Label>
                  <div className="flex flex-wrap gap-3">
                    {members.map((m) => (
                      <label key={m.id} className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <Checkbox checked={form.split_member_ids.includes(m.id)} onCheckedChange={() => toggleMemberInList('split_member_ids', m.id)} />
                        <span>{m.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Observações (opcional)</Label>
                <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Código de barras, loja, detalhes..." />
              </div>
              <div className="space-y-1.5">
                <Label>Comprovante / Foto da Nota (opcional)</Label>
                <Input type="file" accept="image/*,application/pdf" capture="environment" onChange={handleReceiptUpload} disabled={uploadingReceipt} />
                {form.attachment_url && (
                  <a href={form.attachment_url} target="_blank" rel="noreferrer" className="text-xs text-teal-600 hover:underline inline-flex items-center gap-1">
                    <Paperclip className="w-3 h-3" /> Comprovante anexado (abrir)
                  </a>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white" disabled={saveMutation.isPending}>
                Salvar Lançamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
