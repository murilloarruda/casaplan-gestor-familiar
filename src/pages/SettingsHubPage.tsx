import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Settings, Users, Bot } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const MembersPage = lazy(() => import('@/pages/MembersPage'));
const WhatsAppBotPage = lazy(() => import('@/pages/WhatsAppBotPage'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

const VALID_TABS = ['geral', 'membros', 'whatsapp'] as const;

export default function SettingsHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'geral';
  const activeTab = VALID_TABS.includes(rawTab as any) ? rawTab : 'geral';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Configurações & Sistema"
        subtitle="Preferências da família, membros, backup, integração Google Calendar e Bot de WhatsApp"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 w-full max-w-2xl h-auto gap-1 p-1">
            <TabsTrigger value="geral" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Settings className="w-4 h-4 text-slate-600 dark:text-slate-400" /> Geral &amp; Backup
            </TabsTrigger>
            <TabsTrigger value="membros" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Membros da Família
            </TabsTrigger>
            <TabsTrigger value="whatsapp" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Bot className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Bot WhatsApp
            </TabsTrigger>
          </TabsList>

          <TabsContent value="geral" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <SettingsPage embedded />
            </Suspense>
          </TabsContent>

          <TabsContent value="membros" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <MembersPage embedded />
            </Suspense>
          </TabsContent>

          <TabsContent value="whatsapp" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <WhatsAppBotPage embedded />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
