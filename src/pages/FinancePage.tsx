import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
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
  FileDown,
  Paperclip,
  User,
  Handshake,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { api, Category, CreditCard, Member, Project, Transaction } from '@/lib/api';
import { formatCurrency, formatDateBR, formatMonthLabel, getCurrentMonth, shiftMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { ListSkeleton } from '@/components/PageSkeleton';
import {
  filterTransactionsByLens,
  getMemberEffectiveAmount,
  isSharedTransaction,
  previewSplits,
  type FinanceLens,
} from '@/lib/family-finance';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export default function FinancePage({
  embedded = false,
  mode = 'all',
  controlledMonth,
  lens = 'family',
  defaultSplitMode = 'proportional',
  externalOpenSignal = null,
}: {
  embedded?: boolean;
  mode?: 'all' | 'expense' | 'income';
  controlledMonth?: string;
  lens?: FinanceLens;
  defaultSplitMode?: 'proportional' | 'equal';
  externalOpenSignal?: { type: 'expense' | 'income'; nonce: number } | null;
} = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const [internalMonth, setInternalMonth] = useState(getCurrentMonth());
  const month = controlledMonth || internalMonth;

  const [quickFilter, setQuickFilter] = useState<'all' | 'open' | 'paid' | 'income'>('all');
  const [groupCardInvoices, setGroupCardInvoices] = useState(true);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [customMode, setCustomMode] = useState<'pct' | 'amount'>('pct');
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [addingCatInline, setAddingCatInline] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [selectedParentCatId, setSelectedParentCatId] = useState('');

  const isMemberLens = lens !== 'family' && lens !== 'shared';

  const defaultForm = (type: 'expense' | 'income' = 'expense', memberIds: string[] = []) => {
    const startShared = type === 'expense' && (lens === 'family' || lens === 'shared');
    return {
      title: '',
      description: '',
      type,
      amount: '',
      category_id: '',
      due_date: `${month}-${String(Math.min(28, new Date().getDate())).padStart(2, '0')}`,
      status: 'pending' as 'pending' | 'paid',
      payment_method: 'pix',
      credit_card_id: '',
      project_id: '',
      owner_id: isMemberLens ? lens : user?.id || '',
      paid_by_id: user?.id || '',
      visibility: 'family' as 'family' | 'selected' | 'private',
      shared_with: [] as string[],
      split_type: (startShared ? defaultSplitMode : 'none') as 'none' | 'equal' | 'proportional' | 'custom',
      split_member_ids: memberIds,
      is_recurring: false,
      recurrence_interval: 'monthly' as 'weekly' | 'monthly' | 'yearly',
      recurrence_count: '6',
      installment_total: '1',
      attachment_url: '',
      is_irpf_deductible: false,
      irpf_category: 'Saúde',
    };
  };

  const [form, setForm] = useState(() => defaultForm('expense', []));
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const { data: txData, isLoading } = useQuery({
    queryKey: ['transactions-hub', month],
    queryFn: () => api.get<{ transactions: Transaction[] }>(`/api/transactions?month=${month}`),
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

  const categories = (catData?.categories || []).filter((c) => c.type === form.type);
  const parentCategories = categories.filter((c) => !c.parent_id);
  const subCategoriesForParent = selectedParentCatId
    ? categories.filter((c) => c.parent_id === selectedParentCatId)
    : [];
  const members = (membersData?.members || []).filter((m) => m.role !== 'tablet');
  const cards = cardsData?.cards || [];
  const projects = projectsData?.projects || [];

  const quickCreateCatMutation = useMutation({
    mutationFn: () =>
      api.post<{ category: Category }>('/api/categories', {
        name: inlineCatName.trim(),
        type: form.type,
        parent_id: form.type === 'expense' && selectedParentCatId ? selectedParentCatId : null,
        color:
          (selectedParentCatId ? categories.find((c) => c.id === selectedParentCatId)?.color : null) ||
          (form.type === 'income' ? '#16a34a' : '#0d9488'),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      if (res?.category?.id) {
        setForm((p) => ({ ...p, category_id: res.category.id }));
        if (!res.category.parent_id && res.category.type === 'expense') {
          setSelectedParentCatId(res.category.id);
        }
      }
      setInlineCatName('');
      setAddingCatInline(false);
      toast.success(`Categoria "${res?.category?.name}" criada!`);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao criar categoria.'),
  });

  const openNew = (type: 'expense' | 'income') => {
    setEditing(null);
    setCustomValues({});
    setCustomMode('pct');
    setShowAdvanced(false);
    setAddingCatInline(false);
    setInlineCatName('');
    setSelectedParentCatId('');
    setForm(defaultForm(type, members.map((m) => m.id)));
    setOpen(true);
  };

  // Permite que o Hub (/financas) abra o modal de Nova Conta ou Receita pelos botões do topo
  useEffect(() => {
    if (externalOpenSignal && externalOpenSignal.nonce > 0) {
      openNew(externalOpenSignal.type);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalOpenSignal?.nonce]);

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

  // Filtra transações pela Lente + modo exclusivo (Contas vs Proventos) + filtro rápido + busca
  const transactions = useMemo(() => {
    const byLens = filterTransactionsByLens(txData?.transactions || [], lens).filter((t) => {
      if (t.status === 'cancelled') return false;
      if (mode === 'expense' && t.type !== 'expense') return false;
      if (mode === 'income' && t.type !== 'income') return false;
      return true;
    });
    const q = search.trim().toLowerCase();
    return byLens.filter((t) => {
      if (quickFilter === 'open' && t.status === 'paid') return false;
      if (quickFilter === 'paid' && t.status !== 'paid') return false;
      if (quickFilter === 'income' && t.type !== 'income') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.category_name || '').toLowerCase().includes(q) ||
        (t.card_name || '').toLowerCase().includes(q) ||
        (t.owner_name || '').toLowerCase().includes(q)
      );
    });
  }, [txData, lens, mode, quickFilter, search]);

  // Separa contas diretas (Boletos/Pix/Salários) de compras no Cartão de Crédito para agrupamento opcional
  const { directTransactions, groupedInvoices } = useMemo(() => {
    if (!groupCardInvoices) {
      return { directTransactions: transactions, groupedInvoices: [] };
    }
    const direct: Transaction[] = [];
    const byCard = new Map<string, { cardId: string; cardName: string; items: Transaction[]; total: number; memberTotal: number; allPaid: boolean }>();

    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.credit_card_id) {
        const key = tx.credit_card_id;
        const entry = byCard.get(key) || {
          cardId: key,
          cardName: tx.card_name || 'Cartão de Crédito',
          items: [],
          total: 0,
          memberTotal: 0,
          allPaid: true,
        };
        entry.items.push(tx);
        entry.total = Number((entry.total + tx.amount).toFixed(2));
        entry.memberTotal = Number(
          (entry.memberTotal + (isMemberLens ? getMemberEffectiveAmount(tx, lens) : tx.amount)).toFixed(2)
        );
        if (tx.status !== 'paid') entry.allPaid = false;
        byCard.set(key, entry);
      } else {
        direct.push(tx);
      }
    }

    return {
      directTransactions: direct,
      groupedInvoices: Array.from(byCard.values()).sort((a, b) => b.total - a.total),
    };
  }, [transactions, groupCardInvoices, isMemberLens, lens]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['transactions-hub'] });
    queryClient.invalidateQueries({ queryKey: ['transactions-splits'] });
    queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    queryClient.invalidateQueries({ queryKey: ['credit-cards'] });
    queryClient.invalidateQueries({ queryKey: ['credit-cards-select'] });
    queryClient.invalidateQueries({ queryKey: ['budgets'] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
  };

  // Prévia ao vivo do rateio no modal
  const splitPreview = useMemo(() => {
    if (form.type !== 'expense' || form.split_type === 'none') return [];
    const totalAmt = Number(String(form.amount || '0').replace(',', '.'));
    const installCount = !editing ? Math.max(1, Number(form.installment_total || 1)) : 1;
    const perParcel = installCount > 1 ? totalAmt / installCount : totalAmt;
    return previewSplits(
      perParcel,
      form.split_type,
      members,
      form.split_member_ids,
      customValues,
      customMode
    );
  }, [form.type, form.split_type, form.amount, form.installment_total, form.split_member_ids, members, customValues, customMode, editing]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const customSplitsPayload =
        form.split_type === 'custom'
          ? splitPreview.map((s) => ({
              member_id: s.member_id,
              share_percentage: s.share_percentage,
              share_amount: s.share_amount,
            }))
          : [];

      const payload = {
        ...form,
        amount: Number(String(form.amount).replace(',', '.')),
        category_id: form.category_id || null,
        credit_card_id: form.payment_method === 'credito' && form.credit_card_id ? form.credit_card_id : null,
        project_id: form.project_id || null,
        owner_id: form.owner_id || user?.id,
        paid_by_id: form.status === 'paid' ? form.paid_by_id || form.owner_id || user?.id : null,
        installment_total: Number(form.installment_total || 1),
        recurrence_count: Number(form.recurrence_count || 6),
        split_member_ids: form.split_member_ids.length > 0 ? form.split_member_ids : members.map((m) => m.id),
        custom_splits: customSplitsPayload,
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

  const payCardInvoiceMutation = useMutation({
    mutationFn: (cardId: string) => api.post(`/api/credit-cards/${cardId}/pay-invoice`, { month, paid_by_id: user?.id }),
    onSuccess: () => {
      invalidateAll();
      toast.success('Fatura do cartão marcada como paga!');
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

  const openEdit = (tx: Transaction) => {
    setEditing(tx);
    setAddingCatInline(false);
    setInlineCatName('');
    setShowAdvanced(Boolean(tx.project_id || tx.is_irpf_deductible || tx.description || tx.attachment_url));
    const txCat = (catData?.categories || []).find((c) => c.id === tx.category_id);
    setSelectedParentCatId(txCat ? (txCat.parent_id || txCat.id) : '');
    if (tx.split_type === 'custom' && tx.splits.length > 0) {
      const map: Record<string, string> = {};
      tx.splits.forEach((s) => {
        map[s.member_id] = String(s.share_percentage);
      });
      setCustomValues(map);
      setCustomMode('pct');
    } else {
      setCustomValues({});
    }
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
      paid_by_id: tx.paid_by_id || tx.owner_id,
      visibility: tx.visibility,
      shared_with: tx.shared_with || [],
      split_type: tx.split_type,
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
    const totalInc = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExp = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + (isMemberLens ? getMemberEffectiveAmount(t, lens) : t.amount), 0);

    doc.setFontSize(15);
    doc.text(`CasaPlan - Fechamento Financeiro (${formatMonthLabel(month)})`, 14, 18);
    doc.setFontSize(10);
    doc.text(`Receitas: ${formatCurrency(totalInc)}  |  Despesas: ${formatCurrency(totalExp)}  |  Saldo: ${formatCurrency(totalInc - totalExp)}`, 14, 27);

    let y = 38;
    doc.setFontSize(9);
    doc.text('Data', 14, y);
    doc.text('Descricao', 38, y);
    doc.text('Status', 132, y);
    doc.text('Valor', 168, y);
    y += 4;
    doc.line(14, y, 196, y);
    y += 6;

    for (const tx of transactions) {
      if (y > 278) {
        doc.addPage();
        y = 20;
      }
      const val = isMemberLens ? getMemberEffectiveAmount(tx, lens) : tx.amount;
      doc.text(formatDateBR(tx.due_date), 14, y);
      doc.text(String(tx.title).slice(0, 44), 38, y);
      doc.text(tx.status === 'paid' ? 'Pago' : 'Pendente', 132, y);
      doc.text(`${tx.type === 'income' ? '+' : '-'} ${formatCurrency(val)}`, 168, y);
      y += 6.5;
    }

    doc.save(`casaplan-fechamento-${month}.pdf`);
    toast.success('Relatório mensal PDF gerado!');
  };

  const renderTxRow = (tx: Transaction, compact = false) => {
    const shared = isSharedTransaction(tx);
    const memberShare = isMemberLens ? getMemberEffectiveAmount(tx, lens) : tx.amount;
    const showPartialShare = isMemberLens && shared && Math.abs(memberShare - tx.amount) > 0.01;

    return (
      <div
        key={tx.id}
        className={cn(
          'flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/30 transition-colors',
          compact ? 'px-4 py-2.5 bg-muted/10' : 'p-4'
        )}
      >
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => togglePayMutation.mutate(tx)}
            className="mt-0.5 shrink-0 transition-transform hover:scale-110 cursor-pointer"
            title={tx.status === 'paid' ? 'Marcar como pendente' : 'Marcar como pago/recebido'}
          >
            {tx.status === 'paid' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
              <Circle className="w-5 h-5 text-muted-foreground" />
            )}
          </button>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cn('font-semibold text-sm', tx.status === 'paid' && 'line-through text-muted-foreground')}>
                {tx.title}
              </span>
              {tx.category_name && (() => {
                const catObj = (catData?.categories || []).find((c) => c.id === tx.category_id);
                const parentObj = catObj?.parent_id
                  ? (catData?.categories || []).find((c) => c.id === catObj.parent_id)
                  : null;
                return (
                  <Badge variant="outline" className="text-[10px] gap-1 font-normal">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tx.category_color || '#64748b' }} />
                    {parentObj ? (
                      <>
                        <span className="text-muted-foreground">{parentObj.name} ›</span>
                        <span className="font-semibold">{tx.category_name}</span>
                      </>
                    ) : (
                      tx.category_name
                    )}
                  </Badge>
                );
              })()}
              {tx.computed_status === 'overdue' && (
                <Badge variant="destructive" className="text-[10px]">Atrasada</Badge>
              )}
              {shared ? (
                <Badge className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[10px] gap-1 font-bold">
                  <Handshake className="w-2.5 h-2.5" /> Casa
                </Badge>
              ) : tx.type === 'expense' ? (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  {tx.visibility === 'private' ? <Lock className="w-2.5 h-2.5" /> : <User className="w-2.5 h-2.5" />}
                  {tx.owner_name.split(' ')[0]}
                </Badge>
              ) : null}
              {tx.is_recurring && (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <Repeat className="w-2.5 h-2.5" /> Fixa
                </Badge>
              )}
              {!compact && tx.card_name && (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <CreditCardIcon className="w-2.5 h-2.5" /> {tx.card_name}
                </Badge>
              )}
              {tx.project_title && (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <FolderKanban className="w-2.5 h-2.5" /> {tx.project_title}
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              <span>Venc.: <strong>{formatDateBR(tx.due_date)}</strong></span>
              {tx.paid_by_name && <span className="text-emerald-700 dark:text-emerald-400 font-medium">Pago por {tx.paid_by_name}</span>}
              {shared && (
                <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                  {tx.splits.map((s) => `${s.member_name.split(' ')[0]} ${formatCurrency(s.share_amount)}`).join(' • ')}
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

          <div className="text-right">
            <span className={cn('text-sm sm:text-base font-black tabular-nums', tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600')}>
              {tx.type === 'income' ? '+' : '-'} {formatCurrency(showPartialShare ? memberShare : tx.amount)}
            </span>
            {showPartialShare && (
              <p className="text-[10px] text-muted-foreground tabular-nums leading-none mt-0.5">
                Sua parte (de {formatCurrency(tx.amount)})
              </p>
            )}
          </div>

          <div className="flex items-center gap-0.5">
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
                    variant: 'destructive',
                  });
                  if (delAll) deleteMutation.mutate({ id: tx.id, deleteGroup: true });
                } else if (await confirmDialog({ title: `Excluir "${tx.title}"?`, confirmText: 'Excluir', variant: 'destructive' })) {
                  deleteMutation.mutate({ id: tx.id });
                }
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded && (
        <PageHeader
          title="Contas & Salários"
          subtitle="Centralize contas a pagar, salários, recorrências, parcelas e rateios da família"
          actions={
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={exportMonthlyPdf} className="gap-1.5">
                <FileDown className="w-4 h-4" /> PDF
              </Button>
              <Button variant="outline" size="sm" onClick={() => openNew('income')} className="gap-1.5 text-emerald-700 border-emerald-500/40">
                <ArrowUpCircle className="w-4 h-4" /> Receita
              </Button>
              <Button size="sm" onClick={() => openNew('expense')} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                <Plus className="w-4 h-4" /> Nova Conta
              </Button>
            </div>
          }
        />
      )}

      <div className={embedded ? 'space-y-4' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-4'}>
        {/* Barra de Filtros Rápidos + Agrupamento de Faturas */}
        <Card>
          <CardContent className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {!controlledMonth && (
                <div className="flex items-center gap-1 bg-muted/60 rounded-lg p-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInternalMonth(shiftMonth(month, -1))}>
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <span className="text-xs font-semibold px-2 capitalize min-w-[120px] text-center">
                    {formatMonthLabel(month)}
                  </span>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInternalMonth(shiftMonth(month, 1))}>
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              )}

              {(mode === 'income'
                ? [
                    { id: 'all', label: 'Todos' },
                    { id: 'open', label: 'A Receber' },
                    { id: 'paid', label: 'Recebidos' },
                  ]
                : mode === 'expense'
                ? [
                    { id: 'all', label: 'Todos' },
                    { id: 'open', label: 'A Pagar' },
                    { id: 'paid', label: 'Pagos' },
                  ]
                : [
                    { id: 'all', label: 'Tudo' },
                    { id: 'open', label: 'A Pagar' },
                    { id: 'paid', label: 'Pagas' },
                    { id: 'income', label: 'Receitas' },
                  ]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQuickFilter(f.id as any)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                    quickFilter === f.id
                      ? mode === 'income'
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-teal-600 text-white border-teal-700'
                      : 'bg-background text-muted-foreground hover:text-foreground border-border'
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
              {mode !== 'income' && (
                <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer select-none">
                  <Switch checked={groupCardInvoices} onCheckedChange={setGroupCardInvoices} />
                  <span>Agrupar compras de cartão por fatura</span>
                </label>
              )}

              <div className="relative min-w-[180px] max-w-xs flex-1">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    mode === 'income'
                      ? 'Buscar salário, entrada ou membro...'
                      : 'Buscar gasto, categoria ou cartão...'
                  }
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Button variant="outline" size="sm" onClick={exportMonthlyPdf} className="h-9 gap-1.5 text-xs font-bold">
                <FileDown className="w-3.5 h-3.5" /> PDF
              </Button>

              {embedded && mode === 'income' && (
                <Button
                  size="sm"
                  onClick={() => openNew('income')}
                  className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs font-bold"
                >
                  <ArrowUpCircle className="w-4 h-4" /> Novo Provento
                </Button>
              )}

              {embedded && mode === 'expense' && (
                <Button
                  size="sm"
                  onClick={() => openNew('expense')}
                  className="h-9 bg-teal-600 hover:bg-teal-700 text-white gap-1.5 text-xs font-bold"
                >
                  <Plus className="w-4 h-4" /> Novo Gasto
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* FATURAS DE CARTÃO AGRUPADAS (quando switch ligado e há compras no cartão) */}
        {groupCardInvoices && groupedInvoices.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground px-1">
              Faturas de Cartão de Crédito em {formatMonthLabel(month)} ({groupedInvoices.length})
            </p>
            <div className="space-y-2.5">
              {groupedInvoices.map((inv) => {
                const isExpanded = Boolean(expandedCards[inv.cardId]);
                return (
                  <Card key={inv.cardId} className="border-b-[3px] border-amber-500/30 overflow-hidden">
                    <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-500/[0.04]">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                          <CreditCardIcon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-extrabold text-sm">Fatura {inv.cardName}</p>
                            <Badge variant="outline" className="text-[10px] font-bold">
                              {inv.items.length} compra(s)
                            </Badge>
                            {inv.allPaid ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                Paga ✓
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-500/20 text-amber-900 dark:text-amber-300 text-[10px]">
                                Aberta
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Agrupada para manter seus boletos e contas fixas limpos
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                        <div className="text-right">
                          <p className="text-base font-black tabular-nums text-rose-600">
                            - {formatCurrency(isMemberLens ? inv.memberTotal : inv.total)}
                          </p>
                          {isMemberLens && Math.abs(inv.memberTotal - inv.total) > 0.01 && (
                            <p className="text-[10px] text-muted-foreground tabular-nums">
                              Sua parte (fatura total {formatCurrency(inv.total)})
                            </p>
                          )}
                        </div>
                        {!inv.allPaid && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                            disabled={payCardInvoiceMutation.isPending}
                            onClick={() => payCardInvoiceMutation.mutate(inv.cardId)}
                          >
                            Pagar Fatura
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs font-bold gap-1"
                          onClick={() =>
                            setExpandedCards((p) => ({ ...p, [inv.cardId]: !p[inv.cardId] }))
                          }
                        >
                          {isExpanded ? (
                            <>Recolher <ChevronUp className="w-3.5 h-3.5" /></>
                          ) : (
                            <>Ver itens <ChevronDown className="w-3.5 h-3.5" /></>
                          )}
                        </Button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="divide-y divide-border border-t">
                        {inv.items.map((item) => renderTxRow(item, true))}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* LISTA PRINCIPAL DE CONTAS DIRETAS (BOLETOS, PIX, CONTAS FIXAS E SALÁRIOS) */}
        <Card className="border-b-[3px]">
          <CardContent className="p-0 divide-y divide-border">
            {isLoading ? (
              <ListSkeleton rows={5} />
            ) : directTransactions.length === 0 && groupedInvoices.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-bold">
                  {mode === 'income'
                    ? `Nenhum provento registrado em ${formatMonthLabel(month)}.`
                    : mode === 'expense'
                      ? `Nenhum gasto encontrado em ${formatMonthLabel(month)}.`
                      : `Nenhum lançamento encontrado para esta visão em ${formatMonthLabel(month)}.`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {mode === 'income'
                    ? 'Clique em "+ Novo Provento" acima para registrar um salário ou entrada.'
                    : mode === 'expense'
                      ? 'Clique em "+ Novo Gasto" acima para lançar uma conta ou despesa.'
                      : 'Clique no botão de lançamento acima para começar.'}
                </p>
              </div>
            ) : directTransactions.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Todos os gastos deste filtro estão agrupados nas faturas de cartão acima.
              </div>
            ) : (
              directTransactions.map((tx) => renderTxRow(tx, false))
            )}
          </CardContent>
        </Card>
      </div>

      {/* ==================== MODAL CRIAR / EDITAR LANÇAMENTO INTELIGENTE ==================== */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? 'Editar Lançamento'
                : form.type === 'income'
                  ? 'Novo Recebimento'
                  : 'Nova Conta / Despesa'}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            {/* SELETOR DE NATUREZA DA DESPESA (COMPARTILHADA DA CASA vs. INDIVIDUAL) */}
            {form.type === 'expense' && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      visibility: 'family',
                      split_type: p.split_type === 'none' ? defaultSplitMode : p.split_type,
                      split_member_ids: p.split_member_ids.length > 0 ? p.split_member_ids : members.map((m) => m.id),
                    }))
                  }
                  className={cn(
                    'p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5',
                    form.split_type !== 'none'
                      ? 'bg-indigo-600/10 border-indigo-600 ring-1 ring-indigo-600/30'
                      : 'bg-card hover:bg-muted/60 border-border'
                  )}
                >
                  <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Handshake className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold">Compartilhada da Casa</p>
                    <p className="text-[10.5px] text-muted-foreground">Entra na divisão e acerto da família</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, split_type: 'none' }))}
                  className={cn(
                    'p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5',
                    form.split_type === 'none'
                      ? 'bg-teal-600/10 border-teal-600 ring-1 ring-teal-600/30'
                      : 'bg-card hover:bg-muted/60 border-border'
                  )}
                >
                  <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold">Gasto Individual</p>
                    <p className="text-[10.5px] text-muted-foreground">100% na conta de um único membro</p>
                  </div>
                </button>
              </div>
            )}

            <div className={cn('grid grid-cols-1 gap-3', mode === 'all' && !editing ? 'sm:grid-cols-3' : '')}>
              {mode === 'all' && !editing && (
                <div className="space-y-1.5">
                  <Label>Tipo</Label>
                  <Select
                    value={form.type}
                    onValueChange={(v: any) =>
                      setForm((p) => ({
                        ...p,
                        type: v,
                        category_id: '',
                        payment_method: v === 'income' && ['credito', 'boleto', 'debito'].includes(p.payment_method) ? 'pix' : p.payment_method,
                        split_type: v === 'income' ? 'none' : p.split_type,
                      }))
                    }
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expense">Conta / Despesa</SelectItem>
                      <SelectItem value="income">Recebimento / Provento</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className={cn('space-y-1.5', mode === 'all' && !editing && 'sm:col-span-2')}>
                <Label>Descrição / Título *</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={form.type === 'income' ? 'Ex: Salário, Freelance, Reembolso, Aluguel' : 'Ex: Condomínio, Energia, Mercado, Escola'}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>{form.type === 'expense' && Number(form.installment_total) > 1 && !editing ? 'Valor Total da Compra (R$)' : 'Valor (R$) *'}</Label>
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
                <Label>{form.type === 'income' ? 'Data do Recebimento *' : 'Vencimento *'}</Label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>{form.type === 'expense' ? 'Categoria Principal' : 'Categoria'}</Label>
                  {form.type === 'income' && (
                    <button
                      type="button"
                      onClick={() => setAddingCatInline((v) => !v)}
                      className="touch-compact text-[11px] font-bold text-teal-600 hover:underline cursor-pointer"
                    >
                      {addingCatInline ? 'Fechar' : '+ Nova'}
                    </button>
                  )}
                </div>
                {form.type === 'income' && addingCatInline ? (
                  <div className="flex gap-1.5">
                    <Input
                      value={inlineCatName}
                      onChange={(e) => setInlineCatName(e.target.value)}
                      placeholder="Nome..."
                      className="h-9 text-xs"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (inlineCatName.trim()) quickCreateCatMutation.mutate();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={!inlineCatName.trim() || quickCreateCatMutation.isPending}
                      onClick={() => quickCreateCatMutation.mutate()}
                      className="h-9 px-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shrink-0"
                    >
                      Criar
                    </Button>
                  </div>
                ) : form.type === 'expense' ? (
                  <Select
                    value={selectedParentCatId}
                    onValueChange={(v) => {
                      setSelectedParentCatId(v);
                      setForm((p) => ({ ...p, category_id: v }));
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Escolha o grupo..." /></SelectTrigger>
                    <SelectContent>
                      {parentCategories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            {form.type === 'expense' && selectedParentCatId && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Subcategoria (opcional)</Label>
                  <button
                    type="button"
                    onClick={() => setAddingCatInline((v) => !v)}
                    className="touch-compact text-[11px] font-bold text-teal-600 hover:underline cursor-pointer"
                  >
                    {addingCatInline ? 'Fechar' : '+ Nova subcategoria'}
                  </button>
                </div>
                {addingCatInline ? (
                  <div className="flex gap-1.5">
                    <Input
                      value={inlineCatName}
                      onChange={(e) => setInlineCatName(e.target.value)}
                      placeholder="Nome da subcategoria..."
                      className="h-9 text-xs"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (inlineCatName.trim()) quickCreateCatMutation.mutate();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={!inlineCatName.trim() || quickCreateCatMutation.isPending}
                      onClick={() => quickCreateCatMutation.mutate()}
                      className="h-9 px-3 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shrink-0"
                    >
                      Criar
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={form.category_id === selectedParentCatId ? 'parent_only' : form.category_id}
                    onValueChange={(v) =>
                      setForm((p) => ({ ...p, category_id: v === 'parent_only' ? selectedParentCatId : v }))
                    }
                  >
                    <SelectTrigger><SelectValue placeholder="Escolha a subcategoria..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="parent_only">Geral (apenas o grupo principal)</SelectItem>
                      {subCategoriesForParent.map((sub) => (
                        <SelectItem key={sub.id} value={sub.id}>{sub.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>{form.type === 'income' ? 'Forma de Recebimento' : 'Forma de Pagamento'}</Label>
                <Select value={form.payment_method} onValueChange={(v) => setForm({ ...form, payment_method: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {form.type === 'income' ? (
                      <>
                        <SelectItem value="pix">PIX</SelectItem>
                        <SelectItem value="transferencia">Transferência / Conta</SelectItem>
                        <SelectItem value="dinheiro">Dinheiro</SelectItem>
                        <SelectItem value="outro">Vale / Benefício / Outro</SelectItem>
                      </>
                    ) : (
                      <>
                        <SelectItem value="pix">PIX</SelectItem>
                        <SelectItem value="boleto">Boleto</SelectItem>
                        <SelectItem value="debito">Débito</SelectItem>
                        <SelectItem value="credito">Cartão de Crédito</SelectItem>
                        <SelectItem value="transferencia">Transferência</SelectItem>
                        <SelectItem value="dinheiro">Dinheiro</SelectItem>
                      </>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Situação</Label>
                <Select value={form.status} onValueChange={(v: any) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">{form.type === 'income' ? 'A receber' : 'A pagar'}</SelectItem>
                    <SelectItem value="paid">{form.type === 'income' ? 'Já recebido ✓' : 'Já pago ✓'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>{form.status === 'paid' && form.type === 'expense' ? 'Quem pagou?' : form.type === 'income' ? 'Quem recebeu?' : 'Titular'}</Label>
                <Select
                  value={form.status === 'paid' && form.type === 'expense' ? form.paid_by_id || form.owner_id : form.owner_id}
                  onValueChange={(v) =>
                    form.status === 'paid' && form.type === 'expense'
                      ? setForm({ ...form, paid_by_id: v })
                      : setForm({ ...form, owner_id: v })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {form.type === 'expense' && form.payment_method === 'credito' && (
              <div className="space-y-1.5">
                <Label>Cartão de Crédito</Label>
                <Select value={form.credit_card_id} onValueChange={(v) => setForm({ ...form, credit_card_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Escolha o cartão" /></SelectTrigger>
                  <SelectContent>
                    {cards.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name} (•••• {c.last_four || '0000'})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* BLOCO DE DIVISÃO / RATEIO COM PRÉVIA AO VIVO */}
            {form.type === 'expense' && form.split_type !== 'none' && (
              <div className="p-3.5 rounded-xl border border-indigo-500/30 bg-indigo-500/[0.04] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Modo de Divisão entre Membros
                  </Label>
                  <div className="inline-flex rounded-lg border p-0.5 bg-background">
                    {[
                      { id: 'proportional', label: 'Proporcional' },
                      { id: 'equal', label: '50/50' },
                      { id: 'custom', label: 'Personalizado' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, split_type: opt.id as any }))}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer',
                          form.split_type === opt.id
                            ? 'bg-indigo-600 text-white'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {form.split_type === 'custom' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Informe a participação de cada membro:</span>
                      <div className="inline-flex rounded-md border overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setCustomMode('pct')}
                          className={cn('px-2 py-0.5 font-bold cursor-pointer', customMode === 'pct' ? 'bg-indigo-600 text-white' : 'bg-background')}
                        >
                          %
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomMode('amount')}
                          className={cn('px-2 py-0.5 font-bold cursor-pointer', customMode === 'amount' ? 'bg-indigo-600 text-white' : 'bg-background')}
                        >
                          R$
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {members.map((m) => (
                        <div key={m.id} className="space-y-1">
                          <Label className="text-[11px]">{m.name}</Label>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder={customMode === 'pct' ? 'Ex: 60 (%)' : 'Ex: 300 (R$)'}
                            className="h-8 text-xs"
                            value={customValues[m.id] || ''}
                            onChange={(e) => setCustomValues((p) => ({ ...p, [m.id]: e.target.value }))}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {members.map((m) => (
                      <label key={m.id} className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <Checkbox
                          checked={form.split_member_ids.includes(m.id)}
                          onCheckedChange={() => toggleMemberInList('split_member_ids', m.id)}
                        />
                        <span>{m.name}</span>
                      </label>
                    ))}
                  </div>
                )}

                {splitPreview.length > 0 && (
                  <div className="pt-2 border-t border-indigo-500/20 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[11px] font-bold text-muted-foreground">Prévia:</span>
                    {splitPreview.map((s) => (
                      <Badge key={s.member_id} variant="secondary" className="text-[11px] font-bold tabular-nums">
                        {s.member_name.split(' ')[0]}: {formatCurrency(s.share_amount)} ({s.share_percentage}%)
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* RECORRÊNCIA / PARCELAS + PRIVACIDADE (SOMENTE QUANDO INDIVIDUAL) */}
            {(!editing || form.split_type === 'none') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {!editing && (
                  <div className="p-3 rounded-xl border bg-muted/20 space-y-2.5">
                    {form.type === 'expense' ? (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Parcelas (1 = à vista)</Label>
                          <Input
                            type="number"
                            min="1"
                            max="60"
                            className="h-8 text-xs"
                            value={form.installment_total}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                installment_total: e.target.value,
                                is_recurring: Number(e.target.value) > 1 ? false : form.is_recurring,
                              })
                            }
                          />
                        </div>
                        <div className="flex items-end pb-1.5">
                          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <Checkbox
                              checked={form.is_recurring}
                              disabled={Number(form.installment_total) > 1}
                              onCheckedChange={(v) => setForm({ ...form, is_recurring: Boolean(v) })}
                            />
                            <span>Recorrente</span>
                          </label>
                        </div>
                      </div>
                    ) : (
                      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer py-1">
                        <Checkbox
                          checked={form.is_recurring}
                          onCheckedChange={(v) => setForm({ ...form, is_recurring: Boolean(v), installment_total: '1' })}
                        />
                        <span>Repetir automaticamente (ex: salário mensal)</span>
                      </label>
                    )}

                    {form.is_recurring && (
                      <div className="grid grid-cols-2 gap-2">
                        <Select value={form.recurrence_interval} onValueChange={(v: any) => setForm({ ...form, recurrence_interval: v })}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="monthly">Mensal</SelectItem>
                            <SelectItem value="weekly">Semanal</SelectItem>
                            <SelectItem value="yearly">Anual</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          min="2"
                          max="24"
                          className="h-8 text-xs"
                          value={form.recurrence_count}
                          onChange={(e) => setForm({ ...form, recurrence_count: e.target.value })}
                          placeholder="Qtd meses"
                        />
                      </div>
                    )}
                  </div>
                )}

                {form.split_type === 'none' && (
                  <div className="p-3 rounded-xl border bg-muted/20 flex flex-col justify-center space-y-1.5">
                    <Label className="text-xs">Visibilidade</Label>
                    <Select value={form.visibility} onValueChange={(v: any) => setForm({ ...form, visibility: v })}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="family">Visível para a família</SelectItem>
                        <SelectItem value="private">🔒 Privado (somente eu)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {/* MAIS OPÇÕES (RECOLHIDO POR PADRÃO PARA MODAL RÁPIDO E LIMPO) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="touch-compact inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>
                  {form.type === 'income'
                    ? 'Mais detalhes (Observações e Comprovante)'
                    : 'Mais opções (Projeto, IRPF, Observações e Comprovante)'}
                </span>
              </button>

              {showAdvanced && (
                <div className="mt-3 space-y-3 p-3.5 rounded-xl border bg-muted/15">
                  {form.type === 'expense' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Vincular a Projeto / Obra</Label>
                        <Select value={form.project_id || 'none'} onValueChange={(v) => setForm({ ...form, project_id: v === 'none' ? '' : v })}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Sem projeto" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Sem projeto</SelectItem>
                            {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-end justify-between gap-2 pb-1">
                        <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                          <Checkbox
                            checked={form.is_irpf_deductible}
                            onCheckedChange={(v) => setForm({ ...form, is_irpf_deductible: Boolean(v) })}
                          />
                          <span>Dedutível IRPF</span>
                        </label>
                        {form.is_irpf_deductible && (
                          <Select value={form.irpf_category} onValueChange={(v) => setForm({ ...form, irpf_category: v })}>
                            <SelectTrigger className="w-32 h-8 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Saúde">Saúde</SelectItem>
                              <SelectItem value="Educação">Educação</SelectItem>
                              <SelectItem value="Previdência">Previdência</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Observações (opcional)</Label>
                      <Textarea
                        rows={2}
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        placeholder={form.type === 'income' ? 'Empresa, referência, detalhes...' : 'Código de barras, loja, detalhes...'}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">
                        {form.type === 'income' ? 'Comprovante / Holerite (opcional)' : 'Comprovante / Boleto (opcional)'}
                      </Label>
                      <Input type="file" accept="image/*,application/pdf" capture="environment" onChange={handleReceiptUpload} disabled={uploadingReceipt} />
                      {form.attachment_url && (
                        <a href={form.attachment_url} target="_blank" rel="noreferrer" className="text-xs text-teal-600 hover:underline inline-flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> Comprovante anexado (abrir)
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white font-bold" disabled={saveMutation.isPending}>
                {editing ? 'Salvar Alterações' : 'Salvar Lançamento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
