import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Gauge, Save, AlertTriangle, CheckCircle2, PieChart } from 'lucide-react';
import { api, Category, Transaction } from '@/lib/api';
import { formatCurrency, formatMonthLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  filterTransactionsByLens,
  getMemberEffectiveAmount,
  type FinanceLens,
} from '@/lib/family-finance';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

interface BudgetRow {
  category_id: string;
  category_name: string;
  color: string;
  monthly_limit: number;
  spent: number;
  percentage: number;
}

export function FinanceCategoriesPanel({
  month,
  lens,
  lensLabel,
}: {
  month: string;
  lens: FinanceLens;
  lensLabel: string;
}) {
  const queryClient = useQueryClient();
  const [editingLimits, setEditingLimits] = useState<Record<string, string>>({});

  const { data: txData } = useQuery({
    queryKey: ['transactions-hub', month],
    queryFn: () => api.get<{ transactions: Transaction[] }>(`/api/transactions?month=${month}`),
  });

  const { data: budgetsData } = useQuery({
    queryKey: ['budgets', month],
    queryFn: () => api.get<{ budgets: BudgetRow[] }>(`/api/budgets?month=${month}`),
  });

  const { data: catsData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/categories'),
  });

  const saveBudgetMutation = useMutation({
    mutationFn: ({ categoryId, limit }: { categoryId: string; limit: number }) =>
      api.put(`/api/budgets/${categoryId}`, { monthly_limit: limit }),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['budgets', month] });
      setEditingLimits((prev) => {
        const next = { ...prev };
        delete next[vars.categoryId];
        return next;
      });
      toast.success('Teto mensal da categoria salvo!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const isMemberLens = lens !== 'family' && lens !== 'shared';
  const budgets = budgetsData?.budgets || [];
  const expenseCategories = (catsData?.categories || []).filter((c) => c.type === 'expense');

  // Calcula gastos por categoria respeitando a Lente ativa (na lente individual, usa a cota do membro!)
  const categoryBreakdown = useMemo(() => {
    const txs = filterTransactionsByLens(txData?.transactions || [], lens).filter(
      (t) => t.type === 'expense' && t.status !== 'cancelled'
    );
    const map = new Map<string, { id: string; name: string; color: string; spent: number; count: number }>();

    for (const tx of txs) {
      const id = tx.category_id || 'uncategorized';
      const name = tx.category_name || 'Sem categoria';
      const color = tx.category_color || '#64748b';
      const val = isMemberLens ? getMemberEffectiveAmount(tx, lens) : tx.amount;
      const cur = map.get(id) || { id, name, color, spent: 0, count: 0 };
      cur.spent = Number((cur.spent + val).toFixed(2));
      cur.count += 1;
      map.set(id, cur);
    }

    const list = Array.from(map.values()).sort((a, b) => b.spent - a.spent);
    const total = list.reduce((s, r) => s + r.spent, 0);
    return { list, total };
  }, [txData, lens, isMemberLens]);

  const budgetRows = useMemo(() => {
    const budgetMap = new Map(budgets.map((b) => [b.category_id, b]));
    return expenseCategories
      .map((c) => {
        const b = budgetMap.get(c.id);
        const lensEntry = categoryBreakdown.list.find((x) => x.id === c.id);
        const spent = lens === 'family' ? (b?.spent ?? lensEntry?.spent ?? 0) : (lensEntry?.spent ?? 0);
        const limit = b?.monthly_limit ?? 0;
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
        return {
          category_id: c.id,
          category_name: c.name,
          color: c.color || '#0d9488',
          monthly_limit: limit,
          spent,
          percentage: pct,
        };
      })
      .sort((a, b) => b.spent - a.spent || b.monthly_limit - a.monthly_limit);
  }, [expenseCategories, budgets, categoryBreakdown, lens]);

  return (
    <div className="space-y-5">
      {/* 1. PARA ONDE ESTÁ INDO O DINHEIRO (RESPEITANDO A LENTE) */}
      <Card className="border-b-[3px]">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <PieChart className="w-5 h-5 text-teal-600" />
            Distribuição de Gastos em {formatMonthLabel(month)} — {lensLabel}
          </CardTitle>
          <CardDescription>
            {isMemberLens
              ? 'Considera exatamente a parte deste membro nas contas compartilhadas + seus gastos individuais.'
              : lens === 'shared'
                ? 'Mostra somente o peso das categorias nas despesas compartilhadas da casa.'
                : 'Visão consolidada de todas as despesas da família por categoria.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {categoryBreakdown.list.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              Nenhuma despesa registrada nesta visão em {formatMonthLabel(month)}.
            </p>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.list.map((cat) => {
                const sharePct = categoryBreakdown.total > 0 ? Math.round((cat.spent / categoryBreakdown.total) * 100) : 0;
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                        <span className="font-bold">{cat.name}</span>
                        <span className="text-muted-foreground">({cat.count} lanç.)</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-extrabold">{formatCurrency(cat.spent)}</span>
                        <Badge variant="outline" className="text-[10px] font-bold w-11 justify-center">
                          {sharePct}%
                        </Badge>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${sharePct}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. TETOS DE ORÇAMENTO POR CATEGORIA */}
      <Card className="border-b-[3px]">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Gauge className="w-5 h-5 text-indigo-600" />
            Tetos Mensais da Casa por Categoria
          </CardTitle>
          <CardDescription>
            Defina um limite mensal para categorias críticas (Mercado, Delivery, Lazer, Transporte) e acompanhe em tempo real
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {budgetRows.map((b) => {
              const over = b.monthly_limit > 0 && b.spent > b.monthly_limit;
              const warn = b.monthly_limit > 0 && !over && b.percentage >= 80;
              const draft = editingLimits[b.category_id];
              return (
                <div
                  key={b.category_id}
                  className={cn(
                    'p-3.5 rounded-xl border bg-card space-y-2.5',
                    over && 'border-rose-500/45 bg-rose-500/[0.04]',
                    warn && 'border-amber-500/45 bg-amber-500/[0.03]'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                      <span className="text-sm font-extrabold truncate">{b.category_name}</span>
                    </div>
                    {b.monthly_limit > 0 ? (
                      <Badge
                        className={cn(
                          'text-[10px] font-bold gap-1 shrink-0',
                          over
                            ? 'bg-rose-600 text-white'
                            : warn
                              ? 'bg-amber-500 text-amber-950'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        )}
                      >
                        {over ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                        {b.percentage}%
                      </Badge>
                    ) : (
                      <span className="text-[10px] text-muted-foreground font-semibold">Sem teto</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span>
                      Gasto: <strong className={over ? 'text-rose-600' : ''}>{formatCurrency(b.spent)}</strong>
                    </span>
                    {b.monthly_limit > 0 && (
                      <span className="text-muted-foreground">
                        {over
                          ? `Estourou ${formatCurrency(b.spent - b.monthly_limit)}`
                          : `Restam ${formatCurrency(b.monthly_limit - b.spent)}`}
                      </span>
                    )}
                  </div>

                  {b.monthly_limit > 0 && (
                    <Progress value={Math.min(100, b.percentage)} className="h-2" />
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <Input
                      type="number"
                      step="50"
                      min="0"
                      placeholder="Teto mensal (R$)"
                      className="h-8 text-xs"
                      value={draft !== undefined ? draft : b.monthly_limit > 0 ? String(b.monthly_limit) : ''}
                      onChange={(e) => setEditingLimits((p) => ({ ...p, [b.category_id]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1 shrink-0 font-bold"
                      disabled={draft === undefined || saveBudgetMutation.isPending}
                      onClick={() =>
                        saveBudgetMutation.mutate({
                          categoryId: b.category_id,
                          limit: Number(draft || 0),
                        })
                      }
                    >
                      <Save className="w-3.5 h-3.5" /> Salvar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
