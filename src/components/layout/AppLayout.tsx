import { ReactNode, useState } from 'react';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { AppSidebar } from './AppSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { QuickActionSheet } from '@/components/QuickActionSheet';
import { cn } from '@/lib/utils';

export const AppLayout = ({ children }: { children: ReactNode }) => {
  const { isCollapsed, isKioskMode } = useAppSidebar();
  const [quickOpen, setQuickOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background flex w-full">
      {!isKioskMode && <AppSidebar />}
      <div
        className={cn(
          'min-h-screen flex flex-col flex-1 min-w-0 w-full transition-all duration-300',
          !isKioskMode && (isCollapsed ? 'lg:pl-[70px]' : 'lg:pl-64')
        )}
      >
        <main className={cn('flex-1', isKioskMode ? 'pb-4' : 'pb-24 lg:pb-8')}>{children}</main>
      </div>
      {!isKioskMode && (
        <>
          <MobileBottomNav onOpenQuickAction={() => setQuickOpen(true)} />
          <QuickActionSheet open={quickOpen} onOpenChange={setQuickOpen} />
        </>
      )}
    </div>
  );
};

export default AppLayout;
