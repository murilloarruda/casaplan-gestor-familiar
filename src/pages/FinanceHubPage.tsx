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
  Handshake,
  Plus,
  ArrowUpCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Landmark,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatMonthLabel, getCurrentMonth, getInitials, shiftMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FinanceLens, FinanceSummaryResponse } from '@/lib/family-finance';
import { PageHeader } from '@/components/PageHeader';
import { FinanceCategoriesPanel } from '@/components/finance/FinanceCategoriesPanel';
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

const VALID_TABS = ['contas', 'proventos', 'cartoes', 'rateio', 'categorias', 'bancos'] as const;

export default function FinanceHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'contas';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'contas';

  const [month, setMonth] = useState(getCurrentMonth());
  const [lens, setLens] = useState<FinanceLens>('family');

  const { data: summary } = useQuery({
    queryKey: ['finance-summary', month],
    queryFn: () => api.get<FinanceSummaryResponse>(`/api/finance/summary?month=${month}`),
  });

  const totals = summary?.totals;
  const memberBalances = summary?.memberBalances || [];
  const transfers = summary?.settlementTransfers || [];
  const defaultSplitMode = summary?.defaultSplitMode || 'proportional';

  const activeMember = memberBalances.find((m) => m.member_id === lens) || null;
  const lensLabel =
    lens === 'family'
      ? 'Família Unificada'
      : lens === 'shared'
        ? 'Contas Compartilhadas da Casa'
        : activeMember?.name || 'Membro';

  const effectiveFamilyIncome = totals
    ? totals.totalIncome > 0
      ? totals.totalIncome
      : totals.effectiveFamilyIncome
    : 0;
  const familyCommitmentPct =
    effectiveFamilyIncome > 0 && totals
      ? Math.round((totals.totalExpenses / effectiveFamilyIncome) * 100)
      : 0;

  return (
    <div className="min-h-screen pb-8">
      <PageHeader
        title="Finanças da Família"
        subtitle="Equilíbrio mensal, visão unificada ou por membro, faturas agrupadas, divisão justa e tetos por categoria"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {/* SELETOR ÚNICO DE MÊS PARA TODO O HUB */}
            <div className="flex items-center gap-0.5 bg-muted/70 border rounded-xl p-0.5">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, -1))}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <button
                type="button"
                onClick={() => setMonth(getCurrentMonth())}
                title="Voltar ao mês atual"
                className="text-xs font-extrabold px-2 capitalize min-w-[118px] text-center cursor-pointer hover:text-teal-600 transition-colors"
              >
                {formatMonthLabel(month)}
              </button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, 1))}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {/* ==================== SELETOR DE LENTE FAMILIAR (UNIFICADA vs. COMPARTILHADAS vs. INDIVIDUAL) ==================== */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setLens('family')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-extrabold transition-all shrink-0 cursor-pointer',
              lens === 'family'
                ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                : 'bg-card hover:bg-muted border-border text-foreground'
            )}
          >
            <Home className="w-4 h-4" />
            <span>Família Unificada</span>
          </button>

          <button
            type="button"
            onClick={() => setLens('shared')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-extrabold transition-all shrink-0 cursor-pointer',
              lens === 'shared'
                ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                : 'bg-card hover:bg-muted border-border text-foreground'
            )}
          >
            <Handshake className="w-4 h-4" />
            <span>Só Contas da Casa</span>
          </button>

          <div className="h-6 w-px bg-border mx-0.5 shrink-0" />

          {memberBalances.map((m) => {
            const selected = lens === m.member_id;
            return (
              <button
                key={m.member_id}
                type="button"
                onClick={() => setLens(m.member_id)}
                className={cn(
                  'flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-2xl border transition-all shrink-0 cursor-pointer',
                  selected
                    ? 'bg-card border-teal-500 border-b-[3px] shadow-sm ring-1 ring-teal-500/25'
                    : 'bg-card/70 hover:bg-card border-border/80 opacity-85 hover:opacity-100'
                )}
              >
                <div
                  className="w-7 h-7 rounded-xl flex items-center justify-center text-white text-[10px] font-black shrink-0"
                  style={{ backgroundColor: m.color || '#0d9488' }}
                >
                  {getInitials(m.name)}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs font-extrabold text-foreground truncate max-w-[110px]">{m.name}</p>
                  <p className="text-[10px] text-muted-foreground tabular-nums">
                    Sobra {formatCurrency(m.free_balance)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* ==================== PAINEL EXECUTIVO DINÂMICO CONFORME A LENTE ==================== */}
        {activeMember ? (
          /* LENTE INDIVIDUAL DO MEMBRO */
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="border-b-[3px] border-b-emerald-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Renda de {activeMember.name.split(' ')[0]}
                  </p>
                  <p className="text-xl sm:text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(activeMember.effective_income)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {activeMember.using_base_income
                      ? `Salário base • ${activeMember.income_share_pct}% da casa`
                      : `Recebido: ${formatCurrency(activeMember.income_received)} • ${activeMember.income_share_pct}% da casa`}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-b-[3px] border-b-indigo-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Parte nas Contas da Casa
                  </p>
                  <p className="text-xl sm:text-2xl font-black tabular-nums text-indigo-700 dark:text-indigo-300 mt-0.5">
                    {formatCurrency(activeMember.shared_fair_share)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    A vencer: {formatCurrency(activeMember.shared_pending_share)}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-b-[3px] border-b-rose-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Gastos Individuais
                  </p>
                  <p className="text-xl sm:text-2xl font-black tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                    {formatCurrency(activeMember.personal_expenses)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    A pagar: {formatCurrency(activeMember.personal_pending)}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-b-[3px] border-b-teal-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Sobra Livre Pessoal
                  </p>
                  <p
                    className={cn(
                      'text-xl sm:text-2xl font-black tabular-nums mt-0.5',
                      activeMember.free_balance >= 0 ? 'text-teal-700 dark:text-teal-300' : 'text-rose-600'
                    )}
                  >
                    {formatCurrency(activeMember.free_balance)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {activeMember.effective_income > 0
                      ? `${Math.round((activeMember.total_responsibility / activeMember.effective_income) * 100)}% da renda comprometida`
                      : 'Cadastre a renda p/ ver %'}
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : lens === 'shared' && totals ? (
          /* LENTE SÓ CONTAS COMPARTILHADAS DA CASA */
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card className="border-b-[3px] border-b-indigo-600/45">
              <CardContent className="p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Custo Total Coletivo da Casa
                </p>
                <p className="text-2xl font-black tabular-nums text-indigo-700 dark:text-indigo-300 mt-0.5">
                  {formatCurrency(totals.sharedExpenses)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Regra padrão: {defaultSplitMode === 'proportional' ? 'Proporcional à renda' : 'Igualitário 50/50'}
                </p>
              </CardContent>
            </Card>
            <Card className="border-b-[3px] border-b-emerald-600/45">
              <CardContent className="p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Já Pago da Casa</p>
                <p className="text-2xl font-black tabular-nums text-emerald-600 mt-0.5">
                  {formatCurrency(totals.sharedPaidExpenses)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Falta pagar: {formatCurrency(totals.sharedPendingExpenses)}
                </p>
              </CardContent>
            </Card>
            <Card className="border-b-[3px] border-b-teal-600/45">
              <CardContent className="p-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Divisão Justa por Membro
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {memberBalances.map((m) => (
                    <Badge key={m.member_id} variant="secondary" className="text-xs font-bold tabular-nums">
                      {m.name.split(' ')[0]}: {formatCurrency(m.shared_fair_share)}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : totals ? (
          /* LENTE FAMÍLIA UNIFICADA */
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="border-b-[3px] border-b-emerald-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Renda Familiar
                  </p>
                  <p className="text-xl sm:text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(effectiveFamilyIncome)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {totals.usingBaseIncomeFallback
                      ? 'Baseado nos salários cadastrados'
                      : `Já entrou: ${formatCurrency(totals.receivedIncome)}`}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-b-[3px] border-b-rose-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Despesas do Mês
                  </p>
                  <p className="text-xl sm:text-2xl font-black tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                    {formatCurrency(totals.totalExpenses)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1 flex-wrap">
                    <span>Falta pagar: <strong className="text-foreground">{formatCurrency(totals.pendingExpenses)}</strong></span>
                    {totals.overdueExpenses > 0 && (
                      <span className="text-rose-600 font-bold inline-flex items-center gap-0.5">
                        <AlertTriangle className="w-3 h-3" /> {formatCurrency(totals.overdueExpenses)} atras.
                      </span>
                    )}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-b-[3px] border-b-indigo-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Casa vs. Individuais
                  </p>
                  <p className="text-xl sm:text-2xl font-black tabular-nums text-indigo-700 dark:text-indigo-300 mt-0.5">
                    {formatCurrency(totals.sharedExpenses)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Compartilhadas • Individuais: <strong>{formatCurrency(totals.personalExpenses)}</strong>
                  </p>
                </CardContent>
              </Card>

              <Card className="border-b-[3px] border-b-teal-600/45">
                <CardContent className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Saldo Projetado
                  </p>
                  <p
                    className={cn(
                      'text-xl sm:text-2xl font-black tabular-nums mt-0.5',
                      totals.projectedBalance >= 0 ? 'text-teal-700 dark:text-teal-300' : 'text-rose-600'
                    )}
                  >
                    {formatCurrency(totals.projectedBalance)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {effectiveFamilyIncome > 0 ? `${familyCommitmentPct}% da renda comprometida` : 'Cadastre receitas'}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* BANNER COMPACTO DE ACERTO PIX ENTRE MEMBROS (QUANDO EXISTE VALOR A ACERTAR) */}
            {transfers.length > 0 && (
              <div className="p-3 rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-indigo-600 text-white text-[10px] font-bold">Acerto Pix Aberto</Badge>
                  {transfers.map((tr) => (
                    <span key={`${tr.from_member_id}-${tr.to_member_id}`} className="font-semibold">
                      <strong>{tr.from_member_name}</strong> → <strong>{tr.to_member_name}</strong>:{' '}
                      <span className="font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {formatCurrency(tr.amount)}
                      </span>
                    </span>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSearchParams({ tab: 'rateio' }, { replace: true })}
                  className="h-7 text-xs font-bold gap-1 self-start sm:self-auto"
                >
                  Ver Divisão &amp; Quitar <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}

            {transfers.length === 0 && totals.sharedPaidExpenses > 0 && (
              <div className="px-3.5 py-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Contas compartilhadas já pagas estão 100% equilibradas entre os membros este mês!</span>
              </div>
            )}
          </div>
        ) : null}

        {/* ==================== 6 ABAS SINCRONIZADAS ==================== */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-6 w-full h-auto gap-1 p-1">
            <TabsTrigger value="contas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Contas
            </TabsTrigger>
            <TabsTrigger value="proventos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <ArrowUpCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Proventos
            </TabsTrigger>
            <TabsTrigger value="cartoes" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Cartões
            </TabsTrigger>
            <TabsTrigger value="rateio" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Scale className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Divisão &amp; Acerto
              {transfers.length > 0 && (
                <Badge className="ml-1 bg-indigo-600 text-white text-[10px] px-1.5 h-4">{transfers.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="categorias" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <PieChart className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Categorias &amp; Tetos
            </TabsTrigger>
            <TabsTrigger value="bancos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Landmark className="w-4 h-4 text-sky-600 dark:text-sky-400" /> Open Finance
            </TabsTrigger>
          </TabsList>

          <TabsContent value="contas" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <FinancePage
                embedded
                mode="expense"
                controlledMonth={month}
                lens={lens}
                defaultSplitMode={defaultSplitMode}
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
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="cartoes" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <CardsPage
                embedded
                controlledMonth={month}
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
