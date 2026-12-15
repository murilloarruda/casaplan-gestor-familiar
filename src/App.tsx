import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { SidebarProvider } from '@/contexts/SidebarContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { PinGuard } from '@/components/PinGuard';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import ScrollToTop from '@/components/ScrollToTop';
import { attachOfflineCache } from '@/lib/offline-cache';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';

const FinanceHubPage = lazy(() => import('@/pages/FinanceHubPage'));
const PlanningPage = lazy(() => import('@/pages/PlanningPage'));
const TasksFamilyHubPage = lazy(() => import('@/pages/TasksFamilyHubPage'));
const HomeAssetsHubPage = lazy(() => import('@/pages/HomeAssetsHubPage'));
const CalendarPage = lazy(() => import('@/pages/CalendarPage'));
const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));
const HealthHubPage = lazy(() => import('@/pages/HealthHubPage'));
const CabinetEmergencyHubPage = lazy(() => import('@/pages/CabinetEmergencyHubPage'));
const VaultDocumentsPage = lazy(() => import('@/pages/VaultDocumentsPage'));
const SchoolPage = lazy(() => import('@/pages/SchoolPage'));
const LifestylePage = lazy(() => import('@/pages/LifestylePage'));
const SettingsHubPage = lazy(() => import('@/pages/SettingsHubPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 1,
    },
  },
});

attachOfflineCache(queryClient);

const ProtectedRoute = ({
  children,
  fullScreen = false,
  requirePin = false,
}: {
  children: React.ReactNode;
  fullScreen?: boolean;
  requirePin?: boolean;
}) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        Carregando CasaPlan...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  const content = requirePin ? <PinGuard>{children}</PinGuard> : children;
  return fullScreen ? <>{content}</> : <AppLayout>{content}</AppLayout>;
};

// Rota inteligente de /cofre (mantém compatibilidade com abas antigas ?tab=fever|health|maintenance)
const VaultRouteHandler = () => {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');
  if (tab === 'fever') return <Navigate to="/saude?tab=febre" replace />;
  if (tab === 'health') return <Navigate to="/saude?tab=timeline" replace />;
  if (tab === 'maintenance') return <Navigate to="/casa-veiculos?tab=garagem" replace />;
  return (
    <ProtectedRoute requirePin>
      <VaultDocumentsPage />
    </ProtectedRoute>
  );
};

// Redirecionamento inteligente da antiga página combo /patrimonio-casa
const LegacyHomeAssetsRedirect = () => {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');
  if (tab === 'cofre') return <Navigate to="/cofre" replace />;
  if (tab === 'projetos') return <Navigate to="/casa-veiculos?tab=projetos" replace />;
  if (tab === 'contatos') return <Navigate to="/casa-veiculos?tab=contatos" replace />;
  return <Navigate to="/casa-veiculos?tab=garagem" replace />;
};

const PageLoader = () => (
  <div className="min-h-[50vh] flex items-center justify-center text-sm text-muted-foreground">
    Carregando...
  </div>
);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <TooltipProvider>
          <ConfirmProvider>
            <Toaster />
            <Sonner richColors position="top-right" />
            <BrowserRouter>
              <ScrollToTop />
              <AuthProvider>
                <SidebarProvider>
                  <Suspense fallback={<PageLoader />}>
                    <Routes>
                      <Route path="/login" element={<LoginPage />} />

                      {/* Dia a Dia */}
                      <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                      <Route path="/painel" element={<Navigate to="/?tablet=1" replace />} />
                      <Route path="/calendario" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
                      <Route path="/tarefas" element={<ProtectedRoute><TasksFamilyHubPage /></ProtectedRoute>} />
                      <Route path="/rotinas" element={<Navigate to="/tarefas?tab=rotinas" replace />} />

                      {/* Casa & Manutenção */}
                      <Route path="/casa" element={<ProtectedRoute><HomeRoutinePage /></ProtectedRoute>} />
                      <Route path="/casa-veiculos" element={<ProtectedRoute><HomeAssetsHubPage /></ProtectedRoute>} />

                      {/* Saúde (sem bloqueio de PIN para acesso rápido) */}
                      <Route path="/saude" element={<ProtectedRoute><HealthHubPage /></ProtectedRoute>} />
                      <Route path="/farmacinha-sos" element={<ProtectedRoute><CabinetEmergencyHubPage /></ProtectedRoute>} />

                      {/* Família & Rotina */}
                      <Route path="/escola" element={<ProtectedRoute><SchoolPage /></ProtectedRoute>} />
                      <Route path="/viagens-datas" element={<ProtectedRoute><LifestylePage /></ProtectedRoute>} />

                      {/* Financeiro & Documentos (com PIN) */}
                      <Route path="/financas" element={<ProtectedRoute requirePin><FinanceHubPage /></ProtectedRoute>} />
                      <Route path="/planejamento" element={<ProtectedRoute requirePin><PlanningPage /></ProtectedRoute>} />
                      <Route path="/cofre" element={<VaultRouteHandler />} />

                      {/* Configurações & Sistema (com PIN) */}
                      <Route path="/configuracoes" element={<ProtectedRoute requirePin><SettingsHubPage /></ProtectedRoute>} />

                      {/* Redirecionamentos de compatibilidade para links e favoritos antigos */}
                      <Route path="/patrimonio-casa" element={<LegacyHomeAssetsRedirect />} />
                      <Route path="/vacinas" element={<Navigate to="/saude?tab=vacinas" replace />} />
                      <Route path="/emergencia" element={<Navigate to="/farmacinha-sos?tab=sos" replace />} />
                      <Route path="/cartoes" element={<Navigate to="/financas?tab=cartoes" replace />} />
                      <Route path="/rateio" element={<Navigate to="/financas?tab=rateio" replace />} />
                      <Route path="/projetos" element={<Navigate to="/casa-veiculos?tab=projetos" replace />} />
                      <Route path="/engajamento" element={<Navigate to="/viagens-datas?tab=familia" replace />} />
                      <Route path="/membros" element={<Navigate to="/configuracoes?tab=membros" replace />} />
                      <Route path="/whatsapp-bot" element={<Navigate to="/configuracoes?tab=whatsapp" replace />} />

                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </SidebarProvider>
              </AuthProvider>
            </BrowserRouter>
          </ConfirmProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
