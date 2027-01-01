import { ReactNode, useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQueryClient, useIsMutating } from '@tanstack/react-query';
import { ArrowLeft, Plus, WifiOff, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { useAuth } from '@/hooks/useAuth';
import { formatSyncTimeLabel, getLastSyncTimestamp } from '@/lib/offline-cache';
import { AppSidebar } from './AppSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { QuickActionSheet } from '@/components/QuickActionSheet';
import { GlobalSearchDialog } from '@/components/GlobalSearchDialog';
import { JarvisFloatingWidget } from '@/components/JarvisFloatingWidget';
import { TabletStandbyClock } from '@/components/TabletStandbyClock';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const AppLayout = ({ children }: { children: ReactNode }) => {
  const {
    isCollapsed,
    isKioskMode,
    isStandbyClock,
    setIsStandbyClock,
    quickActionOpen,
    setQuickActionOpen,
    quickActionMode,
    openQuickAction,
  } = useAppSidebar();
  const { familyName } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();
  const isMutating = useIsMutating();

  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => getLastSyncTimestamp());
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      setLastSyncAt(getLastSyncTimestamp());
    };
    const handleOnline = () => {
      setIsOffline(false);
      toast.success('Conexão restabelecida — atualizando painel!');
      queryClient.invalidateQueries();
    };
    const handleSyncUpdated = () => setLastSyncAt(getLastSyncTimestamp());

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('casaplan-sync-updated', handleSyncUpdated);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('casaplan-sync-updated', handleSyncUpdated);
    };
  }, [queryClient]);

  // Atalho global Alt + N (Lançamento Rápido) e Ctrl/Cmd + K (Busca Global)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickActionOpen(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    const openSearch = () => setGlobalSearchOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('casaplan-open-search', openSearch);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('casaplan-open-search', openSearch);
    };
  }, [setQuickActionOpen]);

  const [isNightDimmer, setIsNightDimmer] = useState<boolean>(() => {
    try {
      return localStorage.getItem('casaplan_night_dimmer') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const syncDimmer = () => {
      try {
        setIsNightDimmer(localStorage.getItem('casaplan_night_dimmer') === 'true');
      } catch {
        // ignore
      }
    };
    window.addEventListener('casaplan-night-dimmer-change', syncDimmer);
    window.addEventListener('storage', syncDimmer);
    return () => {
      window.removeEventListener('casaplan-night-dimmer-change', syncDimmer);
      window.removeEventListener('storage', syncDimmer);
    };
  }, []);

  return (
    <div className="min-h-screen bg-background bg-ambient-mesh relative flex w-full overflow-x-clip">
      {/* Skip Link WCAG 2.2 AA (A11Y-004) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[10000] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-teal-600 focus:text-white focus:font-bold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        Pular para o conteúdo principal
      </a>
      {!isKioskMode && (
        <div className="print:hidden">
          <AppSidebar />
        </div>
      )}
      <div
        className={cn(
          'min-h-screen flex flex-col flex-1 min-w-0 w-full transition-all duration-300 ease-in-out print:!pl-0 print:min-h-0',
          !isKioskMode && (isCollapsed ? 'lg:pl-[70px]' : 'lg:pl-64')
        )}
      >
        {/* Indicador discreto de sincronização em andamento (PWA) */}
        {!isOffline && isMutating > 0 && (
          <div className="fixed bottom-36 lg:bottom-20 right-4 z-50 pointer-events-none inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 text-white border border-white/15 text-[11px] font-bold shadow-lg backdrop-blur-md print:hidden">
            <RefreshCw className="w-3 h-3 animate-spin text-teal-400" />
            <span>Sincronizando...</span>
          </div>
        )}

        {/* Aviso de Sem Internet com último horário sincronizado (Tablet & PC) */}
        {isOffline && (
          <div className="sticky top-0 z-50 bg-amber-500 text-amber-950 border-b border-amber-600/40 px-4 py-2 flex flex-wrap items-center justify-between gap-2 print:hidden shadow-sm">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                Sem internet — exibindo{' '}
                {formatSyncTimeLabel(lastSyncAt)
                  ? `últimos dados sincronizados às ${formatSyncTimeLabel(lastSyncAt)}`
                  : 'últimos dados em cache'}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (navigator.onLine) {
                  setIsOffline(false);
                  queryClient.invalidateQueries();
                  toast.success('Conectado! Atualizando dados...');
                } else {
                  toast.error('Ainda sem conexão com a internet.');
                }
              }}
              className="h-7 px-2.5 text-xs font-bold bg-amber-100 hover:bg-white border-amber-700/30 text-amber-950 gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Tentar agora
            </Button>
          </div>
        )}

        {/* Barra persistente do Modo Tablet ao abrir telas secundárias (Mercado, Tarefas, Escola...) */}
        {isKioskMode && location.pathname !== '/' && (
          <div className="sticky top-0 z-40 bg-slate-950 text-white border-b border-slate-800 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3 print:hidden shadow-md">
            <Link to="/">
              <Button
                size="sm"
                className="h-10 px-4 bg-teal-600 hover:bg-teal-700 text-white font-extrabold gap-2 rounded-xl"
              >
                <ArrowLeft className="w-4 h-4" /> Voltar ao Painel da Casa
              </Button>
            </Link>
            <span className="hidden sm:inline text-xs text-slate-400 font-medium">
              Modo Tablet ativo • retorno automático ao Painel após 2 min sem uso
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => openQuickAction()}
              className="h-10 px-3.5 bg-slate-900 border-slate-700 text-white hover:bg-slate-800 font-bold gap-1.5 rounded-xl"
            >
              <Plus className="w-4 h-4 text-teal-400" /> Lançar
            </Button>
          </div>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          key={location.pathname}
          className={cn(
            'flex-1 animate-page-enter print:!pb-0 print:animate-none focus:outline-none',
            isKioskMode ? 'pb-6' : 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8'
          )}
        >
          {children}
        </main>
      </div>

      {!isKioskMode && <MobileBottomNav onOpenQuickAction={() => openQuickAction()} />}

      {/* Lançamento Rápido disponível em todos os dispositivos (Celular, Tablet e Desktop via Alt+N / Cabeçalho) */}
      <QuickActionSheet
        open={quickActionOpen}
        onOpenChange={setQuickActionOpen}
        initialMode={quickActionMode}
      />

      {/* Busca Global Universal (Ctrl+K / Cmd+K) */}
      <GlobalSearchDialog
        open={globalSearchOpen}
        onOpenChange={setGlobalSearchOpen}
      />

      {/* Botão flutuante do JARVIS em todas as telas */}
      {!isStandbyClock && <JarvisFloatingWidget />}

      {/* Modo Relógio Noturno OLED para Tablet de Parede/Bancada */}
      {isStandbyClock && (
        <TabletStandbyClock
          familyName={familyName}
          onWake={() => setIsStandbyClock(false)}
        />
      )}

      {/* Película Âmbar de Conforto Ocular Noturno */}
      {isNightDimmer && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[9999] transition-opacity duration-300 print:hidden"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.10)',
            backdropFilter: 'brightness(0.88) sepia(0.12)',
            WebkitBackdropFilter: 'brightness(0.88) sepia(0.12)',
          }}
        />
      )}
    </div>
  );
};

export default AppLayout;
