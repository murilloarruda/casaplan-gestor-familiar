import React, { useState, useMemo, useEffect } from 'react';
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
  ChevronsUpDown,
  Search,
  Star,
  X,
  ShoppingCart,
  PiggyBank,
  ShieldCheck,
  Trophy,
  GraduationCap,
  ShieldAlert,
  Plane,
  Bot,
  HeartHandshake,
  HeartPulse,
  Thermometer,
  Pill,
  Phone,
  Car,
  Sparkles,
  Syringe,
  Home,
  Clock,
  StickyNote,
  Wrench,
  FileSpreadsheet,
  Boxes,
  LucideIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { getInitials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { CasaPlanIcon } from '@/components/CasaPlanLogo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface NavItem {
  id: string;
  title: string;
  path: string;
  icon: LucideIcon;
  iconColor: string;
  keywords: string;
  isEmergency?: boolean;
}

interface NavSection {
  title: string;
  icon?: LucideIcon;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Dia a Dia',
    items: [
      {
        id: 'painel',
        title: 'Painel da Casa',
        path: '/',
        icon: LayoutDashboard,
        iconColor: 'text-teal-600 dark:text-teal-400',
        keywords: 'painel inicio home resumo clima rotina maquina semaforo tablet',
      },
      {
        id: 'calendario',
        title: 'Agenda',
        path: '/calendario',
        icon: CalendarDays,
        iconColor: 'text-sky-600 dark:text-sky-400',
        keywords: 'agenda calendario compromissos eventos google feriados',
      },
      {
        id: 'tarefas',
        title: 'Tarefas',
        path: '/tarefas',
        icon: CheckSquare,
        iconColor: 'text-sky-600 dark:text-sky-400',
        keywords: 'tarefas afazeres limpeza pendencias casa',
      },
      {
        id: 'rotinas',
        title: 'Rotinas & Hábitos',
        path: '/rotinas',
        icon: Clock,
        iconColor: 'text-teal-600 dark:text-teal-400',
        keywords: 'rotina rotinas habitos horarios consistencia sequencia diaria',
      },
      {
        id: 'recados',
        title: 'Mural de Recados',
        path: '/recados',
        icon: StickyNote,
        iconColor: 'text-amber-500 dark:text-amber-400',
        keywords: 'mural recados avisos postit lembretes notas tablet',
      },
      {
        id: 'alimentacao',
        title: 'Alimentação',
        path: '/alimentacao',
        icon: ShoppingCart,
        iconColor: 'text-orange-600 dark:text-orange-400',
        keywords: 'alimentacao mercado lista compras dispensa acougue cardapio janta almoco receitas cozinha',
      },
    ],
  },
  {
    title: 'Manutenção',
    icon: Wrench,
    items: [
      {
        id: 'manut-garagem',
        title: 'Veículos & Preventivas',
        path: '/manutencao?tab=garagem',
        icon: Car,
        iconColor: 'text-amber-600 dark:text-amber-400',
        keywords: 'carro veiculo garagem manutencao oleo revisao preventiva ar condicionado caixa dagua',
      },
      {
        id: 'manut-reparos',
        title: 'Pequenos Reparos',
        path: '/manutencao?tab=reparos',
        icon: Wrench,
        iconColor: 'text-orange-600 dark:text-orange-400',
        keywords: 'reparos consertos casa torneira fechadura lampada eletrica hidraulica',
      },
      {
        id: 'manut-orcamentos',
        title: 'Orçamentos',
        path: '/manutencao?tab=orcamentos',
        icon: FileSpreadsheet,
        iconColor: 'text-teal-600 dark:text-teal-400',
        keywords: 'orcamentos cotacoes comparativo prestadores servicos',
      },
      {
        id: 'manut-projetos',
        title: 'Projetos & Obras',
        path: '/manutencao?tab=projetos',
        icon: FolderKanban,
        iconColor: 'text-fuchsia-600 dark:text-fuchsia-400',
        keywords: 'projetos reforma obra construcao etapas',
      },
      {
        id: 'manut-inventario',
        title: 'Inventário & Contatos',
        path: '/manutencao?tab=inventario',
        icon: Boxes,
        iconColor: 'text-indigo-600 dark:text-indigo-400',
        keywords: 'inventario bens eletrodomesticos voltagem serie contatos prestadores eletricista encanador',
      },
    ],
  },
  {
    title: 'Saúde',
    icon: HeartPulse,
    items: [
      {
        id: 'saude',
        title: 'Família',
        path: '/saude',
        icon: HeartPulse,
        iconColor: 'text-rose-600 dark:text-rose-400',
        keywords: 'familia saude prontuario vacina vacinacao carteira caderneta sus pni crianca adulto pet febre temperatura consultas exames imc treino crescimento farmacinha remedios sos emergencia',
      },
    ],
  },
  {
    title: 'Família & Rotina',
    icon: HeartHandshake,
    items: [
      {
        id: 'escola',
        title: 'Escola',
        path: '/escola',
        icon: GraduationCap,
        iconColor: 'text-violet-600 dark:text-violet-400',
        keywords: 'escola filha filho aulas grade mochila provas trabalhos boletim materiais',
      },
      {
        id: 'viagens',
        title: 'Viagens & Datas',
        path: '/viagens-datas',
        icon: Plane,
        iconColor: 'text-pink-600 dark:text-pink-400',
        keywords: 'viagens malas ferias aniversarios datas presentes desejos wishlist pontos mesada recompensas enquetes votacao resumo',
      },
    ],
  },
  {
    title: 'Financeiro & Documentos',
    icon: Wallet,
    items: [
      {
        id: 'financas',
        title: 'Finanças do Mês',
        path: '/financas',
        icon: Wallet,
        iconColor: 'text-emerald-600 dark:text-emerald-400',
        keywords: 'contas despesas salarios entradas boletos extrato comprovante pdf cartoes credito fatura limite rateio divisao acerto',
      },
      {
        id: 'planejamento',
        title: 'Planejamento',
        path: '/planejamento',
        icon: PiggyBank,
        iconColor: 'text-cyan-600 dark:text-cyan-400',
        keywords: 'metas cofrinho orcamento teto patrimonio contas bancarias previsao 12 meses assinaturas csv',
      },
      {
        id: 'cofre',
        title: 'Cofre & Garantias',
        path: '/cofre',
        icon: ShieldCheck,
        iconColor: 'text-teal-600 dark:text-teal-400',
        keywords: 'cofre documentos garantias notas fiscais contratos rg cpf passaporte escritura',
      },
    ],
  },
];

