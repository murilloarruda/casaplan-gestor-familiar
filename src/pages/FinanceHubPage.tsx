import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wallet, CreditCard, Scale } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const FinancePage = lazy(() => import('@/pages/FinancePage'));
const CardsPage = lazy(() => import('@/pages/CardsPage'));
const SplitsPage = lazy(() => import('@/pages/SplitsPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['contas', 'cartoes', 'rateio'] as const;

export default function FinanceHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'contas';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'contas';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Finanças do Mês"
        subtitle="Contas a pagar e salários, faturas de cartões de crédito e rateio familiar em um só lugar"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 w-full max-w-2xl h-auto gap-1 p-1">
            <TabsTrigger value="contas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Contas &amp; Salários
            </TabsTrigger>
            <TabsTrigger value="cartoes" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Cartões &amp; Faturas
            </TabsTrigger>
            <TabsTrigger value="rateio" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Scale className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Rateio Familiar
            </TabsTrigger>
          </TabsList>

          <TabsContent value="contas" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <FinancePage embedded />
            </Suspense>
          </TabsContent>

          <TabsContent value="cartoes" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <CardsPage embedded />
            </Suspense>
          </TabsContent>

          <TabsContent value="rateio" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <SplitsPage embedded />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
