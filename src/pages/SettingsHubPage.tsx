import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Settings, Users, CreditCard, Crown } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const MembersPage = lazy(() => import('@/pages/MembersPage'));
const BillingPlanPanel = lazy(() => import('@/components/settings/BillingPlanPanel'));
const SuperAdminPanel = lazy(() => import('@/components/settings/SuperAdminPanel'));

const TabLoader = () => (
  <div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>
);

export default function SettingsHubPage() {
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user?.is_super_admin);
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'geral';
  const validTabs = isSuperAdmin ? ['geral', 'membros', 'plano', 'super-admin'] : ['geral', 'membros', 'plano'];
  const activeTab = validTabs.includes(rawTab) ? rawTab : 'geral';

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Configurações & Sistema"
        subtitle="Preferências da família, membros, plano, backup e integração Google Calendar"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className={`flex overflow-x-auto no-scrollbar sm:grid ${isSuperAdmin ? 'sm:grid-cols-4 max-w-3xl' : 'sm:grid-cols-3 max-w-2xl'} w-full h-auto gap-1 p-1`}>
            <TabsTrigger value="geral" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Settings className="w-4 h-4 text-slate-600 dark:text-slate-400" /> Geral &amp; Backup
            </TabsTrigger>
            <TabsTrigger value="membros" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Membros
            </TabsTrigger>
            <TabsTrigger value="plano" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
              <CreditCard className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Plano &amp; Assinatura
            </TabsTrigger>
            {isSuperAdmin && (
              <TabsTrigger value="super-admin" className="gap-1.5 py-2 text-xs sm:text-sm font-bold">
                <Crown className="w-4 h-4 text-amber-500" /> Super-Admin
              </TabsTrigger>
            )}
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

          <TabsContent value="plano" className="mt-0">
            <Suspense fallback={<TabLoader />}>
              <BillingPlanPanel />
            </Suspense>
          </TabsContent>

          {isSuperAdmin && (
            <TabsContent value="super-admin" className="mt-0">
              <Suspense fallback={<TabLoader />}>
                <SuperAdminPanel />
              </Suspense>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
}
