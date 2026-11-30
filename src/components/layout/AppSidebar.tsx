import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  CreditCard,
  Scale,
  CheckSquare,
  FolderKanban,
  CalendarDays,
  Users,
  Settings,
  Sun,
  Moon,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Home,
  X,
  ShoppingCart,
  PiggyBank,
  ShieldCheck,
  Trophy,
  GraduationCap,
  ShieldAlert,
  Plane,
  Bot,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { getInitials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const NAV_SECTIONS = [
  {
    title: 'Principal',
    items: [
      { title: 'Painel', path: '/', icon: LayoutDashboard },
      { title: 'Calendário', path: '/calendario', icon: CalendarDays },
      { title: 'Emergência', path: '/emergencia', icon: ShieldAlert },
    ],
  },
  {
    title: 'Financeiro',
    items: [
      { title: 'Contas & Salários', path: '/financas', icon: Wallet },
      { title: 'Rateio Familiar', path: '/rateio', icon: Scale },
      { title: 'Cartões de Crédito', path: '/cartoes', icon: CreditCard },
      { title: 'Metas, Teto & Radar', path: '/planejamento', icon: PiggyBank },
    ],
  },
  {
    title: 'Casa & Organização',
    items: [
      { title: 'Casa & Compras', path: '/casa', icon: ShoppingCart },
      { title: 'Gestão Escolar', path: '/escola', icon: GraduationCap },
      { title: 'Tarefas da Casa', path: '/tarefas', icon: CheckSquare },
      { title: 'Projetos', path: '/projetos', icon: FolderKanban },
      { title: 'Viagens & Datas', path: '/viagens-datas', icon: Plane },
      { title: 'Cofre, Garagem & Saúde', path: '/cofre', icon: ShieldCheck },
      { title: 'Pontos & Resumo', path: '/engajamento', icon: Trophy },
    ],
  },
  {
    title: 'Família',
    items: [
      { title: 'Membros', path: '/membros', icon: Users },
      { title: 'Bot WhatsApp', path: '/whatsapp-bot', icon: Bot },
      { title: 'Configurações', path: '/configuracoes', icon: Settings },
    ],
  },
];

export const AppSidebar = () => {
  const { isCollapsed, toggleDesktop, isOpenMobile, closeMobile } = useAppSidebar();
  const { user, familyName, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const location = useLocation();

  const renderNavContent = (mobile = false) => {
    const collapsed = !mobile && isCollapsed;
    return (
      <div className="flex flex-col h-full bg-card border-r border-border">
        {/* Topo / Marca */}
        <div className={cn('h-16 flex items-center border-b border-border px-4', collapsed ? 'justify-center' : 'justify-between')}>
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Home className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-bold text-sm tracking-tight leading-none truncate">CasaPlan</p>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">{familyName}</p>
              </div>
            )}
          </Link>

          {mobile ? (
            <Button variant="ghost" size="icon" onClick={closeMobile}>
              <X className="w-5 h-5" />
            </Button>
          ) : !collapsed ? (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleDesktop} title="Recolher menu">
              <ChevronLeft className="w-4 h-4" />
            </Button>
          ) : null}
        </div>

        {/* Navegação */}
        <div className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
          {collapsed && (
            <div className="flex justify-center mb-2">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleDesktop} title="Expandir menu">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          )}

          <TooltipProvider delayDuration={100}>
            {NAV_SECTIONS.map((section) => (
              <div key={section.title} className="space-y-1">
                {!collapsed && (
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80 mb-1.5">
                    {section.title}
                  </p>
                )}
                {section.items.map((item) => {
                  const active = item.path === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.path);
                  const Icon = item.icon;
                  const linkEl = (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                        collapsed && 'justify-center px-2',
                        active
                          ? 'bg-teal-600/10 text-teal-700 dark:text-teal-300 font-semibold'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      )}
                    >
                      <Icon className={cn('w-4 h-4 shrink-0', active && 'text-teal-600 dark:text-teal-400')} />
                      {!collapsed && <span className="truncate">{item.title}</span>}
                    </Link>
                  );

                  if (collapsed) {
                    return (
                      <Tooltip key={item.path}>
                        <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                        <TooltipContent side="right">{item.title}</TooltipContent>
                      </Tooltip>
                    );
                  }
                  return linkEl;
                })}
              </div>
            ))}
          </TooltipProvider>
        </div>

        {/* Rodapé / Perfil + Tema + Sair */}
        <div className="border-t border-border p-3 space-y-2">
          <div className={cn('flex items-center gap-2.5', collapsed ? 'justify-center' : 'px-1')}>
            <Avatar className="w-8 h-8 shrink-0">
              {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name} />}
              <AvatarFallback style={{ backgroundColor: user?.color || '#0f766e' }} className="text-white text-xs font-bold">
                {getInitials(user?.name)}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{user?.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">{user?.relationship || (user?.role === 'admin' ? 'Admin' : 'Membro')}</p>
              </div>
            )}
          </div>

          <div className={cn('flex items-center gap-1', collapsed ? 'flex-col' : 'justify-between')}>
            <Button
              variant="ghost"
              size="sm"
              className={cn('text-xs text-muted-foreground', collapsed ? 'w-9 h-9 p-0' : 'flex-1 justify-start gap-2')}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title="Alternar tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {!collapsed && <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}</span>}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={signOut}
              title="Sair"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block fixed inset-y-0 left-0 z-30 transition-all duration-300',
          isCollapsed ? 'w-[70px]' : 'w-64'
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={closeMobile} />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {renderNavContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
