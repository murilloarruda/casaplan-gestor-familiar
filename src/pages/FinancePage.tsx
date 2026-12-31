import { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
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
  FileSpreadsheet,
  Paperclip,
  User,
  Handshake,
  AlertTriangle,
  Clock,
  PieChart,
  X,
  Layers,
} from 'lucide-react';
import { api, Category, CreditCard, Member, Project, Transaction } from '@/lib/api';
import { CsvImportDialog } from '@/components/finance/CsvImportDialog';
import {
  formatCurrency,
  formatDateBR,
  formatMonthLabel,
  getCurrentMonth,
  getLocalTodayISO,
  shiftMonth,
} from '@/lib/format';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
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
  const [categoryFilterId, setCategoryFilterId] = useState<string | null>(null);
  const [showPaidGroup, setShowPaidGroup] = useState(false);
  const [groupCardInvoices, setGroupCardInvoices] = useState(true);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  useEffect(() => {
    setCategoryFilterId(null);
  }, [mode, month]);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [pendingDeleteTx, setPendingDeleteTx] = useState<Transaction | null>(null);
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

  const { data: budgetsData } = useQuery({
    queryKey: ['budgets', month],
    queryFn: () =>
      api.get<{ budgets: Array<{ category_id: string; monthly_limit: number }> }>(
        `/api/budgets?month=${month}`
      ),
    enabled: mode !== 'income',
  });

  const { data: peaceHubData } = useQuery({
    queryKey: ['peace-hub'],
    queryFn: () =>
      api.get<{
        weeklySemaphore?: {
          weeklyLimit: number;
          spentThisWeek: number;
          remainingWeek: number;
          percentage: number;
          trafficLight: 'green' | 'yellow' | 'red';
          masked?: boolean;
        };
      }>('/api/routine/peace-hub'),
    enabled: mode !== 'income',
  });

  const [editingWeeklyLimit, setEditingWeeklyLimit] = useState(false);
  const [weeklyLimitInput, setWeeklyLimitInput] = useState('');
  const updateWeeklyLimitMutation = useMutation({
    mutationFn: (val: string) => api.put('/api/settings', { weekly_spending_limit: val }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['peace-hub'] });
      setEditingWeeklyLimit(false);
      toast.success('Teto semanal atualizado!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao atualizar teto.'),
  });

  const categories = (catData?.categories || []).filter((c) => c.type === form.type);
  const parentCategories = categories.filter((c) => !c.parent_id);
  const subCategoriesForParent = selectedParentCatId
    ? categories.filter((c) => c.parent_id === selectedParentCatId)
    : [];
  const members = (membersData?.members || []).filter((m) => m.role !== 'tablet');
  const cards = cardsData?.cards || [];
  const projects = projectsData?.projects || [];
  const [csvOpen, setCsvOpen] = useState(false);
  const [showAdvancedTx, setShowAdvancedTx] = useState(false);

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

  const allCategoriesById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of catData?.categories || []) {
      map.set(c.id, c);
    }
    return map;
  }, [catData]);

  // Transações base da lente e modo (antes do filtro rápido/categoria/busca) para os resumos laterais
  const baseLensTransactions = useMemo(() => {
    return filterTransactionsByLens(txData?.transactions || [], lens).filter((t) => {
      if (t.status === 'cancelled') return false;
      if (mode === 'expense' && t.type !== 'expense') return false;
      if (mode === 'income' && t.type !== 'income') return false;
      return true;
    });
  }, [txData, lens, mode]);

  // Filtra transações pela Lente + modo exclusivo (Contas vs Proventos) + categoria + filtro rápido + busca
  const transactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseLensTransactions.filter((t) => {
      if (categoryFilterId) {
        if (categoryFilterId === 'uncategorized') {
          if (t.category_id) return false;
        } else {
          const cat = t.category_id ? allCategoriesById.get(t.category_id) : undefined;
          const matchesDirect = t.category_id === categoryFilterId;
          const matchesParent = cat?.parent_id === categoryFilterId;
          if (!matchesDirect && !matchesParent) return false;
        }
      }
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
  }, [baseLensTransactions, categoryFilterId, allCategoriesById, quickFilter, search]);

  // Top 5 Categorias para a coluna lateral ("Para onde foi o dinheiro")
  const topCategories = useMemo(() => {
    if (mode === 'income') return { items: [], grandTotal: 0 };
    const limitByCat = new Map<string, number>();
    for (const b of budgetsData?.budgets || []) {
      const cat = allCategoriesById.get(b.category_id);
      const groupId = cat?.parent_id || b.category_id;
      limitByCat.set(groupId, (limitByCat.get(groupId) || 0) + Number(b.monthly_limit || 0));
    }

    const grouped = new Map<
      string,
      { id: string; name: string; color: string; total: number; count: number; limit: number }
    >();
    let grandTotal = 0;

    for (const t of baseLensTransactions) {
      if (t.type !== 'expense') continue;
      const amt = isMemberLens ? getMemberEffectiveAmount(t, lens) : t.amount;
      grandTotal += amt;
      const cat = t.category_id ? allCategoriesById.get(t.category_id) : undefined;
      const parent = cat?.parent_id ? allCategoriesById.get(cat.parent_id) : undefined;
      const groupId = parent?.id || cat?.id || 'uncategorized';
      const groupName = parent?.name || cat?.name || t.category_name || 'Sem categoria';
      const groupColor = parent?.color || cat?.color || t.category_color || '#64748b';

      const prev = grouped.get(groupId) || {
        id: groupId,
        name: groupName,
        color: groupColor,
        total: 0,
        count: 0,
        limit: limitByCat.get(groupId) || 0,
      };
      prev.total = Number((prev.total + amt).toFixed(2));
      prev.count += 1;
      grouped.set(groupId, prev);
    }

    const items = Array.from(grouped.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
    return { items, grandTotal: Number(grandTotal.toFixed(2)) };
  }, [baseLensTransactions, mode, budgetsData, allCategoriesById, isMemberLens, lens]);

  // Ritmo de pagamento do mês (coluna lateral em modo Contas)
  const paymentProgress = useMemo(() => {
    const expenses = baseLensTransactions.filter((t) => t.type === 'expense');
    let paidAmount = 0;
    let pendingAmount = 0;
    let paidCount = 0;
    let pendingCount = 0;
    for (const t of expenses) {
      const amt = isMemberLens ? getMemberEffectiveAmount(t, lens) : t.amount;
      if (t.status === 'paid') {
        paidAmount += amt;
        paidCount += 1;
      } else {
        pendingAmount += amt;
        pendingCount += 1;
      }
    }
    const totalAmount = paidAmount + pendingAmount;
    const pctPaid = totalAmount > 0 ? Math.round((paidAmount / totalAmount) * 100) : 0;
    return {
      paidAmount: Number(paidAmount.toFixed(2)),
      pendingAmount: Number(pendingAmount.toFixed(2)),
      totalAmount: Number(totalAmount.toFixed(2)),
      paidCount,
      pendingCount,
      totalCount: paidCount + pendingCount,
      pctPaid,
    };
  }, [baseLensTransactions, isMemberLens, lens]);

  // Participação na Renda por membro (coluna lateral em modo Proventos)
  const incomeSummary = useMemo(() => {
    if (mode !== 'income') return { byMember: [], grandTotal: 0, received: 0, pending: 0 };
    const byMemberMap = new Map<string, { id: string; name: string; color: string; total: number; count: number }>();
    let grandTotal = 0;
    let received = 0;
    let pending = 0;

    for (const t of baseLensTransactions) {
      if (t.type !== 'income') continue;
      grandTotal += t.amount;
      if (t.status === 'paid') received += t.amount;
      else pending += t.amount;

      const m = members.find((mem) => mem.id === t.owner_id);
      const key = t.owner_id || 'family';
      const prev = byMemberMap.get(key) || {
        id: key,
        name: m?.name || t.owner_name || 'Família',
        color: m?.avatar_color || '#10b981',
        total: 0,
        count: 0,
      };
      prev.total = Number((prev.total + t.amount).toFixed(2));
      prev.count += 1;
      byMemberMap.set(key, prev);
    }

    return {
      byMember: Array.from(byMemberMap.values()).sort((a, b) => b.total - a.total),
      grandTotal: Number(grandTotal.toFixed(2)),
      received: Number(received.toFixed(2)),
      pending: Number(pending.toFixed(2)),
    };
  }, [baseLensTransactions, mode, members]);

  // Separa contas diretas (Boletos/Pix/Salários) de compras no Cartão de Crédito para agrupamento opcional
  const { directTransactions, groupedInvoices } = useMemo(() => {
    if (!groupCardInvoices) {
      return { directTransactions: transactions, groupedInvoices: [] };
    }
    const direct: Transaction[] = [];
    const byCard = new Map<
      string,
      {
        cardId: string;
        cardName: string;
        dueDay?: number;
        closingDay?: number;
        dueDateStr?: string;
        invoiceStatus: 'paid' | 'overdue' | 'closed' | 'open';
        items: Transaction[];
        total: number;
        memberTotal: number;
        allPaid: boolean;
      }
    >();

    const todayRef = getLocalTodayISO();
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.credit_card_id) {
        const key = tx.credit_card_id;
        const cardObj = cards.find((c) => c.id === key);
        const dueDay = cardObj?.due_day;
        const closingDay = cardObj?.closing_day;
        const dueDateStr = dueDay ? `${month}-${String(dueDay).padStart(2, '0')}` : undefined;
        const closingDateStr = closingDay ? `${month}-${String(closingDay).padStart(2, '0')}` : undefined;

        const entry = byCard.get(key) || {
          cardId: key,
          cardName: tx.card_name || cardObj?.name || 'Cartão de Crédito',
          dueDay,
          closingDay,
          dueDateStr,
          invoiceStatus: 'open' as const,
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
        entry.invoiceStatus = entry.allPaid
          ? 'paid'
          : dueDateStr && dueDateStr < todayRef
            ? 'overdue'
            : closingDateStr && closingDateStr <= todayRef
              ? 'closed'
              : 'open';
        byCard.set(key, entry);
      } else {
        direct.push(tx);
      }
    }

    return {
      directTransactions: direct,
      groupedInvoices: Array.from(byCard.values()).sort((a, b) => b.total - a.total),
    };
  }, [transactions, groupCardInvoices, isMemberLens, lens, cards, month]);

  // Agrupamento temporal para leitura instantânea (Atrasadas/Hoje → Próximos Vencimentos → Já Pagas)
  const todayISO = getLocalTodayISO();
  const { urgentBills, upcomingBills, paidBills } = useMemo(() => {
    const urgent: Transaction[] = [];
    const upcoming: Transaction[] = [];
    const paid: Transaction[] = [];

    for (const tx of directTransactions) {
      if (tx.status === 'paid') {
        paid.push(tx);
      } else if (
        mode !== 'income' &&
        (tx.computed_status === 'overdue' || (tx.due_date && tx.due_date <= todayISO))
      ) {
        urgent.push(tx);
      } else {
        upcoming.push(tx);
      }
    }

    urgent.sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));
    upcoming.sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));
    paid.sort((a, b) => (b.due_date || '').localeCompare(a.due_date || ''));
    return { urgentBills: urgent, upcomingBills: upcoming, paidBills: paid };
  }, [directTransactions, mode, todayISO]);

  const sumTxList = (list: Transaction[]) =>
    Number(
      list
        .reduce((acc, t) => acc + (isMemberLens ? getMemberEffectiveAmount(t, lens) : t.amount), 0)
        .toFixed(2)
    );

  const activeCategoryLabel = useMemo(() => {
    if (!categoryFilterId) return null;
    if (categoryFilterId === 'uncategorized') return { name: 'Sem categoria', color: '#64748b' };
    const cat = allCategoriesById.get(categoryFilterId);
    return cat ? { name: cat.name, color: cat.color || '#0d9488' } : null;
  }, [categoryFilterId, allCategoriesById]);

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

  // Validação em tempo real do rateio personalizado (FORM-004)
  const customSplitValidation = useMemo(() => {
    if (form.type !== 'expense' || form.split_type !== 'custom') {
      return { valid: true, message: '' };
    }
    const totalAmt = Number(String(form.amount || '0').replace(',', '.'));
    const installCount = !editing ? Math.max(1, Number(form.installment_total || 1)) : 1;
    const perParcel = installCount > 1 ? totalAmt / installCount : totalAmt;
    const entered = members.reduce((sum, m) => sum + Number(String(customValues[m.id] || '0').replace(',', '.')), 0);
    if (entered <= 0) {
      return { valid: false, message: 'Informe a participação de pelo menos um membro.' };
    }
    if (customMode === 'pct') {
      const diff = Math.abs(entered - 100);
      if (diff > 0.5) {
        return {
          valid: false,
          message: `A soma dos percentuais está em ${entered.toFixed(1)}% (deve fechar em 100%).`,
        };
      }
    } else if (perParcel > 0) {
      const diff = Math.abs(entered - perParcel);
      if (diff > 0.05) {
        return {
          valid: false,
          message: `A soma dos valores (${formatCurrency(entered)}) difere do total (${formatCurrency(perParcel)}).`,
        };
      }
    }
    return { valid: true, message: '' };
  }, [form.type, form.split_type, form.amount, form.installment_total, editing, members, customValues, customMode]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!customSplitValidation.valid) {
        throw new Error(customSplitValidation.message);
      }
      const amtNum = Number(String(form.amount).replace(',', '.'));
      if (!Number.isFinite(amtNum) || amtNum <= 0) {
        throw new Error('Informe um valor maior que zero.');
      }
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
        amount: amtNum,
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

  const exportMonthlyPdf = async () => {
    const { jsPDF } = await import('jspdf');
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
          {tx.type === 'expense' && tx.credit_card_id ? (
            <span
              className="mt-0.5 shrink-0 w-5 h-5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center"
              title="Compra no cartão de crédito — o pagamento é feito pela fatura"
            >
              <CreditCardIcon className="w-3 h-3" />
            </span>
          ) : (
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
          )}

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
              aria-label={`Excluir ${tx.title}`}
              onClick={async () => {
                if (tx.installment_total || tx.is_recurring) {
                  setPendingDeleteTx(tx);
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
        {/* Barra Leve de Filtros & Busca (sem peso visual de card extra) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {!controlledMonth && (
              <div className="flex items-center gap-1 bg-muted/60 rounded-xl p-1 mr-1">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInternalMonth(shiftMonth(month, -1))}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-xs font-semibold px-2 capitalize min-w-[115px] text-center">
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
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                      : 'bg-teal-600 text-white border-teal-700 shadow-xs'
                    : 'bg-card text-muted-foreground hover:text-foreground border-border/80'
                )}
              >
                {f.label}
              </button>
            ))}

            {activeCategoryLabel && (
              <button
                type="button"
                onClick={() => setCategoryFilterId(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-teal-500/15 text-teal-800 dark:text-teal-200 border border-teal-500/30 hover:bg-teal-500/20 cursor-pointer"
                title="Remover filtro de categoria"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: activeCategoryLabel.color }}
                />
                <span>{activeCategoryLabel.name}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
            <div className="relative min-w-[180px] max-w-xs flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  mode === 'income'
                    ? 'Buscar salário, entrada ou membro...'
                    : 'Buscar conta, categoria ou cartão...'
                }
                className="pl-9 h-9 text-xs bg-card"
              />
            </div>

            {mode !== 'income' && (
              <button
                type="button"
                onClick={() => setGroupCardInvoices((v) => !v)}
                className={cn(
                  'inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                  groupCardInvoices
                    ? 'bg-amber-500/12 text-amber-800 dark:text-amber-200 border-amber-500/35'
                    : 'bg-card text-muted-foreground hover:text-foreground border-border/80'
                )}
                title="Agrupar compras do cartão de crédito por fatura"
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Agrupar cartões</span>
              </button>
            )}

            <Button variant="outline" size="sm" onClick={() => setCsvOpen(true)} className="h-9 gap-1.5 text-xs font-bold bg-card" title="Importar extrato ou fatura CSV">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> CSV
            </Button>

            <Button variant="outline" size="sm" onClick={exportMonthlyPdf} className="h-9 gap-1.5 text-xs font-bold bg-card">
              <FileDown className="w-3.5 h-3.5" /> PDF
            </Button>
          </div>
        </div>

        {/* LAYOUT 2 COLUNAS: Lista Temporal à Esquerda (8 cols) + Resumo Inteligente à Direita (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* COLUNA PRINCIPAL (ESQUERDA) */}
          <div className="lg:col-span-8 space-y-4">
            {isLoading ? (
              <Card>
                <CardContent className="p-0">
                  <ListSkeleton rows={5} />
                </CardContent>
              </Card>
            ) : directTransactions.length === 0 && groupedInvoices.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="p-10 text-center space-y-3">
                  <p className="text-sm font-bold">
                    {search || categoryFilterId || quickFilter !== 'all'
                      ? 'Nenhum lançamento encontrado para este filtro.'
                      : mode === 'income'
                        ? `Nenhum provento registrado em ${formatMonthLabel(month)}.`
                        : mode === 'expense'
                          ? `Nenhuma conta registrada em ${formatMonthLabel(month)}.`
                          : `Nenhum lançamento em ${formatMonthLabel(month)}.`}
                  </p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    {search || categoryFilterId || quickFilter !== 'all'
                      ? 'Limpe os filtros ativos para visualizar todos os lançamentos do mês.'
                      : mode === 'income'
                        ? 'Registre os salários e entradas da família para calcular o saldo livre e o rateio proporcional.'
                        : 'Lance as contas fixas, boletos ou compras no cartão para acompanhar o mês.'}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {(search || categoryFilterId || quickFilter !== 'all') ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSearch('');
                          setCategoryFilterId(null);
                          setQuickFilter('all');
                        }}
                      >
                        Limpar filtros
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => openNew(mode === 'income' ? 'income' : 'expense')}
                        className={
                          mode === 'income'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-bold'
                            : 'bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold'
                        }
                      >
                        <Plus className="w-4 h-4" />
                        {mode === 'income' ? 'Registrar Primeiro Provento' : 'Lançar Primeira Conta'}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* 1. ATRASADAS E VENCE HOJE (Prioridade máxima em modo Contas) */}
                {mode !== 'income' && urgentBills.length > 0 && (
                  <Card className="border-rose-500/35 overflow-hidden shadow-xs">
                    <div className="px-4 py-2.5 bg-rose-500/[0.08] border-b border-rose-500/20 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span className="text-xs font-extrabold uppercase tracking-wider text-rose-800 dark:text-rose-200">
                          Atenção: Atrasadas &amp; Vence Hoje
                        </span>
                        <Badge className="bg-rose-600 text-white text-[10px] font-bold h-5 px-1.5">
                          {urgentBills.length}
                        </Badge>
                      </div>
                      <span className="text-xs font-black tabular-nums text-rose-700 dark:text-rose-300">
                        {formatCurrency(sumTxList(urgentBills))}
                      </span>
                    </div>
                    <CardContent className="p-0 divide-y divide-border">
                      {urgentBills.map((tx) => renderTxRow(tx, false))}
                    </CardContent>
                  </Card>
                )}

                {/* 2. FATURAS DE CARTÃO AGRUPADAS */}
                {groupCardInvoices && groupedInvoices.length > 0 && (
                  <div className="space-y-2.5">
                    {groupedInvoices.map((inv) => {
                      const isExpanded = Boolean(expandedCards[inv.cardId]);
                      return (
                        <Card key={inv.cardId} className="border-amber-500/35 overflow-hidden">
                          <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-500/[0.05]">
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
                                  {inv.invoiceStatus === 'paid' ? (
                                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                      Paga ✓
                                    </Badge>
                                  ) : inv.invoiceStatus === 'overdue' ? (
                                    <Badge variant="destructive" className="text-[10px]">
                                      Vencida
                                    </Badge>
                                  ) : inv.invoiceStatus === 'closed' ? (
                                    <Badge className="bg-amber-600 text-white text-[10px]">
                                      Fechada
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-amber-500/20 text-amber-900 dark:text-amber-300 text-[10px]">
                                      Em aberto
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                  {inv.dueDateStr
                                    ? `Vence em ${formatDateBR(inv.dueDateStr)}${inv.closingDay ? ` • Fecha dia ${String(inv.closingDay).padStart(2, '0')}` : ''}`
                                    : 'Compras agrupadas na fatura do mês'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                              <div className="text-right">
                                <p className="text-base font-black tabular-nums text-rose-600">
                                  - {formatCurrency(isMemberLens ? inv.memberTotal : inv.total)}
                                </p>
                                {isMemberLens && Math.abs(inv.memberTotal - inv.total) > 0.01 && (
                                  <p className="text-[10px] text-muted-foreground tabular-nums">
                                    Sua parte (total {formatCurrency(inv.total)})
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
                              <Button asChild size="sm" variant="ghost" className="h-8 text-xs font-bold">
                                <Link to="/financas?tab=cartoes">Cartões →</Link>
                              </Button>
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
                )}

                {/* 3. PRÓXIMOS VENCIMENTOS (ou A RECEBER em Proventos) */}
                {upcomingBills.length > 0 && (
                  <Card className="overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100/90 dark:bg-slate-800/70 border-b border-slate-300/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                          {mode === 'income' ? 'A Receber no Mês' : 'Próximos Vencimentos'}
                        </span>
                        <Badge variant="secondary" className="text-[10px] font-bold h-5 px-1.5">
                          {upcomingBills.length}
                        </Badge>
                      </div>
                      <span
                        className={cn(
                          'text-xs font-black tabular-nums',
                          mode === 'income'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-foreground'
                        )}
                      >
                        {formatCurrency(sumTxList(upcomingBills))}
                      </span>
                    </div>
                    <CardContent className="p-0 divide-y divide-border">
                      {upcomingBills.map((tx) => renderTxRow(tx, false))}
                    </CardContent>
                  </Card>
                )}

                {/* 4. JÁ PAGAS NO MÊS (colapsável para manter foco no que falta pagar) */}
                {paidBills.length > 0 && (() => {
                  const isPaidOpen =
                    mode === 'income' ||
                    showPaidGroup ||
                    quickFilter === 'paid' ||
                    (urgentBills.length === 0 && upcomingBills.length === 0);
                  return (
                    <Card className="overflow-hidden border-emerald-500/25">
                      <button
                        type="button"
                        onClick={() => setShowPaidGroup((v) => !v)}
                        className="w-full px-4 py-2.5 bg-emerald-500/[0.06] hover:bg-emerald-500/[0.1] transition-colors flex items-center justify-between gap-2 cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
                            {mode === 'income' ? 'Já Recebidos' : 'Já Pagas no Mês'}
                          </span>
                          <Badge className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-500/30 text-[10px] font-bold h-5 px-1.5">
                            {paidBills.length}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                            {formatCurrency(sumTxList(paidBills))}
                          </span>
                          {mode !== 'income' && (
                            isPaidOpen ? (
                              <ChevronUp className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                            )
                          )}
                        </div>
                      </button>
                      {isPaidOpen && (
                        <CardContent className="p-0 divide-y divide-border border-t border-emerald-500/15">
                          {paidBills.map((tx) => renderTxRow(tx, false))}
                        </CardContent>
                      )}
                    </Card>
                  );
                })()}
              </>
            )}
          </div>

          {/* COLUNA LATERAL INTELIGENTE (DIREITA — 4 cols) */}
          <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-4">
            {mode !== 'income' ? (
              <>
                {/* CARD 1: TOP 5 CATEGORIAS CLICÁVEIS */}
                <Card>
                  <CardHeader className="pb-2.5 pt-4 px-4 flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <PieChart className="w-3.5 h-3.5 text-teal-600" />
                      Para onde foi o dinheiro
                    </CardTitle>
                    {categoryFilterId && (
                      <button
                        type="button"
                        onClick={() => setCategoryFilterId(null)}
                        className="text-[11px] font-bold text-teal-600 hover:underline cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-2.5">
                    {topCategories.items.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-3 text-center">
                        Sem despesas classificadas neste mês.
                      </p>
                    ) : (
                      <>
                        {topCategories.items.map((cat) => {
                          const sharePct =
                            topCategories.grandTotal > 0
                              ? Math.round((cat.total / topCategories.grandTotal) * 100)
                              : 0;
                          const hasLimit = cat.limit > 0;
                          const budgetPct = hasLimit ? Math.round((cat.total / cat.limit) * 100) : sharePct;
                          const barWidth = Math.min(100, budgetPct);
                          const isSelected = categoryFilterId === cat.id;
                          const barColor = hasLimit
                            ? budgetPct > 100
                              ? '#e11d48'
                              : budgetPct >= 80
                                ? '#d97706'
                                : '#10b981'
                            : cat.color;

                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() =>
                                setCategoryFilterId((prev) => (prev === cat.id ? null : cat.id))
                              }
                              className={cn(
                                'w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer space-y-1.5',
                                isSelected
                                  ? 'border-teal-500 bg-teal-500/12 ring-1 ring-teal-500/40'
                                  : 'bg-slate-100/75 dark:bg-slate-800/50 border-slate-300/75 dark:border-slate-700/75 hover:border-teal-500/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="flex items-center gap-2 font-bold truncate">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: cat.color }}
                                  />
                                  <span className="truncate">{cat.name}</span>
                                </span>
                                <span className="font-black tabular-nums shrink-0">
                                  {formatCurrency(cat.total)}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-950/70 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{ width: `${barWidth}%`, backgroundColor: barColor }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                                <span>{cat.count} lançamento(s) • {sharePct}% do mês</span>
                                {hasLimit && (
                                  <span
                                    className={cn(
                                      'font-bold tabular-nums',
                                      budgetPct > 100
                                        ? 'text-rose-600'
                                        : budgetPct >= 80
                                          ? 'text-amber-600'
                                          : 'text-emerald-600'
                                    )}
                                  >
                                    {budgetPct}% do teto
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                        <p className="text-[10px] text-muted-foreground text-center pt-1">
                          Toque em uma categoria para filtrar a lista ao lado.
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* CARD 2: RITMO DE PAGAMENTO DO MÊS */}
                <Card>
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                      Ritmo de Pagamento
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                        {paymentProgress.pctPaid}%
                      </span>
                      <span className="text-xs text-muted-foreground font-semibold">
                        {paymentProgress.paidCount} de {paymentProgress.totalCount} pagas
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${paymentProgress.pctPaid}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                          Já Pago
                        </p>
                        <p className="text-sm font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                          {formatCurrency(paymentProgress.paidAmount)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-amber-500/8 border border-amber-500/20 p-2.5">
                        <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                          Falta Pagar
                        </p>
                        <p className="text-sm font-black tabular-nums text-amber-700 dark:text-amber-300">
                          {formatCurrency(paymentProgress.pendingAmount)}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* CARD 3: CONTROLE SEMANAL DE GASTOS VARIÁVEIS (Movido do Painel da Casa para Finanças) */}
                {peaceHubData?.weeklySemaphore && !peaceHubData.weeklySemaphore.masked && (
                  <Card>
                    <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                          Controle Semanal (Seg a Dom)
                        </CardTitle>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          Despesas avulsas (extras/mercado), sem contas fixas
                        </p>
                      </div>
                      {!editingWeeklyLimit && (
                        <button
                          type="button"
                          onClick={() => {
                            setWeeklyLimitInput(String(peaceHubData.weeklySemaphore!.weeklyLimit));
                            setEditingWeeklyLimit(true);
                          }}
                          className="text-[11px] font-bold text-teal-600 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Teto {formatCurrency(peaceHubData.weeklySemaphore.weeklyLimit)}
                        </button>
                      )}
                    </CardHeader>
                    <CardContent className="px-4 pb-4 space-y-2.5">
                      {editingWeeklyLimit ? (
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            value={weeklyLimitInput}
                            onChange={(e) => setWeeklyLimitInput(e.target.value)}
                            className="h-8 text-xs"
                            placeholder="Ex: 600"
                          />
                          <Button
                            size="sm"
                            className="h-8 px-3 text-xs bg-teal-600 hover:bg-teal-700 text-white"
                            disabled={updateWeeklyLimitMutation.isPending}
                            onClick={() => updateWeeklyLimitMutation.mutate(weeklyLimitInput)}
                          >
                            Salvar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-xs"
                            onClick={() => setEditingWeeklyLimit(false)}
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={cn(
                                'text-sm font-black tabular-nums',
                                peaceHubData.weeklySemaphore.remainingWeek >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {peaceHubData.weeklySemaphore.remainingWeek >= 0
                                ? `Disponível: ${formatCurrency(peaceHubData.weeklySemaphore.remainingWeek)}`
                                : `Passou ${formatCurrency(Math.abs(peaceHubData.weeklySemaphore.remainingWeek))} do teto`}
                            </span>
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {peaceHubData.weeklySemaphore.percentage}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-500',
                                peaceHubData.weeklySemaphore.trafficLight === 'red'
                                  ? 'bg-rose-500'
                                  : peaceHubData.weeklySemaphore.trafficLight === 'yellow'
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                              )}
                              style={{ width: `${Math.min(100, peaceHubData.weeklySemaphore.percentage)}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            Usado {formatCurrency(peaceHubData.weeklySemaphore.spentThisWeek)} de {formatCurrency(peaceHubData.weeklySemaphore.weeklyLimit)}
                          </p>
                        </>
                      )}
                    </CardContent>
                  </Card>
                )}
              </>
            ) : (
              <>
                {/* MODO PROVENTOS: PARTICIPAÇÃO NA RENDA */}
                <Card>
                  <CardHeader className="pb-2.5 pt-4 px-4">
                    <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-600" />
                      Participação na Renda
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-3">
                    {incomeSummary.byMember.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-3 text-center">
                        Nenhum provento registrado neste mês.
                      </p>
                    ) : (
                      incomeSummary.byMember.map((m) => {
                        const pct =
                          incomeSummary.grandTotal > 0
                            ? Math.round((m.total / incomeSummary.grandTotal) * 100)
                            : 0;
                        return (
                          <div key={m.id} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="flex items-center gap-2 font-bold">
                                <span
                                  className="w-2.5 h-2.5 rounded-full"
                                  style={{ backgroundColor: m.color }}
                                />
                                {m.name}
                              </span>
                              <span className="font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                                {formatCurrency(m.total)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${pct}%`, backgroundColor: m.color }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                      Status dos Recebimentos
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 p-2.5">
                      <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        Recebido
                      </p>
                      <p className="text-sm font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatCurrency(incomeSummary.received)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-500/8 border border-amber-500/20 p-2.5">
                      <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                        A Receber
                      </p>
                      <p className="text-sm font-black tabular-nums text-amber-700 dark:text-amber-300">
                        {formatCurrency(incomeSummary.pending)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ==================== MODAL CRIAR / EDITAR LANÇAMENTO INTELIGENTE ==================== */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
          onPointerDownOutside={(e) => {
            if (form.title.trim() || String(form.amount || '').trim()) {
              e.preventDefault();
            }
          }}
        >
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
                <Label htmlFor="tx-amount">{form.type === 'expense' && Number(form.installment_total) > 1 && !editing ? 'Valor Total da Compra (R$)' : 'Valor (R$) *'}</Label>
                <CurrencyInput
                  id="tx-amount"
                  value={form.amount}
                  onValueChange={(v) => setForm({ ...form, amount: v })}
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
                <Label>{form.status === 'paid' && form.type === 'expense' ? (form.split_type === 'none' ? 'Titular / Quem pagou' : 'Quem pagou?') : form.type === 'income' ? 'Quem recebeu?' : 'Titular'}</Label>
                <Select
                  value={form.status === 'paid' && form.type === 'expense' ? form.paid_by_id || form.owner_id : form.owner_id}
                  onValueChange={(v) => {
                    if (form.type === 'expense' && form.split_type === 'none') {
                      // BUG-006: em gasto individual, o titular da conta acompanha quem pagou
                      setForm({ ...form, owner_id: v, paid_by_id: v });
                    } else if (form.status === 'paid' && form.type === 'expense') {
                      setForm({ ...form, paid_by_id: v });
                    } else {
                      setForm({ ...form, owner_id: v });
                    }
                  }}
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

            {/* RECORRÊNCIA / PARCELAS + PRIVACIDADE (COLAPSÁVEL PARA FORMULÁRIO LIMPO) */}
            {(!editing || form.split_type === 'none') && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowAdvancedTx((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl border bg-muted/25 hover:bg-muted/45 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <span>
                    Opções avançadas (Parcelas, Recorrência{form.split_type === 'none' ? ' & Privacidade' : ''})
                  </span>
                  {showAdvancedTx || form.is_recurring || Number(form.installment_total) > 1 ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {(showAdvancedTx || form.is_recurring || Number(form.installment_total) > 1) && (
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

            {!customSplitValidation.valid && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                ⚠️ {customSplitValidation.message}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button
                type="submit"
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
                disabled={saveMutation.isPending || !customSplitValidation.valid}
              >
                {editing ? 'Salvar Alterações' : 'Salvar Lançamento'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 3 Opções para Exclusão de Recorrentes / Parceladas (MOD-003) */}
      <Dialog open={Boolean(pendingDeleteTx)} onOpenChange={(v) => !v && setPendingDeleteTx(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir lançamento recorrente / parcelado</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            O lançamento <strong>"{pendingDeleteTx?.title}"</strong> faz parte de uma série. Como deseja excluir?
          </p>
          <DialogFooter className="flex-col sm:flex-row gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPendingDeleteTx(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (!pendingDeleteTx) return;
                deleteMutation.mutate({ id: pendingDeleteTx.id, deleteGroup: false });
                setPendingDeleteTx(null);
              }}
            >
              Só este mês
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!pendingDeleteTx) return;
                deleteMutation.mutate({ id: pendingDeleteTx.id, deleteGroup: true });
                setPendingDeleteTx(null);
              }}
            >
              Este e futuros
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CsvImportDialog
        open={csvOpen}
        onOpenChange={setCsvOpen}
        categories={catData?.categories || []}
        cards={cards}
        existingTransactions={transactions}
      />
    </div>
  );
}
