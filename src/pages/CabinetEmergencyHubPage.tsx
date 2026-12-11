import { lazy, Suspense, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pill, ShieldAlert, HeartPulse, Stethoscope } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GrowthAndCabinetPanel } from '@/components/health/GrowthAndCabinetPanel';
import { QuickMedicalCardModal } from '@/components/health/QuickMedicalCardModal';

const EmergencyPage = lazy(() => import('@/pages/EmergencyPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['farmacinha', 'sos'] as const;

export default function CabinetEmergencyHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [quickCardOpen, setQuickCardOpen] = useState(false);
  const rawTab = searchParams.get('tab') || 'farmacinha';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'farmacinha';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Farmacinha & S.O.S."
        subtitle="Estoque e validade dos remédios da casa + fichas médicas e telefones rápidos de emergência"
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              onClick={() => setQuickCardOpen(true)}
              className="gap-1.5 h-8 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Ficha Consulta / S.O.S.</span>
            </Button>
            <Link to="/saude">
              <Button size="sm" variant="outline" className="gap-1.5 h-8 text-xs font-bold">
                <HeartPulse className="w-3.5 h-3.5 text-rose-600" />
                <span className="hidden sm:inline">Prontuários &amp; Vacinas</span>
              </Button>
            </Link>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="grid grid-cols-2 w-full max-w-md h-auto gap-1 p-1">
            <TabsTrigger value="farmacinha" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Pill className="w-4 h-4 text-rose-600 dark:text-rose-400" /> Farmacinha de Casa
            </TabsTrigger>
            <TabsTrigger value="sos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" /> Cartão S.O.S.
            </TabsTrigger>
          </TabsList>

          <TabsContent value="farmacinha" className="mt-0">
            <GrowthAndCabinetPanel onlyCabinet />
          </TabsContent>

          <TabsContent value="sos" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <EmergencyPage embedded />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>

      <QuickMedicalCardModal open={quickCardOpen} onOpenChange={setQuickCardOpen} />
    </div>
  );
}
