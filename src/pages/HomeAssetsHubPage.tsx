import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FolderKanban, Car, Wrench, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RepairsPanel, QuotesPanel } from '@/components/maintenance/MaintenanceExtrasPanels';
import { VehiclesRegistryPanel } from '@/components/maintenance/VehiclesRegistryPanel';

const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'));
const VaultHealthPage = lazy(() => import('@/pages/VaultHealthPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VEHICLES_TABS = ['veiculos', 'preventivas', 'orcamentos'] as const;
const HOME_TABS = ['reparos', 'projetos', 'orcamentos'] as const;

export default function HomeAssetsHubPage({ section = 'vehicles' }: { section?: 'vehicles' | 'home' } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isVehicles = section === 'vehicles';
  const validTabs = isVehicles ? VEHICLES_TABS : HOME_TABS;
  const defaultTab = isVehicles ? 'veiculos' : 'reparos';
  const rawTab = searchParams.get('tab') || defaultTab;
  const activeTab = (validTabs as readonly string[]).includes(rawTab) ? rawTab : defaultTab;

  return (
    <div className="min-h-screen">
      <PageHeader
        title={isVehicles ? 'Manutenção • Veículos' : 'Manutenção • Casa'}
        subtitle={
          isVehicles
            ? 'Cadastro completo dos veículos, manutenções preventivas e orçamentos automotivos'
            : 'Pequenos reparos, projetos e obras, e orçamentos para a casa'
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          {isVehicles ? (
            <>
              <TabsList className="flex sm:grid sm:grid-cols-3 w-full max-w-xl h-auto gap-1 p-1">
                <TabsTrigger value="veiculos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                  <Car className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Veículos
                </TabsTrigger>
                <TabsTrigger value="preventivas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Preventivas
                </TabsTrigger>
                <TabsTrigger value="orcamentos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                  <FileSpreadsheet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Orçamentos
                </TabsTrigger>
              </TabsList>

              <TabsContent value="veiculos" className="mt-0">
                <VehiclesRegistryPanel />
              </TabsContent>

              <TabsContent value="preventivas" className="mt-0">
                <Suspense fallback={<TabLoader />}>
                  <VaultHealthPage embeddedSection="maintenance" />
                </Suspense>
              </TabsContent>

              <TabsContent value="orcamentos" className="mt-0">
                <QuotesPanel scope="vehicle" />
              </TabsContent>
            </>
          ) : (
            <>
              <TabsList className="flex sm:grid sm:grid-cols-3 w-full max-w-xl h-auto gap-1 p-1">
                <TabsTrigger value="reparos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                  <Wrench className="w-4 h-4 text-orange-600 dark:text-orange-400" /> Reparos
                </TabsTrigger>
                <TabsTrigger value="projetos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                  <FolderKanban className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" /> Projetos
                </TabsTrigger>
                <TabsTrigger value="orcamentos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                  <FileSpreadsheet className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Orçamentos
                </TabsTrigger>
              </TabsList>

              <TabsContent value="reparos" className="mt-0">
                <RepairsPanel />
              </TabsContent>

              <TabsContent value="projetos" className="mt-0">
                <Suspense fallback={<TabLoader />}>
                  <ProjectsPage embedded />
                </Suspense>
              </TabsContent>

              <TabsContent value="orcamentos" className="mt-0">
                <QuotesPanel scope="home" />
              </TabsContent>
            </>
          )}
        </Tabs>
      </div>
    </div>
  );
}
