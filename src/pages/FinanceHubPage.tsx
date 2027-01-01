import { useState, lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Wallet,
  CreditCard,
  Scale,
  PieChart,
  ChevronLeft,
  ChevronRight,
  Home,
  Plus,
  ArrowUpCircle,
  AlertTriangle,
  Landmark,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatMonthLabel, getCurrentMonth, getInitials, shiftMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FinanceLens, FinanceSummaryResponse } from '@/lib/family-finance';
import { PageHeader } from '@/components/PageHeader';
import { FinanceCategoriesPanel } from '@/components/finance/FinanceCategoriesPanel';
import { FinanceControlsPanel } from '@/components/finance/FinanceControlsPanel';
import { OpenFinancePanel } from '@/components/finance/OpenFinancePanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const FinancePage = lazy(() => import('@/pages/FinancePage'));
const CardsPage = lazy(() => import('@/pages/CardsPage'));
const SplitsPage = lazy(() => import('@/pages/SplitsPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['contas', 'proventos', 'cartoes', 'rateio', 'controles', 'categorias', 'bancos'] as const;

export default function FinanceHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'contas';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'contas';

  const [month, setMonth] = useState(getCurrentMonth());
  const [lens, setLens] = useState<FinanceLens>('family');
  const [openSignal, setOpenSignal] = useState<{ type: 'expense' | 'income'; nonce: number } | null>(null);

  const { data: summary } = useQuery({
    queryKey: ['finance-summary', month],
    queryFn: () => api.get<FinanceSummaryResponse>(`/api/finance/summary?month=${month}`),
  });

  const totals = summary?.totals;
  const memberBalances = summary?.memberBalances || [];
  const defaultSplitMode = summary?.defaultSplitMode || 'proportional';

  const activeMember = memberBalances.find((m) => m.member_id === lens) || null;
  const lensLabel =
    lens === 'family'
      ? 'Família Unificada'
      : activeMember?.name || 'Membro';

  const effectiveFamilyIncome = totals
    ? totals.totalIncome > 0
      ? totals.totalIncome
      : totals.effectiveFamilyIncome
    : 0;

  // Dados calculados para o Card Hero "Termômetro do Mês" conforme a lente ativa
  const heroData = (() => {
    if (activeMember) {
      const inc = activeMember.effective_income;
      const sharedAmt = activeMember.shared_fair_share;
      const personalAmt = activeMember.personal_expenses;
      const totalOut = sharedAmt + personalAmt;
      const commitPct = inc > 0 ? Math.round((totalOut / inc) * 100) : 0;
      const denom = Math.max(inc, totalOut, 1);
      return {
        heroTitle: `Sobra Livre de ${activeMember.name.split(' ')[0]}`,
        heroValue: activeMember.free_balance,
        heroPositive: activeMember.free_balance >= 0,
        commitPct,
        subtitle: inc > 0
          ? `${commitPct}% da renda comprometida (${activeMember.income_share_pct}% da renda da casa)`
          : 'Cadastre a renda do membro para acompanhar o comprometimento',
        metrics: [
          {
            label: activeMember.using_base_income ? 'Renda Base' : 'Entradas',
            value: inc,
            tone: 'emerald' as const,
            hint: activeMember.using_base_income ? 'Salário cadastrado' : `Recebido: ${formatCurrency(activeMember.income_received)}`,
          },
          {
            label: 'Parte na Casa',
            value: sharedAmt,
            tone: 'indigo' as const,
            hint: `A vencer: ${formatCurrency(activeMember.shared_pending_share)}`,
          },
          {
            label: 'Gastos Pessoais',
            value: personalAmt,
            tone: 'rose' as const,
            hint: `A pagar: ${formatCurrency(activeMember.personal_pending)}`,
          },
        ],
        segments: [
          { label: 'Casa', value: sharedAmt, pct: Math.min(100, (sharedAmt / denom) * 100), color: 'bg-indigo-500' },
          { label: 'Individual', value: personalAmt, pct: Math.min(100, (personalAmt / denom) * 100), color: 'bg-rose-500' },
          {
            label: 'Livre',
            value: Math.max(0, activeMember.free_balance),
            pct: Math.max(0, (Math.max(0, activeMember.free_balance) / denom) * 100),
            color: 'bg-emerald-500',
          },
        ],
      };
    }

    if (totals) {
      const inc = effectiveFamilyIncome;
      const sharedAmt = totals.sharedExpenses;
      const personalAmt = totals.personalExpenses;
      const commitPct = inc > 0 ? Math.round((totals.totalExpenses / inc) * 100) : 0;
      const denom = Math.max(inc, totals.totalExpenses, 1);
      return {
        heroTitle: 'Saldo Projetado do Mês',
        heroValue: totals.projectedBalance,
        heroPositive: totals.projectedBalance >= 0,
        commitPct,
        subtitle: inc > 0
          ? `${commitPct}% da renda comprometida • Falta pagar ${formatCurrency(totals.pendingExpenses)}`
          : 'Cadastre proventos ou renda base para ver o termômetro',
        metrics: [
          {
            label: 'Renda Familiar',
            value: inc,
            tone: 'emerald' as const,
            hint: totals.usingBaseIncomeFallback ? 'Salários base' : `Entrou: ${formatCurrency(totals.receivedIncome)}`,
          },
          {
            label: 'Contas da Casa',
            value: sharedAmt,
            tone: 'indigo' as const,
            hint: `Individuais: ${formatCurrency(personalAmt)}`,
          },
          {
            label: 'Total Despesas',
            value: totals.totalExpenses,
            tone: 'rose' as const,
            hint: totals.overdueExpenses > 0
              ? `${formatCurrency(totals.overdueExpenses)} em atraso`
              : `A pagar: ${formatCurrency(totals.pendingExpenses)}`,
            alert: totals.overdueExpenses > 0,
          },
        ],
        segments: [
          { label: 'Casa', value: sharedAmt, pct: Math.min(100, (sharedAmt / denom) * 100), color: 'bg-indigo-500' },
          { label: 'Individual', value: personalAmt, pct: Math.min(100, (personalAmt / denom) * 100), color: 'bg-rose-500' },
          {
            label: 'Livre',
            value: Math.max(0, totals.projectedBalance),
            pct: Math.max(0, (Math.max(0, totals.projectedBalance) / denom) * 100),
            color: 'bg-emerald-500',
          },
        ],
      };
    }
    return null;
  })();

  const triggerNewTransaction = (type: 'expense' | 'income') => {
    const targetTab = type === 'income' ? 'proventos' : 'contas';
    if (activeTab !== targetTab) {
      setSearchParams({ tab: targetTab }, { replace: true });
    }
    setOpenSignal({ type, nonce: Date.now() });
  };

  return (
    <div className="min-h-screen pb-8">
      <PageHeader
        title="Finanças"
        subtitle="Visão clara do mês, contas e equilíbrio da família"
        actions={
          <div className="flex items-center gap-0.5 bg-muted/70 border rounded-xl p-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Mês anterior"
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <button
              type="button"
              onClick={() => setMonth(getCurrentMonth())}
              title="Voltar ao mês atual"
              className="text-xs font-extrabold px-2 capitalize min-w-[116px] text-center cursor-pointer hover:text-teal-600 transition-colors"
            >
              {formatMonthLabel(month)}
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Próximo mês"
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        {/* ==================== RESUMO DO MÊS (COMPACTO E LIMPO) ==================== */}
        <Card className="overflow-hidden border-border/80 shadow-xs">
          <CardContent className="p-3.5 sm:p-4 space-y-3">
            {/* Linha superior: Seletor de Lente */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border/70">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setLens('family')}
                  className={cn(
                    'touch-compact flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border',
                    lens === 'family'
                      ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                      : 'bg-muted/50 hover:bg-muted border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Família</span>
                </button>

                {memberBalances.length > 0 && <div className="h-5 w-px bg-border mx-0.5 shrink-0" />}

                {memberBalances.map((m) => {
                  const selected = lens === m.member_id;
                  return (
                    <button
                      key={m.member_id}
                      type="button"
                      onClick={() => setLens(m.member_id)}
                      className={cn(
                        'touch-compact flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl border text-xs font-bold transition-all shrink-0 cursor-pointer',
                        selected
                          ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                          : 'bg-muted/50 hover:bg-muted border-border text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <span
                        className="w-5 h-5 rounded-lg flex items-center justify-center text-white text-[9px] font-black shrink-0"
                        style={{ backgroundColor: m.color || '#0d9488' }}
                      >
                        {getInitials(m.name)}
                      </span>
                      <span className="truncate max-w-[90px]">{m.name.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Corpo compacto: Saldo + 3 Métricas planas */}
            {heroData && (
              <div className="space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {heroData.heroTitle}
                      </p>
                      <Badge
                        variant="secondary"
                        className={cn(
                          'text-[10px] font-extrabold tabular-nums',
                          heroData.commitPct >= 95
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : heroData.commitPct >= 75
                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        )}
                      >
                        {heroData.commitPct}% comprometido
                      </Badge>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <p
                        className={cn(
                          'text-2xl sm:text-3xl font-black tracking-tight tabular-nums',
                          heroData.heroPositive
                            ? 'text-foreground'
                            : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {formatCurrency(heroData.heroValue)}
                      </p>
                      {heroData.heroPositive ? (
                        <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                    </div>

                    <p className="text-[11px] text-muted-foreground">{heroData.subtitle}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 lg:min-w-[430px]">
                    {heroData.metrics.map((m) => (
                      <div
                        key={m.label}
                        className="p-2.5 rounded-xl bg-muted/35 border border-border/80 space-y-0.5"
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                          {m.label}
                        </p>
                        <p
                          className={cn(
                            'text-sm sm:text-base font-black tabular-nums leading-tight',
                            m.tone === 'emerald'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : m.tone === 'indigo'
                                ? 'text-foreground'
                                : 'text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {formatCurrency(m.value)}
                        </p>
                        <p
                          className={cn(
                            'text-[10px] truncate flex items-center gap-0.5',
                            (m as any).alert ? 'text-rose-600 font-bold' : 'text-muted-foreground'
                          )}
                        >
                          {(m as any).alert && <AlertTriangle className="w-3 h-3 shrink-0" />}
                          <span>{m.hint}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Barra Segmentada Visual fina */}
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden flex gap-0.5">
                    {heroData.segments
                      .filter((s) => s.pct > 0.5)
                      .map((seg) => (
                        <div
                          key={seg.label}
                          style={{ width: `${seg.pct}%` }}
                          className={cn('h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full', seg.color)}
                          title={`${seg.label}: ${formatCurrency(seg.value)}`}
                        />
                      ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    {heroData.segments.map((seg) => (
                      <span key={seg.label} className="inline-flex items-center gap-1.5 font-medium">
                        <span className={cn('w-2 h-2 rounded-full', seg.color)} />
                        <span>{seg.label}:</span>
                        <strong className="text-foreground tabular-nums">{formatCurrency(seg.value)}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ==================== NAVEGAÇÃO LIMPA: 4 ABAS DE OPERAÇÃO + 2 ATALHOS DE GESTÃO ==================== */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <TabsList className="flex overflow-x-auto no-scrollbar sm:inline-flex w-full md:w-auto h-auto gap-1 p-1">
              <TabsTrigger value="contas" className="gap-1.5 py-2 px-3 text-xs sm:text-sm font-bold">
                <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Contas
              </TabsTrigger>
              <TabsTrigger value="proventos" className="gap-1.5 py-2 px-3 text-xs sm:text-sm font-bold">
                <ArrowUpCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Proventos
              </TabsTrigger>
              <TabsTrigger value="cartoes" className="gap-1.5 py-2 px-3 text-xs sm:text-sm font-bold">
                <CreditCard className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Cartões
              </TabsTrigger>
              <TabsTrigger value="rateio" className="gap-1.5 py-2 px-3 text-xs sm:text-sm font-bold">
                <Scale className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Divisão
              </TabsTrigger>
              <TabsTrigger value="controles" className="gap-1.5 py-2 px-3 text-xs sm:text-sm font-bold">
                <PieChart className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Controles
              </TabsTrigger>
            </TabsList>

            {/* Atalhos de Gestão + Botão Único de Lançamento */}
            <div className="flex flex-wrap items-center gap-1.5 self-end md:self-auto">
              <button
                type="button"
                onClick={() => setSearchParams({ tab: 'categorias' }, { replace: true })}
                className={cn(
                  'touch-compact inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                  activeTab === 'categorias'
                    ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                    : 'bg-card hover:bg-muted border-border text-muted-foreground hover:text-foreground'
                )}
              >
                <PieChart className="w-3.5 h-3.5" />
                <span>Categorias &amp; Tetos</span>
              </button>
              <button
                type="button"
                onClick={() => setSearchParams({ tab: 'bancos' }, { replace: true })}
                className={cn(
                  'touch-compact inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                  activeTab === 'bancos'
                    ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                    : 'bg-card hover:bg-muted border-border text-muted-foreground hover:text-foreground'
                )}
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Open Finance</span>
              </button>
              <Button
                size="sm"
                onClick={() => triggerNewTransaction(activeTab === 'proventos' ? 'income' : 'expense')}
                className="h-9 bg-teal-600 hover:bg-teal-700 text-white gap-1.5 text-xs font-bold shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Lançamento</span>
              </Button>
            </div>
          </div>

          <TabsContent value="contas" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <FinancePage
                embedded
                mode="expense"
                controlledMonth={month}
                lens={lens}
                defaultSplitMode={defaultSplitMode}
                externalOpenSignal={openSignal?.type === 'expense' ? openSignal : null}
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="proventos" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <FinancePage
                embedded
                mode="income"
                controlledMonth={month}
                lens={lens}
                defaultSplitMode={defaultSplitMode}
                externalOpenSignal={openSignal?.type === 'income' ? openSignal : null}
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="cartoes" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <CardsPage
                embedded
                controlledMonth={month}
                onMonthChange={setMonth}
                lens={lens}
                defaultSplitMode={defaultSplitMode}
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="rateio" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <SplitsPage embedded controlledMonth={month} />
            </Suspense>
          </TabsContent>

          <TabsContent value="controles" className="mt-0">
            <FinanceControlsPanel month={month} lens={lens} />
          </TabsContent>

          <TabsContent value="categorias" className="mt-0">
            <FinanceCategoriesPanel month={month} lens={lens} lensLabel={lensLabel} />
          </TabsContent>

          <TabsContent value="bancos" className="mt-0">
            <OpenFinancePanel month={month} defaultSplitMode={defaultSplitMode} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
