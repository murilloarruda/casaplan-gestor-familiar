import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  CreditCard as CardIcon,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Pencil,
  Settings2,
  Receipt,
  Save,
} from 'lucide-react';
import { api, Category, CreditCard, Member, Project, Transaction } from '@/lib/api';
import { formatCurrency, formatDateBR, formatMonthLabel, getCurrentMonth, getLocalTodayISO, shiftMonth } from '@/lib/format';
import { getMemberEffectiveAmount, type FinanceLens } from '@/lib/family-finance';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { CardsGridSkeleton } from '@/components/PageSkeleton';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const CARD_COLORS = ['#1e293b', '#4c1d95', '#0f766e', '#991b1b', '#1d4ed8', '#b45309'];

export default function CardsPage({
  embedded = false,
  controlledMonth,
  onMonthChange,
  lens = 'family',
  defaultSplitMode = 'proportional',
}: {
  embedded?: boolean;
  controlledMonth?: string;
  onMonthChange?: (m: string) => void;
  lens?: FinanceLens;
  defaultSplitMode?: 'proportional' | 'equal';
} = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [internalMonth, setInternalMonth] = useState(getCurrentMonth());
  const month = controlledMonth || internalMonth;
  const setMonth = (next: string) => {
    setInternalMonth(next);
    onMonthChange?.(next);
  };

  // Modal Novo Cartão
  const [createOpen, setCreateOpen] = useState(false);
  const emptyCardForm = () => ({
    name: '',
    brand: 'Mastercard',
    last_four: '',
    credit_limit: '',
    closing_day: '10',
    due_day: '17',
    owner_id: user?.id || '',
    visibility: 'family' as 'family' | 'private',
    color: '#1e293b',
  });
  const [form, setForm] = useState(emptyCardForm);

  // Modal de Gestão do Cartão Clicado
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [editCardForm, setEditCardForm] = useState(emptyCardForm);

  // Modal de Nova / Editar Movimentação do Cartão
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const emptyTxForm = () => ({
    title: '',
    amount: '',
    due_date: getLocalTodayISO(),
    category_id: '',
    project_id: '',
    owner_id: user?.id || '',
    installment_total: '1',
    split_type: defaultSplitMode as 'none' | 'equal' | 'proportional',
    visibility: 'family' as 'family' | 'private',
    description: '',
  });
  const [txForm, setTxForm] = useState(emptyTxForm);

  const { data, isLoading } = useQuery({
    queryKey: ['credit-cards', month],
    queryFn: () => api.get<{ cards: CreditCard[] }>(`/api/credit-cards?month=${month}`),
  });

  const { data: membersData } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
  });

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/categories'),
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects-select'],
    queryFn: () => api.get<{ projects: Project[] }>('/api/projects'),
  });

  const allCards = data?.cards || [];
  const isMemberLens = lens !== 'family' && lens !== 'shared';
  const cards = isMemberLens
    ? allCards.filter(
        (c) =>
          c.owner_id === lens ||
          c.items.some((i) => getMemberEffectiveAmount(i, lens) > 0)
      )
    : allCards;
  const members = (membersData?.members || []).filter((m) => m.role !== 'tablet');
  const expenseCategories = (catData?.categories || []).filter((c) => c.type === 'expense');
  const expenseParentCats = expenseCategories.filter((c) => !c.parent_id);
  const [selectedParentCatId, setSelectedParentCatId] = useState('');
  const subCategoriesForParent = selectedParentCatId
    ? expenseCategories.filter((c) => c.parent_id === selectedParentCatId)
    : [];
  const projects = projectsData?.projects || [];
  const selectedCard = cards.find((c) => c.id === selectedCardId) || null;

  useEffect(() => {
    if (selectedCard) {
      setEditCardForm({
        name: selectedCard.name,
        brand: selectedCard.brand,
        last_four: selectedCard.last_four || '',
        credit_limit: String(selectedCard.credit_limit),
        closing_day: String(selectedCard.closing_day),
        due_day: String(selectedCard.due_day),
        owner_id: selectedCard.owner_id,
        visibility: selectedCard.visibility,
        color: selectedCard.color || '#1e293b',
      });
    }
  }, [selectedCard]);

  // Sincroniza todas as telas que usam cartões e transações
  const syncAllFinancialQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['credit-cards'] }),
      queryClient.invalidateQueries({ queryKey: ['credit-cards-select'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions-hub'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions-splits'] }),
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['projects'] }),
      queryClient.invalidateQueries({ queryKey: ['budgets'] }),
      queryClient.invalidateQueries({ queryKey: ['wallboard'] }),
    ]);
    await queryClient.refetchQueries({ queryKey: ['credit-cards', month] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/api/credit-cards', {
        ...form,
        credit_limit: Number(form.credit_limit || 0),
        closing_day: Number(form.closing_day),
        due_day: Number(form.due_day),
        owner_id: form.owner_id || user?.id,
      }),
    onSuccess: async () => {
      await syncAllFinancialQueries();
      toast.success('Cartão cadastrado!');
      setCreateOpen(false);
      setForm(emptyCardForm());
    },
    onError: (err: any) => toast.error(err.message),
  });

  const updateCardMutation = useMutation({
    mutationFn: () => {
      if (!selectedCard) return Promise.resolve();
      return api.put(`/api/credit-cards/${selectedCard.id}`, {
        ...editCardForm,
        credit_limit: Number(editCardForm.credit_limit || 0),
        closing_day: Number(editCardForm.closing_day),
        due_day: Number(editCardForm.due_day),
      });
    },
    onSuccess: async () => {
      await syncAllFinancialQueries();
      toast.success('Dados do cartão atualizados!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteCardMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/credit-cards/${id}`),
    onSuccess: async () => {
      setSelectedCardId(null);
      await syncAllFinancialQueries();
      toast.success('Cartão removido.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const unpayInvoiceMutation = useMutation({
    mutationFn: (cardId: string) => api.post(`/api/credit-cards/${cardId}/unpay-invoice`, { month }),
    onSuccess: async () => {
      await syncAllFinancialQueries();
      toast.success('Pagamento da fatura desfeito — fatura reaberta!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const payInvoiceMutation = useMutation({
    mutationFn: (cardId: string) => api.post(`/api/credit-cards/${cardId}/pay-invoice`, { month, paid_by_id: user?.id }),
    onSuccess: async (_data, cardId) => {
      await syncAllFinancialQueries();
      toast.success('Fatura marcada como paga!', {
        action: {
          label: 'Desfazer',
          onClick: () => unpayInvoiceMutation.mutate(cardId),
        },
      });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const saveTxMutation = useMutation({
    mutationFn: () => {
      if (!selectedCard) return Promise.resolve();
      const payload = {
        title: txForm.title,
        description: txForm.description,
        type: 'expense',
        amount: Number(txForm.amount),
        due_date: txForm.due_date,
        category_id: txForm.category_id || null,
        project_id: txForm.project_id || null,
        payment_method: 'credito',
        credit_card_id: selectedCard.id,
        invoice_month: editingTx ? editingTx.invoice_month : month,
        owner_id: txForm.owner_id || user?.id,
        visibility: txForm.visibility,
        split_type: txForm.split_type,
        split_member_ids: members.map((m) => m.id),
        installment_total: editingTx ? 1 : Number(txForm.installment_total || 1),
      };
      return editingTx ? api.put(`/api/transactions/${editingTx.id}`, payload) : api.post('/api/transactions', payload);
    },
    onSuccess: async () => {
      await syncAllFinancialQueries();
      toast.success(editingTx ? 'Movimentação atualizada!' : 'Compra adicionada à fatura!');
      setTxModalOpen(false);
      setEditingTx(null);
      setTxForm(emptyTxForm());
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteTxMutation = useMutation({
    mutationFn: ({ id, deleteGroup }: { id: string; deleteGroup?: boolean }) =>
      api.delete(`/api/transactions/${id}${deleteGroup ? '?deleteGroup=true' : ''}`),
    onSuccess: async () => {
      await syncAllFinancialQueries();
      toast.success('Movimentação removida!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openNewTx = () => {
    setEditingTx(null);
    setTxForm({
      ...emptyTxForm(),
      due_date: `${month}-${String(Math.min(28, new Date().getDate())).padStart(2, '0')}`,
    });
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    const txCat = expenseCategories.find((c) => c.id === tx.category_id);
    setSelectedParentCatId(txCat ? txCat.parent_id || txCat.id : '');
    setTxForm({
      title: tx.title,
      amount: String(tx.amount),
      due_date: tx.due_date,
      category_id: tx.category_id || '',
      project_id: tx.project_id || '',
      owner_id: tx.owner_id,
      installment_total: '1',
      split_type: (tx.split_type === 'custom' ? 'equal' : tx.split_type) as any,
      visibility: tx.visibility === 'private' ? 'private' : 'family',
      description: tx.description || '',
    });
    setTxModalOpen(true);
  };

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      {!controlledMonth && (
        <div className="flex items-center gap-1 bg-muted/60 rounded-lg p-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInternalMonth(shiftMonth(month, -1))}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-xs font-medium px-2 capitalize min-w-[115px] text-center">
            {formatMonthLabel(month)}
          </span>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInternalMonth(shiftMonth(month, 1))}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      )}
      <Button
        size="sm"
        onClick={() => {
          setForm(emptyCardForm());
          setCreateOpen(true);
        }}
        className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
      >
        <Plus className="w-4 h-4" /> Novo Cartão
      </Button>
    </div>
  );

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Cartões de Crédito & Faturas"
          subtitle="Clique em qualquer cartão para editar seus dados ou gerenciar movimentações da fatura"
          actions={headerActions}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
          {headerActions}
        </div>
      )}

      <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-6'}>
        {isLoading ? (
          <CardsGridSkeleton count={2} />
        ) : cards.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center space-y-2">
              <CardIcon className="w-10 h-10 mx-auto text-muted-foreground/50" />
              <p className="font-semibold">Nenhum cartão cadastrado</p>
              <p className="text-xs text-muted-foreground">Cadastre seus cartões para acompanhar faturas e compras parceladas automaticamente.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {cards.map((card) => {
              const limitPct = card.credit_limit > 0 ? Math.min(100, Math.round((card.used_limit / card.credit_limit) * 100)) : 0;
              return (
                <Card
                  key={card.id}
                  onClick={() => setSelectedCardId(card.id)}
                  className="overflow-hidden cursor-pointer hover:shadow-lg hover:ring-2 hover:ring-teal-500/60 transition-all"
                >
                  {/* Cabeçalho estilizado do cartão */}
                  <div className="p-4 sm:p-5 text-white flex flex-col justify-between gap-4" style={{ backgroundColor: card.color }}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs opacity-80">{card.brand} • Titular: {card.owner_name}</p>
                        <h3 className="text-lg font-bold tracking-tight truncate">{card.name}</h3>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="secondary" className="bg-white/20 text-white border-0">
                          •••• {card.last_four || '0000'}
                        </Badge>
                        <Badge variant="secondary" className="bg-black/25 text-white border-0 text-[10px]">
                          Gerenciar
                        </Badge>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <div
                          className="inline-flex items-center gap-1 rounded-lg bg-black/25 px-1.5 py-0.5 mb-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMonth(shiftMonth(month, -1));
                            }}
                            className="p-0.5 rounded hover:bg-white/20 transition-colors cursor-pointer"
                            title="Mês anterior"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[11px] font-semibold capitalize px-1 min-w-[92px] text-center">
                            {formatMonthLabel(month)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMonth(shiftMonth(month, 1));
                            }}
                            className="p-0.5 rounded hover:bg-white/20 transition-colors cursor-pointer"
                            title="Próximo mês"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-2xl font-bold">{formatCurrency(card.invoice_total)}</p>
                      </div>
                      <div className="text-right text-xs opacity-90">
                        <p>Fecha dia {card.closing_day} • Vence dia {card.due_day}</p>
                        {card.invoice_total > 0 && (
                          card.invoice_paid ? (
                            <div className="flex items-center justify-end gap-1.5 mt-1">
                              <Badge className="bg-emerald-500 text-white">Fatura Paga</Badge>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={unpayInvoiceMutation.isPending}
                                className="h-6 px-2 text-[11px] gap-1"
                                title="Desfazer pagamento da fatura"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  unpayInvoiceMutation.mutate(card.id);
                                }}
                              >
                                <RotateCcw className="w-3 h-3" /> Desfazer
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={payInvoiceMutation.isPending}
                              className="h-7 text-xs mt-1 gap-1"
                              onClick={(e) => {
                                e.stopPropagation();
                                payInvoiceMutation.mutate(card.id);
                              }}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Pagar Fatura
                            </Button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Limite e Prévia dos Itens */}
                  <CardContent className="p-4 space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Limite utilizado ({limitPct}%)</span>
                        <span className="font-medium">Disponível: {formatCurrency(card.available_limit)}</span>
                      </div>
                      <Progress value={limitPct} className="h-2" />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Lançamentos da Fatura ({card.items.length})
                        </p>
                        <span className="text-[11px] text-teal-600 font-medium">Clique no cartão para editar →</span>
                      </div>
                      {card.items.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-3 text-center">Nenhuma compra nesta fatura. Clique para lançar.</p>
                      ) : (
                        <div className="divide-y divide-border max-h-44 overflow-y-auto">
                          {card.items.slice(0, 5).map((item) => (
                            <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                              <div className="min-w-0 pr-2">
                                <p className="font-medium truncate">{item.title}</p>
                                <p className="text-[11px] text-muted-foreground">{formatDateBR(item.due_date)} • {item.owner_name}</p>
                              </div>
                              <span className="font-semibold shrink-0">{formatCurrency(item.amount)}</span>
                            </div>
                          ))}
                          {card.items.length > 5 && (
                            <p className="pt-2 text-[11px] text-center text-muted-foreground">
                              + {card.items.length - 5} lançamento(s)...
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL 1: GESTÃO COMPLETA DO CARTÃO CLICADO */}
      <Dialog open={Boolean(selectedCard)} onOpenChange={(o) => !o && setSelectedCardId(null)}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
          {selectedCard && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: selectedCard.color }} />
                  <DialogTitle className="text-lg">
                    {selectedCard.name} <span className="text-sm font-normal text-muted-foreground">({selectedCard.brand} •••• {selectedCard.last_four || '0000'})</span>
                  </DialogTitle>
                </div>
              </DialogHeader>

              <Tabs defaultValue="movements" className="space-y-4">
                <TabsList className="grid grid-cols-2 w-full">
                  <TabsTrigger value="movements" className="gap-1.5">
                    <Receipt className="w-4 h-4" /> Movimentações ({selectedCard.items.length})
                  </TabsTrigger>
                  <TabsTrigger value="settings" className="gap-1.5">
                    <Settings2 className="w-4 h-4" /> Dados do Cartão
                  </TabsTrigger>
                </TabsList>

                {/* ABA MOVIMENTAÇÕES */}
                <TabsContent value="movements" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border bg-muted/30">
                    <div>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, -1))}>
                          <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <span className="text-sm font-semibold capitalize">{formatMonthLabel(month)}</span>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, 1))}>
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Total da fatura: <strong className="text-foreground text-sm">{formatCurrency(selectedCard.invoice_total)}</strong> • Limite disponível: {formatCurrency(selectedCard.available_limit)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedCard.invoice_total > 0 && (
                        selectedCard.invoice_paid ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={unpayInvoiceMutation.isPending}
                            className="gap-1.5"
                            onClick={() => unpayInvoiceMutation.mutate(selectedCard.id)}
                          >
                            <RotateCcw className="w-4 h-4 text-amber-600" /> Reabrir Fatura
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={payInvoiceMutation.isPending}
                            className="gap-1.5"
                            onClick={() => payInvoiceMutation.mutate(selectedCard.id)}
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Pagar Fatura
                          </Button>
                        )
                      )}
                      <Button size="sm" onClick={openNewTx} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                        <Plus className="w-4 h-4" /> Nova Compra
                      </Button>
                    </div>
                  </div>

                  {selectedCard.items.length === 0 ? (
                    <div className="p-8 text-center border rounded-xl text-sm text-muted-foreground">
                      Nenhuma movimentação nesta fatura. Clique em "Nova Compra" para lançar.
                    </div>
                  ) : (
                    <div className="border rounded-xl divide-y divide-border">
                      {selectedCard.items.map((item) => (
                        <div key={item.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 hover:bg-muted/20">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-sm truncate">{item.title}</p>
                              {item.category_name && <Badge variant="outline" className="text-[10px]">{item.category_name}</Badge>}
                              {item.status === 'paid' && <Badge className="bg-emerald-600 text-white text-[10px]">Pago</Badge>}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {formatDateBR(item.due_date)} • {item.owner_name}
                              {item.splits.length > 0 && ` • Rateado (${item.split_type === 'proportional' ? 'Proporcional' : 'Igual'})`}
                            </p>
                          </div>

                          <div className="flex items-center justify-end gap-2 shrink-0 self-end sm:self-auto">
                            <span className="font-bold text-sm text-rose-600">{formatCurrency(item.amount)}</span>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditTx(item)} title="Editar movimentação">
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive"
                              title="Excluir movimentação"
                              onClick={async () => {
                                if (item.installment_total) {
                                  const delGroup = await confirmDialog({
                                    title: `Excluir "${item.title}" e parcelas futuras?`,
                                    description: 'Escolha "Excluir futuras" para apagar esta e as próximas parcelas, ou "Cancelar" para manter.',
                                    confirmText: 'Excluir futuras',
                                  });
                                  if (delGroup) deleteTxMutation.mutate({ id: item.id, deleteGroup: true });
                                } else if (await confirmDialog({ title: `Excluir "${item.title}"?`, confirmText: 'Excluir' })) {
                                  deleteTxMutation.mutate({ id: item.id });
                                }
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* ABA DADOS DO CARTÃO */}
                <TabsContent value="settings">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      updateCardMutation.mutate();
                    }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Nome / Apelido</Label>
                        <Input value={editCardForm.name} onChange={(e) => setEditCardForm({ ...editCardForm, name: e.target.value })} required />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Bandeira</Label>
                        <Select value={editCardForm.brand} onValueChange={(v) => setEditCardForm({ ...editCardForm, brand: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Mastercard">Mastercard</SelectItem>
                            <SelectItem value="Visa">Visa</SelectItem>
                            <SelectItem value="Elo">Elo</SelectItem>
                            <SelectItem value="Amex">Amex</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label>Últimos 4 dígitos</Label>
                        <Input maxLength={4} value={editCardForm.last_four} onChange={(e) => setEditCardForm({ ...editCardForm, last_four: e.target.value })} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Dia Fechamento</Label>
                        <Input type="number" min="1" max="31" value={editCardForm.closing_day} onChange={(e) => setEditCardForm({ ...editCardForm, closing_day: e.target.value })} required />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Dia Vencimento</Label>
                        <Input type="number" min="1" max="31" value={editCardForm.due_day} onChange={(e) => setEditCardForm({ ...editCardForm, due_day: e.target.value })} required />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label>Limite Total (R$)</Label>
                        <Input type="number" inputMode="decimal" step="0.01" value={editCardForm.credit_limit} onChange={(e) => setEditCardForm({ ...editCardForm, credit_limit: e.target.value })} required />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Titular</Label>
                        <Select value={editCardForm.owner_id} onValueChange={(v) => setEditCardForm({ ...editCardForm, owner_id: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Visibilidade</Label>
                        <Select value={editCardForm.visibility} onValueChange={(v: any) => setEditCardForm({ ...editCardForm, visibility: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="family">Toda a família</SelectItem>
                            <SelectItem value="private">Somente titular</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Cor do Cartão</Label>
                      <div className="flex gap-2">
                        {CARD_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditCardForm({ ...editCardForm, color: c })}
                            className={`w-7 h-7 rounded-full border-2 ${editCardForm.color === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="gap-1.5"
                        onClick={async () => {
                          if (await confirmDialog({ title: `Excluir o cartão "${selectedCard.name}"?`, description: 'O cartão será desativado da lista.', confirmText: 'Excluir Cartão' })) {
                            deleteCardMutation.mutate(selectedCard.id);
                          }
                        }}
                      >
                        <Trash2 className="w-4 h-4" /> Excluir Cartão
                      </Button>
                      <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5" disabled={updateCardMutation.isPending}>
                        <Save className="w-4 h-4" /> Salvar Alterações
                      </Button>
                    </div>
                  </form>
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL 2: ADICIONAR / EDITAR MOVIMENTAÇÃO DO CARTÃO */}
      <Dialog open={txModalOpen} onOpenChange={setTxModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTx ? 'Editar Movimentação' : `Nova Compra — ${selectedCard?.name}`}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveTxMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Descrição da Compra</Label>
              <Input value={txForm.title} onChange={(e) => setTxForm({ ...txForm, title: e.target.value })} placeholder="Ex: Mercado, Amazon, Posto de Gasolina" required />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>{!editingTx && Number(txForm.installment_total) > 1 ? 'Valor Total (R$)' : 'Valor (R$)'}</Label>
                <Input type="number" inputMode="decimal" step="0.01" min="0.01" value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Data da Compra</Label>
                <Input type="date" value={txForm.due_date} onChange={(e) => setTxForm({ ...txForm, due_date: e.target.value })} required />
              </div>
              {!editingTx && (
                <div className="space-y-1.5">
                  <Label>Parcelas</Label>
                  <Input type="number" min="1" max="24" value={txForm.installment_total} onChange={(e) => setTxForm({ ...txForm, installment_total: e.target.value })} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Categoria Principal</Label>
                <Select
                  value={selectedParentCatId}
                  onValueChange={(v) => {
                    setSelectedParentCatId(v);
                    setTxForm((p) => ({ ...p, category_id: v }));
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Escolha o grupo..." /></SelectTrigger>
                  <SelectContent>
                    {expenseParentCats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Subcategoria (opcional)</Label>
                <Select
                  disabled={!selectedParentCatId}
                  value={txForm.category_id === selectedParentCatId ? 'parent_only' : txForm.category_id}
                  onValueChange={(v) =>
                    setTxForm((p) => ({ ...p, category_id: v === 'parent_only' ? selectedParentCatId : v }))
                  }
                >
                  <SelectTrigger><SelectValue placeholder={selectedParentCatId ? 'Geral do grupo' : 'Escolha o grupo antes'} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="parent_only">Geral (apenas o grupo)</SelectItem>
                    {subCategoriesForParent.map((sub) => <SelectItem key={sub.id} value={sub.id}>{sub.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Rateio</Label>
              <Select value={txForm.split_type} onValueChange={(v: any) => setTxForm({ ...txForm, split_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Proporcional</SelectItem>
                  <SelectItem value="equal">Igualitário</SelectItem>
                  <SelectItem value="none">Sem rateio</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Responsável</Label>
                <Select value={txForm.owner_id} onValueChange={(v) => setTxForm({ ...txForm, owner_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Projeto (opcional)</Label>
                <Select value={txForm.project_id || 'none'} onValueChange={(v) => setTxForm({ ...txForm, project_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTxModalOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white" disabled={saveTxMutation.isPending}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: CADASTRAR NOVO CARTÃO */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cadastrar Cartão de Crédito</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nome / Apelido</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Nubank Família" required />
              </div>
              <div className="space-y-1.5">
                <Label>Bandeira</Label>
                <Select value={form.brand} onValueChange={(v) => setForm({ ...form, brand: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Mastercard">Mastercard</SelectItem>
                    <SelectItem value="Visa">Visa</SelectItem>
                    <SelectItem value="Elo">Elo</SelectItem>
                    <SelectItem value="Amex">Amex</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Últimos 4 dígitos</Label>
                <Input maxLength={4} value={form.last_four} onChange={(e) => setForm({ ...form, last_four: e.target.value })} placeholder="1234" />
              </div>
              <div className="space-y-1.5">
                <Label>Dia Fechamento</Label>
                <Input type="number" min="1" max="31" value={form.closing_day} onChange={(e) => setForm({ ...form, closing_day: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Dia Vencimento</Label>
                <Input type="number" min="1" max="31" value={form.due_day} onChange={(e) => setForm({ ...form, due_day: e.target.value })} required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Limite Total (R$)</Label>
                <Input type="number" inputMode="decimal" step="0.01" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Titular</Label>
                <Select value={form.owner_id} onValueChange={(v) => setForm({ ...form, owner_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Cor do Cartão</Label>
              <div className="flex gap-2">
                {CARD_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={`w-7 h-7 rounded-full border-2 ${form.color === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white" disabled={createMutation.isPending}>
                Salvar Cartão
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
