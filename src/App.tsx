import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { SidebarProvider, useAppSidebar } from '@/contexts/SidebarContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { PinGuard } from '@/components/PinGuard';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import ScrollToTop from '@/components/ScrollToTop';
import { attachOfflineCache } from '@/lib/offline-cache';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';

const LandingPage = lazy(() => import('@/pages/LandingPage'));
const LegalPage = lazy(() => import('@/pages/LegalPage'));

const FinanceHubPage = lazy(() => import('@/pages/FinanceHubPage'));
const PlanningPage = lazy(() => import('@/pages/PlanningPage'));
const TasksFamilyHubPage = lazy(() => import('@/pages/TasksFamilyHubPage'));
const RoutinesPage = lazy(() => import('@/pages/RoutinesPage'));
const NotesPage = lazy(() => import('@/pages/NotesPage'));
const HomeAssetsHubPage = lazy(() => import('@/pages/HomeAssetsHubPage'));
const CalendarPage = lazy(() => import('@/pages/CalendarPage'));
const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));
const HealthHubPage = lazy(() => import('@/pages/HealthHubPage'));
const VaultDocumentsPage = lazy(() => import('@/pages/VaultDocumentsPage'));
const SchoolPage = lazy(() => import('@/pages/SchoolPage'));
const LifestylePage = lazy(() => import('@/pages/LifestylePage'));
const SettingsHubPage = lazy(() => import('@/pages/SettingsHubPage'));
const WeatherPage = lazy(() => import('@/pages/WeatherPage'));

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

const HomeRoute = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
      </div>
    );
  }
  return user ? (
    <ProtectedRoute allowInPrivacy>
      <DashboardPage />
    </ProtectedRoute>
  ) : (
    <LandingPage />
  );
};

const ProtectedRoute = ({
  children,
  fullScreen = false,
  requirePin = false,
  allowInPrivacy = false,
}: {
  children: React.ReactNode;
  fullScreen?: boolean;
  requirePin?: boolean;
  allowInPrivacy?: boolean;
}) => {
  const { user, loading } = useAuth();
  const { isPrivacyMode } = useAppSidebar();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        Carregando CasaPlan...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  const needsPin = requirePin || (isPrivacyMode && !allowInPrivacy);
  const content = needsPin ? <PinGuard>{children}</PinGuard> : children;
  return fullScreen ? <>{content}</> : <AppLayout>{content}</AppLayout>;
};

// Rota inteligente de /cofre (mantém compatibilidade com links e abas antigas)
const VaultRouteHandler = () => {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');
  if (tab === 'fever') return <Navigate to="/saude?tab=sintomas" replace />;
  if (tab === 'health') return <Navigate to="/saude?tab=timeline" replace />;
  if (tab === 'maintenance') return <Navigate to="/manutencao/veiculos?tab=preventivas" replace />;
  return <Navigate to="/arquivo" replace />;
};

const LegacyMaintenanceRedirect = () => {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');
  if (tab === 'reparos' || tab === 'projetos' || tab === 'orcamentos') {
    return <Navigate to={`/manutencao/casa?tab=${tab}`} replace />;
  }
  if (tab === 'garagem') {
    return <Navigate to="/manutencao/veiculos?tab=preventivas" replace />;
  }
  return <Navigate to="/manutencao/veiculos" replace />;
};

// Redirecionamento inteligente da antiga página combo /patrimonio-casa
const LegacyHomeAssetsRedirect = () => {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');
  if (tab === 'cofre') return <Navigate to="/arquivo" replace />;
  if (tab === 'projetos') return <Navigate to="/manutencao/casa?tab=projetos" replace />;
  return <Navigate to="/manutencao/veiculos" replace />;
};

const PageLoader = () => (
  <div className="min-h-[50vh] flex items-center justify-center text-sm text-muted-foreground">
    Carregando...
  </div>
);

