import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Wallet, CheckSquare, CalendarDays, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MobileBottomNavProps {
  onOpenQuickAction: () => void;
}

export const MobileBottomNav = ({ onOpenQuickAction }: MobileBottomNavProps) => {
  const location = useLocation();

  const leftItems = [
    { label: 'Início', path: '/', icon: LayoutDashboard },
    { label: 'Finanças', path: '/financas', icon: Wallet },
  ];

  const rightItems = [
    { label: 'Tarefas', path: '/tarefas', icon: CheckSquare },
    { label: 'Agenda', path: '/calendario', icon: CalendarDays },
  ];

  const renderItem = (item: { label: string; path: string; icon: any }) => {
    const active = item.path === '/'
      ? location.pathname === '/'
      : location.pathname.startsWith(item.path);
    const Icon = item.icon;
    return (
      <Link
        key={item.path}
        to={item.path}
        className={cn(
          'flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 text-[11px] font-medium transition-colors',
          active ? 'text-teal-600 dark:text-teal-400 font-semibold' : 'text-muted-foreground'
        )}
      >
        <Icon className="w-5 h-5" />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-md border-t border-border pb-safe">
      <div className="h-16 px-2 flex items-center justify-between">
        {leftItems.map(renderItem)}

        {/* Botão Central de Ação Rápida (Ergonomia de Polegar) */}
        <div className="flex-1 flex justify-center -mt-6">
          <button
            type="button"
            onClick={onOpenQuickAction}
            aria-label="Lançamento rápido"
            className="w-14 h-14 rounded-full bg-teal-600 hover:bg-teal-700 active:scale-95 text-white shadow-lg shadow-teal-600/30 flex items-center justify-center border-4 border-background transition-transform"
          >
            <Plus className="w-7 h-7" />
          </button>
        </div>

        {rightItems.map(renderItem)}
      </div>
    </nav>
  );
};
