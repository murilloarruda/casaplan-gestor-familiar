import { ReactNode, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { AppSidebar } from './AppSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { QuickActionSheet } from '@/components/QuickActionSheet';
import { cn } from '@/lib/utils';

export const AppLayout = ({ children }: { children: ReactNode }) => {
  const { isCollapsed, isKioskMode } = useAppSidebar();
  const location = useLocation();
  const [quickOpen, setQuickOpen] = useState(false);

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
        <main
          key={location.pathname}
          className={cn(
            'flex-1 animate-page-enter print:!pb-0 print:animate-none',
            isKioskMode ? 'pb-4' : 'pb-20 lg:pb-8'
          )}
        >
          {children}
        </main>
      </div>

      {!isKioskMode && (
        <>
          <MobileBottomNav onOpenQuickAction={() => setQuickOpen(true)} />
          <QuickActionSheet open={quickOpen} onOpenChange={setQuickOpen} />
        </>
      )}

      {/* Película Âmbar de Conforto Ocular Noturno (Igual ao Enf+) */}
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
