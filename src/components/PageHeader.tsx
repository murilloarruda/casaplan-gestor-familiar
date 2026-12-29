import { ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  PanelLeft,
  Menu,
  Search,
  ShieldAlert,
  LayoutDashboard,
  Wallet,
  Scale,
  CreditCard,
  PiggyBank,
  ShoppingCart,
  CheckSquare,
  GraduationCap,
  FolderKanban,
  ShieldCheck,
  Syringe,
  HeartPulse,
  Pill,
  Car,
  Plane,
  Trophy,
  CalendarDays,
  Users,
  Bot,
  Settings,
  Plus,
  Clock,
  StickyNote,
  LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { useAuth } from '@/hooks/useAuth';
import { getInitials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { GlobalSearchModal } from './GlobalSearchModal';

interface RouteVisualMeta {
  icon: LucideIcon;
  category: string;
  iconBg: string;
  iconText: string;
  pillClass: string;
}

function getRouteVisualMeta(pathname: string): RouteVisualMeta {
  if (pathname.startsWith('/financas')) {
    return {
      icon: Wallet,
      category: 'Financeiro & Documentos',
      iconBg: 'bg-emerald-500/15',
      iconText: 'text-emerald-700 dark:text-emerald-300',
      pillClass: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25',
    };
  }
  if (pathname.startsWith('/rateio')) {
    return {
      icon: Scale,
      category: 'Financeiro & Documentos',
      iconBg: 'bg-indigo-500/15',
      iconText: 'text-indigo-700 dark:text-indigo-300',
      pillClass: 'bg-indigo-500/10 text-indigo-800 dark:text-indigo-300 border-indigo-500/25',
    };
  }
  if (pathname.startsWith('/cartoes')) {
    return {
      icon: CreditCard,
      category: 'Financeiro & Documentos',
      iconBg: 'bg-amber-500/15',
      iconText: 'text-amber-700 dark:text-amber-300',
      pillClass: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
    };
  }
  if (pathname.startsWith('/planejamento')) {
    return {
      icon: PiggyBank,
      category: 'Financeiro & Documentos',
      iconBg: 'bg-cyan-500/15',
      iconText: 'text-cyan-700 dark:text-cyan-300',
      pillClass: 'bg-cyan-500/10 text-cyan-800 dark:text-cyan-300 border-cyan-500/25',
    };
  }
  if (pathname.startsWith('/cofre')) {
    return {
      icon: ShieldCheck,
      category: 'Financeiro & Documentos',
      iconBg: 'bg-teal-500/15',
      iconText: 'text-teal-700 dark:text-teal-300',
      pillClass: 'bg-teal-500/10 text-teal-800 dark:text-teal-300 border-teal-500/25',
    };
  }
  if (pathname.startsWith('/manutencao') || pathname.startsWith('/casa-veiculos') || pathname.startsWith('/patrimonio-casa')) {
    return {
      icon: Car,
      category: 'Manutenção',
      iconBg: 'bg-amber-500/15',
      iconText: 'text-amber-700 dark:text-amber-300',
      pillClass: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
    };
  }
  if (pathname.startsWith('/alimentacao') || pathname === '/casa' || pathname.startsWith('/casa/')) {
    return {
      icon: ShoppingCart,
      category: 'Dia a Dia',
      iconBg: 'bg-orange-500/15',
      iconText: 'text-orange-700 dark:text-orange-300',
      pillClass: 'bg-orange-500/10 text-orange-800 dark:text-orange-300 border-orange-500/25',
    };
  }
  if (pathname.startsWith('/rotinas')) {
    return {
      icon: Clock,
      category: 'Dia a Dia',
      iconBg: 'bg-teal-500/15',
      iconText: 'text-teal-700 dark:text-teal-300',
      pillClass: 'bg-teal-500/10 text-teal-800 dark:text-teal-300 border-teal-500/25',
    };
  }
  if (pathname.startsWith('/recados')) {
    return {
      icon: StickyNote,
      category: 'Dia a Dia',
      iconBg: 'bg-amber-500/15',
      iconText: 'text-amber-700 dark:text-amber-300',
      pillClass: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
    };
  }
  if (pathname.startsWith('/tarefas')) {
    return {
      icon: CheckSquare,
      category: 'Dia a Dia',
      iconBg: 'bg-sky-500/15',
      iconText: 'text-sky-700 dark:text-sky-300',
      pillClass: 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/25',
    };
  }
  if (pathname.startsWith('/escola')) {
    return {
      icon: GraduationCap,
      category: 'Família & Rotina',
      iconBg: 'bg-violet-500/15',
      iconText: 'text-violet-700 dark:text-violet-300',
      pillClass: 'bg-violet-500/10 text-violet-800 dark:text-violet-300 border-violet-500/25',
    };
  }
  if (pathname.startsWith('/projetos')) {
    return {
      icon: FolderKanban,
      category: 'Casa & Manutenção',
      iconBg: 'bg-fuchsia-500/15',
      iconText: 'text-fuchsia-700 dark:text-fuchsia-300',
      pillClass: 'bg-fuchsia-500/10 text-fuchsia-800 dark:text-fuchsia-300 border-fuchsia-500/25',
    };
  }
  if (pathname.startsWith('/farmacinha-sos')) {
    return {
      icon: Pill,
      category: 'Saúde',
      iconBg: 'bg-rose-500/15',
      iconText: 'text-rose-700 dark:text-rose-300',
      pillClass: 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/25',
    };
  }
  if (pathname.startsWith('/saude') || pathname.startsWith('/vacinas')) {
    return {
      icon: HeartPulse,
      category: 'Saúde',
      iconBg: 'bg-rose-500/15',
      iconText: 'text-rose-700 dark:text-rose-300',
      pillClass: 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/25',
    };
  }
  if (pathname.startsWith('/viagens-datas')) {
    return {
      icon: Plane,
      category: 'Família & Rotina',
      iconBg: 'bg-pink-500/15',
      iconText: 'text-pink-700 dark:text-pink-300',
      pillClass: 'bg-pink-500/10 text-pink-800 dark:text-pink-300 border-pink-500/25',
    };
  }
  if (pathname.startsWith('/engajamento')) {
    return {
      icon: Trophy,
      category: 'Engajamento',
      iconBg: 'bg-amber-500/15',
      iconText: 'text-amber-700 dark:text-amber-300',
      pillClass: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
    };
  }
  if (pathname.startsWith('/calendario')) {
    return {
      icon: CalendarDays,
      category: 'Agenda',
      iconBg: 'bg-sky-500/15',
      iconText: 'text-sky-700 dark:text-sky-300',
      pillClass: 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/25',
    };
  }
  if (pathname.startsWith('/emergencia')) {
    return {
      icon: ShieldAlert,
      category: 'Urgência',
      iconBg: 'bg-rose-500/15',
      iconText: 'text-rose-700 dark:text-rose-300',
      pillClass: 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/25',
    };
  }
  if (pathname.startsWith('/membros')) {
    return {
      icon: Users,
      category: 'Família',
      iconBg: 'bg-indigo-500/15',
      iconText: 'text-indigo-700 dark:text-indigo-300',
      pillClass: 'bg-indigo-500/10 text-indigo-800 dark:text-indigo-300 border-indigo-500/25',
    };
  }
  if (pathname.startsWith('/whatsapp-bot')) {
    return {
      icon: Bot,
      category: 'Automação',
      iconBg: 'bg-emerald-500/15',
      iconText: 'text-emerald-700 dark:text-emerald-300',
      pillClass: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25',
    };
  }
  if (pathname.startsWith('/configuracoes')) {
    return {
      icon: Settings,
      category: 'Sistema',
      iconBg: 'bg-slate-500/15',
      iconText: 'text-slate-700 dark:text-slate-300',
      pillClass: 'bg-slate-500/10 text-slate-800 dark:text-slate-300 border-slate-500/25',
    };
  }
  return {
    icon: LayoutDashboard,
    category: 'Painel Digital',
    iconBg: 'bg-teal-500/15',
    iconText: 'text-teal-700 dark:text-teal-300',
    pillClass: 'bg-teal-500/10 text-teal-800 dark:text-teal-300 border-teal-500/25',
  };
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export const PageHeader = ({ title, subtitle, actions }: PageHeaderProps) => {
  const { toggleSidebar, isCollapsed, openQuickAction } = useAppSidebar();
  const { user } = useAuth();
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);

  const meta = getRouteVisualMeta(location.pathname);
  const RouteIcon = meta.icon;
  const isDashboard = location.pathname === '/';
  const isEmergency =
    location.pathname.startsWith('/emergencia') ||
    (location.pathname.startsWith('/saude') && location.search.includes('sos=1'));

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#e2e9f2]/95 dark:bg-slate-950/92 backdrop-blur-md border-b border-slate-400/55 dark:border-slate-700/80 shadow-[0_4px_18px_-6px_rgba(15,23,42,0.16),inset_0_-1px_0_rgba(255,255,255,0.6)] print:hidden">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {/* Botão Menu Tátil Mobile + Toggle Desktop quando recolhido (Estilo Enf+) */}
            <button
              type="button"
              onClick={toggleSidebar}
              className={cn(
                'inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/15 text-teal-700 dark:text-teal-300 text-xs font-bold shadow-2xs transition-all cursor-pointer shrink-0',
                !isCollapsed && 'lg:hidden'
              )}
              title="Abrir menu de navegação"
            >
              <Menu className="w-4 h-4 lg:hidden" />
              <PanelLeft className="w-4 h-4 hidden lg:block" />
              <span className="hidden xs:inline lg:hidden">Menu</span>
            </button>

            {/* Ícone colorido da categoria da tela */}
            <div
              className={cn(
                'w-9 h-9 rounded-xl hidden sm:flex items-center justify-center shrink-0 ring-1 ring-inset ring-black/5 dark:ring-white/10 shadow-2xs',
                meta.iconBg,
                meta.iconText
              )}
            >
              <RouteIcon className="w-4.5 h-4.5 stroke-[2.1]" />
            </div>

            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-foreground truncate leading-tight">
                  {title}
                </h1>
                {!isDashboard && (
                  <span
                    className={cn(
                      'hidden md:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border shrink-0',
                      meta.pillClass
                    )}
                  >
                    {meta.category}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-[11px] text-muted-foreground truncate leading-tight hidden sm:block max-w-xl">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="Busca Rápida Global (Ctrl+K)"
              className="inline-flex items-center gap-2 h-8 px-2.5 rounded-lg text-xs font-medium bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/80 transition-all cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="hidden md:inline">Buscar</span>
              <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono bg-background border border-border rounded">
                Ctrl + K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => openQuickAction()}
              title="Lançamento Rápido: conta, tarefa, compra, compromisso (Alt + N)"
              className="hidden sm:inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition-all shrink-0 active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline text-[11px]">Lançar</span>
              <kbd className="hidden xl:inline-flex px-1 text-[9px] font-mono bg-white/20 rounded">Alt+N</kbd>
            </button>

            {!isEmergency && !isDashboard && (
              <Link
                to="/saude?sos=1"
                title="Cartão S.O.S. de Emergência da Casa"
                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs transition-all shrink-0 active:scale-95"
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline text-[11px]">S.O.S.</span>
              </Link>
            )}

            {actions}

            <Link
              to="/configuracoes"
              title={`${user?.name || 'Perfil'} • Configurações`}
              className="hidden sm:flex pl-1.5 ml-0.5 border-l border-border/70 items-center"
            >
              <Avatar className="h-8 w-8 border border-slate-300 dark:border-slate-700 hover:ring-2 hover:ring-teal-500/40 transition-all">
                {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name} />}
                <AvatarFallback
                  style={{ backgroundColor: user?.color || '#0f766e' }}
                  className="text-white text-[11px] font-bold"
                >
                  {getInitials(user?.name)}
                </AvatarFallback>
              </Avatar>
            </Link>
          </div>
        </div>
      </header>
      <GlobalSearchModal open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
};
