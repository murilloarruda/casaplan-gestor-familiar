import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  ShoppingCart,
  Plus,
  Wallet,
  LayoutGrid,
  CalendarDays,
  CheckSquare,
  HeartPulse,
  Pill,
  GraduationCap,
  Car,
  Plane,
  ShieldCheck,
  Settings,
  ShoppingBag,
  Clock,
  StickyNote,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';

interface MobileBottomNavProps {
  onOpenQuickAction: () => void;
}

const QUICK_MENU_ITEMS = [
  { label: 'Agenda', desc: 'Hoje e Semana', path: '/calendario?view=day', icon: CalendarDays, color: 'text-sky-600 bg-sky-500/10' },
  { label: 'Tarefas', desc: 'Afazeres da casa', path: '/tarefas', icon: CheckSquare, color: 'text-sky-600 bg-sky-500/10' },
  { label: 'Rotinas & Hábitos', desc: 'Horários e consistência', path: '/rotinas', icon: Clock, color: 'text-teal-600 bg-teal-500/10' },
  { label: 'Mural de Recados', desc: 'Avisos da casa', path: '/recados', icon: StickyNote, color: 'text-amber-600 bg-amber-500/10' },
  { label: 'Família & Saúde', desc: 'Prontuários e farmacinha', path: '/saude', icon: HeartPulse, color: 'text-rose-600 bg-rose-500/10' },
  { label: 'Ficha S.O.S.', desc: 'Emergência e remédios', path: '/saude?sos=1', icon: Pill, color: 'text-pink-600 bg-pink-500/10' },
  { label: 'Modo Carrinho', desc: 'Supermercado 1 toque', path: '/alimentacao?tab=shopping&cart=1', icon: ShoppingBag, color: 'text-emerald-600 bg-emerald-500/10' },
  { label: 'Escola', desc: 'Mochila e provas', path: '/escola', icon: GraduationCap, color: 'text-violet-600 bg-violet-500/10' },
  { label: 'Manutenção', desc: 'Veículos, obras e reparos', path: '/manutencao', icon: Car, color: 'text-amber-600 bg-amber-500/10' },
  { label: 'Viagens & Datas', desc: 'Malas e aniversários', path: '/viagens-datas', icon: Plane, color: 'text-cyan-600 bg-cyan-500/10' },
  { label: 'Cofre & Garantias', desc: 'Documentos e senhas', path: '/cofre', icon: ShieldCheck, color: 'text-indigo-600 bg-indigo-500/10' },
  { label: 'Configurações', desc: 'Família, PIN e Bot', path: '/configuracoes', icon: Settings, color: 'text-slate-600 bg-slate-500/10' },
];

/**
 * Barra de Navegação Inferior Fixa para Mobile (Thumb-Zone Ergonomics).
 * 5 Pilares reais no polegar: Painel, Mercado, + Lançar (central), Finanças e Menu Completo.
 */
export const MobileBottomNav = ({ onOpenQuickAction }: MobileBottomNavProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const pathname = location.pathname;
  const isHomeActive = pathname === '/';
  const isMarketActive = pathname === '/alimentacao' || pathname === '/casa' || pathname.startsWith('/casa/');
  const isFinanceActive =
    pathname.startsWith('/financas') ||
    pathname.startsWith('/planejamento') ||
    pathname.startsWith('/cofre');
  const isMoreActive = !isHomeActive && !isMarketActive && !isFinanceActive;

  const goTo = (path: string) => {
    setMenuOpen(false);
    navigate(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <nav
        aria-label="Navegação rápida inferior"
        className="lg:hidden print:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-xl border-t border-border/85 shadow-[0_-6px_24px_-8px_rgba(15,23,42,0.14)] select-none pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1.5 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => goTo('/')}
            className={cn(
              'touch-compact flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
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
            onClick={() => goTo('/alimentacao')}
            className={cn(
              'touch-compact flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
              isMarketActive
                ? 'text-teal-700 dark:text-teal-400 font-extrabold'
                : 'text-muted-foreground hover:text-foreground font-semibold'
            )}
          >
            {isMarketActive && (
              <span className="absolute top-0.5 w-6 h-1 rounded-full bg-teal-600 dark:bg-teal-400" />
            )}
            <ShoppingCart className={cn('w-5 h-5', isMarketActive && 'stroke-[2.5px]')} />
            <span className="text-[10px] leading-none tracking-tight">Alimentação</span>
          </button>

          {/* Botão Central Sólido */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickAction}
              aria-label="Lançamento rápido"
              className="touch-compact flex flex-col items-center justify-center gap-0.5 w-14 h-11 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm shadow-teal-900/20 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.75px]" />
              <span className="text-[9.5px] font-bold leading-none tracking-tight">Lançar</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => goTo('/financas')}
            className={cn(
              'touch-compact flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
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

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className={cn(
              'touch-compact flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-all active:scale-95 cursor-pointer relative',
              isMoreActive || menuOpen
                ? 'text-teal-700 dark:text-teal-400 font-extrabold'
                : 'text-muted-foreground hover:text-foreground font-semibold'
            )}
          >
            {isMoreActive && (
              <span className="absolute top-0.5 w-6 h-1 rounded-full bg-teal-600 dark:bg-teal-400" />
            )}
            <LayoutGrid className={cn('w-5 h-5', (isMoreActive || menuOpen) && 'stroke-[2.5px]')} />
            <span className="text-[10px] leading-none tracking-tight">Menu</span>
          </button>
        </div>
      </nav>

      {/* Drawer Rápido no Alcance do Polegar (todas as áreas da casa sem esticar até o topo) */}
      <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
        <DrawerContent className="max-w-lg mx-auto pb-safe">
          <DrawerHeader className="pb-2">
            <DrawerTitle className="text-base">Áreas da Casa</DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-6 grid grid-cols-2 gap-2.5 max-h-[70vh] overflow-y-auto">
            {QUICK_MENU_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => goTo(item.path)}
                  className="flex items-center gap-3 p-3 rounded-2xl border bg-card hover:bg-muted/50 active:scale-[0.98] transition-all text-left"
                >
                  <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', item.color)}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold leading-tight truncate">{item.label}</p>
                    <p className="text-[10px] text-muted-foreground truncate mt-0.5">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
};
