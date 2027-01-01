import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Layers,
  Pencil,
  PieChart,
  Repeat,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { api, Category, Transaction } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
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
    const raw = txData?.transactions || [];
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

  const topCategories = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; color: string; total: number; count: number; limit: number }
    >();
    const limitsMap = new Map((budgetsData?.budgets || []).map((b) => [b.category_id, Number(b.monthly_limit || 0)]));
    const allCats = catData?.categories || [];

    for (const tx of expenses) {
      if (!tx.category_id) continue;
      const catObj = allCats.find((c) => c.id === tx.category_id);
      const parentObj = catObj?.parent_id ? allCats.find((c) => c.id === catObj.parent_id) : null;
      const groupId = parentObj ? parentObj.id : tx.category_id;
      const groupName = parentObj ? parentObj.name : tx.category_name || 'Outros';
      const groupColor = parentObj?.color || tx.category_color || '#64748b';
      const val = getVal(tx);

      const entry = map.get(groupId) || {
        id: groupId,
        name: groupName,
        color: groupColor,
        total: 0,
        count: 0,
        limit: limitsMap.get(groupId) || 0,
      };
      entry.total = Number((entry.total + val).toFixed(2));
      entry.count += 1;
      map.set(groupId, entry);
    }

    const items = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const grandTotal = items.reduce((s, x) => s + x.total, 0);
    const alerts = items.filter((c) => c.limit > 0 && (c.total / c.limit) * 100 >= 80);
    return { items, grandTotal, alerts };
  }, [expenses, budgetsData, catData, isMemberLens, lens]);

  const paymentProgress = useMemo(() => {
    let paidAmount = 0;
    let pendingAmount = 0;
    let paidCount = 0;
    let totalCount = expenses.length;
    for (const tx of expenses) {
      const val = getVal(tx);
      if (tx.status === 'paid') {
        paidAmount += val;
        paidCount += 1;
      } else {
        pendingAmount += val;
      }
    }
    const total = paidAmount + pendingAmount;
    const pctPaid = total > 0 ? Math.round((paidAmount / total) * 100) : 0;
    return {
      paidAmount: Number(paidAmount.toFixed(2)),
      pendingAmount: Number(pendingAmount.toFixed(2)),
      paidCount,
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
    return { byMember, grandTotal, received, pending };
  }, [incomes, isMemberLens, lens]);

  if (isLoading) {
    return <div className="py-12 text-center text-xs text-muted-foreground">Carregando controles do mês...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Alertas de Teto (se houver categoria >= 80% ou teto semanal estourado) */}
      {(topCategories.alerts.length > 0 ||
        (peaceHubData?.weeklySemaphore && !peaceHubData.weeklySemaphore.masked && peaceHubData.weeklySemaphore.percentage >= 80)) && (
        <Card className="border-amber-500/40 bg-amber-500/[0.06]">
          <CardContent className="p-3.5 flex flex-wrap items-center gap-2 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-extrabold text-amber-900 dark:text-amber-200">Atenção aos tetos:</span>
            {topCategories.alerts.map((a) => {
              const pct = Math.round((a.total / a.limit) * 100);
              return (
                <Badge key={a.id} variant={pct > 100 ? 'destructive' : 'secondary'} className="text-[11px] font-bold">
                  {a.name}: {pct}% do teto ({formatCurrency(a.total)} / {formatCurrency(a.limit)})
                </Badge>
              );
            })}
            {peaceHubData?.weeklySemaphore && !peaceHubData.weeklySemaphore.masked && peaceHubData.weeklySemaphore.percentage >= 80 && (
              <Badge variant={peaceHubData.weeklySemaphore.percentage >= 100 ? 'destructive' : 'secondary'} className="text-[11px] font-bold">
                Semana: {peaceHubData.weeklySemaphore.percentage}% do limite
              </Badge>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* 1. PARA ONDE FOI O DINHEIRO */}
        <Card>
          <CardHeader className="pb-2.5 pt-4 px-4">
            <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-teal-600" />
              Para onde foi o dinheiro
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 space-y-2.5">
            {topCategories.items.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Sem despesas classificadas neste mês.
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

                return (
                  <div key={cat.id} className="p-2.5 rounded-xl border bg-muted/20 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-bold truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="font-black tabular-nums shrink-0">{formatCurrency(cat.total)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${barWidth}%`, backgroundColor: barColor }} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>{cat.count} lançamento(s) • {sharePct}% do mês</span>
                      {hasLimit && (
                        <span
                          className={cn(
                            'font-bold tabular-nums',
                            budgetPct > 100 ? 'text-rose-600' : budgetPct >= 80 ? 'text-amber-600' : 'text-emerald-600'
                          )}
                        >
                          {budgetPct}% do teto ({formatCurrency(cat.limit)})
                        </span>
                      )}
                    </div>
                  </div>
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
              <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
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
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Já Pago</p>
                  <p className="text-sm font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(paymentProgress.paidAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-500/8 border border-amber-500/20 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">Falta Pagar</p>
                  <p className="text-sm font-black tabular-nums text-amber-700 dark:text-amber-300">
                    {formatCurrency(paymentProgress.pendingAmount)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 3. CONTROLE SEMANAL (SEG A DOM) */}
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

          {/* 4. ESTRUTURA DOS GASTOS (FIXAS VS CARTÃO VS VARIÁVEIS) */}
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                Composição dos Gastos do Mês
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 grid grid-cols-3 gap-2">
              <div className="rounded-xl border bg-muted/20 p-2.5">
                <p className="text-[10px] font-bold text-muted-foreground flex items-center gap-1">
                  <Repeat className="w-3 h-3 text-indigo-500" /> Fixas
                </p>
                <p className="text-sm font-black tabular-nums mt-0.5">{formatCurrency(commitmentBreakdown.fixed)}</p>
              </div>
              <div className="rounded-xl border bg-muted/20 p-2.5">
                <p className="text-[10px] font-bold text-muted-foreground flex items-center gap-1">
                  <CreditCard className="w-3 h-3 text-amber-500" /> Cartão
                </p>
                <p className="text-sm font-black tabular-nums mt-0.5">{formatCurrency(commitmentBreakdown.card)}</p>
              </div>
              <div className="rounded-xl border bg-muted/20 p-2.5">
                <p className="text-[10px] font-bold text-muted-foreground flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-teal-500" /> Variáveis
                </p>
                <p className="text-sm font-black tabular-nums mt-0.5">{formatCurrency(commitmentBreakdown.variable)}</p>
              </div>
            </CardContent>
          </Card>

          {/* 5. PARTICIPAÇÃO NA RENDA */}
          <Card>
            <CardHeader className="pb-2.5 pt-4 px-4">
              <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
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
                        <span className="flex items-center gap-2 font-bold">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                          {m.name}
                        </span>
                        <span className="font-black tabular-nums text-emerald-700 dark:text-emerald-300">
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
    </div>
  );
}