export function App() {
  return (
    <ErrorBoundary>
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
                      <Route path="/apresentacao" element={<LandingPage />} />
                      <Route path="/termos" element={<LegalPage type="terms" />} />
                      <Route path="/privacidade" element={<LegalPage type="privacy" />} />

                      {/* Dia a Dia */}
                      <Route path="/" element={<HomeRoute />} />
                      <Route path="/painel" element={<Navigate to="/?tablet=1" replace />} />
                      <Route path="/calendario" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
                      <Route path="/clima" element={<ProtectedRoute><WeatherPage /></ProtectedRoute>} />
                      <Route path="/tarefas" element={<ProtectedRoute><TasksFamilyHubPage /></ProtectedRoute>} />
                      <Route path="/rotinas" element={<ProtectedRoute><RoutinesPage /></ProtectedRoute>} />
                      <Route path="/recados" element={<ProtectedRoute><NotesPage /></ProtectedRoute>} />

                      {/* Casa & Manutenção */}
                      <Route path="/alimentacao" element={<ProtectedRoute><HomeRoutinePage /></ProtectedRoute>} />
                      <Route path="/casa" element={<Navigate to="/alimentacao" replace />} />
                      <Route path="/manutencao/veiculos" element={<ProtectedRoute><HomeAssetsHubPage section="vehicles" /></ProtectedRoute>} />
                      <Route path="/manutencao/casa" element={<ProtectedRoute><HomeAssetsHubPage section="home" /></ProtectedRoute>} />
                      <Route path="/manutencao" element={<LegacyMaintenanceRedirect />} />
                      <Route path="/casa-veiculos" element={<Navigate to="/manutencao/veiculos" replace />} />

                      {/* Saúde (sem bloqueio de PIN para acesso rápido) */}
                      <Route path="/saude" element={<ProtectedRoute><HealthHubPage /></ProtectedRoute>} />
                      <Route path="/farmacinha-sos" element={<Navigate to="/saude" replace />} />

                      {/* Família & Rotina */}
                      <Route path="/escola" element={<ProtectedRoute><SchoolPage /></ProtectedRoute>} />
                      <Route path="/viagens-datas" element={<ProtectedRoute><LifestylePage /></ProtectedRoute>} />

                      {/* Financeiro (com PIN) & Documentos */}
                      <Route path="/financas" element={<ProtectedRoute requirePin><FinanceHubPage /></ProtectedRoute>} />
                      <Route path="/planejamento" element={<ProtectedRoute requirePin><PlanningPage /></ProtectedRoute>} />
                      <Route path="/arquivo" element={<ProtectedRoute><VaultDocumentsPage /></ProtectedRoute>} />
                      <Route path="/cofre" element={<VaultRouteHandler />} />

                      {/* Configurações & Sistema (com PIN) */}
                      <Route path="/configuracoes" element={<ProtectedRoute requirePin><SettingsHubPage /></ProtectedRoute>} />

                      {/* Redirecionamentos de compatibilidade para links e favoritos antigos */}
                      <Route path="/patrimonio-casa" element={<LegacyHomeAssetsRedirect />} />
                      <Route path="/vacinas" element={<Navigate to="/saude?tab=vacinas" replace />} />
                      <Route path="/emergencia" element={<Navigate to="/saude?sos=1" replace />} />
                      <Route path="/cartoes" element={<Navigate to="/financas?tab=cartoes" replace />} />
                      <Route path="/rateio" element={<Navigate to="/financas?tab=rateio" replace />} />
                      <Route path="/projetos" element={<Navigate to="/manutencao/casa?tab=projetos" replace />} />
                      <Route path="/engajamento" element={<Navigate to="/viagens-datas?tab=familia" replace />} />
                      <Route path="/membros" element={<Navigate to="/configuracoes?tab=membros" replace />} />
                      <Route path="/whatsapp-bot" element={<Navigate to="/configuracoes" replace />} />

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
    </ErrorBoundary>
  );
}

export default App;
