import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FolderKanban, Car, Phone } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'));
const VaultHealthPage = lazy(() => import('@/pages/VaultHealthPage'));
const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['garagem', 'projetos', 'contatos'] as const;

export default function HomeAssetsHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'garagem';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'garagem';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Casa & Veículos"
        subtitle="Manutenção preventiva de veículos e imóvel, projetos/reformas e contatos de prestadores"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 w-full max-w-2xl h-auto gap-1 p-1">
            <TabsTrigger value="garagem" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Car className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Garagem &amp; Manutenção
            </TabsTrigger>
            <TabsTrigger value="projetos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <FolderKanban className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" /> Projetos &amp; Obras
            </TabsTrigger>
            <TabsTrigger value="contatos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Phone className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Contatos &amp; Prestadores
            </TabsTrigger>
          </TabsList>

          <TabsContent value="garagem" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <VaultHealthPage embeddedSection="maintenance" />
            </Suspense>
          </TabsContent>

          <TabsContent value="projetos" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <ProjectsPage embedded />
            </Suspense>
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
