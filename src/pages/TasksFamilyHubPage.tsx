import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckSquare, StickyNote, Trophy, Phone } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const TasksPage = lazy(() => import('@/pages/TasksPage'));
const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));
const FamilyHubExtrasPage = lazy(() => import('@/pages/FamilyHubExtrasPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['tarefas', 'recados', 'engajamento', 'contatos'] as const;

export default function TasksFamilyHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'tarefas';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'tarefas';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Tarefas & Família"
        subtitle="Afazeres da casa, mural de recados, pontos e enquetes da família e contatos úteis"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 w-full h-auto gap-1 p-1">
            <TabsTrigger value="tarefas" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" /> Tarefas
            </TabsTrigger>
            <TabsTrigger value="recados" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <StickyNote className="w-4 h-4 text-amber-500 dark:text-amber-400" /> Mural de Recados
            </TabsTrigger>
            <TabsTrigger value="engajamento" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Pontos &amp; Enquetes
            </TabsTrigger>
            <TabsTrigger value="contatos" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Phone className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Contatos Úteis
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

          <TabsContent value="engajamento" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <FamilyHubExtrasPage embedded />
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
