import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { OnboardingWizardModal } from '@/components/OnboardingWizardModal';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wallet,
  ShoppingCart,
  ShoppingBag,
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
  Volume2,
  VolumeX,
  Syringe,
  Thermometer,
  Pill,
  HeartPulse,
  Plus,
  Eye,
  EyeOff,
  Lock,
  MonitorSmartphone,
  PanelLeft,
  LayoutGrid,
  Columns2,
  SlidersHorizontal,
  ChevronRight,
  MapPin,
  Pin,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { api, CalendarEvent, TaskItem } from '@/lib/api';
import { formatDateBR, getLocalTodayISO } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { isPinCurrentlyUnlocked, lockParentalPin } from '@/components/PinGuard';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { GuidedPeaceBar } from '@/components/GuidedPeaceBar';
import { CockpitCluster } from '@/components/dashboard/CockpitCluster';
import { TodayRoutinesCard } from '@/components/dashboard/TodayRoutinesCard';
import {
  TabletDisplaySettingsDialog,
  TabletLayoutPreferences,
  TabletWidgetId,
  loadTabletLayoutPreferences,
  saveTabletLayoutPreferences,
} from '@/components/dashboard/TabletDisplaySettingsDialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

const CARD_ACTION_BTN =
  'touch-compact inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-slate-300/90 dark:border-slate-700 border-b-[3px] border-b-slate-400/75 dark:border-b-slate-950 bg-gradient-to-b from-white to-[#ebf0f7] dark:from-slate-800 dark:to-slate-900 hover:border-teal-600/60 text-xs font-extrabold text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] active:translate-y-[1px] active:border-b-[2px] transition-all shrink-0';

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
  const {
    isKioskMode,
    setIsKioskMode,
    isPrivacyMode,
    togglePrivacyMode,
    setIsStandbyClock,
    openQuickAction,
  } = useAppSidebar();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();

  const [now, setNow] = useState(new Date());
  const [schoolLens, setSchoolLens] = useState<'today' | 'tomorrow'>(() =>
    new Date().getHours() >= 17 ? 'tomorrow' : 'today'
  );
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [pinUnlocked, setPinUnlocked] = useState(() => isPinCurrentlyUnlocked());
  const [tabletLayout, setTabletLayout] = useState<TabletLayoutPreferences>(() => loadTabletLayoutPreferences());
  const [tabletSettingsOpen, setTabletSettingsOpen] = useState(false);

  const updateTabletLayout = (next: TabletLayoutPreferences) => {
    setTabletLayout(next);
    saveTabletLayoutPreferences(next);
  };

  useEffect(() => {
    const sync = () => setPinUnlocked(isPinCurrentlyUnlocked());
    window.addEventListener('casaplan-pin-change', sync);
    return () => window.removeEventListener('casaplan-pin-change', sync);
  }, []);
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

  // Atualiza data/hora em ritmo leve (30s); o relógio de segundos vive isolado no CockpitCluster (PERF-001)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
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

  const todayStr = getLocalTodayISO(now);
  const nextWeekStr = getLocalTodayISO(new Date(now.getTime() + 7 * 86400000));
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

  const { data: peaceHubData } = useQuery({
    queryKey: ['peace-hub'],
    queryFn: () => api.get<any>('/api/routine/peace-hub'),
    ...refreshOpts,
  });

  const { data: healthPulse } = useQuery({
    queryKey: ['health-dashboard-pulse'],
    queryFn: () =>
      api.get<{
        vaccines: Array<{ profile_id: string; name: string; overdue_count: number; due_soon_count: number; overdue: any[]; due_soon: any[] }>;
        activeFever: Array<{ id: string; patient_name: string; temperature: number | null; medication_name: string | null; medication_dose: string | null; next_dose_at: string | null }>;
        cabinetAlerts: Array<{ id: string; name: string; expiry_date: string | null; is_low_stock: boolean }>;
        checkupAlerts?: Array<{ id: string; title: string; next_due_date: string; profile_name: string }>;
        lowContinuousMeds?: Array<{ id: string; name: string; stock_units: number; daily_units: number; profile_name: string }>;
      }>('/api/health/dashboard-pulse'),
    ...refreshOpts,
  });

  const [speaking, setSpeaking] = useState(false);

  const toggleSpeakBriefing = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast.error('Leitura em voz alta não suportada neste navegador.');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const parts: string[] = [
      `${greetingText}, ${familyName}. Hoje é ${dateLabel}.`,
    ];
    if (weather?.temperature !== undefined && weather?.temperature !== null) {
      parts.push(`Temperatura atual de ${Math.round(weather.temperature)} graus${weather.rainAlert ? ', com previsão de chuva hoje, leve guarda-chuva.' : '.'}`);
    }
    const bp = backpackData?.items || [];
    if (bp.length > 0) {
      parts.push(`Na mochila escolar hoje: ${bp.map((b: any) => `${b.student_name} precisa levar ${b.bring_items || b.subject}`).join('. ')}.`);
    }
    const openT = (tasksData?.tasks || []).filter((t) => t.status !== 'done').length;
    parts.push(openT > 0 ? `Vocês têm ${openT} tarefas pendentes na casa.` : 'Nenhuma tarefa pendente no momento.');
    const vacOver = (healthPulse?.vaccines || []).reduce((s, v) => s + v.overdue_count, 0);
    if (vacOver > 0) {
      parts.push(`Atenção: existem ${vacOver} vacinas em atraso na carteira.`);
    }
    if (healthPulse?.activeFever?.length) {
      parts.push(`Atenção ao diário de febre ativo de ${healthPulse.activeFever.map((f) => f.patient_name).join(' e ')}.`);
    }

    const utter = new SpeechSynthesisUtterance(parts.join(' '));
    utter.lang = 'pt-BR';
    utter.rate = 1.02;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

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

  const quickAddTaskMutation = useMutation({
    mutationFn: () =>
      api.post('/api/tasks', {
        title: quickTaskTitle.trim(),
        priority: 'medium',
        visibility: 'family',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      setQuickTaskTitle('');
      toast.success('Tarefa adicionada!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const allTasks = tasksData?.tasks || [];
  const pendingTasks = allTasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => {
      const aOver = a.due_date && a.due_date < todayStr ? 0 : 1;
      const bOver = b.due_date && b.due_date < todayStr ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      return (a.due_date || '9999-99-99').localeCompare(b.due_date || '9999-99-99');
    })
    .slice(0, 6);
  const totalPendingTasksCount = allTasks.filter((t) => t.status !== 'done').length;
  const overdueTasksCount = allTasks.filter((t) => t.status !== 'done' && t.due_date && t.due_date < todayStr).length;
  const completedTasksCount = allTasks.filter((t) => t.status === 'done').length;
  const totalTasksAll = totalPendingTasksCount + completedTasksCount;
  const taskProgressPct = totalTasksAll > 0 ? Math.round((completedTasksCount / totalTasksAll) * 100) : 0;

  const tomorrowDate = new Date(now.getTime() + 86400000);
  const tomorrowStr = getLocalTodayISO(tomorrowDate);
  const tomorrowDow = tomorrowDate.getDay();

  const upcomingEvents = (calendarData?.events || []).slice(0, 8);
  const groupedEvents = (() => {
    const todayEvs: CalendarEvent[] = [];
    const tomorrowEvs: CalendarEvent[] = [];
    const laterEvs: CalendarEvent[] = [];
    for (const ev of upcomingEvents) {
      const d = String(ev.start_at || '').slice(0, 10);
      if (d <= todayStr) todayEvs.push(ev);
      else if (d === tomorrowStr) tomorrowEvs.push(ev);
      else laterEvs.push(ev);
    }
    return [
      { key: 'today', label: 'Hoje', items: todayEvs },
      { key: 'tomorrow', label: 'Amanhã', items: tomorrowEvs },
      { key: 'later', label: 'Próximos dias', items: laterEvs },
    ].filter((g) => g.items.length > 0);
  })();

  const backpackItems = backpackData?.items || [];
  const tomorrowSchedule: any[] = peaceHubData?.tomorrow?.schedule || [];
  const tomorrowAssignments: any[] = peaceHubData?.tomorrow?.assignments || [];
  const activeSchoolItems = schoolLens === 'tomorrow' && tomorrowSchedule.length > 0 ? tomorrowSchedule : backpackItems;
  const todayLunch = (mealsData?.meals || []).find((m) => m.day_of_week === todayDow && m.meal_type === 'lunch');
  const todayDinner = (mealsData?.meals || []).find((m) => m.day_of_week === todayDow && m.meal_type === 'dinner');
  const tomorrowLunch = (mealsData?.meals || []).find((m) => m.day_of_week === tomorrowDow && m.meal_type === 'lunch');
  const pendingShopItems = (shopData?.items || []).filter((i) => !i.is_checked);
  const pendingShopCount = pendingShopItems.length;
  const notes = (notesData?.notes || []).slice(0, 4);
  const upcomingDates = (datesData?.dates || [])
    .map((d) => ({ ...d, daysLeft: daysUntilNextOccurrence(d.event_date) }))
    .filter((d) => d.daysLeft <= 15)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 3);

  const pendingBillsCount = digest?.bills?.length || 0;
  const maintAlertsCount = digest?.alerts?.maintenance?.length || 0;
  const healthAlertsCount = digest?.alerts?.health?.length || 0;
  const warrantyAlertsCount = digest?.alerts?.warranties?.length || 0;
  const activeFeverCount = healthPulse?.activeFever?.length || 0;
  const overdueVaccinesCount = (healthPulse?.vaccines || []).reduce((acc, v) => acc + (v.overdue_count || 0), 0);

  const timeFormatted = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dateLabel = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const hourNow = now.getHours();
  const greetingText = hourNow >= 5 && hourNow < 12 ? 'Bom dia' : hourNow >= 12 && hourNow < 18 ? 'Boa tarde' : 'Boa noite';
  const userFirstName = user?.name?.split(' ')[0] || 'Família';

  return (
    <div className="min-h-screen">
      {/* Cabeçalho: no Modo Tablet/Tela Cheia exibe relógio grande sem bordas; no modo normal usa o PageHeader padrão */}
      {isKioskMode ? (
        <header className="w-full bg-slate-950 text-white border-b border-slate-800 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-4">
            <span className="text-3xl md:text-4xl font-black tracking-tight tabular-nums text-teal-400">
              {timeFormatted}
            </span>
            <div className="border-l border-slate-700 pl-4">
              <p className="text-base md:text-lg font-extrabold leading-tight">
                {greetingText}, {familyName}
              </p>
              <p className="text-xs text-slate-400 capitalize">{dateLabel}</p>
            </div>
            {weather?.temperature !== undefined && weather?.temperature !== null && (
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                <WeatherIcon icon={weather?.icon} className="w-4 h-4 text-teal-300" />
                <span className="font-black tabular-nums">{weather.temperature}°C</span>
                <span className="text-slate-400">{weather?.condition}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Seletor de Modo de Exibição do Tablet (Cockpit Lateral | Mural | Clássico) + Personalizar */}
            <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-700/80 p-0.5 gap-0.5" role="group" aria-label="Modo de exibição do Tablet">
              <button
                type="button"
                onClick={() => updateTabletLayout({ ...tabletLayout, mode: 'cockpit-split' })}
                title="Cockpit Lateral à esquerda + Cards à direita"
                className={`touch-compact h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  tabletLayout.mode === 'cockpit-split'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <PanelLeft className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Cockpit</span>
              </button>
              <button
                type="button"
                onClick={() => updateTabletLayout({ ...tabletLayout, mode: 'wallboard' })}
                title="Mural Foco (mosaico amplo de parede)"
                className={`touch-compact h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  tabletLayout.mode === 'wallboard'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Mural</span>
              </button>
              <button
                type="button"
                onClick={() => updateTabletLayout({ ...tabletLayout, mode: 'classic' })}
                title="Exibição Clássica empilhada"
                className={`touch-compact h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  tabletLayout.mode === 'classic'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Clássico</span>
              </button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setTabletSettingsOpen(true)}
              title="Personalizar cards e ordem do Painel no Tablet"
              className="h-9 bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 gap-1.5"
            >
              <SlidersHorizontal className="w-4 h-4 text-teal-400" />
              <span className="hidden xl:inline text-xs font-bold">Cards</span>
            </Button>

            <Button
              size="sm"
              onClick={() => openQuickAction()}
              className="h-9 bg-teal-600 hover:bg-teal-700 text-white font-extrabold gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Lançar</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={togglePrivacyMode}
              title="Modo Visitas: ocultar valores em R$ e boletos no Painel"
              className={`h-9 border-slate-700 gap-1.5 ${
                isPrivacyMode
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-slate-900 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {isPrivacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span className="hidden lg:inline text-xs">Visitas</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsStandbyClock(true)}
              title="Modo Relógio Noturno OLED (descanso de tela)"
              className="h-9 bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 gap-1.5"
            >
              <Moon className="w-4 h-4 text-indigo-400" />
              <span className="hidden xl:inline text-xs">Relógio</span>
            </Button>
            <Button variant="outline" size="sm" className="h-9 bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 gap-1.5" onClick={toggleSpeakBriefing} title="Ouvir Briefing Matinal">
              {speaking ? <VolumeX className="w-4 h-4 text-amber-400" /> : <Volume2 className="w-4 h-4 text-teal-400" />}
              <span className="hidden xl:inline text-xs">{speaking ? 'Parar' : 'Briefing'}</span>
            </Button>
            <Button variant="outline" size="sm" className="h-9 bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Alternar tema">
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-400" />}
            </Button>
            {pinUnlocked && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => lockParentalPin()}
                title="Trancar Finanças e Cofre agora"
                className="h-9 bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25 gap-1"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-xs font-bold">Trancar</span>
              </Button>
            )}
            <Link to="/saude?sos=1">
              <Button size="sm" className="h-9 gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold">
                <ShieldAlert className="w-4 h-4" />
                <span className="hidden sm:inline">S.O.S.</span>
              </Button>
            </Link>
            <Button size="sm" variant="outline" onClick={toggleTabletFullscreen} className="h-9 bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 font-bold gap-1.5">
              <Minimize2 className="w-4 h-4" />
              <span className="hidden md:inline">Sair Tablet</span>
            </Button>
          </div>
        </header>
      ) : (
        <PageHeader
          title={`Painel Digital — ${familyName}`}
          subtitle={`${greetingText}, ${userFirstName} • ${dateLabel}`}
          actions={
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={togglePrivacyMode}
                title="Modo Visitas: ocultar valores em R$ e contadores financeiros no Painel"
                className={`hidden sm:inline-flex gap-1.5 h-8 text-xs font-bold ${isPrivacyMode ? 'border-amber-500/50 text-amber-700 dark:text-amber-300 bg-amber-500/10' : ''}`}
              >
                {isPrivacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span className="hidden xl:inline">{isPrivacyMode ? 'Visitas ON' : 'Modo Visitas'}</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={toggleSpeakBriefing}
                title="Ouvir Briefing do Dia em voz alta"
                className="hidden sm:inline-flex gap-1.5 h-8 text-xs font-bold"
              >
                {speaking ? <VolumeX className="w-3.5 h-3.5 text-amber-600" /> : <Volume2 className="w-3.5 h-3.5 text-teal-600" />}
                <span className="hidden md:inline">{speaking ? 'Parar Voz' : 'Ouvir Briefing'}</span>
              </Button>
              <Link to="/saude?sos=1">
                <Button size="sm" className="gap-1.5 h-8 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">S.O.S.</span>
                </Button>
              </Link>
              <Button size="sm" onClick={toggleTabletFullscreen} className="hidden sm:inline-flex gap-1.5 h-8 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs">
                <MonitorSmartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Modo Tablet</span>
              </Button>
            </div>
          }
        />
      )}

      <div className={isKioskMode ? 'w-full p-4 md:p-5 space-y-5' : 'max-w-7xl mx-auto p-3.5 sm:p-6 space-y-5'}>
        {/* Onboarding Guiado (Dispensável — oculto no Modo Tablet Tela Cheia) */}
        {showOnboarding && !isKioskMode && (
          <Card className="border-teal-500/35 bg-gradient-to-r from-teal-500/10 via-card to-card">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-extrabold flex items-center gap-2 text-teal-800 dark:text-teal-300">
                  <Sparkles className="w-4 h-4" /> Primeiros Passos da Família no CasaPlan
                </p>
                <div className="flex flex-wrap gap-2 pt-1 text-xs font-semibold">
                  <Link to="/configuracoes?tab=membros" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">1. Cadastrar Membros →</Link>
                  <Link to="/configuracoes" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">2. Cidade & Endereço →</Link>
                  <Link to="/financas" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">3. Salários & Contas →</Link>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 self-end sm:self-center" onClick={dismissOnboarding} title="Dispensar guia">
                <X className="w-4 h-4" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* ==================== MODO TABLET: COCKPIT LATERAL (ESQUERDA) + CARDS PERSONALIZÁVEIS (DIREITA) ==================== */}
        {isKioskMode && tabletLayout.mode === 'cockpit-split' ? (
          <div className="flex flex-col lg:flex-row gap-5 items-start">
            {/* Coluna Esquerda: Cockpit Vertical Dedicado */}
            <div className="w-full lg:w-[390px] xl:w-[420px] shrink-0 lg:sticky lg:top-4">
              <CockpitCluster
                variant="sidebar"
                familyName={familyName}
                greetingText={greetingText}
                userFirstName={userFirstName}
                dateLabel={dateLabel}
                isKioskMode={isKioskMode}
                isPrivacyMode={isPrivacyMode}
                weather={weather}
                pendingBillsCount={pendingBillsCount}
                pendingShopCount={pendingShopCount}
                pendingTasksCount={totalPendingTasksCount}
                completedTasksCount={completedTasksCount}
                upcomingEventsCount={upcomingEvents.length}
                maintAlertsCount={maintAlertsCount}
                warrantyAlertsCount={warrantyAlertsCount}
                healthAlertsCount={healthAlertsCount}
                activeFeverCount={activeFeverCount}
                overdueVaccinesCount={overdueVaccinesCount}
                backpackCount={backpackItems.length}
                onOpenQuickAction={() => openQuickAction()}
              />
            </div>

            {/* Coluna Direita: Cards de Informações Personalizáveis ocupando todo o restante da tela */}
            <div className="flex-1 min-w-0 w-full">
              {tabletLayout.widgets.filter((w) => w.enabled).length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="p-10 text-center space-y-3">
                    <p className="text-sm font-bold text-muted-foreground">
                      Nenhum card selecionado para o lado direito.
                    </p>
                    <Button size="sm" onClick={() => setTabletSettingsOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                      <SlidersHorizontal className="w-4 h-4" /> Escolher Cards
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                  {tabletLayout.widgets
                    .filter((w) => w.enabled)
                    .map((widget) => {
                      const renderCard = (id: TabletWidgetId) => {
                        if (id === 'routines') return <TodayRoutinesCard />;
                        if (id === 'peace') return <GuidedPeaceBar />;
                        if (id === 'health') {
                          const hasHealthAlerts = Boolean(
                            healthPulse && (
                              healthPulse.activeFever.length > 0 ||
                              healthPulse.vaccines.some((v) => v.overdue_count > 0 || v.due_soon_count > 0) ||
                              healthPulse.cabinetAlerts.length > 0 ||
                              (healthPulse.checkupAlerts?.length || 0) > 0 ||
                              (healthPulse.lowContinuousMeds?.length || 0) > 0
                            )
                          );
                          return (
                            <Card className="border-rose-500/30 bg-gradient-to-r from-rose-500/[0.06] via-card to-cyan-500/[0.05] border-b-[3px]">
                              <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                  <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                    <HeartPulse className="w-4 h-4" />
                                  </span>
                                  <span>Pulso de Saúde</span>
                                </CardTitle>
                                <Link to="/saude" className="text-xs font-bold text-teal-600 hover:underline flex items-center gap-1">
                                  Abrir <ArrowRight className="w-3 h-3" />
                                </Link>
                              </CardHeader>
                              <CardContent>
                                {!hasHealthAlerts ? (
                                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 text-center">
                                    Tudo em dia na saúde da família! 💚
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-2 text-xs">
                                    {healthPulse!.activeFever.map((f) => (
                                      <Link key={f.id} to="/saude?tab=sintomas" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-600 text-white font-bold">
                                        <Thermometer className="w-3.5 h-3.5" />
                                        <span>{f.patient_name}{f.temperature !== null ? `: ${f.temperature.toFixed(1)}°C` : ''}</span>
                                      </Link>
                                    ))}
                                    {healthPulse!.vaccines.filter((v) => v.overdue_count > 0 || v.due_soon_count > 0).map((v) => (
                                      <Link key={v.profile_id} to="/saude?tab=vacinas" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-cyan-600/15 border border-cyan-600/30 text-cyan-900 dark:text-cyan-200 font-bold">
                                        <Syringe className="w-3.5 h-3.5 text-cyan-600" />
                                        <span>{v.name}: {v.overdue_count > 0 ? `${v.overdue_count} atraso` : `${v.due_soon_count} próx.`}</span>
                                      </Link>
                                    ))}
                                    {healthPulse!.cabinetAlerts.length > 0 && (
                                      <Link to="/saude?tab=farmacinha" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-900 dark:text-amber-200 font-bold">
                                        <Pill className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Farmacinha: {healthPulse!.cabinetAlerts.length} alerta(s)</span>
                                      </Link>
                                    )}
                                  </div>
                                )}
                              </CardContent>
                            </Card>
                          );
                        }
                        if (id === 'agenda') {
                          return (
                            <Card className="border-b-indigo-600/40">
                              <CardHeader className="flex flex-row items-center justify-between pb-3">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                  <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                                    <CalendarDays className="w-4 h-4" />
                                  </span>
                                  <span>Agenda (7 dias)</span>
                                </CardTitle>
                                <Link to="/calendario" className="text-xs font-bold text-teal-600 hover:underline flex items-center gap-1">
                                  Abrir <ArrowRight className="w-3 h-3" />
                                </Link>
                              </CardHeader>
                              <CardContent className="space-y-2.5">
                                {upcomingDates.map((d) => (
                                  <div key={d.id} className="p-2.5 rounded-xl border bg-pink-500/10 border-pink-500/25 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <Cake className="w-4 h-4 text-pink-600 shrink-0" />
                                      <p className="text-xs font-bold truncate">{d.title} {d.person_name ? `(${d.person_name})` : ''}</p>
                                    </div>
                                    <Badge className="bg-pink-600 text-white text-[10px] shrink-0">
                                      {d.daysLeft === 0 ? 'HOJE!' : `em ${d.daysLeft}d`}
                                    </Badge>
                                  </div>
                                ))}
                                {upcomingEvents.length === 0 && upcomingDates.length === 0 ? (
                                  <div className="rounded-xl border border-dashed bg-muted/25 py-6 px-3 text-center">
                                    <p className="text-xs font-semibold text-muted-foreground">Agenda livre nos próximos dias ✨</p>
                                  </div>
                                ) : (
                                  upcomingEvents.map((ev) => (
                                    <div key={ev.id} className="flex items-start gap-2.5 p-2.5 rounded-xl border bg-muted/25">
                                      <span className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: ev.color }} />
                                      <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-bold truncate">{ev.title}</p>
                                        <p className="text-[11px] text-muted-foreground tabular-nums">
                                          {formatDateBR(ev.start_at)} {!ev.all_day ? `• ${ev.start_at.slice(11, 16)}` : ''}
                                        </p>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </CardContent>
                            </Card>
                          );
                        }
                        if (id === 'tasks') {
                          return (
                            <Card className="border-b-teal-600/40">
                              <CardHeader className="flex flex-row items-center justify-between pb-3">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                  <span className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                                    <CheckSquare className="w-4 h-4" />
                                  </span>
                                  <span>Tarefas da Casa</span>
                                </CardTitle>
                                <Link to="/tarefas" className="text-xs font-bold text-teal-600 hover:underline flex items-center gap-1">
                                  Ver todas <ArrowRight className="w-3 h-3" />
                                </Link>
                              </CardHeader>
                              <CardContent className="space-y-2">
                                {pendingTasks.length === 0 ? (
                                  <div className="rounded-xl border border-dashed bg-emerald-500/5 border-emerald-500/25 py-6 px-3 text-center">
                                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Tudo concluído em casa! 🎉</p>
                                  </div>
                                ) : (
                                  pendingTasks.map((t) => (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => toggleTaskMutation.mutate(t)}
                                      className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl border bg-muted/25 hover:bg-teal-500/10 hover:border-teal-500/30 transition-all cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        {t.status === 'done' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Circle className="w-4 h-4 text-teal-600/70 shrink-0" />}
                                        <div className="min-w-0">
                                          <p className="text-xs sm:text-sm font-bold truncate">{t.title}</p>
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
                          );
                        }
                        if (id === 'school') {
                          return (
                            <Card className="border-b-violet-600/40">
                              <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                  <span className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                                    <Backpack className="w-4 h-4" />
                                  </span>
                                  <span>Escola de Hoje</span>
                                </CardTitle>
                                <Link to="/escola" className="text-xs font-bold text-teal-600 hover:underline">Abrir →</Link>
                              </CardHeader>
                              <CardContent className="space-y-2">
                                {backpackItems.length === 0 ? (
                                  <p className="text-xs text-muted-foreground py-3 text-center rounded-xl border border-dashed bg-muted/20">
                                    Nenhuma aula ou item extra para hoje.
                                  </p>
                                ) : (
                                  backpackItems.map((it) => (
                                    <div key={it.id} className="p-2.5 rounded-xl border bg-violet-500/5 border-violet-500/20 space-y-1 text-xs">
                                      <div className="flex items-center justify-between">
                                        <span className="font-bold">{it.student_name} — {it.subject}</span>
                                        <span className="text-muted-foreground tabular-nums">{it.start_time}</span>
                                      </div>
                                      {it.bring_items && (
                                        <p className="text-amber-700 dark:text-amber-300 font-semibold">🎒 Levar: {it.bring_items}</p>
                                      )}
                                    </div>
                                  ))
                                )}
                              </CardContent>
                            </Card>
                          );
                        }
                        if (id === 'meals') {
                          return (
                            <Card className="border-b-orange-600/40">
                              <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                  <span className="w-8 h-8 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                                    <UtensilsCrossed className="w-4 h-4" />
                                  </span>
                                  <span>Cardápio de Hoje</span>
                                </CardTitle>
                                <Link to="/alimentacao" className="text-xs font-bold text-teal-600 hover:underline">Editar →</Link>
                              </CardHeader>
                              <CardContent className="grid grid-cols-1 gap-2 text-xs sm:text-sm">
                                <div className="p-2.5 rounded-xl border bg-amber-500/5 border-amber-500/20 flex items-center justify-between gap-2">
                                  <span className="font-bold text-amber-800 dark:text-amber-300">☀️ Almoço</span>
                                  <span className="font-semibold truncate">{todayLunch?.title || <span className="text-muted-foreground font-normal">Não definido</span>}</span>
                                </div>
                                <div className="p-2.5 rounded-xl border bg-indigo-500/5 border-indigo-500/20 flex items-center justify-between gap-2">
                                  <span className="font-bold text-indigo-800 dark:text-indigo-300">🌙 Jantar</span>
                                  <span className="font-semibold truncate">{todayDinner?.title || <span className="text-muted-foreground font-normal">Não definido</span>}</span>
                                </div>
                              </CardContent>
                            </Card>
                          );
                        }
                        return (
                          <Card>
                            <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                              <CardTitle className="text-base flex items-center gap-2">
                                <StickyNote className="w-4 h-4 text-amber-500" />
                                Mural de Recados
                              </CardTitle>
                              <Link to="/recados" className="text-xs font-bold text-teal-600 hover:underline">Ver mural →</Link>
                            </CardHeader>
                            <CardContent>
                              {notes.length === 0 ? (
                                <p className="text-xs text-muted-foreground py-3 text-center rounded-xl border border-dashed bg-muted/20">
                                  Nenhum recado fixado no mural.
                                </p>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  {notes.map((n) => (
                                    <div key={n.id} className="p-3 rounded-xl border border-black/10 text-slate-900 text-xs sm:text-sm" style={{ backgroundColor: n.color || '#fef08a' }}>
                                      <p className="font-medium">{n.content}</p>
                                      <p className="text-[11px] text-slate-700 mt-1.5 font-semibold">— {n.author_name}</p>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        );
                      };

                      return (
                        <div key={widget.id} className={widget.wide ? 'xl:col-span-2' : ''}>
                          {renderCard(widget.id)}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        ) : isKioskMode && tabletLayout.mode === 'wallboard' ? (
          /* ==================== MODO TABLET: MURAL FOCO (MOSAICO AMPLO DE PAREDE) ==================== */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {tabletLayout.widgets
              .filter((w) => w.enabled)
              .map((widget) => (
                <div key={widget.id} className={widget.wide ? 'md:col-span-2 xl:col-span-2' : ''}>
                  {widget.id === 'routines' && <TodayRoutinesCard />}
                  {widget.id === 'peace' && <GuidedPeaceBar />}
                  {widget.id === 'agenda' && (
                    <Card className="border-b-indigo-600/40">
                      <CardHeader className="flex flex-row items-center justify-between pb-3">
                        <CardTitle className="text-base flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><CalendarDays className="w-4 h-4" /></span>
                          <span>Agenda (7 dias)</span>
                        </CardTitle>
                        <Link to="/calendario" className="text-xs font-bold text-teal-600 hover:underline">Abrir →</Link>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {upcomingEvents.length === 0 ? (
                          <p className="text-xs text-muted-foreground text-center py-5">Agenda livre ✨</p>
                        ) : (
                          upcomingEvents.map((ev) => (
                            <div key={ev.id} className="flex items-start gap-2.5 p-2.5 rounded-xl border bg-muted/25">
                              <span className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: ev.color }} />
                              <div className="min-w-0">
                                <p className="text-sm font-bold truncate">{ev.title}</p>
                                <p className="text-[11px] text-muted-foreground">{formatDateBR(ev.start_at)} {!ev.all_day ? `• ${ev.start_at.slice(11, 16)}` : ''}</p>
                              </div>
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  )}
                  {widget.id === 'tasks' && (
                    <Card className="border-b-teal-600/40">
                      <CardHeader className="flex flex-row items-center justify-between pb-3">
                        <CardTitle className="text-base flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 flex items-center justify-center"><CheckSquare className="w-4 h-4" /></span>
                          <span>Tarefas da Casa</span>
                        </CardTitle>
                        <Link to="/tarefas" className="text-xs font-bold text-teal-600 hover:underline">Ver todas →</Link>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {pendingTasks.length === 0 ? (
                          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 text-center py-5">Tudo concluído em casa! 🎉</p>
                        ) : (
                          pendingTasks.map((t) => (
                            <button key={t.id} type="button" onClick={() => toggleTaskMutation.mutate(t)} className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl border bg-muted/25 hover:bg-teal-500/10 cursor-pointer">
                              <div className="flex items-center gap-2 min-w-0">
                                <Circle className="w-4 h-4 text-teal-600/70 shrink-0" />
                                <p className="text-sm font-bold truncate">{t.title}</p>
                              </div>
                              <Badge variant={t.priority === 'urgent' || t.priority === 'high' ? 'destructive' : 'secondary'} className="text-[10px] shrink-0">
                                {t.priority === 'urgent' ? 'Urgente' : t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Média' : 'Baixa'}
                              </Badge>
                            </button>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  )}
                  {widget.id === 'school' && (
                    <Card className="border-b-violet-600/40">
                      <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                        <CardTitle className="text-base flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-600 flex items-center justify-center"><Backpack className="w-4 h-4" /></span>
                          <span>Escola de Hoje</span>
                        </CardTitle>
                        <Link to="/escola" className="text-xs font-bold text-teal-600 hover:underline">Abrir →</Link>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {backpackItems.length === 0 ? (
                          <p className="text-xs text-muted-foreground text-center py-4">Sem aulas extras hoje.</p>
                        ) : (
                          backpackItems.map((it) => (
                            <div key={it.id} className="p-2.5 rounded-xl border bg-violet-500/5 text-xs">
                              <p className="font-bold">{it.student_name} — {it.subject} ({it.start_time})</p>
                              {it.bring_items && <p className="text-amber-700 dark:text-amber-300 font-semibold mt-0.5">🎒 {it.bring_items}</p>}
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  )}
                  {widget.id === 'meals' && (
                    <Card className="border-b-orange-600/40">
                      <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                        <CardTitle className="text-base flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-orange-500/15 text-orange-600 flex items-center justify-center"><UtensilsCrossed className="w-4 h-4" /></span>
                          <span>Cardápio de Hoje</span>
                        </CardTitle>
                        <Link to="/alimentacao" className="text-xs font-bold text-teal-600 hover:underline">Editar →</Link>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm">
                        <div className="p-2.5 rounded-xl border bg-amber-500/5 flex justify-between gap-2"><span className="font-bold">☀️ Almoço</span><span className="truncate">{todayLunch?.title || '—'}</span></div>
                        <div className="p-2.5 rounded-xl border bg-indigo-500/5 flex justify-between gap-2"><span className="font-bold">🌙 Jantar</span><span className="truncate">{todayDinner?.title || '—'}</span></div>
                      </CardContent>
                    </Card>
                  )}
                  {widget.id === 'health' && (
                    <Card className="border-rose-500/30">
                      <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                        <CardTitle className="text-base flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center"><HeartPulse className="w-4 h-4" /></span>
                          <span>Pulso de Saúde</span>
                        </CardTitle>
                        <Link to="/saude" className="text-xs font-bold text-teal-600 hover:underline">Abrir →</Link>
                      </CardHeader>
                      <CardContent className="text-xs">
                        {activeFeverCount > 0 || overdueVaccinesCount > 0 || (healthPulse?.cabinetAlerts?.length || 0) > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {activeFeverCount > 0 && <Badge variant="destructive">🌡️ {activeFeverCount} febre ativa</Badge>}
                            {overdueVaccinesCount > 0 && <Badge className="bg-cyan-600 text-white">💉 {overdueVaccinesCount} vacina(s)</Badge>}
                            {(healthPulse?.cabinetAlerts?.length || 0) > 0 && <Badge className="bg-amber-600 text-white">💊 {healthPulse!.cabinetAlerts.length} farmacinha</Badge>}
                          </div>
                        ) : (
                          <p className="text-muted-foreground font-semibold text-center py-3">
                    Sem alertas de saúde no momento.
                  </p>
                        )}
                      </CardContent>
                    </Card>
                  )}
                  {widget.id === 'notes' && (
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                        <CardTitle className="text-base flex items-center gap-2"><StickyNote className="w-4 h-4 text-amber-500" /> Mural de Recados</CardTitle>
                        <Link to="/recados" className="text-xs font-bold text-teal-600 hover:underline">Abrir →</Link>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {notes.length === 0 ? (
                          <p className="text-xs text-muted-foreground col-span-full text-center py-3">Sem recados no mural.</p>
                        ) : (
                          notes.map((n) => (
                            <div key={n.id} className="p-3 rounded-xl border border-black/10 text-slate-900 text-xs" style={{ backgroundColor: n.color || '#fef08a' }}>
                              <p className="font-medium">{n.content}</p>
                              <p className="text-[10px] text-slate-700 mt-1 font-semibold">— {n.author_name}</p>
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  )}
                </div>
              ))}
          </div>
        ) : (
        <>
        {/* RESUMO & ATALHOS DA CASA (padrão visual CasaPlan adaptado a Light/Dark) */}
        <CockpitCluster
          familyName={familyName}
          greetingText={greetingText}
          userFirstName={userFirstName}
          dateLabel={dateLabel}
          isKioskMode={isKioskMode}
          isPrivacyMode={isPrivacyMode}
          weather={weather}
          pendingBillsCount={pendingBillsCount}
          pendingShopCount={pendingShopCount}
          pendingTasksCount={totalPendingTasksCount}
          completedTasksCount={completedTasksCount}
          upcomingEventsCount={upcomingEvents.length}
          maintAlertsCount={maintAlertsCount}
          warrantyAlertsCount={warrantyAlertsCount}
          healthAlertsCount={healthAlertsCount}
          activeFeverCount={activeFeverCount}
          overdueVaccinesCount={overdueVaccinesCount}
          backpackCount={backpackItems.length}
          onOpenQuickAction={() => openQuickAction()}
        />

        {/* Rotina Guiada & Paz em Casa (1 Cômodo por Vez, Máquina, Salva-Janta, Foto Médica, Semáforo Semanal & Preparar Amanhã) */}
        <GuidedPeaceBar />

        {/* Pulso Vivo de Saúde (Febre ativa 24h, Vacinas pendentes e Farmacinha) */}
        {healthPulse && (
          healthPulse.activeFever.length > 0 ||
          healthPulse.vaccines.some((v) => v.overdue_count > 0 || v.due_soon_count > 0) ||
          healthPulse.cabinetAlerts.length > 0 ||
          (healthPulse.checkupAlerts?.length || 0) > 0 ||
          (healthPulse.lowContinuousMeds?.length || 0) > 0
        ) && (
          <Card className="border-rose-500/30 bg-gradient-to-r from-rose-500/[0.06] via-card to-cyan-500/[0.05] border-b-[3px]">
            <CardContent className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    Pulso de Saúde da Família
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {healthPulse.activeFever.map((f) => (
                      <Link
                        key={f.id}
                        to="/saude?tab=sintomas"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-600 text-white font-bold shadow-2xs hover:bg-rose-700"
                      >
                        <Thermometer className="w-3.5 h-3.5" />
                        <span>
                          {f.patient_name}
                          {f.temperature !== null ? `: ${f.temperature.toFixed(1)}°C` : ''}
                          {f.next_dose_at ? ` • Próx. ${f.medication_name || 'dose'} às ${String(f.next_dose_at).slice(11, 16)}` : ''}
                        </span>
                      </Link>
                    ))}
                    {healthPulse.vaccines
                      .filter((v) => v.overdue_count > 0 || v.due_soon_count > 0)
                      .map((v) => (
                        <Link
                          key={v.profile_id}
                          to="/saude?tab=vacinas"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-600/15 border border-cyan-600/30 text-cyan-900 dark:text-cyan-200 font-bold hover:bg-cyan-600/25"
                        >
                          <Syringe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>
                            {v.name}:{' '}
                            {v.overdue_count > 0
                              ? `${v.overdue_count} vacina(s) em atraso`
                              : `${v.due_soon_count} vacina(s) próx. 30d`}
                          </span>
                        </Link>
                      ))}
                    {healthPulse.cabinetAlerts.length > 0 && (
                      <Link
                        to="/saude?tab=farmacinha"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-900 dark:text-amber-200 font-bold hover:bg-amber-500/25"
                      >
                        <Pill className="w-3.5 h-3.5 text-amber-600" />
                        <span>Farmacinha: {healthPulse.cabinetAlerts.length} alerta(s) de validade/estoque</span>
                      </Link>
                    )}
                    {(healthPulse.lowContinuousMeds?.length || 0) > 0 && (
                      <Link
                        to="/saude?tab=meds"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-900 dark:text-indigo-200 font-bold hover:bg-indigo-500/25"
                      >
                        <Pill className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Uso contínuo acabando ({healthPulse.lowContinuousMeds!.length})</span>
                      </Link>
                    )}
                    {(healthPulse.checkupAlerts?.length || 0) > 0 && (
                      <Link
                        to="/saude?tab=checkups"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-teal-500/15 border border-teal-500/35 text-teal-900 dark:text-teal-200 font-bold hover:bg-teal-500/25"
                      >
                        <HeartPulse className="w-3.5 h-3.5 text-teal-600" />
                        <span>{healthPulse.checkupAlerts!.length} check-up(s) pendente(s)</span>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              <Link to="/saude" className={CARD_ACTION_BTN}>
                Abrir Saúde <ChevronRight className="w-3.5 h-3.5 text-rose-600" />
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Rotinas & Hábitos de Hoje (1 toque no Tablet e Celular) */}
        <TodayRoutinesCard />

        {/* Grade Operacional Principal: Agenda, Tarefas, Escola/Mochila + Cardápio */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Agenda & Aniversários (agrupada em Hoje | Amanhã | Próximos dias) */}
          <Card className="border-b-indigo-600/45">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </span>
                <span>Agenda (7d)</span>
                {(upcomingEvents.length + upcomingDates.length) > 0 && (
                  <Badge variant="secondary" className="text-[10px] font-black tabular-nums">
                    {upcomingEvents.length + upcomingDates.length}
                  </Badge>
                )}
              </CardTitle>
              <Link to="/calendario" className={CARD_ACTION_BTN}>
                Abrir <ChevronRight className="w-3.5 h-3.5 text-indigo-600" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {upcomingDates.map((d) => (
                <div key={d.id} className="p-2.5 rounded-xl border bg-pink-500/10 border-pink-500/30 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cake className="w-4 h-4 text-pink-600 shrink-0" />
                    <p className="text-xs font-bold truncate">{d.title} {d.person_name ? `(${d.person_name})` : ''}</p>
                  </div>
                  <Badge className="bg-pink-600 text-white text-[10px] shrink-0">
                    {d.daysLeft === 0 ? 'HOJE!' : `em ${d.daysLeft}d`}
                  </Badge>
                </div>
              ))}

              {groupedEvents.length === 0 && upcomingDates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-400/50 bg-[#e4ebf4]/60 dark:bg-slate-800/40 py-7 px-3 text-center space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Agenda livre nos próximos dias ✨</p>
                  <button
                    type="button"
                    onClick={() => openQuickAction()}
                    className={CARD_ACTION_BTN}
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-600" /> Agendar
                  </button>
                </div>
              ) : (
                groupedEvents.map((grp) => (
                  <div key={grp.key} className="space-y-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground px-1">
                      {grp.label} ({grp.items.length})
                    </p>
                    <div className="divide-y divide-border/50 rounded-xl border border-slate-300/60 dark:border-slate-800 bg-white/55 dark:bg-slate-900/40 overflow-hidden">
                      {grp.items.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-start justify-between gap-2 px-3 py-2.5 hover:bg-white/80 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ring-2 ring-black/10" style={{ backgroundColor: ev.color }} />
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold truncate">{ev.title}</p>
                              <p className="text-[11px] text-muted-foreground tabular-nums flex flex-wrap items-center gap-x-1.5">
                                <span>{grp.key === 'later' ? formatDateBR(ev.start_at).slice(0, 5) : grp.label}</span>
                                {!ev.all_day && <span>• {ev.start_at.slice(11, 16)}</span>}
                                {ev.location && (
                                  <span className="inline-flex items-center gap-0.5 truncate max-w-[140px]">
                                    • <MapPin className="w-2.5 h-2.5 shrink-0" /> {ev.location}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          {ev.category && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-muted-foreground shrink-0">
                              {ev.category.slice(0, 14)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Tarefas da Casa (Interativo + Progresso + Criação Rápida) */}
          <Card className="border-b-teal-600/45">
            <CardHeader className="flex flex-row items-center justify-between pb-2.5">
              <CardTitle className="text-base flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <CheckSquare className="w-4 h-4" />
                </span>
                <span>Tarefas</span>
                <Badge variant="secondary" className="text-[10px] font-black tabular-nums">
                  {completedTasksCount}/{totalTasksAll}
                </Badge>
                {overdueTasksCount > 0 && (
                  <Badge variant="destructive" className="text-[10px] font-black tabular-nums">
                    {overdueTasksCount} atr.
                  </Badge>
                )}
              </CardTitle>
              <Link to="/tarefas" className={CARD_ACTION_BTN}>
                Ver todas <ChevronRight className="w-3.5 h-3.5 text-teal-600" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {totalTasksAll > 0 && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-slate-300/75 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all duration-500"
                      style={{ width: `${taskProgressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Criação rápida inline de tarefa */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickTaskTitle.trim()) return;
                  quickAddTaskMutation.mutate();
                }}
                className="flex items-center gap-1.5"
              >
                <Input
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                  placeholder="+ Nova tarefa rápida..."
                  className="h-9 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!quickTaskTitle.trim() || quickAddTaskMutation.isPending}
                  className="h-9 px-3 bg-teal-600 hover:bg-teal-700 text-white border-b-[2px] border-teal-800 font-bold text-xs shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </form>

              {pendingTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed bg-emerald-500/8 border-emerald-500/35 py-6 px-3 text-center">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Tudo concluído em casa! 🎉</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {pendingTasks.map((t) => {
                    const isOverdue = Boolean(t.due_date && t.due_date < todayStr);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTaskMutation.mutate(t)}
                        className={`w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl border border-b-[3px] shadow-[0_1px_2px_rgba(15,23,42,0.07),inset_0_1px_0_rgba(255,255,255,0.75)] active:translate-y-[1px] active:border-b-[2px] transition-all cursor-pointer ${
                          isOverdue
                            ? 'bg-rose-500/[0.08] border-rose-500/40 border-b-rose-600/45 hover:bg-rose-500/[0.12]'
                            : 'bg-gradient-to-b from-white to-[#e9eff6] dark:from-slate-800/90 dark:to-slate-900 border-slate-400/50 border-b-slate-500/40 dark:border-slate-700 hover:border-teal-600/55'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {t.status === 'done' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className={`w-4 h-4 shrink-0 ${isOverdue ? 'text-rose-600' : 'text-teal-600'}`} />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold truncate">{t.title}</p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {t.assignee_name || 'Qualquer membro'}
                              {t.due_date ? ` • ${formatDateBR(t.due_date).slice(0, 5)}` : ''}
                              {isOverdue ? ' • Atrasada' : ''}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant={isOverdue || t.priority === 'urgent' || t.priority === 'high' ? 'destructive' : 'secondary'}
                          className="text-[10px] shrink-0"
                        >
                          {isOverdue
                            ? 'Atrasada'
                            : t.priority === 'urgent'
                            ? 'Urgente'
                            : t.priority === 'high'
                            ? 'Alta'
                            : t.priority === 'medium'
                            ? 'Média'
                            : 'Baixa'}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Escola (Hoje | Amanhã + Provas) + Cardápio */}
          <div className="space-y-5">
            <Card className="border-b-violet-600/45">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2.5">
                <CardTitle className="text-base flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <Backpack className="w-4 h-4" />
                  </span>
                  <span>Escola</span>
                </CardTitle>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg bg-[#dbe3ee] dark:bg-slate-900 p-0.5 border border-slate-400/45 dark:border-slate-700 text-[10px] font-extrabold">
                    <button
                      type="button"
                      onClick={() => setSchoolLens('today')}
                      className={`touch-compact px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        schoolLens === 'today' ? 'bg-violet-600 text-white shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Hoje
                    </button>
                    <button
                      type="button"
                      onClick={() => setSchoolLens('tomorrow')}
                      className={`touch-compact px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        schoolLens === 'tomorrow' ? 'bg-violet-600 text-white shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Amanhã
                    </button>
                  </div>
                  <Link to="/escola" className={CARD_ACTION_BTN}>
                    Abrir <ChevronRight className="w-3.5 h-3.5 text-violet-600" />
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {tomorrowAssignments.length > 0 && (
                  <div className="p-2.5 rounded-xl border bg-amber-500/12 border-amber-500/35 space-y-1 text-xs">
                    <p className="font-extrabold text-[10px] uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Próximas provas/trabalhos ({tomorrowAssignments.length})
                    </p>
                    {tomorrowAssignments.slice(0, 2).map((a: any) => (
                      <p key={a.id} className="font-bold text-amber-950 dark:text-amber-100 truncate">
                        • {a.title} ({a.subject})
                      </p>
                    ))}
                  </div>
                )}

                {activeSchoolItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-3 text-center rounded-xl border border-dashed border-slate-400/50 bg-[#e4ebf4]/60 dark:bg-slate-800/40">
                    Nenhuma aula ou item extra para {schoolLens === 'tomorrow' ? 'amanhã' : 'hoje'}.
                  </p>
                ) : (
                  activeSchoolItems.map((it: any) => (
                    <div key={it.id} className="p-2.5 rounded-xl border bg-violet-500/8 border-violet-500/25 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold truncate">{it.student_name} — {it.subject}</span>
                        <span className="text-muted-foreground tabular-nums shrink-0">{it.start_time}</span>
                      </div>
                      {it.bring_items && (
                        <p className="text-amber-800 dark:text-amber-300 font-semibold">🎒 Levar: {it.bring_items}</p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border-b-orange-600/45">
              <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                <CardTitle className="text-base flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                    <UtensilsCrossed className="w-4 h-4" />
                  </span>
                  <span>Cardápio</span>
                </CardTitle>
                <Link to="/alimentacao" className={CARD_ACTION_BTN}>
                  Editar <ChevronRight className="w-3.5 h-3.5 text-orange-600" />
                </Link>
              </CardHeader>
              <CardContent className="space-y-2 text-xs sm:text-sm">
                <div className="p-2.5 rounded-xl border bg-amber-500/10 border-amber-500/30 flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-900 dark:text-amber-300 shrink-0">☀️ Almoço</span>
                  {todayLunch?.title ? (
                    <span className="font-semibold truncate">{todayLunch.title}</span>
                  ) : (
                    <Link to="/alimentacao?tab=meals" className="text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline">
                      Definir →
                    </Link>
                  )}
                </div>
                <div className="p-2.5 rounded-xl border bg-indigo-500/10 border-indigo-500/30 flex items-center justify-between gap-2">
                  <span className="font-bold text-indigo-900 dark:text-indigo-300 shrink-0">🌙 Jantar</span>
                  {todayDinner?.title ? (
                    <span className="font-semibold truncate">{todayDinner.title}</span>
                  ) : (
                    <Link to="/alimentacao?tab=meals" className="text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline">
                      Definir / Salva-Janta →
                    </Link>
                  )}
                </div>
                {tomorrowLunch?.title && (
                  <p className="text-[11px] text-muted-foreground px-1 pt-0.5 truncate">
                    Amanhã (almoço): <strong className="text-foreground">{tomorrowLunch.title}</strong>
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Linha Inferior: Mercado Rápido + Mural de Recados */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Novo Card: Mercado Rápido */}
          <Card className="border-b-orange-500/45">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2.5">
              <CardTitle className="text-base flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-4 h-4" />
                </span>
                <span>Mercado Rápido</span>
                <Badge variant={pendingShopCount > 0 ? 'secondary' : 'outline'} className="text-[10px] font-black tabular-nums">
                  {pendingShopCount} pendente(s)
                </Badge>
              </CardTitle>
              <Link to="/alimentacao?tab=shopping&cart=1" className={CARD_ACTION_BTN}>
                <ShoppingBag className="w-3.5 h-3.5 text-orange-600" /> Carrinho
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {pendingShopItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-emerald-500/35 bg-emerald-500/8 py-5 px-3 text-center space-y-2">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Despensa abastecida! Lista vazia 🎉</p>
                  <button type="button" onClick={() => openQuickAction()} className={CARD_ACTION_BTN}>
                    <Plus className="w-3.5 h-3.5 text-teal-600" /> Adicionar item
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {pendingShopItems.slice(0, 6).map((item: any) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-400/50 dark:border-slate-700 bg-[#e6ecf4] dark:bg-slate-800/75 text-xs font-semibold"
                      >
                        <span>{item.name}</span>
                        {item.quantity > 1 && (
                          <span className="text-[10px] font-black text-orange-700 dark:text-orange-300 tabular-nums">
                            ×{item.quantity}
                          </span>
                        )}
                      </span>
                    ))}
                    {pendingShopCount > 6 && (
                      <Link
                        to="/alimentacao"
                        className="inline-flex items-center px-2.5 py-1 rounded-xl bg-orange-500/12 border border-orange-500/30 text-orange-800 dark:text-orange-300 text-xs font-bold"
                      >
                        +{pendingShopCount - 6} mais
                      </Link>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Link to="/alimentacao?tab=shopping&cart=1" className={CARD_ACTION_BTN}>
                      Abrir Modo Carrinho <ChevronRight className="w-3.5 h-3.5 text-orange-600" />
                    </Link>
                    <button type="button" onClick={() => openQuickAction()} className={CARD_ACTION_BTN}>
                      <Plus className="w-3.5 h-3.5 text-teal-600" /> Item rápido
                    </button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Mural de Recados (sempre visível com atalho + Recado) */}
          <Card className="border-b-amber-500/45">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2.5">
              <CardTitle className="text-base flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-amber-500/18 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <StickyNote className="w-4 h-4" />
                </span>
                <span>Mural de Recados</span>
                {notes.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] font-black tabular-nums">
                    {notes.length}
                  </Badge>
                )}
              </CardTitle>
              <Link to="/recados" className={CARD_ACTION_BTN}>
                Ver mural <ChevronRight className="w-3.5 h-3.5 text-amber-600" />
              </Link>
            </CardHeader>
            <CardContent>
              {notes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-400/50 bg-[#e4ebf4]/60 dark:bg-slate-800/40 py-5 px-3 text-center space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Nenhum recado fixado no mural.</p>
                  <Link to="/recados" className={CARD_ACTION_BTN}>
                    <Plus className="w-3.5 h-3.5 text-amber-600" /> Deixar recado
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl border border-black/15 border-b-[3px] border-b-black/20 text-slate-900 text-xs sm:text-sm shadow-xs"
                      style={{ backgroundColor: n.color || '#fef08a' }}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <p className="font-semibold leading-snug">{n.content}</p>
                        {Boolean(n.is_pinned) && <Pin className="w-3.5 h-3.5 text-slate-800 shrink-0 mt-0.5" />}
                      </div>
                      <p className="text-[10px] text-slate-700 mt-1.5 font-bold">
                        — {n.author_name}
                        {n.created_at ? ` • ${formatDateBR(String(n.created_at)).slice(0, 5)}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        </>
        )}
      </div>

      {/* Modal de Personalização de Modos de Exibição & Cards do Tablet */}
      <TabletDisplaySettingsDialog
        open={tabletSettingsOpen}
        onOpenChange={setTabletSettingsOpen}
        prefs={tabletLayout}
        onChange={updateTabletLayout}
      />
      <OnboardingWizardModal />
    </div>
  );
}
