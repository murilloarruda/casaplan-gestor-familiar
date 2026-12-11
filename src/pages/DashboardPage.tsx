import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { api, CalendarEvent, TaskItem } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useAppSidebar } from '@/contexts/SidebarContext';
import { isPinCurrentlyUnlocked, lockParentalPin } from '@/components/PinGuard';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { GuidedPeaceBar } from '@/components/GuidedPeaceBar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    if (weather?.current?.temperature !== undefined) {
      parts.push(`Temperatura atual de ${Math.round(weather.current.temperature)} graus${weather.rainAlert ? ', com previsão de chuva hoje, leve guarda-chuva.' : '.'}`);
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

  const pendingTasks = (tasksData?.tasks || []).filter((t) => t.status !== 'done').slice(0, 6);
  const upcomingEvents = (calendarData?.events || []).slice(0, 6);
  const backpackItems = backpackData?.items || [];
  const tomorrowSchedule: any[] = peaceHubData?.tomorrow?.schedule || [];
  const tomorrowAssignments: any[] = peaceHubData?.tomorrow?.assignments || [];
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
            <Link to="/farmacinha-sos?tab=sos">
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
              <Link to="/farmacinha-sos?tab=sos">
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
        {/* Atalhos Rápidos de Rua (exclusivo Celular) */}
        {!isKioskMode && (
          <div className="grid grid-cols-4 gap-2 sm:hidden">
            <Link
              to="/casa?tab=shopping&cart=1"
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300 active:scale-95 transition-transform"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="text-[11px] font-bold leading-none">Carrinho</span>
            </Link>
            <Link
              to="/calendario?view=day"
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border bg-sky-500/10 border-sky-500/25 text-sky-800 dark:text-sky-300 active:scale-95 transition-transform"
            >
              <CalendarDays className="w-4 h-4" />
              <span className="text-[11px] font-bold leading-none">Agenda</span>
            </Link>
            <Link
              to="/farmacinha-sos"
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border bg-rose-500/10 border-rose-500/25 text-rose-800 dark:text-rose-300 active:scale-95 transition-transform"
            >
              <ShieldAlert className="w-4 h-4" />
              <span className="text-[11px] font-bold leading-none">S.O.S.</span>
            </Link>
            <button
              type="button"
              onClick={() => openQuickAction('note')}
              className="touch-compact flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300 active:scale-95 transition-transform"
            >
              <StickyNote className="w-4 h-4" />
              <span className="text-[11px] font-bold leading-none">Recado</span>
            </button>
          </div>
        )}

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
                  <Link to="/configuracoes?tab=whatsapp" className="px-2.5 py-1 rounded-full bg-background border hover:border-teal-500 transition-colors">4. Conectar Bot WhatsApp →</Link>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 self-end sm:self-center" onClick={dismissOnboarding} title="Dispensar guia">
                <X className="w-4 h-4" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* HERO DE COMANDO DIGITAL DA CASA (Relógio Vivo + Clima Glass + Telemetria Rápida) */}
        <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 text-white p-5 sm:p-6 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.35)] border border-teal-500/25 relative overflow-hidden">
          <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-teal-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-sky-500/15 blur-3xl" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            {/* Saudação + Relógio Digital */}
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold tracking-wide text-teal-200">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>PAINEL ATIVO • {familyName.toUpperCase()}</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-3 pt-1">
                <span className="text-4xl sm:text-5xl font-black tracking-tight tabular-nums text-white drop-shadow-sm">
                  {timeFormatted}
                </span>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-teal-100 leading-tight">
                    {greetingText}, {userFirstName}!
                  </h2>
                  <p className="text-xs text-slate-300 capitalize">{dateLabel}</p>
                </div>
              </div>
            </div>

            {/* Pod Glassmorphic de Clima ao Vivo */}
            <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-4 py-3.5 flex items-center justify-between gap-4 min-w-[240px]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-teal-200">
                  {weather?.city || 'Clima Agora'}
                </p>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-3xl font-black tabular-nums">
                    {weather?.temperature !== null && weather?.temperature !== undefined
                      ? `${weather.temperature}°`
                      : '--°'}
                  </span>
                  <span className="text-xs font-medium text-slate-200">
                    {weather?.condition || 'Atualizando...'}
                  </span>
                </div>
                {weather?.tempMin !== null && (
                  <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                    Mín {weather?.tempMin}° • Máx {weather?.tempMax}° • Chuva {weather?.rainProbability ?? 0}%
                  </p>
                )}
                {weather?.rainAlert && (
                  <span className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 text-[10px] font-bold">
                    <Umbrella className="w-3 h-3" /> Levar guarda-chuva
                  </span>
                )}
              </div>
              <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                <WeatherIcon icon={weather?.icon} className="w-7 h-7 text-teal-200" />
              </div>
            </div>
          </div>

          {/* Faixa de Telemetria da Casa (4 Pílulas Digitais Clicáveis) */}
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-5 mt-5 border-t border-white/10">
            <Link
              to="/financas"
              className="group rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 p-3 transition-all flex items-center justify-between"
            >
              <div>
                <p className="text-[11px] text-slate-300 font-medium">Contas Próximas</p>
                <p className={`text-xl font-black tabular-nums mt-0.5 ${pendingBillsCount > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {pendingBillsCount}
                </p>
              </div>
              <Wallet className="w-5 h-5 text-white/40 group-hover:text-teal-300 transition-colors" />
            </Link>

            <Link
              to="/casa"
              className="group rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 p-3 transition-all flex items-center justify-between"
            >
              <div>
                <p className="text-[11px] text-slate-300 font-medium">Lista Mercado</p>
                <p className="text-xl font-black tabular-nums mt-0.5 text-teal-300">{pendingShopCount}</p>
              </div>
              <ShoppingCart className="w-5 h-5 text-white/40 group-hover:text-teal-300 transition-colors" />
            </Link>

            <Link
              to="/casa-veiculos?tab=garagem"
              className="group rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 p-3 transition-all flex items-center justify-between"
            >
              <div>
                <p className="text-[11px] text-slate-300 font-medium">Revisões / Casa</p>
                <p className="text-xl font-black tabular-nums mt-0.5 text-sky-300">
                  {maintAlertsCount + warrantyAlertsCount}
                </p>
              </div>
              <AlertTriangle className="w-5 h-5 text-white/40 group-hover:text-sky-300 transition-colors" />
            </Link>

            <Link
              to="/saude?tab=febre"
              className="group rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 p-3 transition-all flex items-center justify-between"
            >
              <div>
                <p className="text-[11px] text-slate-300 font-medium">Saúde &amp; Febre</p>
                <p className="text-xl font-black tabular-nums mt-0.5 text-rose-300">{healthAlertsCount}</p>
              </div>
              <Sparkles className="w-5 h-5 text-white/40 group-hover:text-rose-300 transition-colors" />
            </Link>
          </div>
        </div>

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
                        to="/saude?tab=febre"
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
                        to="/farmacinha-sos?tab=farmacinha"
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
              <Link to="/saude" className="shrink-0">
                <Button size="sm" variant="outline" className="h-8 text-xs font-bold gap-1">
                  Abrir Saúde <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {/* MÓDULOS TÁTEIS ESTILO ENF+ (Relevo 3D com borda inferior colorida) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            {
              label: 'Finanças',
              sub: 'Contas & Salários',
              path: '/financas',
              icon: Wallet,
              color: 'text-emerald-700 dark:text-emerald-300',
              bg: 'bg-gradient-to-br from-emerald-500/15 to-emerald-600/25',
              lip: 'border-b-emerald-600/45 hover:border-emerald-500/60',
            },
            {
              label: 'Casa & Mercado',
              sub: 'Lista & Cardápio',
              path: '/casa',
              icon: ShoppingCart,
              color: 'text-orange-700 dark:text-orange-300',
              bg: 'bg-gradient-to-br from-orange-500/15 to-orange-600/25',
              lip: 'border-b-orange-600/45 hover:border-orange-500/60',
            },
            {
              label: 'Escola',
              sub: 'Provas & Mochila',
              path: '/escola',
              icon: GraduationCap,
              color: 'text-violet-700 dark:text-violet-300',
              bg: 'bg-gradient-to-br from-violet-500/15 to-violet-600/25',
              lip: 'border-b-violet-600/45 hover:border-violet-500/60',
            },
            {
              label: 'Tarefas',
              sub: 'Rotina da casa',
              path: '/tarefas',
              icon: CheckSquare,
              color: 'text-sky-700 dark:text-sky-300',
              bg: 'bg-gradient-to-br from-sky-500/15 to-sky-600/25',
              lip: 'border-b-sky-600/45 hover:border-sky-500/60',
            },
            {
              label: 'Calendário',
              sub: 'Agenda & Google',
              path: '/calendario',
              icon: CalendarDays,
              color: 'text-indigo-700 dark:text-indigo-300',
              bg: 'bg-gradient-to-br from-indigo-500/15 to-indigo-600/25',
              lip: 'border-b-indigo-600/45 hover:border-indigo-500/60',
            },
            {
              label: 'Viagens & Datas',
              sub: 'Malas & Nívers',
              path: '/viagens-datas',
              icon: Plane,
              color: 'text-pink-700 dark:text-pink-300',
              bg: 'bg-gradient-to-br from-pink-500/15 to-pink-600/25',
              lip: 'border-b-pink-600/45 hover:border-pink-500/60',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`group p-3.5 rounded-2xl border border-slate-200/95 dark:border-slate-800 border-b-[4px] bg-gradient-to-b from-white via-white to-slate-50/95 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 shadow-[0_4px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] hover:-translate-y-[2px] hover:shadow-md active:translate-y-[2px] active:border-b-[2px] transition-all duration-150 flex flex-col justify-between gap-2.5 ${item.lip}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`w-10 h-10 rounded-xl ${item.bg} ring-1 ring-inset ring-black/5 dark:ring-white/10 flex items-center justify-center group-hover:scale-105 transition-transform duration-200`}
                  >
                    <Icon className={`w-5 h-5 stroke-[2.1] ${item.color}`} />
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-extrabold leading-tight">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">{item.sub}</p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Grade Operacional Principal: Agenda, Tarefas, Escola/Mochila */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Agenda & Aniversários */}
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
                <div className="rounded-xl border border-dashed bg-muted/25 py-7 px-3 text-center">
                  <p className="text-xs font-semibold text-muted-foreground">Agenda livre nos próximos dias ✨</p>
                </div>
              ) : (
                upcomingEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start gap-2.5 p-2.5 rounded-xl border bg-muted/25 hover:bg-muted/45 transition-colors">
                    <span className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ring-2 ring-black/5" style={{ backgroundColor: ev.color }} />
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

          {/* Tarefas da Casa (Interativo) */}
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
                <div className="rounded-xl border border-dashed bg-emerald-500/5 border-emerald-500/25 py-7 px-3 text-center">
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

          {/* Mochila de Hoje + Cardápio */}
          <div className="space-y-5">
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

            <Card className="border-b-orange-600/40">
              <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                <CardTitle className="text-base flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                    <UtensilsCrossed className="w-4 h-4" />
                  </span>
                  <span>Cardápio de Hoje</span>
                </CardTitle>
                <Link to="/casa" className="text-xs font-bold text-teal-600 hover:underline">Editar →</Link>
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
              <Link to="/tarefas?tab=recados" className="text-xs font-bold text-teal-600 hover:underline">Ver mural →</Link>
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
