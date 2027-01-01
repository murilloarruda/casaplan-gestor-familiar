import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Layers,
  Pencil,
  PieChart,
  Repeat,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api, Category, Transaction } from '@/lib/api';
import { formatCurrency, formatDateBR } from '@/lib/format';
import { FinanceLens, getMemberEffectiveAmount, isSharedTransaction } from '@/lib/family-finance';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface FinanceControlsPanelProps {
  month: string;
  lens: FinanceLens;
}

export function FinanceControlsPanel({ month, lens }: FinanceControlsPanelProps) {
  const queryClient = useQueryClient();
  const isMemberLens = lens !== 'family' && lens !== 'shared';

  const { data: txData, isLoading } = useQuery({
    queryKey: ['transactions', month],
    queryFn: () => api.get<{ transactions: Transaction[] }>(`/api/transactions?month=${month}`),
  });

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/categories'),
  });

  const { data: budgetsData } = useQuery({
    queryKey: ['budgets', month],
    queryFn: () =>
      api.get<{ budgets: Array<{ category_id: string; monthly_limit: number }> }>(`/api/budgets?month=${month}`),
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
  });

  const [editingWeeklyLimit, setEditingWeeklyLimit] = useState(false);
  const [weeklyLimitInput, setWeeklyLimitInput] = useState('');
  const [reportFilter, setReportFilter] = useState<'all' | 'paid' | 'pending' | 'overdue'>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [reportSearch, setReportSearch] = useState('');

  const updateWeeklyLimitMutation = useMutation({
    mutationFn: (val: string) => api.put('/api/settings', { weekly_spending_limit: val }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['peace-hub'] });
      setEditingWeeklyLimit(false);
      toast.success('Teto semanal atualizado!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao atualizar teto.'),
  });

  const lensTransactions = useMemo(() => {
    const raw = (txData?.transactions || []).filter((t) => t.status !== 'cancelled');
    if (lens === 'family') return raw;
    if (lens === 'shared') return raw.filter((tx) => isSharedTransaction(tx));
    return raw.filter((tx) => getMemberEffectiveAmount(tx, lens) > 0);
  }, [txData, lens]);

  const expenses = useMemo(
    () => lensTransactions.filter((t) => t.type === 'expense'),
    [lensTransactions]
  );

  const incomes = useMemo(
    () => lensTransactions.filter((t) => t.type === 'income'),
    [lensTransactions]
  );

  const getVal = (tx: Transaction) => (isMemberLens ? getMemberEffectiveAmount(tx, lens) : tx.amount);

  const allCats = catData?.categories || [];

  const getGroupCategory = (tx: Transaction) => {
    if (!tx.category_id) return { id: 'uncategorized', name: 'Sem categoria', color: '#64748b' };
    const catObj = allCats.find((c) => c.id === tx.category_id);
    const parentObj = catObj?.parent_id ? allCats.find((c) => c.id === catObj.parent_id) : null;
    return {
      id: parentObj ? parentObj.id : tx.category_id,
      name: parentObj ? parentObj.name : tx.category_name || 'Outros',
      color: parentObj?.color || tx.category_color || '#64748b',
    };
  };

  const topCategories = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; color: string; total: number; paidTotal: number; count: number; limit: number }
    >();
    const limitsMap = new Map((budgetsData?.budgets || []).map((b) => [b.category_id, Number(b.monthly_limit || 0)]));

    for (const tx of expenses) {
      const grp = getGroupCategory(tx);
      const val = getVal(tx);

      const entry = map.get(grp.id) || {
        id: grp.id,
        name: grp.name,
        color: grp.color,
        total: 0,
        paidTotal: 0,
        count: 0,
        limit: limitsMap.get(grp.id) || 0,
      };
      entry.total = Number((entry.total + val).toFixed(2));
      if (tx.status === 'paid') {
        entry.paidTotal = Number((entry.paidTotal + val).toFixed(2));
      }
      entry.count += 1;
      map.set(grp.id, entry);
    }

    const items = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const grandTotal = items.reduce((s, x) => s + x.total, 0);
    const alerts = items.filter((c) => c.limit > 0 && (c.total / c.limit) * 100 >= 80);
    return { items, grandTotal, alerts };
  }, [expenses, budgetsData, allCats, isMemberLens, lens]);

  const paymentProgress = useMemo(() => {
    let paidAmount = 0;
    let pendingAmount = 0;
    let overdueAmount = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let overdueCount = 0;
    const totalCount = expenses.length;

    for (const tx of expenses) {
      const val = getVal(tx);
      if (tx.status === 'paid') {
        paidAmount += val;
        paidCount += 1;
      } else {
        pendingAmount += val;
        pendingCount += 1;
        if (tx.computed_status === 'overdue') {
          overdueAmount += val;
          overdueCount += 1;
        }
      }
    }
    const total = paidAmount + pendingAmount;
    const pctPaid = total > 0 ? Math.round((paidAmount / total) * 100) : 0;
    return {
      totalAmount: Number(total.toFixed(2)),
      paidAmount: Number(paidAmount.toFixed(2)),
      pendingAmount: Number(pendingAmount.toFixed(2)),
      overdueAmount: Number(overdueAmount.toFixed(2)),
      paidCount,
      pendingCount,
      overdueCount,
      totalCount,
      pctPaid,
    };
  }, [expenses, isMemberLens, lens]);

  const commitmentBreakdown = useMemo(() => {
    let fixed = 0;
    let card = 0;
    let variable = 0;
    for (const tx of expenses) {
      const val = getVal(tx);
      if (tx.is_recurring) fixed += val;
      else if (tx.credit_card_id) card += val;
      else variable += val;
    }
    const total = fixed + card + variable;
    return {
      fixed: Number(fixed.toFixed(2)),
      card: Number(card.toFixed(2)),
      variable: Number(variable.toFixed(2)),
      total: Number(total.toFixed(2)),
    };
  }, [expenses, isMemberLens, lens]);

  const incomeSummary = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string; total: number }>();
    let received = 0;
    let pending = 0;
    for (const tx of incomes) {
      const val = getVal(tx);
      if (tx.status === 'paid') received += val;
      else pending += val;
      const key = tx.owner_id;
      const entry = map.get(key) || {
        id: key,
        name: tx.owner_name,
        color: tx.owner_color || '#10b981',
        total: 0,
      };
      entry.total = Number((entry.total + val).toFixed(2));
      map.set(key, entry);
    }
    const byMember = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const grandTotal = byMember.reduce((s, m) => s + m.total, 0);
    return {
      byMember,
      grandTotal: Number(grandTotal.toFixed(2)),
      received: Number(received.toFixed(2)),
      pending: Number(pending.toFixed(2)),
    };
  }, [incomes, isMemberLens, lens]);

  const filteredReportExpenses = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return expenses
      .filter((tx) => {
        if (reportFilter === 'paid' && tx.status !== 'paid') return false;
        if (reportFilter === 'pending' && tx.status === 'paid') return false;
        if (reportFilter === 'overdue' && (tx.status === 'paid' || tx.computed_status !== 'overdue')) return false;
        if (selectedCategoryId) {
          const grp = getGroupCategory(tx);
          if (grp.id !== selectedCategoryId) return false;
        }
        if (q) {
          const hay = [tx.title, tx.category_name, tx.paid_by_name, tx.card_name]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.due_date.localeCompare(a.due_date));
  }, [expenses, reportFilter, selectedCategoryId, reportSearch, allCats]);

  const exportCsv = () => {
    const header = ['Data', 'Título', 'Categoria', 'Origem/Cartão', 'Status', 'Pago por', 'Valor'];
    const rows = filteredReportExpenses.map((tx) => {
      const grp = getGroupCategory(tx);
      const statusLabel = tx.status === 'paid' ? 'Pago' : tx.computed_status === 'overdue' ? 'Atrasada' : 'Pendente';
      return [
        formatDateBR(tx.paid_date || tx.due_date),
        `"${(tx.title || '').replace(/"/g, '""')}"`,
        `"${grp.name.replace(/"/g, '""')}"`,
        `"${(tx.card_name || 'Conta / Direto').replace(/"/g, '""')}"`,
        statusLabel,
        `"${(tx.paid_by_name || '').replace(/"/g, '""')}"`,
        getVal(tx).toFixed(2).replace('.', ','),
      ].join(';');
    });
    const csv = '\uFEFF' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-despesas-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Relatório exportado em CSV!');
  };

  if (isLoading) {
    return <div className="py-12 text-center text-xs text-muted-foreground">Carregando visualizador geral do mês...</div>;
  }

  const netProjected = Number((incomeSummary.grandTotal - paymentProgress.totalAmount).toFixed(2));

  return (
    <div className="space-y-4">
      {/* Alertas de Teto (se houver categoria >= 80% ou teto semanal estourado) */}
      {(topCategories.alerts.length > 0 ||
        (peaceHubData?.weeklySemaphore && !peaceHubData.weeklySemaphore.masked && peaceHubData.weeklySemaphore.percentage >= 80)) && (
        <Card className="border-amber-500/40 bg-amber-500/[0.06]">
          <CardContent className="p-3.5 flex flex-wrap items-center gap-2 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-bold text-amber-900 dark:text-amber-200">Atenção aos tetos:</span>
            {topCategories.alerts.map((a) => {
              const pct = Math.round((a.total / a.limit) * 100);
              return (
                <Badge key={a.id} variant={pct > 100 ? 'destructive' : 'secondary'} className="text-[11px] font-semibold">
                  {a.name}: {pct}% do teto ({formatCurrency(a.total)} / {formatCurrency(a.limit)})
                </Badge>
              );
            })}
            {peaceHubData?.weeklySemaphore && !peaceHubData.weeklySemaphore.masked && peaceHubData.weeklySemaphore.percentage >= 80 && (
              <Badge variant={peaceHubData.weeklySemaphore.percentage >= 100 ? 'destructive' : 'secondary'} className="text-[11px] font-semibold">
                Semana: {peaceHubData.weeklySemaphore.percentage}% do limite
              </Badge>
            )}
          </CardContent>
        </Card>
      )}

      {/* 0. RESUMO EXECUTIVO DO MÊS (4 KPIs) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> Proventos do Mês
            </p>
            <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCurrency(incomeSummary.grandTotal)}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              Recebido: {formatCurrency(incomeSummary.received)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
              <TrendingDown className="w-3.5 h-3.5 text-rose-600" /> Total de Despesas
            </p>
            <p className="text-lg font-bold tabular-nums">
              {formatCurrency(paymentProgress.totalAmount)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {paymentProgress.totalCount} lançamento(s) no mês
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Já Foi Pago
            </p>
            <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCurrency(paymentProgress.paidAmount)}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {paymentProgress.pctPaid}% quitado ({paymentProgress.paidCount}/{paymentProgress.totalCount})
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-primary" /> {paymentProgress.pendingAmount > 0 ? 'Falta Pagar' : 'Saldo do Mês'}
            </p>
            <p
              className={cn(
                'text-lg font-bold tabular-nums',
                paymentProgress.overdueAmount > 0
                  ? 'text-rose-600'
                  : paymentProgress.pendingAmount > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : netProjected >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600'
              )}
            >
              {formatCurrency(paymentProgress.pendingAmount > 0 ? paymentProgress.pendingAmount : netProjected)}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {paymentProgress.overdueAmount > 0
                ? `${paymentProgress.overdueCount} atrasada(s): ${formatCurrency(paymentProgress.overdueAmount)}`
                : `Saldo projetado: ${formatCurrency(netProjected)}`}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* 1. PARA ONDE FOI O DINHEIRO (CLICÁVEL PARA FILTRAR O RELATÓRIO) */}
        <Card>
          <CardHeader className="pb-2.5 pt-4 px-4 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-primary" />
                Para onde foi o dinheiro
              </CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Clique em uma categoria para filtrar o relatório abaixo
              </p>
            </div>
            {selectedCategoryId && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px]"
                onClick={() => setSelectedCategoryId(null)}
              >
                Limpar filtro
              </Button>
            )}
          </CardHeader>
          <CardContent className="px-4 pb-4 space-y-2.5">
            {topCategories.items.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Sem despesas registradas neste mês.
              </p>
            ) : (
              topCategories.items.map((cat) => {
                const sharePct =
                  topCategories.grandTotal > 0 ? Math.round((cat.total / topCategories.grandTotal) * 100) : 0;
                const hasLimit = cat.limit > 0;
                const budgetPct = hasLimit ? Math.round((cat.total / cat.limit) * 100) : sharePct;
                const barWidth = Math.min(100, budgetPct);
                const barColor = hasLimit
                  ? budgetPct > 100
                    ? '#e11d48'
                    : budgetPct >= 80
                      ? '#d97706'
                      : '#10b981'
                  : cat.color;
                const isSelected = selectedCategoryId === cat.id;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(isSelected ? null : cat.id)}
                    className={cn(
                      'w-full text-left p-2.5 rounded-xl border bg-card space-y-1.5 transition-colors cursor-pointer hover:border-primary/40',
                      isSelected && 'border-primary ring-1 ring-primary/30'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-semibold truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="font-bold tabular-nums shrink-0">{formatCurrency(cat.total)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${barWidth}%`, backgroundColor: barColor }} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>
                        {cat.count} lançamento(s) • {sharePct}% do mês • Pago: {formatCurrency(cat.paidTotal)}
                      </span>
                      {hasLimit && (
                        <span
                          className={cn(
                            'font-semibold tabular-nums',
                            budgetPct > 100 ? 'text-rose-600' : budgetPct >= 80 ? 'text-amber-600' : 'text-emerald-600'
                          )}
                        >
                          {budgetPct}% do teto ({formatCurrency(cat.limit)})
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* COLUNA DIREITA DE CONTROLES */}
        <div className="space-y-4">
          {/* 2. RITMO DE PAGAMENTO */}
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Ritmo de Pagamento
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {paymentProgress.pctPaid}%
                </span>
                <span className="text-xs text-muted-foreground font-medium">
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
                <div className="rounded-xl border border-emerald-500/25 bg-card p-2.5">
                  <p className="text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">Já Pago</p>
                  <p className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(paymentProgress.paidAmount)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-500/25 bg-card p-2.5">
                  <p className="text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">Falta Pagar</p>
                  <p className="text-sm font-bold tabular-nums text-amber-700 dark:text-amber-300">
                    {formatCurrency(paymentProgress.pendingAmount)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 3. ESTRUTURA DOS GASTOS (FIXAS VS CARTÃO VS VARIÁVEIS) */}
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-primary" />
                Composição dos Gastos do Mês
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="rounded-xl border bg-card p-2.5">
                <p className="text-[10px] font-medium text-muted-foreground flex items-center gap-1">
                  <Repeat className="w-3 h-3 text-indigo-500" /> Fixas
                </p>
                <p className="text-sm font-bold tabular-nums mt-0.5">{formatCurrency(commitmentBreakdown.fixed)}</p>
              </div>
              <div className="rounded-xl border bg-card p-2.5">
                <p className="text-[10px] font-medium text-muted-foreground flex items-center gap-1">
                  <CreditCard className="w-3 h-3 text-amber-500" /> Cartão
                </p>
                <p className="text-sm font-bold tabular-nums mt-0.5">{formatCurrency(commitmentBreakdown.card)}</p>
              </div>
              <div className="rounded-xl border bg-card p-2.5">
                <p className="text-[10px] font-medium text-muted-foreground flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-teal-500" /> Variáveis
                </p>
                <p className="text-sm font-bold tabular-nums mt-0.5">{formatCurrency(commitmentBreakdown.variable)}</p>
              </div>
            </CardContent>
          </Card>

          {/* 4. CONTROLE SEMANAL (SEG A DOM) */}
          {peaceHubData?.weeklySemaphore && !peaceHubData.weeklySemaphore.masked && (
            <Card>
              <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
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
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
                      className="h-8 px-3 text-xs"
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
                          'text-sm font-bold tabular-nums',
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

          {/* 5. PARTICIPAÇÃO NA RENDA */}
          <Card>
            <CardHeader className="pb-2.5 pt-4 px-4">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-emerald-600" />
                Participação na Renda ({formatCurrency(incomeSummary.grandTotal)})
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 space-y-3">
              {incomeSummary.byMember.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2 text-center">
                  Nenhum provento registrado neste mês.
                </p>
              ) : (
                incomeSummary.byMember.map((m) => {
                  const pct = incomeSummary.grandTotal > 0 ? Math.round((m.total / incomeSummary.grandTotal) * 100) : 0;
                  return (
                    <div key={m.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-semibold">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                          {m.name}
                        </span>
                        <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {formatCurrency(m.total)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: m.color }} />
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 6. RELATÓRIO DETALHADO DAS DESPESAS DO MÊS */}
      <Card>
        <CardHeader className="pb-3 pt-4 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-bold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-primary" />
              Relatório de Despesas ({filteredReportExpenses.length})
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              Extrato consolidado do que já foi pago e do que ainda está em aberto no mês
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={exportCsv}
            disabled={filteredReportExpenses.length === 0}
            className="h-8 text-xs gap-1.5 self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </Button>
        </CardHeader>

        <CardContent className="px-4 pb-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all', label: `Todas (${expenses.length})` },
                { key: 'paid', label: `Pagas (${paymentProgress.paidCount})` },
                { key: 'pending', label: `Em aberto (${paymentProgress.pendingCount})` },
                ...(paymentProgress.overdueCount > 0
                  ? [{ key: 'overdue', label: `Atrasadas (${paymentProgress.overdueCount})` }]
                  : []),
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setReportFilter(opt.key as any)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                    reportFilter === opt.key
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground hover:text-foreground border-border'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Buscar despesa, categoria..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          {filteredReportExpenses.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Nenhuma despesa encontrada para os filtros selecionados.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-xl border overflow-hidden">
              {filteredReportExpenses.map((tx) => {
                const grp = getGroupCategory(tx);
                const isPaid = tx.status === 'paid';
                const isOverdue = !isPaid && tx.computed_status === 'overdue';
                const val = getVal(tx);

                return (
                  <div
                    key={tx.id}
                    className="p-3 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: grp.color }} />
                        <span className="font-semibold text-sm truncate">{tx.title}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{grp.name}</span>
                        <span>•</span>
                        <span>{isPaid && tx.paid_date ? `Pago em ${formatDateBR(tx.paid_date)}` : `Venc. ${formatDateBR(tx.due_date)}`}</span>
                        {tx.card_name && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <CreditCard className="w-3 h-3" /> {tx.card_name}
                            </span>
                          </>
                        )}
                        {isPaid && tx.paid_by_name && (
                          <>
                            <span>•</span>
                            <span>Pago por {tx.paid_by_name}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] font-medium gap-1',
                          isPaid
                            ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                            : isOverdue
                              ? 'border-rose-500/40 text-rose-700 dark:text-rose-400 bg-rose-500/10'
                              : 'text-muted-foreground'
                        )}
                      >
                        {isPaid ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {isPaid ? 'Pago' : isOverdue ? 'Atrasada' : 'Em aberto'}
                      </Badge>
                      <span className="font-bold tabular-nums text-sm min-w-[85px] text-right">
                        {formatCurrency(val)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
