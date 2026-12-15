import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Gauge,
  Save,
  AlertTriangle,
  CheckCircle2,
  PieChart,
  Plus,
  Pencil,
  Trash2,
  ArrowUpCircle,
  Wallet,
  Tag,
  ChevronDown,
  ChevronRight,
  FolderTree,
} from 'lucide-react';
import { api, Category, Transaction } from '@/lib/api';
import { formatCurrency, formatMonthLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import {
  filterTransactionsByLens,
  getMemberEffectiveAmount,
  type FinanceLens,
} from '@/lib/family-finance';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const CAT_COLORS = [
  '#0d9488',
  '#16a34a',
  '#0284c7',
  '#4f46e5',
  '#7c3aed',
  '#db2777',
  '#dc2626',
  '#ea580c',
  '#d97706',
  '#64748b',
];

interface BudgetRow {
  category_id: string;
  category_name: string;
  parent_id?: string | null;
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
  const confirmDialog = useConfirm();
  const [section, setSection] = useState<'expense' | 'income'>('expense');
  const [editingLimits, setEditingLimits] = useState<Record<string, string>>({});
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [expandedDistGroups, setExpandedDistGroups] = useState<Record<string, boolean>>({});

  // Modal Criar / Editar Categoria ou Subcategoria
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catForm, setCatForm] = useState({
    name: '',
    type: 'expense' as 'expense' | 'income',
    parent_id: '',
    color: '#0d9488',
    monthly_limit: '',
  });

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
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      setEditingLimits((prev) => {
        const next = { ...prev };
        delete next[vars.categoryId];
        return next;
      });
      toast.success('Limite mensal salvo!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const saveCategoryMutation = useMutation({
    mutationFn: async () => {
      const parentVal = catForm.type === 'expense' && catForm.parent_id ? catForm.parent_id : null;
      if (editingCat) {
        await api.put(`/api/categories/${editingCat.id}`, {
          name: catForm.name.trim(),
          parent_id: parentVal,
          color: catForm.color,
        });
        if (editingCat.type === 'expense' && catForm.monthly_limit !== '') {
          await api.put(`/api/budgets/${editingCat.id}`, {
            monthly_limit: Math.max(0, Number(catForm.monthly_limit || 0)),
          });
        }
        return;
      }
      const res = await api.post<{ category: Category }>('/api/categories', {
        name: catForm.name.trim(),
        type: catForm.type,
        parent_id: parentVal,
        color: catForm.color,
      });
      if (catForm.type === 'expense' && Number(catForm.monthly_limit || 0) > 0 && res?.category?.id) {
        await api.put(`/api/budgets/${res.category.id}`, {
          monthly_limit: Number(catForm.monthly_limit),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['budgets', month] });
      queryClient.invalidateQueries({ queryKey: ['transactions-hub', month] });
      toast.success(editingCat ? 'Categoria atualizada!' : 'Categoria criada!');
      setCatModalOpen(false);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar categoria.'),
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/categories/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['budgets', month] });
      toast.success('Categoria removida.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const isMemberLens = lens !== 'family' && lens !== 'shared';
  const budgets = budgetsData?.budgets || [];
  const allCategories = catsData?.categories || [];
  const expenseCategories = allCategories.filter((c) => c.type === 'expense');
  const incomeCategories = allCategories.filter((c) => c.type === 'income');

  const expenseParentGroups = useMemo(
    () => expenseCategories.filter((c) => !c.parent_id),
    [expenseCategories]
  );

  const catById = useMemo(() => {
    const m = new Map<string, Category>();
    for (const c of allCategories) m.set(c.id, c);
    return m;
  }, [allCategories]);

  // Calcula gastos por categoria individual e agrupado por Grupo Principal (respeitando a Lente ativa)
  const { spentByCatId, groupedExpenseDist, incomeBreakdown } = useMemo(() => {
    const txs = filterTransactionsByLens(txData?.transactions || [], lens).filter(
      (t) => t.status !== 'cancelled'
    );
    const expDirect = new Map<string, { total: number; count: number }>();
    const incMap = new Map<string, { id: string; name: string; color: string; total: number; count: number }>();

    for (const tx of txs) {
      const cid = tx.category_id || 'uncategorized';
      const val = tx.type === 'expense' && isMemberLens ? getMemberEffectiveAmount(tx, lens) : tx.amount;

      if (tx.type === 'income') {
        const cur = incMap.get(cid) || {
          id: cid,
          name: tx.category_name || 'Sem categoria',
          color: tx.category_color || '#16a34a',
          total: 0,
          count: 0,
        };
        cur.total = Number((cur.total + val).toFixed(2));
        cur.count += 1;
        incMap.set(cid, cur);
      } else {
        const cur = expDirect.get(cid) || { total: 0, count: 0 };
        cur.total = Number((cur.total + val).toFixed(2));
        cur.count += 1;
        expDirect.set(cid, cur);
      }
    }

    // Agrupa despesas por Grupo Principal
    const groupDistMap = new Map<
      string,
      {
        id: string;
        name: string;
        color: string;
        total: number;
        count: number;
        subs: Array<{ id: string; name: string; color: string; total: number; count: number }>;
      }
    >();

    for (const [cid, stats] of expDirect.entries()) {
      const cat = catById.get(cid);
      const parent = cat?.parent_id ? catById.get(cat.parent_id) : null;
      const groupId = parent ? parent.id : cid;
      const groupName = parent ? parent.name : cat?.name || 'Sem categoria';
      const groupColor = parent ? parent.color : cat?.color || '#64748b';

      const grp = groupDistMap.get(groupId) || {
        id: groupId,
        name: groupName,
        color: groupColor,
        total: 0,
        count: 0,
        subs: [],
      };
      grp.total = Number((grp.total + stats.total).toFixed(2));
      grp.count += stats.count;
      if (parent && cat) {
        grp.subs.push({
          id: cat.id,
          name: cat.name,
          color: cat.color || groupColor,
          total: stats.total,
          count: stats.count,
        });
      }
      groupDistMap.set(groupId, grp);
    }

    const groupList = Array.from(groupDistMap.values())
      .map((g) => ({ ...g, subs: g.subs.sort((a, b) => b.total - a.total) }))
      .sort((a, b) => b.total - a.total);
    const totalExp = groupList.reduce((s, r) => s + r.total, 0);

    const incList = Array.from(incMap.values()).sort((a, b) => b.total - a.total);
    const totalInc = incList.reduce((s, r) => s + r.total, 0);

    return {
      spentByCatId: expDirect,
      groupedExpenseDist: { list: groupList, total: totalExp },
      incomeBreakdown: { list: incList, total: totalInc },
    };
  }, [txData, lens, isMemberLens, catById]);

  // Monta a árvore completa dos 10 Grupos Principais + suas Subcategorias com limites e gastos
  const hierarchyGroups = useMemo(() => {
    const budgetMap = new Map(budgets.map((b) => [b.category_id, b]));
    const subsByParent = new Map<string, Category[]>();
    for (const c of expenseCategories) {
      if (c.parent_id) {
        const arr = subsByParent.get(c.parent_id) || [];
        arr.push(c);
        subsByParent.set(c.parent_id, arr);
      }
    }

    return expenseParentGroups
      .map((grp) => {
        const subs = (subsByParent.get(grp.id) || []).map((sub) => {
          const b = budgetMap.get(sub.id);
          const direct = spentByCatId.get(sub.id)?.total ?? 0;
          const spent = lens === 'family' ? (b?.spent ?? direct) : direct;
          const limit = b?.monthly_limit ?? 0;
          const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
          return { category: sub, spent, monthly_limit: limit, percentage: pct };
        });

        const grpBudget = budgetMap.get(grp.id);
        const directGrpSpent = spentByCatId.get(grp.id)?.total ?? 0;
        const subsSpentSum = subs.reduce((s, x) => s + x.spent, 0);
        const totalSpent = lens === 'family'
          ? (grpBudget?.spent ?? Number((directGrpSpent + subsSpentSum).toFixed(2)))
          : Number((directGrpSpent + subsSpentSum).toFixed(2));
        const limit = grpBudget?.monthly_limit ?? 0;
        const pct = limit > 0 ? Math.round((totalSpent / limit) * 100) : 0;

        return {
          category: grp,
          spent: totalSpent,
          monthly_limit: limit,
          percentage: pct,
          subs: subs.sort((a, b) => b.spent - a.spent || a.category.name.localeCompare(b.category.name)),
        };
      })
      .sort((a, b) => b.spent - a.spent || b.monthly_limit - a.monthly_limit || a.category.name.localeCompare(b.category.name));
  }, [expenseParentGroups, expenseCategories, budgets, spentByCatId, lens]);

  const incomeRows = useMemo(() => {
    return incomeCategories
      .map((c) => {
        const entry = incomeBreakdown.list.find((x) => x.id === c.id);
        const total = entry?.total ?? 0;
        const count = entry?.count ?? 0;
        const pct = incomeBreakdown.total > 0 ? Math.round((total / incomeBreakdown.total) * 100) : 0;
        return { category: c, total, count, pct };
      })
      .sort((a, b) => b.total - a.total || a.category.name.localeCompare(b.category.name));
  }, [incomeCategories, incomeBreakdown]);

  const openCreateCategory = (type: 'expense' | 'income', parentId = '') => {
    setEditingCat(null);
    const parentColor = parentId ? catById.get(parentId)?.color : undefined;
    setCatForm({
      name: '',
      type,
      parent_id: parentId,
      color: parentColor || (type === 'income' ? '#16a34a' : '#0d9488'),
      monthly_limit: '',
    });
    setCatModalOpen(true);
  };

  const openEditCategory = (c: Category, currentLimit?: number) => {
    setEditingCat(c);
    setCatForm({
      name: c.name,
      type: c.type,
      parent_id: c.parent_id || '',
      color: c.color || '#0d9488',
      monthly_limit: currentLimit ? String(currentLimit) : '',
    });
    setCatModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* BARRA DA CENTRAL ÚNICA DE CATEGORIAS */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card/85 border rounded-2xl p-3">
        <div className="inline-flex rounded-xl bg-muted/60 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSection('expense')}
            className={cn(
              'touch-compact px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer',
              section === 'expense'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Wallet className="w-3.5 h-3.5" /> Contas ({expenseParentGroups.length} grupos)
          </button>
          <button
            type="button"
            onClick={() => setSection('income')}
            className={cn(
              'touch-compact px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer',
              section === 'income'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <ArrowUpCircle className="w-3.5 h-3.5" /> Proventos ({incomeCategories.length})
          </button>
        </div>

        <Button
          size="sm"
          onClick={() => openCreateCategory(section)}
          className={cn(
            'h-9 text-xs font-bold text-white gap-1.5',
            section === 'income'
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : 'bg-teal-600 hover:bg-teal-700'
          )}
        >
          <Plus className="w-4 h-4" />
          {section === 'income' ? 'Nova Categoria de Provento' : 'Novo Grupo / Subcategoria'}
        </Button>
      </div>

      {/* 1. DISTRIBUIÇÃO INTEGRADA NO MÊS (AGRUPADA POR GRUPO PRINCIPAL, EXPANSÍVEL) */}
      <Card className="border-b-[3px]">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <PieChart className="w-5 h-5 text-teal-600" />
            {section === 'expense'
              ? `Distribuição por Grupo em ${formatMonthLabel(month)} — ${lensLabel}`
              : `Fontes de Proventos em ${formatMonthLabel(month)} — ${lensLabel}`}
          </CardTitle>
          <CardDescription>
            {section === 'expense'
              ? 'Agrupado por Categoria Principal. Clique em qualquer grupo com subcategorias para ver o detalhamento.'
              : 'Resumo unificado de todas as entradas e salários por categoria.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {section === 'expense' ? (
            groupedExpenseDist.list.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                Nenhuma despesa registrada nesta visão em {formatMonthLabel(month)}.
              </p>
            ) : (
              <div className="space-y-3">
                {groupedExpenseDist.list.map((grp) => {
                  const sharePct =
                    groupedExpenseDist.total > 0 ? Math.round((grp.total / groupedExpenseDist.total) * 100) : 0;
                  const isOpen = Boolean(expandedDistGroups[grp.id]);
                  return (
                    <div key={grp.id} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          grp.subs.length > 0 &&
                          setExpandedDistGroups((p) => ({ ...p, [grp.id]: !p[grp.id] }))
                        }
                        className="touch-compact w-full text-left space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            {grp.subs.length > 0 ? (
                              isOpen ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                            ) : (
                              <span className="w-3.5" />
                            )}
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: grp.color }} />
                            <span className="font-bold truncate">{grp.name}</span>
                            <span className="text-muted-foreground shrink-0">({grp.count} lanç.)</span>
                          </div>
                          <div className="flex items-center gap-2 tabular-nums shrink-0">
                            <span className="font-extrabold">{formatCurrency(grp.total)}</span>
                            <Badge variant="outline" className="text-[10px] font-bold w-11 justify-center">
                              {sharePct}%
                            </Badge>
                          </div>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${Math.min(100, sharePct)}%`, backgroundColor: grp.color }}
                          />
                        </div>
                      </button>

                      {isOpen && grp.subs.length > 0 && (
                        <div className="pl-7 space-y-1 pt-1">
                          {grp.subs.map((sub) => (
                            <div key={sub.id} className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
                                <span className="font-medium text-foreground">{sub.name}</span>
                                <span>({sub.count})</span>
                              </span>
                              <span className="font-bold tabular-nums text-foreground">{formatCurrency(sub.total)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : incomeBreakdown.list.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              Nenhum provento registrado nesta visão em {formatMonthLabel(month)}.
            </p>
          ) : (
            <div className="space-y-3">
              {incomeBreakdown.list.map((cat) => {
                const sharePct =
                  incomeBreakdown.total > 0 ? Math.round((cat.total / incomeBreakdown.total) * 100) : 0;
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                        <span className="font-bold">{cat.name}</span>
                        <span className="text-muted-foreground">({cat.count} lanç.)</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-extrabold">{formatCurrency(cat.total)}</span>
                        <Badge variant="outline" className="text-[10px] font-bold w-11 justify-center">
                          {sharePct}%
                        </Badge>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.min(100, sharePct)}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. GESTÃO HIERÁRQUICA DE GRUPOS + SUBCATEGORIAS + LIMITES */}
      {section === 'expense' ? (
        <Card className="border-b-[3px]">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FolderTree className="w-5 h-5 text-amber-600" />
              Grupos Principais, Subcategorias &amp; Limites Mensais
            </CardTitle>
            <CardDescription>
              O limite definido no <strong>Grupo Principal</strong> soma automaticamente todas as suas subcategorias. Expanda um grupo para ver ou limitar subcategorias individuais.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {hierarchyGroups.map((grp) => {
              const draft = editingLimits[grp.category.id];
              const isDirty = draft !== undefined;
              const isOver = grp.monthly_limit > 0 && grp.percentage >= 100;
              const isWarn = grp.monthly_limit > 0 && grp.percentage >= 80 && grp.percentage < 100;
              const isOk = grp.monthly_limit > 0 && grp.percentage < 80;
              const isExpanded = Boolean(expandedGroups[grp.category.id]);

              return (
                <div
                  key={grp.category.id}
                  className={cn(
                    'rounded-2xl border overflow-hidden transition-colors flex flex-col justify-between',
                    isOver
                      ? 'border-rose-500/45 bg-rose-500/[0.03]'
                      : isWarn
                        ? 'border-amber-500/45 bg-amber-500/[0.03]'
                        : 'bg-card'
                  )}
                >
                  <div className="p-3.5 space-y-2.5">
                    {/* Cabeçalho do Grupo */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedGroups((p) => ({ ...p, [grp.category.id]: !p[grp.category.id] }))}
                        className="touch-compact flex items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                        )}
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: grp.category.color }} />
                        <span className="text-sm font-extrabold truncate">{grp.category.name}</span>
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          {grp.subs.length}
                        </Badge>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {isOver && (
                          <Badge variant="destructive" className="text-[10px] gap-1">
                            <AlertTriangle className="w-3 h-3" /> {grp.percentage}%
                          </Badge>
                        )}
                        {isWarn && (
                          <Badge className="bg-amber-500 text-white text-[10px] gap-1">
                            <AlertTriangle className="w-3 h-3" /> {grp.percentage}%
                          </Badge>
                        )}
                        {isOk && (
                          <Badge className="bg-emerald-600 text-white text-[10px] gap-1">
                            <CheckCircle2 className="w-3 h-3" /> {grp.percentage}%
                          </Badge>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-teal-600"
                          title={`Adicionar subcategoria em ${grp.category.name}`}
                          onClick={() => openCreateCategory('expense', grp.category.id)}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground"
                          title="Editar grupo"
                          onClick={() => openEditCategory(grp.category, grp.monthly_limit)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Prévia compacta das subcategorias quando recolhido */}
                    {!isExpanded && grp.subs.length > 0 && (
                      <p className="text-[11px] text-muted-foreground line-clamp-1 pl-6">
                        {grp.subs.map((s) => s.category.name).join(' • ')}
                      </p>
                    )}

                    {/* Barra de Limite do Grupo */}
                    {grp.monthly_limit > 0 ? (
                      <div className="space-y-1">
                        <Progress value={Math.min(100, grp.percentage)} className="h-2" />
                        <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
                          <span>
                            Gasto do grupo: <strong className="text-foreground">{formatCurrency(grp.spent)}</strong>
                          </span>
                          <span>
                            Limite: <strong className="text-foreground">{formatCurrency(grp.monthly_limit)}</strong>
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground tabular-nums pl-6">
                        Gasto no mês: <strong className="text-foreground">{formatCurrency(grp.spent)}</strong> • Sem limite no grupo
                      </p>
                    )}

                    {/* Input rápido de Limite do Grupo */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <Input
                        type="number"
                        step="10"
                        min="0"
                        className="h-8 text-xs tabular-nums"
                        placeholder="Limite mensal do grupo (R$)"
                        value={isDirty ? draft : grp.monthly_limit ? String(grp.monthly_limit) : ''}
                        onChange={(e) =>
                          setEditingLimits((prev) => ({ ...prev, [grp.category.id]: e.target.value }))
                        }
                      />
                      <Button
                        size="sm"
                        variant={isDirty ? 'default' : 'outline'}
                        disabled={!isDirty || saveBudgetMutation.isPending}
                        onClick={() =>
                          saveBudgetMutation.mutate({
                            categoryId: grp.category.id,
                            limit: Math.max(0, Number(draft || 0)),
                          })
                        }
                        className={cn(
                          'h-8 px-2.5 text-xs font-bold gap-1 shrink-0',
                          isDirty && 'bg-teal-600 hover:bg-teal-700 text-white'
                        )}
                      >
                        <Save className="w-3.5 h-3.5" /> Salvar
                      </Button>
                    </div>
                  </div>

                  {/* SUBCATEGORIAS EXPANDIDAS */}
                  {isExpanded && (
                    <div className="border-t bg-muted/20 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                          Subcategorias ({grp.subs.length})
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[11px] font-bold text-teal-600 gap-1 px-2"
                          onClick={() => openCreateCategory('expense', grp.category.id)}
                        >
                          <Plus className="w-3 h-3" /> Subcategoria
                        </Button>
                      </div>

                      {grp.subs.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground text-center py-2">
                          Nenhuma subcategoria neste grupo.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {grp.subs.map((sub) => {
                            const subDraft = editingLimits[sub.category.id];
                            const subDirty = subDraft !== undefined;
                            return (
                              <div
                                key={sub.category.id}
                                className="p-2 rounded-xl border bg-background flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: sub.category.color }}
                                  />
                                  <div className="min-w-0">
                                    <p className="font-bold truncate leading-tight">{sub.category.name}</p>
                                    <p className="text-[10px] text-muted-foreground tabular-nums">
                                      Gasto: <strong>{formatCurrency(sub.spent)}</strong>
                                      {sub.monthly_limit > 0 && ` / Limite ${formatCurrency(sub.monthly_limit)} (${sub.percentage}%)`}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <Input
                                    type="number"
                                    step="10"
                                    min="0"
                                    placeholder="Limite"
                                    className="w-20 h-7 text-[11px] tabular-nums px-2"
                                    value={subDirty ? subDraft : sub.monthly_limit ? String(sub.monthly_limit) : ''}
                                    onChange={(e) =>
                                      setEditingLimits((prev) => ({ ...prev, [sub.category.id]: e.target.value }))
                                    }
                                  />
                                  {subDirty && (
                                    <Button
                                      size="icon"
                                      className="h-7 w-7 bg-teal-600 hover:bg-teal-700 text-white"
                                      onClick={() =>
                                        saveBudgetMutation.mutate({
                                          categoryId: sub.category.id,
                                          limit: Math.max(0, Number(subDraft || 0)),
                                        })
                                      }
                                      title="Salvar limite"
                                    >
                                      <Save className="w-3 h-3" />
                                    </Button>
                                  )}
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-muted-foreground"
                                    onClick={() => openEditCategory(sub.category, sub.monthly_limit)}
                                    title="Editar"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </Button>
                                  {!sub.category.is_default && (
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-destructive"
                                      onClick={async () => {
                                        if (
                                          await confirmDialog({
                                            title: `Excluir "${sub.category.name}"?`,
                                            confirmText: 'Excluir',
                                            variant: 'destructive',
                                          })
                                        ) {
                                          deleteCategoryMutation.mutate(sub.category.id);
                                        }
                                      }}
                                      title="Excluir"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-b-[3px]">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Tag className="w-5 h-5 text-emerald-600" />
              Categorias de Proventos / Entradas ({incomeRows.length})
            </CardTitle>
            <CardDescription>
              Organize salários, freelances, aluguéis recebidos, reembolsos e rendimentos da família em um só lugar.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {incomeRows.map(({ category, total, count, pct }) => (
              <div
                key={category.id}
                className="p-3.5 rounded-2xl border bg-card flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: category.color || '#16a34a' }} />
                    <span className="text-sm font-extrabold truncate">{category.name}</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground"
                      title="Editar nome/cor"
                      onClick={() => openEditCategory(category)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    {!category.is_default && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        title="Excluir categoria"
                        onClick={async () => {
                          if (
                            await confirmDialog({
                              title: `Excluir categoria "${category.name}"?`,
                              confirmText: 'Excluir',
                              variant: 'destructive',
                            })
                          ) {
                            deleteCategoryMutation.mutate(category.id);
                          }
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex items-baseline justify-between text-xs tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400 font-black text-base">
                    {formatCurrency(total)}
                  </span>
                  <span className="text-muted-foreground">
                    {count} lanç. {pct > 0 ? `• ${pct}%` : ''}
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* MODAL CRIAR / EDITAR CATEGORIA OU SUBCATEGORIA */}
      <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCat
                ? 'Editar Categoria'
                : catForm.parent_id
                  ? `Nova Subcategoria em "${catById.get(catForm.parent_id)?.name}"`
                  : catForm.type === 'income'
                    ? 'Nova Categoria de Provento'
                    : 'Novo Grupo / Categoria'}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (catForm.name.trim()) saveCategoryMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Nome *</Label>
              <Input
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                placeholder={
                  catForm.type === 'income'
                    ? 'Ex: Salário, Freelance, Aluguel, Dividendos'
                    : catForm.parent_id
                      ? 'Ex: Barbearia, Pedágio, Material Escolar'
                      : 'Ex: Moradia, Esportes, Hobbies'
                }
                required
                autoFocus
              />
            </div>

            {catForm.type === 'expense' && (
              <div className="space-y-1.5">
                <Label>Grupo Principal (opcional)</Label>
                <Select
                  value={catForm.parent_id || 'root'}
                  onValueChange={(v) => setCatForm({ ...catForm, parent_id: v === 'root' ? '' : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="root">Nenhum (é um Grupo Principal)</SelectItem>
                    {expenseParentGroups
                      .filter((g) => g.id !== editingCat?.id)
                      .map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          Dentro de: {g.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {catForm.type === 'expense' && (
              <div className="space-y-1.5">
                <Label>Limite Mensal (R$ — opcional)</Label>
                <Input
                  type="number"
                  step="10"
                  min="0"
                  value={catForm.monthly_limit}
                  onChange={(e) => setCatForm({ ...catForm, monthly_limit: e.target.value })}
                  placeholder="Ex: 500 (deixe vazio se não quiser limite)"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Cor de Identificação</Label>
              <div className="flex flex-wrap gap-2">
                {CAT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCatForm({ ...catForm, color: c })}
                    className={cn(
                      'touch-compact w-7 h-7 rounded-full border-2 transition-transform cursor-pointer',
                      catForm.color === c ? 'border-foreground scale-110' : 'border-transparent'
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCatModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saveCategoryMutation.isPending}
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
              >
                {editingCat ? 'Salvar Alterações' : 'Criar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
