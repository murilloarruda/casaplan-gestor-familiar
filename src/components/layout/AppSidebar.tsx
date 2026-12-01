import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
  ChevronDown,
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
import { api } from '@/lib/api';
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
      { title: 'Painel', path: '/', icon: LayoutDashboard, iconColor: 'text-teal-600 dark:text-teal-400', iconBg: 'bg-teal-500/12' },
      { title: 'Calendário', path: '/calendario', icon: CalendarDays, iconColor: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-500/12' },
      { title: 'Emergência', path: '/emergencia', icon: ShieldAlert, iconColor: 'text-rose-600 dark:text-rose-400', iconBg: 'bg-rose-500/12' },
    ],
  },
  {
    title: 'Financeiro',
    items: [
      { title: 'Contas & Salários', path: '/financas', icon: Wallet, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/12' },
      { title: 'Rateio Familiar', path: '/rateio', icon: Scale, iconColor: 'text-indigo-600 dark:text-indigo-400', iconBg: 'bg-indigo-500/12' },
      { title: 'Cartões de Crédito', path: '/cartoes', icon: CreditCard, iconColor: 'text-amber-600 dark:text-amber-400', iconBg: 'bg-amber-500/12' },
      { title: 'Metas, Teto & Radar', path: '/planejamento', icon: PiggyBank, iconColor: 'text-cyan-600 dark:text-cyan-400', iconBg: 'bg-cyan-500/12' },
    ],
  },
  {
    title: 'Casa & Organização',
    items: [
      { title: 'Casa & Compras', path: '/casa', icon: ShoppingCart, iconColor: 'text-orange-600 dark:text-orange-400', iconBg: 'bg-orange-500/12' },
      { title: 'Gestão Escolar', path: '/escola', icon: GraduationCap, iconColor: 'text-violet-600 dark:text-violet-400', iconBg: 'bg-violet-500/12' },
      { title: 'Tarefas da Casa', path: '/tarefas', icon: CheckSquare, iconColor: 'text-sky-600 dark:text-sky-400', iconBg: 'bg-sky-500/12' },
      { title: 'Projetos', path: '/projetos', icon: FolderKanban, iconColor: 'text-fuchsia-600 dark:text-fuchsia-400', iconBg: 'bg-fuchsia-500/12' },
      { title: 'Viagens & Datas', path: '/viagens-datas', icon: Plane, iconColor: 'text-pink-600 dark:text-pink-400', iconBg: 'bg-pink-500/12' },
      { title: 'Cofre, Garagem & Saúde', path: '/cofre', icon: ShieldCheck, iconColor: 'text-teal-600 dark:text-teal-400', iconBg: 'bg-teal-500/12' },
      { title: 'Pontos & Resumo', path: '/engajamento', icon: Trophy, iconColor: 'text-yellow-600 dark:text-yellow-400', iconBg: 'bg-yellow-500/12' },
    ],
  },
  {
    title: 'Família',
    items: [
      { title: 'Membros', path: '/membros', icon: Users, iconColor: 'text-indigo-600 dark:text-indigo-400', iconBg: 'bg-indigo-500/12' },
      { title: 'Bot WhatsApp', path: '/whatsapp-bot', icon: Bot, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/12' },
      { title: 'Configurações', path: '/configuracoes', icon: Settings, iconColor: 'text-slate-600 dark:text-slate-400', iconBg: 'bg-slate-500/12' },
    ],
  },
];

export const AppSidebar = () => {
  const { isCollapsed, toggleDesktop, isOpenMobile, closeMobile } = useAppSidebar();
  const { user, familyName, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const location = useLocation();

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('casaplan_sidebar_sections') || '{}');
    } catch {
      return {};
    }
  });

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem('casaplan_sidebar_sections', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Badges vivas de pendências (Compras e Tarefas)
  const { data: shopData } = useQuery({
    queryKey: ['shopping'],
    queryFn: () => api.get<{ items: any[] }>('/api/shopping'),
    staleTime: 60_000,
  });
  const { data: tasksData } = useQuery({
    queryKey: ['tasks-dashboard'],
    queryFn: () => api.get<{ tasks: any[] }>('/api/tasks'),
    staleTime: 60_000,
  });

  const pendingShop = (shopData?.items || []).filter((i) => !i.is_checked).length;
  const pendingTasks = (tasksData?.tasks || []).filter((t) => t.status !== 'done').length;

  const getBadgeCount = (path: string) => {
    if (path === '/casa' && pendingShop > 0) return pendingShop;
    if (path === '/tarefas' && pendingTasks > 0) return pendingTasks;
    return 0;
  };

  const renderNavContent = (mobile = false) => {
    const collapsed = !mobile && isCollapsed;
    return (
      <div className="flex flex-col h-full bg-gradient-to-b from-card via-card to-muted/35 dark:from-slate-900/95 dark:via-slate-900 dark:to-slate-950 border-r border-border/75 shadow-[6px_0_24px_-12px_rgba(15,23,42,0.10)] dark:shadow-[6px_0_28px_-10px_rgba(0,0,0,0.55)]">
        {/* Topo / Marca com profundidade */}
        <div className={cn('h-16 flex items-center border-b border-border/60 px-4', collapsed ? 'justify-center' : 'justify-between')}>
          <Link to="/" className="flex items-center gap-3 min-w-0 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-teal-600/25 group-hover:scale-105 transition-transform">
              <Home className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-bold text-sm tracking-tight leading-none truncate">CasaPlan</p>
                <p className="text-[11px] text-muted-foreground truncate mt-1">{familyName}</p>
              </div>
            )}
          </Link>

          {mobile ? (
            <Button variant="ghost" size="icon" className="rounded-xl" onClick={closeMobile}>
              <X className="w-5 h-5" />
            </Button>
          ) : !collapsed ? (
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl hover:bg-muted/80" onClick={toggleDesktop} title="Recolher menu">
              <ChevronLeft className="w-4 h-4" />
            </Button>
          ) : null}
        </div>

        {/* Navegação com indicador vivo e micro-interações */}
        <div className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
          {collapsed && (
            <div className="flex justify-center mb-2">
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl" onClick={toggleDesktop} title="Expandir menu">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          )}

          <TooltipProvider delayDuration={100}>
            {NAV_SECTIONS.map((section) => {
              const isSectionClosed = !collapsed && Boolean(collapsedSections[section.title]);
              return (
                <div key={section.title} className="space-y-1">
                  {!collapsed && (
                    <button
                      type="button"
                      onClick={() => toggleSection(section.title)}
                      className="w-full px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground/75 hover:text-foreground transition-colors"
                    >
                      <span>{section.title}</span>
                      <ChevronDown className={cn('w-3 h-3 transition-transform duration-200', isSectionClosed && '-rotate-90')} />
                    </button>
                  )}
                  {!isSectionClosed &&
                    section.items.map((item) => {
                      const active = item.path === '/'
                        ? location.pathname === '/'
                        : location.pathname.startsWith(item.path);
                      const Icon = item.icon;
                      const badgeCount = getBadgeCount(item.path);
                      const linkEl = (
                        <Link
                          key={item.path}
                          to={item.path}
                          className={cn(
                            'group relative flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-all duration-200',
                            collapsed ? 'justify-center px-2' : 'hover:translate-x-1',
                            active
                              ? 'bg-gradient-to-r from-teal-500/15 via-teal-500/8 to-transparent text-teal-800 dark:text-teal-200 font-semibold border border-teal-500/20 shadow-sm'
                              : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground border border-transparent'
                          )}
                        >
                          {active && !collapsed && (
                            <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-teal-500 shadow-[0_0_8px_rgba(20,184,166,0.7)]" />
                          )}
                          <span
                            className={cn(
                              'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110',
                              active ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/30' : item.iconBg
                            )}
                          >
                            <Icon className={cn('w-4 h-4', active ? 'text-white' : item.iconColor)} />
                          </span>
                          {!collapsed && <span className="truncate flex-1">{item.title}</span>}
                          {!collapsed && badgeCount > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-teal-600/15 text-teal-700 dark:text-teal-300">
                              {badgeCount}
                            </span>
                          )}
                        </Link>
                      );

                      if (collapsed) {
                        return (
                          <Tooltip key={item.path}>
                            <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                            <TooltipContent side="right" className="font-medium">{item.title}</TooltipContent>
                          </Tooltip>
                        );
                      }
                      return linkEl;
                    })}
                </div>
              );
            })}
          </TooltipProvider>
        </div>

        {/* Rodapé / Card de Perfil Elevado */}
        <div className="p-3 border-t border-border/60">
          <div className={cn('rounded-2xl bg-muted/50 border border-border/60 p-2.5 space-y-2', collapsed && 'p-1.5')}>
            <div className={cn('flex items-center gap-2.5', collapsed ? 'justify-center' : 'px-0.5')}>
              <Avatar className="w-8 h-8 shrink-0 ring-2 ring-teal-500/30">
                {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name} />}
                <AvatarFallback style={{ backgroundColor: user?.color || '#0f766e' }} className="text-white text-xs font-bold">
                  {getInitials(user?.name)}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate leading-tight">{user?.name}</p>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    {user?.relationship || (user?.role === 'admin' ? 'Admin' : 'Membro')}
                  </p>
                </div>
              )}
            </div>

            <div className={cn('flex items-center gap-1', collapsed ? 'flex-col' : 'justify-between')}>
              <Button
                variant="ghost"
                size="sm"
                className={cn('text-xs text-muted-foreground hover:text-foreground rounded-xl', collapsed ? 'w-8 h-8 p-0' : 'flex-1 justify-start gap-2 h-8')}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                title="Alternar tema"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />}
                {!collapsed && <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}</span>}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                onClick={signOut}
                title="Sair"
              >
                <LogOut className="w-3.5 h-3.5" />
              </Button>
            </div>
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
          'hidden lg:block fixed inset-y-0 left-0 z-30 transition-all duration-300 ease-out',
          isCollapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200" onClick={closeMobile} />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl animate-in slide-in-from-left duration-200">
            {renderNavContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
