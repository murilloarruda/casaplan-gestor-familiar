import { useLocation, useNavigate } from 'react-router-dom';
import { Home, ShoppingCart, Plus, HeartPulse, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MobileBottomNavProps {
  onOpenQuickAction: () => void;
}

/**
 * Barra de Navegação Inferior Fixa para Mobile (Thumb-Zone Ergonomics).
 * 5 Pilares reais da família: Painel, Casa, + Lançar (central), Saúde e Finanças.
 */
export const MobileBottomNav = ({ onOpenQuickAction }: MobileBottomNavProps) => {
  const location = useLocation();
  const navigate = useNavigate();

  const pathname = location.pathname;
  const isHomeActive =
    pathname === '/' ||
    pathname.startsWith('/calendario') ||
    pathname.startsWith('/tarefas');
  const isCasaActive =
    pathname === '/casa' ||
    pathname.startsWith('/casa-veiculos') ||
    pathname.startsWith('/escola') ||
    pathname.startsWith('/viagens-datas');
  const isSaudeActive =
    pathname.startsWith('/saude') ||
    pathname.startsWith('/farmacinha-sos');
  const isFinanceActive =
    pathname.startsWith('/financas') ||
    pathname.startsWith('/planejamento') ||
    pathname.startsWith('/cofre');

  return (
    <nav
      aria-label="Navegação rápida inferior"
      className="lg:hidden print:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-xl border-t border-border/85 shadow-[0_-6px_24px_-8px_rgba(15,23,42,0.14)] select-none pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1.5 max-w-md mx-auto">
        <button
          type="button"
          onClick={() => {
            navigate('/');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={cn(
            'flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
            isHomeActive
              ? 'text-teal-700 dark:text-teal-400 font-extrabold'
              : 'text-muted-foreground hover:text-foreground font-semibold'
          )}
        >
          {isHomeActive && (
            <span className="absolute top-0.5 w-6 h-1 rounded-full bg-teal-600 dark:bg-teal-400" />
          )}
          <Home className={cn('w-5 h-5', isHomeActive && 'stroke-[2.5px]')} />
          <span className="text-[10px] leading-none tracking-tight">Painel</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/casa')}
          className={cn(
            'flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
            isCasaActive
              ? 'text-teal-700 dark:text-teal-400 font-extrabold'
              : 'text-muted-foreground hover:text-foreground font-semibold'
          )}
        >
          {isCasaActive && (
            <span className="absolute top-0.5 w-6 h-1 rounded-full bg-teal-600 dark:bg-teal-400" />
          )}
          <ShoppingCart className={cn('w-5 h-5', isCasaActive && 'stroke-[2.5px]')} />
          <span className="text-[10px] leading-none tracking-tight">Casa</span>
        </button>

        {/* Botão Central Sólido */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onOpenQuickAction}
            aria-label="Lançamento rápido"
            className="flex flex-col items-center justify-center gap-0.5 w-14 h-11 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm shadow-teal-900/20 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.75px]" />
            <span className="text-[9.5px] font-bold leading-none tracking-tight">Lançar</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('/saude')}
          className={cn(
            'flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
            isSaudeActive
              ? 'text-rose-600 dark:text-rose-400 font-extrabold'
              : 'text-muted-foreground hover:text-foreground font-semibold'
          )}
        >
          {isSaudeActive && (
            <span className="absolute top-0.5 w-6 h-1 rounded-full bg-rose-600 dark:bg-rose-400" />
          )}
          <HeartPulse className={cn('w-5 h-5', isSaudeActive && 'stroke-[2.5px]')} />
          <span className="text-[10px] leading-none tracking-tight">Saúde</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/financas')}
          className={cn(
            'flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
            isFinanceActive
              ? 'text-teal-700 dark:text-teal-400 font-extrabold'
              : 'text-muted-foreground hover:text-foreground font-semibold'
          )}
        >
          {isFinanceActive && (
            <span className="absolute top-0.5 w-6 h-1 rounded-full bg-teal-600 dark:bg-teal-400" />
          )}
          <Wallet className={cn('w-5 h-5', isFinanceActive && 'stroke-[2.5px]')} />
          <span className="text-[10px] leading-none tracking-tight">Finanças</span>
        </button>
      </div>
    </nav>
  );
};
