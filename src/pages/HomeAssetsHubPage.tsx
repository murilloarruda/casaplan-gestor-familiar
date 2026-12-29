import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FolderKanban, Car, Phone, Wrench, FileSpreadsheet, Boxes } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RepairsPanel, QuotesPanel, AssetsInventoryPanel } from '@/components/maintenance/MaintenanceExtrasPanels';

const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'));
const VaultHealthPage = lazy(() => import('@/pages/VaultHealthPage'));
const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['garagem', 'reparos', 'orcamentos', 'projetos', 'inventario', 'contatos'] as const;

export default function HomeAssetsHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'garagem';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'garagem';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Manutenção"
        subtitle="Veículos e preventivas, pequenos reparos, orçamentos comparativos, projetos/obras, inventário e contatos"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 lg:grid-cols-6 w-full h-auto gap-1 p-1">
            <TabsTrigger value="garagem" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Car className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Veículos &amp; Prev.
            </TabsTrigger>
            <TabsTrigger value="reparos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Wrench className="w-4 h-4 text-orange-600 dark:text-orange-400" /> Reparos
            </TabsTrigger>
            <TabsTrigger value="orcamentos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <FileSpreadsheet className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Orçamentos
            </TabsTrigger>
            <TabsTrigger value="projetos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <FolderKanban className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" /> Projetos
            </TabsTrigger>
            <TabsTrigger value="inventario" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Boxes className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Inventário
            </TabsTrigger>
            <TabsTrigger value="contatos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Contatos
            </TabsTrigger>
          </TabsList>

          <TabsContent value="garagem" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <VaultHealthPage embeddedSection="maintenance" />
            </Suspense>
          </TabsContent>

          <TabsContent value="reparos" className="mt-0">
            <RepairsPanel />
          </TabsContent>

          <TabsContent value="orcamentos" className="mt-0">
            <QuotesPanel />
          </TabsContent>

          <TabsContent value="projetos" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <ProjectsPage embedded />
            </Suspense>
          </TabsContent>

          <TabsContent value="inventario" className="mt-0">
            <AssetsInventoryPanel />
          </TabsContent>

          <TabsContent value="contatos" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <HomeRoutinePage embeddedSection="contacts" />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