// Atalhos diretos exibidos somente ao digitar na busca rápida da sidebar
const SEARCH_SHORTCUTS: NavItem[] = [
  { id: 'sh-vacinas', title: 'Carteira de Vacinação', path: '/saude?tab=vacinas', icon: Syringe, iconColor: 'text-cyan-600', keywords: 'vacina vacinacao carteira caderneta pni sus doses' },
  { id: 'sh-febre', title: 'Sintomas & Diário de Febre', path: '/saude?tab=sintomas', icon: Thermometer, iconColor: 'text-rose-600', keywords: 'febre temperatura sintomas pressao glicemia remedio dipirona paracetamol pediatra' },
  { id: 'sh-sos', title: 'Cartão S.O.S. Emergência', path: '/saude?sos=1', icon: ShieldAlert, iconColor: 'text-rose-600', keywords: 'sos emergencia alergia sangue samu bombeiros hospital', isEmergency: true },
  { id: 'sh-cartoes', title: 'Cartões & Faturas', path: '/financas?tab=cartoes', icon: CreditCard, iconColor: 'text-amber-600', keywords: 'cartoes credito fatura limite' },
  { id: 'sh-rateio', title: 'Equilíbrio & Rateio', path: '/financas?tab=rateio', icon: Scale, iconColor: 'text-indigo-600', keywords: 'rateio divisao acerto proporcional' },
  { id: 'sh-garagem', title: 'Veículos & Preventivas', path: '/manutencao?tab=garagem', icon: Car, iconColor: 'text-amber-600', keywords: 'carro veiculo garagem revisao oleo km' },
  { id: 'sh-projetos', title: 'Projetos & Obras', path: '/manutencao?tab=projetos', icon: FolderKanban, iconColor: 'text-fuchsia-600', keywords: 'projetos obra reforma' },
  { id: 'sh-contatos', title: 'Contatos & Prestadores', path: '/manutencao?tab=contatos', icon: Phone, iconColor: 'text-teal-600', keywords: 'contatos prestadores eletricista encanador chaveiro oficina' },
  { id: 'sh-engajamento', title: 'Pontos, Mesada & Enquetes', path: '/viagens-datas?tab=familia', icon: Trophy, iconColor: 'text-amber-500', keywords: 'pontos recompensas mesada enquetes votacao resumo' },
  { id: 'sh-membros', title: 'Membros da Família', path: '/configuracoes?tab=membros', icon: Users, iconColor: 'text-indigo-600', keywords: 'membros usuarios familia renda' },
  { id: 'sh-config', title: 'Configurações & Backup', path: '/configuracoes', icon: Settings, iconColor: 'text-slate-600', keywords: 'configuracoes backup pin categorias perfil google' },
];

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const AppSidebar = () => {
  const { isCollapsed, toggleDesktop, isOpenMobile, closeMobile } = useAppSidebar();
  const { user, familyName, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const location = useLocation();

  const [sidebarSearch, setSidebarSearch] = useState('');

  // Modo Conforto Noturno (filtro âmbar suave igual ao Enf+)
  const [isNightDimmer, setIsNightDimmer] = useState<boolean>(() => {
    try {
      return localStorage.getItem('casaplan_night_dimmer') === 'true';
    } catch {
      return false;
    }
  });

  const toggleNightDimmer = () => {
    const next = !isNightDimmer;
    setIsNightDimmer(next);
    try {
      localStorage.setItem('casaplan_night_dimmer', String(next));
      window.dispatchEvent(new Event('casaplan-night-dimmer-change'));
    } catch {
      // ignore
    }
    toast.info(next ? '🌙 Conforto ocular noturno ativado' : '☀️ Brilho normal restaurado');
  };

  // Favoritos fixados com ⭐ (estilo Enf+)
  const pinnedKey = `casaplan_pinned_nav_${user?.id || 'default'}`;
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(pinnedKey) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(pinnedKey) || '[]');
      if (Array.isArray(parsed)) setPinnedIds(parsed);
    } catch {
      // ignore
    }
  }, [pinnedKey]);

  const togglePin = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(pinnedKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      toast.success(next.includes(id) ? '⭐ Fixado em Meus Favoritos!' : 'Removido dos favoritos.');
      return next;
    });
  };

  // Seções recolhíveis
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {
      'Meus Favoritos': true,
      'Casa & Manutenção': true,
      Saúde: true,
      'Família & Rotina': true,
      'Financeiro & Documentos': true,
    };
    try {
      const saved = JSON.parse(localStorage.getItem('casaplan_sidebar_expanded_v4') || '{}');
      return { ...defaults, ...saved };
    } catch {
      return defaults;
    }
  });

  const toggleSectionAccordion = (title: string) => {
    setExpandedSections((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem('casaplan_sidebar_expanded_v4', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleAllSections = () => {
    const collapsibleTitles = NAV_SECTIONS.filter((s) => s.title !== 'Dia a Dia').map((s) => s.title);
    const anyOpen = collapsibleTitles.some((t) => expandedSections[t]);
    const next: Record<string, boolean> = { ...expandedSections };
    collapsibleTitles.forEach((t) => {
      next[t] = !anyOpen;
    });
    setExpandedSections(next);
    try {
      localStorage.setItem('casaplan_sidebar_expanded_v4', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Badges vivas de pendências (Compras e Tarefas)
  const { data: shopData } = useQuery({
    queryKey: ['shopping'],
    queryFn: () => api.get<{ items: any[] }>('/api/shopping'),
    staleTime: 60_000,
  });
  const { data: tasksData } = useQuery({
    queryKey: ['tasks-sidebar-badge'],
    queryFn: () => api.get<{ tasks: any[] }>('/api/tasks?status=open'),
    staleTime: 60_000,
  });

  const pendingShop = (shopData?.items || []).filter((i) => !i.is_checked).length;
  const pendingTasks = (tasksData?.tasks || []).length;

  const getBadgeText = (path: string): string | null => {
    if (path === '/alimentacao' && pendingShop > 0) return String(pendingShop);
    if (path === '/tarefas' && pendingTasks > 0) return String(pendingTasks);
    return null;
  };

  const isItemActive = (item: NavItem) => {
    const [basePath, queryStr] = item.path.split('?');
    if (basePath === '/') return location.pathname === '/';
    const pathMatch = location.pathname === basePath || location.pathname.startsWith(`${basePath}/`);
    if (!pathMatch) return false;
    if (queryStr) {
      const targetTab = new URLSearchParams(queryStr).get('tab');
      const currentTab = new URLSearchParams(location.search).get('tab') || (basePath === '/manutencao' ? 'garagem' : '');
      return targetTab === currentTab;
    }
    return true;
  };

  const allItemsFlat = useMemo(() => NAV_SECTIONS.flatMap((s) => s.items), []);
  const pinnedItems = useMemo(
    () => allItemsFlat.filter((it) => pinnedIds.includes(it.id)),
    [allItemsFlat, pinnedIds]
  );

  const filteredSections = useMemo(() => {
    const q = normalizeSearchText(sidebarSearch.trim());
    if (!q) return NAV_SECTIONS;
    const baseFiltered = NAV_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter(
        (it) =>
          normalizeSearchText(it.title).includes(q) ||
          normalizeSearchText(it.keywords).includes(q)
      ),
    })).filter((sec) => sec.items.length > 0);

    const shortcutMatches = SEARCH_SHORTCUTS.filter(
      (it) =>
        normalizeSearchText(it.title).includes(q) ||
        normalizeSearchText(it.keywords).includes(q)
    );
    if (shortcutMatches.length > 0) {
      baseFiltered.push({ title: 'Atalhos Diretos', items: shortcutMatches });
    }
    return baseFiltered;
  }, [sidebarSearch]);

  const firstName = user?.name?.split(' ')[0] || 'Membro';

  const renderNavLinks = (collapsed: boolean) => {
    const isFiltering = sidebarSearch.trim().length > 0;

    return (
      <div className="flex-1 flex flex-col min-h-0">
        {/* BARRA DE BUSCA FIXA NO TOPO (Padrão Enf+) */}
        {!collapsed && (
          <div className="px-3 py-2.5 border-b border-border/80 bg-muted/35 dark:bg-slate-900 shrink-0">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Buscar tela ou função..."
                  className="w-full h-8 pl-8 pr-7 text-xs rounded-xl bg-background border border-input text-foreground placeholder:text-muted-foreground shadow-2xs focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                />
                {sidebarSearch && (
                  <button
                    type="button"
                    onClick={() => setSidebarSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5 rounded-md"
                    title="Limpar busca"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={toggleAllSections}
                    className="h-8 w-8 rounded-xl border border-input bg-background hover:bg-muted text-muted-foreground hover:text-foreground shadow-2xs flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    title="Expandir / Recolher seções"
                  >
                    <ChevronsUpDown className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="text-xs font-semibold">
                  Expandir / Recolher tudo
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        )}

        {/* LISTA ROLÁVEL DE NAVEGAÇÃO */}
        <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-2.5 no-scrollbar">
          {filteredSections.length === 0 && (
            <div className="text-center py-8 px-3 space-y-1.5">
              <p className="text-xs font-bold text-muted-foreground">Nenhum módulo encontrado</p>
              <button
                type="button"
                onClick={() => setSidebarSearch('')}
                className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Limpar filtro
              </button>
            </div>
          )}

          {filteredSections.map((section, idx) => {
            const isAlwaysOpen = section.title === 'Dia a Dia' || section.title === 'Atalhos Diretos';
            const hasActiveChild = section.items.some((it) => isItemActive(it));
            const isOpen =
              collapsed || isAlwaysOpen || isFiltering || Boolean(expandedSections[section.title]);

            return (
              <React.Fragment key={section.title}>
                <div
                  className={cn(
                    'space-y-0.5',
                    !collapsed && idx > 0 && 'pt-2.5 border-t border-slate-300/80 dark:border-slate-800'
                  )}
                >
                  {!collapsed ? (
                    isAlwaysOpen ? (
                      <div className="text-[10px] text-muted-foreground uppercase font-extrabold tracking-[0.13em] px-2.5 pb-1 select-none">
                        {section.title}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleSectionAccordion(section.title)}
                        className={cn(
                          'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[11px] uppercase font-bold tracking-[0.08em] transition-colors select-none cursor-pointer group',
                          hasActiveChild
                            ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10'
                            : 'text-foreground/75 hover:text-foreground hover:bg-muted/70'
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {section.icon && (
                            <section.icon
                              className={cn(
                                'w-3.5 h-3.5 shrink-0',
                                hasActiveChild
                                  ? 'text-teal-600 dark:text-teal-400'
                                  : 'text-muted-foreground group-hover:text-teal-600 dark:group-hover:text-teal-400'
                              )}
                            />
                          )}
                          <span className="truncate">{section.title}</span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <span className="px-1.5 py-0.5 rounded-full bg-muted text-[10px] font-bold text-muted-foreground tabular-nums leading-none">
                            {section.items.length}
                          </span>
                          <ChevronDown
                            className={cn(
                              'w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-200 shrink-0',
                              isOpen ? 'rotate-0' : '-rotate-90'
                            )}
                          />
                        </span>
                      </button>
                    )
                  ) : (
                    idx > 0 && <div className="h-[1px] bg-border/80 mx-2 my-2" />
                  )}

                  {isOpen && (
                    <div className="space-y-0.5 pt-0.5">
                      {section.items.map((item) => {
                        const active = isItemActive(item);
                        const Icon = item.icon;
                        const isPinned = pinnedIds.includes(item.id);
                        const canPin = item.id !== 'painel';
                        const badgeText = getBadgeText(item.path);

                        if (collapsed) {
                          return (
                            <Tooltip key={item.path}>
                              <TooltipTrigger asChild>
                                <Link
                                  to={item.path}
                                  onClick={() => closeMobile()}
                                  className={cn(
                                    'w-10 h-10 mx-auto rounded-xl flex items-center justify-center transition-all duration-150 relative',
                                    active
                                      ? item.isEmergency
                                        ? 'bg-rose-600 text-white shadow-xs shadow-rose-900/20 font-bold'
                                        : 'bg-teal-600 text-white shadow-xs shadow-teal-900/20 font-bold'
                                      : item.isEmergency
                                        ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                                        : 'text-slate-700 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 hover:text-teal-700 dark:hover:text-slate-100 hover:shadow-2xs'
                                  )}
                                >
                                  <Icon
                                    className={cn(
                                      'w-4 h-4 shrink-0',
                                      active ? 'text-white' : item.iconColor
                                    )}
                                  />
                                  {badgeText && !active && (
                                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-teal-500 ring-2 ring-background" />
                                  )}
                                </Link>
                              </TooltipTrigger>
                              <TooltipContent side="right" className="font-semibold text-xs flex items-center gap-1.5">
                                <span>{item.title}</span>
                                {badgeText && (
                                  <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4">
                                    {badgeText}
                                  </Badge>
                                )}
                              </TooltipContent>
                            </Tooltip>
                          );
                        }

                        return (
                          <Link
                            key={item.path}
                            to={item.path}
                            onClick={() => closeMobile()}
                            className={cn(
                              'flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition-all duration-150 group min-h-[36px] relative border',
                              active
                                ? item.isEmergency
                                  ? 'bg-rose-600 text-white border-rose-700 font-bold shadow-xs shadow-rose-900/15'
                                  : 'bg-teal-600 text-white border-teal-700 font-bold shadow-xs shadow-teal-900/15'
                                : item.isEmergency
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold border-transparent hover:bg-rose-500/10 hover:border-rose-500/20'
                                  : 'text-slate-800 dark:text-slate-300 font-medium border-transparent hover:bg-white dark:hover:bg-slate-800/80 hover:border-slate-300/90 dark:hover:border-slate-700/70 hover:text-teal-700 dark:hover:text-white hover:shadow-2xs'
                            )}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={cn(
                                  'w-4 h-4 shrink-0 transition-colors',
                                  active ? 'text-white' : item.iconColor
                                )}
                              />
                              <span className="truncate">{item.title}</span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {badgeText && (
                                <span
                                  className={cn(
                                    'text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums shrink-0 leading-none',
                                    active
                                      ? 'bg-white/20 text-white'
                                      : 'bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-300 border border-slate-300 dark:border-slate-700/80'
                                  )}
                                >
                                  {badgeText}
                                </span>
                              )}
                              {canPin && (
                                <button
                                  type="button"
                                  onClick={(e) => togglePin(e, item.id)}
                                  title={isPinned ? 'Remover dos favoritos' : 'Fixar em Meus Favoritos'}
                                  className={cn(
                                    'p-1 rounded-md transition-opacity cursor-pointer',
                                    isPinned ? 'opacity-100' : 'opacity-0 group-hover:opacity-80 hover:opacity-100'
                                  )}
                                >
                                  <Star
                                    className={cn(
                                      'w-3 h-3',
                                      isPinned
                                        ? active
                                          ? 'fill-amber-300 text-amber-300'
                                          : 'fill-amber-500 text-amber-500'
                                        : active
                                          ? 'text-white/70'
                                          : 'text-slate-400 hover:text-amber-500'
                                    )}
                                  />
                                </button>
                              )}
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* SEÇÃO DE FAVORITOS FIXADOS PELO USUÁRIO (⭐ Estilo Enf+) */}
                {!collapsed && !isFiltering && section.title === 'Dia a Dia' && pinnedItems.length > 0 && (
                  <div className="space-y-0.5 pt-2.5 border-t border-slate-300/80 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => toggleSectionAccordion('Meus Favoritos')}
                      className="w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-[10px] uppercase font-extrabold tracking-[0.13em] text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 transition-colors select-none cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" />
                        <span>Meus Favoritos</span>
                      </span>
                      <ChevronDown
                        className={cn(
                          'w-3 h-3 transition-transform duration-200',
                          expandedSections['Meus Favoritos'] ? 'rotate-0' : '-rotate-90'
                        )}
                      />
                    </button>

                    {Boolean(expandedSections['Meus Favoritos']) && (
                      <div className="space-y-0.5 pt-0.5">
                        {pinnedItems.map((item) => {
                          const active = isItemActive(item);
                          const Icon = item.icon;
                          return (
                            <Link
                              key={`fav-${item.id}`}
                              to={item.path}
                              onClick={() => closeMobile()}
                              className={cn(
                                'flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-all duration-150 group min-h-[34px] border',
                                active
                                  ? 'bg-teal-600 text-white border-teal-700 font-bold shadow-xs shadow-teal-900/15'
                                  : 'text-slate-800 dark:text-slate-200 font-medium border-transparent hover:bg-white dark:hover:bg-slate-800/80 hover:border-slate-300/90 dark:hover:border-slate-700 hover:text-teal-700 dark:hover:text-white'
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Icon className={cn('w-3.5 h-3.5 shrink-0', active ? 'text-white' : 'text-amber-500 dark:text-amber-400')} />
                                <span className="truncate">{item.title}</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => togglePin(e, item.id)}
                                title="Remover dos favoritos"
                                className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                              >
                                <Star className={cn('w-3 h-3', active ? 'fill-amber-300 text-amber-300' : 'fill-amber-500 text-amber-500')} />
                              </button>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <TooltipProvider delayDuration={150}>
      {/* 1. SIDEBAR DESKTOP PERSISTENTE (100% SÓLIDA — PADRÃO ENF+) */}
      <aside
        className={cn(
          'hidden lg:flex fixed inset-y-0 left-0 z-40 bg-[#d8e1ec] dark:bg-slate-950 text-foreground border-r border-slate-400/55 dark:border-slate-800 flex-col transition-all duration-300 ease-in-out select-none shadow-[4px_0_22px_-8px_rgba(15,23,42,0.18)]',
          isCollapsed ? 'w-[70px]' : 'w-64'
        )}
      >
        {/* Topo / Marca Exclusiva CasaPlan */}
        <div
          className={cn(
            'h-16 flex items-center border-b border-slate-400/45 dark:border-slate-800 px-3.5 shrink-0 bg-[#e4ebf3]/95 dark:bg-slate-900',
            isCollapsed ? 'justify-center px-2' : 'justify-between'
          )}
        >
          {!isCollapsed ? (
            <Link to="/" className="flex items-center gap-2.5 min-w-0 group focus:outline-none">
              <CasaPlanIcon className="w-8 h-8 rounded-xl shadow-xs group-hover:scale-105 transition-transform" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-lg font-black bg-clip-text text-transparent bg-gradient-to-r from-teal-700 via-emerald-700 to-sky-700 dark:from-teal-300 dark:via-emerald-300 dark:to-sky-400 tracking-tight leading-none">
                    CasaPlan
                  </span>
                  <Badge
                    variant="outline"
                    className="text-[9px] font-black tracking-widest uppercase py-0 px-1.5 h-4 bg-teal-500/10 text-teal-800 border-teal-500/30 dark:text-teal-300"
                  >
                    HOME
                  </Badge>
                </div>
                <p className="text-[10px] font-medium text-muted-foreground truncate mt-0.5">
                  {familyName}
                </p>
              </div>
            </Link>
          ) : (
            <Link to="/" title={`CasaPlan — ${familyName}`} className="group flex items-center justify-center">
              <CasaPlanIcon className="w-9 h-9 rounded-xl shadow-xs group-hover:scale-105 transition-transform" />
            </Link>
          )}

          {!isCollapsed && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleDesktop}
              title="Recolher barra lateral"
              className="h-8 w-8 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* Links */}
        {renderNavLinks(isCollapsed)}

        {/* Rodapé Discreto com Configurações & Perfil */}
        <div className="border-t border-slate-400/45 dark:border-slate-800 p-2.5 bg-[#e4ebf3]/95 dark:bg-slate-900 shrink-0 space-y-2">
          {!isCollapsed && (
            <Link
              to="/configuracoes"
              onClick={() => closeMobile()}
              className={cn(
                'flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-all border',
                location.pathname.startsWith('/configuracoes')
                  ? 'bg-teal-600 text-white border-teal-700 font-bold shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 font-medium border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Settings className={cn('w-3.5 h-3.5 shrink-0', location.pathname.startsWith('/configuracoes') ? 'text-white' : 'text-slate-500')} />
                <span className="truncate">Configurações</span>
              </span>
              <span className={cn('text-[9.5px] font-semibold', location.pathname.startsWith('/configuracoes') ? 'text-white/80' : 'text-muted-foreground')}>
                Membros • Bot
              </span>
            </Link>
          )}
          {!isCollapsed ? (
            <div className="flex items-center justify-between gap-1.5 px-0.5">
              <Link
                to="/configuracoes"
                className="flex items-center gap-2 min-w-0 flex-1 p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Abrir Configurações e Perfil"
              >
                <Avatar className="h-8 w-8 border border-slate-300 dark:border-slate-700 shrink-0">
                  {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name} />}
                  <AvatarFallback
                    style={{ backgroundColor: user?.color || '#0f766e' }}
                    className="text-xs font-bold text-white"
                  >
                    {getInitials(user?.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate leading-tight">
                    {firstName}
                  </span>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 truncate leading-tight">
                    {user?.relationship || 'Minha Conta'}
                  </span>
                </div>
              </Link>

              <div className="flex items-center gap-0.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleNightDimmer}
                  title="Filtro Âmbar Noturno (Conforto Ocular)"
                  className={cn(
                    'h-8 w-8 rounded-lg',
                    isNightDimmer
                      ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                  )}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  title={theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
                  className="h-8 w-8 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-500" />
                  ) : (
                    <Moon className="w-4 h-4 text-sky-700" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={signOut}
                  title="Sair"
                  className="h-8 w-8 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-500/10"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link to="/configuracoes">
                    <Avatar className="h-8 w-8 border border-slate-300 dark:border-slate-700 hover:ring-2 hover:ring-teal-500/50 transition-all">
                      {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name} />}
                      <AvatarFallback
                        style={{ backgroundColor: user?.color || '#0f766e' }}
                        className="text-xs font-bold text-white"
                      >
                        {getInitials(user?.name)}
                      </AvatarFallback>
                    </Avatar>
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" className="font-semibold text-xs">
                  {firstName} • Configurações
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={toggleDesktop}
                    className="h-8 w-8 rounded-lg text-slate-700 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 mt-1"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right" className="font-semibold text-xs">
                  Expandir barra lateral
                </TooltipContent>
              </Tooltip>
            </div>
          )}
        </div>
      </aside>

      {/* 2. DRAWER MOBILE OVERLAY (< 1024px — SÓLIDO ESTILO ENF+) */}
      {isOpenMobile && (
        <>
          <div
            onClick={closeMobile}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 lg:hidden animate-in fade-in duration-150"
          />
          <div className="fixed inset-y-0 left-0 w-80 max-w-[86vw] bg-slate-100 dark:bg-slate-950 text-foreground border-r border-border/90 shadow-2xl z-50 flex flex-col lg:hidden select-none animate-in slide-in-from-left duration-200">
            <div className="h-14 flex items-center justify-between border-b border-border/80 px-4 shrink-0 bg-white dark:bg-slate-900">
              <Link to="/" onClick={() => closeMobile()} className="flex items-center gap-2.5">
                <CasaPlanIcon className="w-8 h-8 rounded-xl shadow-xs" />
                <span className="text-lg font-black bg-clip-text text-transparent bg-gradient-to-r from-teal-700 via-emerald-700 to-sky-700 dark:from-teal-300 dark:via-emerald-300 dark:to-sky-400 tracking-tight">
                  CasaPlan
                </span>
              </Link>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={closeMobile}
                className="h-9 w-9 rounded-xl"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {renderNavLinks(false)}

            <div className="border-t border-border/80 p-2.5 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0">
              <Link
                to="/configuracoes"
                onClick={() => closeMobile()}
                className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Avatar className="h-9 w-9 border border-slate-300 dark:border-slate-700 shrink-0">
                  {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name} />}
                  <AvatarFallback
                    style={{ backgroundColor: user?.color || '#0f766e' }}
                    className="text-xs font-bold text-white"
                  >
                    {getInitials(user?.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-bold truncate">{firstName}</span>
                  <span className="text-[10px] text-muted-foreground truncate">
                    Configurações • Membros • Bot
                  </span>
                </div>
              </Link>

              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleNightDimmer}
                  className={cn('h-9 w-9 rounded-xl', isNightDimmer && 'bg-amber-500/20 text-amber-600')}
                >
                  <Sparkles className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="h-9 w-9 rounded-xl"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-500" />
                  ) : (
                    <Moon className="w-4 h-4 text-sky-600" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={signOut}
                  className="h-9 w-9 rounded-xl text-rose-600 hover:bg-rose-500/10"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </TooltipProvider>
  );
};
