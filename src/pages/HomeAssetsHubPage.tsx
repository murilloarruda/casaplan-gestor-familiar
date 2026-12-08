import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FolderKanban, Car, ShieldCheck, Lock } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { PinGuard } from '@/components/PinGuard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'));
const VaultHealthPage = lazy(() => import('@/pages/VaultHealthPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['projetos', 'garagem', 'cofre'] as const;

export default function HomeAssetsHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'projetos';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'projetos';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Casa, Carro & Cofre"
        subtitle="Projetos e reformas, manutenção preventiva de veículos/imóvel e cofre protegido de documentos"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 w-full max-w-2xl h-auto gap-1 p-1">
            <TabsTrigger value="projetos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <FolderKanban className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" /> Projetos &amp; Obras
            </TabsTrigger>
            <TabsTrigger value="garagem" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Car className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Garagem &amp; Manutenção
            </TabsTrigger>
            <TabsTrigger value="cofre" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Cofre &amp; Garantias
              <Lock className="w-3 h-3 opacity-60" />
            </TabsTrigger>
          </TabsList>

          <TabsContent value="projetos" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <ProjectsPage embedded />
            </Suspense>
          </TabsContent>

          <TabsContent value="garagem" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <VaultHealthPage embeddedSection="maintenance" />
            </Suspense>
          </TabsContent>

          <TabsContent value="cofre" className="mt-0">
            <PinGuard>
              <Suspense fallback={<TabLoader />}>
                <VaultHealthPage embeddedSection="vault" />
              </Suspense>
            </PinGuard>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
