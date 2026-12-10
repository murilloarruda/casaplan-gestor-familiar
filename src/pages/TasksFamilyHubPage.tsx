import { lazy, Suspense } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { CheckSquare, StickyNote } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const TasksPage = lazy(() => import('@/pages/TasksPage'));
const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['tarefas', 'recados'] as const;

export default function TasksFamilyHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'tarefas';

  // Redirecionamentos automáticos para itens movidos para contextos mais claros
  if (rawTab === 'contatos') {
    return <Navigate to="/casa-veiculos?tab=contatos" replace />;
  }
  if (rawTab === 'engajamento') {
    return <Navigate to="/viagens-datas?tab=familia" replace />;
  }

  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'tarefas';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Tarefas & Recados"
        subtitle="Afazeres domésticos do dia a dia e mural rápido de avisos da casa"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="grid grid-cols-2 w-full max-w-md h-auto gap-1 p-1">
            <TabsTrigger value="tarefas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" /> Tarefas
            </TabsTrigger>
            <TabsTrigger value="recados" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <StickyNote className="w-4 h-4 text-amber-500 dark:text-amber-400" /> Mural de Recados
            </TabsTrigger>
          </TabsList>

          <TabsContent value="tarefas" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <TasksPage embedded />
            </Suspense>
          </TabsContent>

          <TabsContent value="recados" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <HomeRoutinePage embeddedSection="notes" />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
