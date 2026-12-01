import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wallet,
  ShoppingCart,
  GraduationCap,
  CheckSquare,
  CalendarDays,
  Plane,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Sun,
  Moon,
  Cloud,
  CloudRain,
  CloudLightning,
  CheckCircle2,
  Circle,
  Backpack,
  UtensilsCrossed,
  StickyNote,
  AlertTriangle,
  Cake,
  ArrowRight,
  Umbrella,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { api, CalendarEvent, TaskItem } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

function WeatherIcon({ icon, className }: { icon?: string; className?: string }) {
  if (icon === 'sun') return <Sun className={className} />;
  if (icon === 'rain') return <CloudRain className={className} />;
  if (icon === 'storm') return <CloudLightning className={className} />;
  return <Cloud className={className} />;
}

function daysUntilNextOccurrence(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [, m, d] = dateStr.split('-').map(Number);
  let target = new Date(today.getFullYear(), (m || 1) - 1, d || 1);
  if (target < today) target = new Date(today.getFullYear() + 1, (m || 1) - 1, d || 1);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export default function DashboardPage() {
  const { user, familyName } = useAuth();
  const { isKioskMode, setIsKioskMode } = useAppSidebar();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();

  const [now, setNow] = useState(new Date());
  const wakeLockRef = useRef<any>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem('casaplan_onboarding_dismissed') !== 'true';
    } catch {
      return false;
    }
  });

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem('casaplan_onboarding_dismissed', 'true');
    } catch {
      // ignore
    }
  };

  // Relógio em tempo real
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Wake Lock ativo quando estiver no modo Tela Cheia / Tablet
  useEffect(() => {
    if (!isKioskMode) {
      wakeLockRef.current?.release?.().catch(() => {});
      wakeLockRef.current = null;
      return;
    }
    let active = true;
    const lock = async () => {
      try {
        if ('wakeLock' in navigator && active) {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        }
      } catch {
        // ignore
      }
    };
    lock();
    const onVis = () => {
      if (document.visibilityState === 'visible') lock();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
      wakeLockRef.current?.release?.().catch(() => {});
    };
  }, [isKioskMode]);

  const toggleTabletFullscreen = async () => {
    if (!isKioskMode) {
      setIsKioskMode(true);
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // iOS/iPad mantém o modo sem bordas e sem menu lateral mesmo sem Fullscreen API
      }
    } else {
      setIsKioskMode(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
    }
  };

  const todayStr = now.toISOString().slice(0, 10);
  const nextWeekStr = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
  const todayDow = now.getDay();

  // Auto-refresh a cada 60s para o Tablet refletir tudo que for lançado no celular
  const refreshOpts = { refetchInterval: 60_000 };

  const { data: weather, isFetching } = useQuery({
    queryKey: ['weather'],
    queryFn: () => api.get<any>('/api/weather'),
    staleTime: 10 * 60_000,
    refetchInterval: 15 * 60_000,
  });

  const { data: tasksData } = useQuery({
    queryKey: ['tasks-dashboard'],
    queryFn: () => api.get<{ tasks: TaskItem[] }>('/api/tasks'),
    ...refreshOpts,
  });

  const { data: calendarData } = useQuery({
    queryKey: ['calendar-dashboard', todayStr],
    queryFn: () => api.get<{ events: CalendarEvent[] }>(`/api/calendar/unified?start=${todayStr}&end=${nextWeekStr}`),
    ...refreshOpts,
  });

  const { data: backpackData } = useQuery({
    queryKey: ['backpack-today'],
    queryFn: () => api.get<{ items: any[] }>('/api/school/backpack-today'),
    ...refreshOpts,
  });

  const { data: mealsData } = useQuery({
    queryKey: ['meals'],
    queryFn: () => api.get<{ meals: any[] }>('/api/meals'),
    ...refreshOpts,
  });

  const { data: shopData } = useQuery({
    queryKey: ['shopping'],
    queryFn: () => api.get<{ items: any[] }>('/api/shopping'),
    ...refreshOpts,
  });

  const { data: notesData } = useQuery({
    queryKey: ['notes'],
    queryFn: () => api.get<{ notes: any[] }>('/api/notes'),
    ...refreshOpts,
  });

  const { data: digest } = useQuery({
    queryKey: ['digest-today'],
    queryFn: () => api.get<any>('/api/digest/today'),
    ...refreshOpts,
  });

  const { data: datesData } = useQuery({
    queryKey: ['special-dates'],
    queryFn: () => api.get<{ dates: any[] }>('/api/special-dates'),
    ...refreshOpts,
  });

  const toggleTaskMutation = useMutation({
    mutationFn: (task: TaskItem) =>
      api.put(`/api/tasks/${task.id}`, { status: task.status === 'done' ? 'todo' : 'done' }),
    onSuccess: (_d, task) => {
      queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast.success('Tarefa concluída! +pontos', {
        action: {
          label: 'Desfazer',
          onClick: () => {
            api.put(`/api/tasks/${task.id}`, { status: task.status }).then(() => {
              queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
              queryClient.invalidateQueries({ queryKey: ['tasks'] });
            });
          },
        },
      });
    },
  });

  const pendingTasks = (tasksData?.tasks || []).filter((t) => t.status !== 'done').slice(0, 6);
  const upcomingEvents = (calendarData?.events || []).slice(0, 6);
  const backpackItems = backpackData?.items || [];
  const todayLunch = (mealsData?.meals || []).find((m) => m.day_of_week === todayDow && m.meal_type === 'lunch');
  const todayDinner = (mealsData?.meals || []).find((m) => m.day_of_week === todayDow && m.meal_type === 'dinner');
  const pendingShopCount = (shopData?.items || []).filter((i) => !i.is_checked).length;
  const notes = (notesData?.notes || []).slice(0, 3);
  const upcomingDates = (datesData?.dates || [])
    .map((d) => ({ ...d, daysLeft: daysUntilNextOccurrence(d.event_date) }))
    .filter((d) => d.daysLeft <= 15)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 3);

  const pendingBillsCount = digest?.bills?.length || 0;
  const maintAlertsCount = digest?.alerts?.maintenance?.length || 0;
  const healthAlertsCount = digest?.alerts?.health?.length || 0;
  const warrantyAlertsCount = digest?.alerts?.warranties?.length || 0;

  const timeFormatted = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dateLabel = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="min-h-screen">
      {/* Cabeçalho: no Modo Tablet/Tela Cheia exibe relógio grande sem bordas; no modo normal usa o PageHeader padrão */}
      {isKioskMode ? (
        <header className="w-full bg-card/90 backdrop-blur-md border-b border-border px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <span className="text-3xl md:text-4xl font-bold tracking-tight tabular-nums text-teal-600 dark:text-teal-400">
              {timeFormatted}
            </span>
            <div className="border-l pl-4">
              <p className="text-base md:text-lg font-bold leading-tight">Painel — {familyName}</p>
              <p className="text-xs text-muted-foreground capitalize">{dateLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => queryClient.invalidateQueries()} title="Atualizar agora">
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Alternar tema">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Link to="/emergencia">
              <Button variant="outline" size="sm" className="gap-1.5 border-rose-500/40 text-rose-600 hover:bg-rose-500/10">
                <ShieldAlert className="w-4 h-4" />
                <span className="hidden sm:inline">Emergência</span>
              </Button>
            </Link>
            <Button size="sm" onClick={toggleTabletFullscreen} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
              <Minimize2 className="w-4 h-4" />
              <span>Sair Tela Cheia</span>
            </Button>
          </div>
        </header>
      ) : (
        <PageHeader
          title={`Painel — ${familyName}`}
          subtitle={`Olá, ${user?.name?.split(' ')[0] || 'Bem-vindo'} • ${dateLabel}`}
          actions={
            <div className="flex items-center gap-2">
              <Link to="/emergencia">
                <Button variant="outline" size="sm" className="gap-1.5 h-8 text-xs border-rose-500/40 text-rose-600 hover:bg-rose-500/10">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Emergência</span>
                </Button>
              </Link>
              <Button size="sm" onClick={toggleTabletFullscreen} className="gap-1.5 h-8 text-xs bg-teal-600 hover:bg-teal-700 text-white">
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tela Cheia</span>
              </Button>
            </div>
          }
        />
      )}

      <div className={isKioskMode ? 'w-full p-4 md:p-5 space-y-5' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-6'}>
        {/* Onboarding Guiado (Dispensável — oculto no Modo Tablet Tela Cheia) */}
        {showOnboarding && !isKioskMode && (
          <Card className="border-teal-500/30 bg-gradient-to-r from-teal-500/10 via-card to-card">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-bold flex items-center gap-2 text-teal-800 dark:text-teal-300">
                  <Sparkles className="w-4 h-4" /> Primeiros Passos da Família no CasaPlan
                </p>
                <div className="flex flex-wrap gap-2 pt-1 text-xs">
                  <Link to="/membros" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">1. Cadastrar Membros →</Link>
                  <Link to="/configuracoes" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">2. Cidade & Endereço →</Link>
                  <Link to="/financas" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">3. Salários & Contas →</Link>
                  <Link to="/whatsapp-bot" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">4. Conectar Bot WhatsApp →</Link>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 self-end sm:self-center" onClick={dismissOnboarding} title="Dispensar guia">
                <X className="w-4 h-4" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Banner Topo: Clima ao Vivo + Resumo Rápido de Alertas */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="bg-gradient-to-br from-teal-600 to-cyan-700 text-white border-0 shadow-md">
            <CardContent className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider opacity-85">{weather?.city || 'Clima Hoje'}</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl font-bold tabular-nums">
                    {weather?.temperature !== null && weather?.temperature !== undefined ? `${weather.temperature}°` : '--°'}
                  </span>
                  <span className="text-xs opacity-90">{weather?.condition || 'Carregando...'}</span>
                </div>
                {weather?.tempMin !== null && (
                  <p className="text-xs opacity-85 mt-1">
                    Mín {weather?.tempMin}° • Máx {weather?.tempMax}° • Chuva: {weather?.rainProbability ?? 0}%
                  </p>
                )}
                {weather?.rainAlert && (
                  <Badge className="mt-2 bg-white/20 text-white border-0 gap-1 text-[11px]">
                    <Umbrella className="w-3 h-3" /> Levar guarda-chuva!
                  </Badge>
                )}
              </div>
              <WeatherIcon icon={weather?.icon} className="w-14 h-14 opacity-90 shrink-0" />
            </CardContent>
          </Card>

          {/* Radar de Alertas da Casa (Sem expor valores financeiros!) */}
          <Card className="lg:col-span-2">
            <CardContent className="p-5 flex flex-col justify-between h-full gap-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  Radar de Atenção da Família
                </p>
                <Link to="/engajamento" className="text-xs text-teal-600 hover:underline">Resumo WhatsApp →</Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <Link to="/financas" className="p-3 rounded-xl border bg-muted/20 hover:bg-muted/50 transition-colors">
                  <p className="text-xs text-muted-foreground">Contas Próximas</p>
                  <p className={`text-xl font-bold mt-0.5 ${pendingBillsCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {pendingBillsCount}
                  </p>
                </Link>
                <Link to="/casa" className="p-3 rounded-xl border bg-muted/20 hover:bg-muted/50 transition-colors">
                  <p className="text-xs text-muted-foreground">Lista Compras</p>
                  <p className="text-xl font-bold mt-0.5 text-teal-600">{pendingShopCount}</p>
                </Link>
                <Link to="/cofre" className="p-3 rounded-xl border bg-muted/20 hover:bg-muted/50 transition-colors">
                  <p className="text-xs text-muted-foreground">Revisões/Garantias</p>
                  <p className="text-xl font-bold mt-0.5 text-indigo-600">{maintAlertsCount + warrantyAlertsCount}</p>
                </Link>
                <Link to="/cofre" className="p-3 rounded-xl border bg-muted/20 hover:bg-muted/50 transition-colors">
                  <p className="text-xs text-muted-foreground">Saúde & Pets</p>
                  <p className="text-xl font-bold mt-0.5 text-rose-600">{healthAlertsCount}</p>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Atalhos Rápidos dos Mundos */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Finanças', sub: 'Contas & Salários', path: '/financas', icon: Wallet, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/12' },
            { label: 'Casa & Compras', sub: 'Mercado & Cardápio', path: '/casa', icon: ShoppingCart, color: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-500/12' },
            { label: 'Escola', sub: 'Provas & Mochila', path: '/escola', icon: GraduationCap, color: 'text-violet-600 dark:text-violet-400', bg: 'bg-violet-500/12' },
            { label: 'Tarefas', sub: 'Rotina da casa', path: '/tarefas', icon: CheckSquare, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-500/12' },
            { label: 'Calendário', sub: 'Agenda & Google', path: '/calendario', icon: CalendarDays, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/12' },
            { label: 'Viagens & Datas', sub: 'Malas & Aniversários', path: '/viagens-datas', icon: Plane, color: 'text-pink-600 dark:text-pink-400', bg: 'bg-pink-500/12' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className="group p-3.5 rounded-2xl border border-border/75 bg-card/95 hover:border-teal-500/35 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col gap-2"
              >
                <span className={`w-9 h-9 rounded-xl ${item.bg} flex items-center justify-center group-hover:scale-110 transition-transform duration-200`}>
                  <Icon className={`w-5 h-5 ${item.color}`} />
                </span>
                <div>
                  <p className="text-sm font-semibold leading-tight">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">{item.sub}</p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Grade Operacional Principal: Agenda, Tarefas, Escola/Mochila */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Agenda & Aniversários */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-blue-600" />
                Agenda (7 dias)
              </CardTitle>
              <Link to="/calendario" className="text-xs text-teal-600 hover:underline flex items-center gap-1">
                Abrir <ArrowRight className="w-3 h-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {upcomingDates.map((d) => (
                <div key={d.id} className="p-2.5 rounded-lg border bg-pink-500/10 border-pink-500/20 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cake className="w-4 h-4 text-pink-600 shrink-0" />
                    <p className="text-xs font-semibold truncate">{d.title} {d.person_name ? `(${d.person_name})` : ''}</p>
                  </div>
                  <Badge className="bg-pink-600 text-white text-[10px] shrink-0">
                    {d.daysLeft === 0 ? 'HOJE!' : `em ${d.daysLeft}d`}
                  </Badge>
                </div>
              ))}

              {upcomingEvents.length === 0 && upcomingDates.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Agenda livre nos próximos dias.</p>
              ) : (
                upcomingEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start gap-2.5 p-2.5 rounded-lg border bg-muted/20">
                    <span className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: ev.color }} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{ev.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateBR(ev.start_at)} {!ev.all_day ? `• ${ev.start_at.slice(11, 16)}` : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Tarefas da Casa (Interativo) */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-teal-600" />
                Tarefas da Casa
              </CardTitle>
              <Link to="/tarefas" className="text-xs text-teal-600 hover:underline flex items-center gap-1">
                Ver todas <ArrowRight className="w-3 h-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {pendingTasks.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Tudo concluído em casa! 🎉</p>
              ) : (
                pendingTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTaskMutation.mutate(t)}
                    className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-lg border bg-muted/20 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {t.status === 'done' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Circle className="w-4 h-4 text-muted-foreground shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{t.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {t.assignee_name || 'Qualquer membro'} {t.due_date ? `• ${formatDateBR(t.due_date)}` : ''}
                        </p>
                      </div>
                    </div>
                    <Badge variant={t.priority === 'urgent' || t.priority === 'high' ? 'destructive' : 'secondary'} className="text-[10px] shrink-0">
                      {t.priority === 'urgent' ? 'Urgente' : t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Média' : 'Baixa'}
                    </Badge>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          {/* Mochila de Hoje + Cardápio */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                <CardTitle className="text-base flex items-center gap-2">
                  <Backpack className="w-4 h-4 text-violet-600" />
                  Mochila & Escola de Hoje
                </CardTitle>
                <Link to="/escola" className="text-xs text-teal-600 hover:underline">Abrir →</Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {backpackItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-3 text-center">Nenhuma aula ou item na mochila programado para hoje.</p>
                ) : (
                  backpackItems.map((it) => (
                    <div key={it.id} className="p-2.5 rounded-lg border bg-violet-500/5 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{it.student_name} — {it.subject}</span>
                        <span className="text-muted-foreground">{it.start_time}</span>
                      </div>
                      {it.bring_items && (
                        <p className="text-amber-700 dark:text-amber-300 font-medium">🎒 Levar: {it.bring_items}</p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                <CardTitle className="text-base flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-orange-600" />
                  Cardápio de Hoje
                </CardTitle>
                <Link to="/casa" className="text-xs text-teal-600 hover:underline">Editar →</Link>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                <p>☀️ <strong>Almoço:</strong> {todayLunch?.title || <span className="text-muted-foreground text-xs">Não definido</span>}</p>
                <p>🌙 <strong>Jantar:</strong> {todayDinner?.title || <span className="text-muted-foreground text-xs">Não definido</span>}</p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Mural de Recados */}
        {notes.length > 0 && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2.5">
              <CardTitle className="text-base flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-amber-500" />
                Mural de Recados da Família
              </CardTitle>
              <Link to="/casa" className="text-xs text-teal-600 hover:underline">Ver mural →</Link>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {notes.map((n) => (
                <div key={n.id} className="p-3.5 rounded-xl border border-black/10 text-slate-900 text-sm" style={{ backgroundColor: n.color || '#fef08a' }}>
                  <p className="font-medium">{n.content}</p>
                  <p className="text-[11px] text-slate-700 mt-1.5 font-semibold">— {n.author_name}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
