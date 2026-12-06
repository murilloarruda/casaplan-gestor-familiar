import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';

const FinancePage = lazy(() => import('@/pages/FinancePage'));
const SplitsPage = lazy(() => import('@/pages/SplitsPage'));
const CardsPage = lazy(() => import('@/pages/CardsPage'));
const TasksPage = lazy(() => import('@/pages/TasksPage'));
const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'));
const CalendarPage = lazy(() => import('@/pages/CalendarPage'));
const HomeRoutinePage = lazy(() => import('@/pages/HomeRoutinePage'));
const PlanningPage = lazy(() => import('@/pages/PlanningPage'));
const VaultHealthPage = lazy(() => import('@/pages/VaultHealthPage'));
const VaccinesPage = lazy(() => import('@/pages/VaccinesPage'));
const FamilyHubExtrasPage = lazy(() => import('@/pages/FamilyHubExtrasPage'));
const SchoolPage = lazy(() => import('@/pages/SchoolPage'));
const EmergencyPage = lazy(() => import('@/pages/EmergencyPage'));
const LifestylePage = lazy(() => import('@/pages/LifestylePage'));
const WhatsAppBotPage = lazy(() => import('@/pages/WhatsAppBotPage'));
const MembersPage = lazy(() => import('@/pages/MembersPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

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
                    <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                    <Route path="/painel" element={<Navigate to="/?tablet=1" replace />} />
                    <Route path="/financas" element={<ProtectedRoute requirePin><FinancePage /></ProtectedRoute>} />
                    <Route path="/rateio" element={<ProtectedRoute requirePin><SplitsPage /></ProtectedRoute>} />
                    <Route path="/cartoes" element={<ProtectedRoute requirePin><CardsPage /></ProtectedRoute>} />
                    <Route path="/tarefas" element={<ProtectedRoute><TasksPage /></ProtectedRoute>} />
                    <Route path="/projetos" element={<ProtectedRoute><ProjectsPage /></ProtectedRoute>} />
                    <Route path="/calendario" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
                    <Route path="/casa" element={<ProtectedRoute><HomeRoutinePage /></ProtectedRoute>} />
                    <Route path="/escola" element={<ProtectedRoute><SchoolPage /></ProtectedRoute>} />
                    <Route path="/emergencia" element={<ProtectedRoute><EmergencyPage /></ProtectedRoute>} />
                    <Route path="/viagens-datas" element={<ProtectedRoute><LifestylePage /></ProtectedRoute>} />
                    <Route path="/planejamento" element={<ProtectedRoute requirePin><PlanningPage /></ProtectedRoute>} />
                    <Route path="/cofre" element={<ProtectedRoute requirePin><VaultHealthPage /></ProtectedRoute>} />
                    <Route path="/vacinas" element={<ProtectedRoute><VaccinesPage /></ProtectedRoute>} />
                    <Route path="/engajamento" element={<ProtectedRoute><FamilyHubExtrasPage /></ProtectedRoute>} />
                    <Route path="/membros" element={<ProtectedRoute requirePin><MembersPage /></ProtectedRoute>} />
                    <Route path="/whatsapp-bot" element={<ProtectedRoute><WhatsAppBotPage /></ProtectedRoute>} />
                    <Route path="/configuracoes" element={<ProtectedRoute requirePin><SettingsPage /></ProtectedRoute>} />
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
