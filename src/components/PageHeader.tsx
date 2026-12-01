import { ReactNode, useState } from 'react';
import { PanelLeft, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { GlobalSearchModal } from './GlobalSearchModal';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export const PageHeader = ({ title, subtitle, actions }: PageHeaderProps) => {
  const { toggleSidebar } = useAppSidebar();
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-20 bg-background/75 backdrop-blur-xl border-b border-border/60 shadow-[0_1px_12px_-6px_rgba(15,23,42,0.08)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="icon" className="lg:hidden shrink-0 rounded-xl" onClick={toggleSidebar}>
              <PanelLeft className="w-5 h-5" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">{title}</h1>
              {subtitle && <p className="text-xs text-muted-foreground truncate hidden sm:block">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSearchOpen(true)}
              className="h-8 gap-1.5 text-xs text-muted-foreground px-3 rounded-full bg-muted/60 hover:bg-muted border border-border/60"
              title="Busca Global (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Buscar...</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] rounded bg-background/80 font-mono">Ctrl+K</kbd>
            </Button>
            {actions}
          </div>
        </div>
      </header>
      <GlobalSearchModal open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
};
