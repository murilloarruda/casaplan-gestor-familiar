import { ReactNode, useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { useAuth } from '@/hooks/useAuth';
import { AppSidebar } from './AppSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { QuickActionSheet } from '@/components/QuickActionSheet';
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
    openQuickAction,
  } = useAppSidebar();
  const { familyName } = useAuth();
  const location = useLocation();

  // Atalho global de computador Alt + N para Lançamento Rápido de qualquer tela
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickActionOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
    <div className="min-h-screen bg-background bg-ambient-mesh relative flex w-full">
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
        {/* Barra persistente do Modo Tablet ao abrir telas secundárias (Mercado, Tarefas, Escola...) */}
        {isKioskMode && location.pathname !== '/' && (
          <div className="sticky top-0 z-40 bg-slate-950 text-white border-b border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3 print:hidden shadow-md">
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
              onClick={openQuickAction}
              className="h-10 px-3.5 bg-slate-900 border-slate-700 text-white hover:bg-slate-800 font-bold gap-1.5 rounded-xl"
            >
              <Plus className="w-4 h-4 text-teal-400" /> Lançar
            </Button>
          </div>
        )}

        <main
          key={location.pathname}
          className={cn(
            'flex-1 animate-page-enter print:!pb-0 print:animate-none',
            isKioskMode ? 'pb-6' : 'pb-20 lg:pb-8'
          )}
        >
          {children}
        </main>
      </div>

      {!isKioskMode && <MobileBottomNav onOpenQuickAction={openQuickAction} />}

      {/* Lançamento Rápido disponível em todos os dispositivos (Celular, Tablet e Desktop via Alt+N / Cabeçalho) */}
      <QuickActionSheet open={quickActionOpen} onOpenChange={setQuickActionOpen} />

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
