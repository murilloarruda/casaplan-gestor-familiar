import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  ShoppingCart,
  GraduationCap,
  CheckSquare,
  CalendarDays,
  HeartPulse,
  Car,
  ShieldAlert,
  Sun,
  Cloud,
  CloudRain,
  CloudLightning,
  Umbrella,
  Thermometer,
  Syringe,
  Wrench,
  Receipt,
  Plus,
  EyeOff,
  ChevronRight,
  MapPin,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface CockpitClusterProps {
  familyName: string;
  greetingText: string;
  userFirstName: string;
  dateLabel: string;
  isKioskMode: boolean;
  isPrivacyMode: boolean;
  weather: any;
  pendingBillsCount: number;
  pendingShopCount: number;
  pendingTasksCount: number;
  completedTasksCount: number;
  upcomingEventsCount: number;
  maintAlertsCount: number;
  warrantyAlertsCount: number;
  healthAlertsCount: number;
  activeFeverCount: number;
  overdueVaccinesCount: number;
  backpackCount: number;
  onOpenQuickAction: () => void;
  /** 'horizontal' = topo clássico; 'sidebar' = coluna esquerda no Tablet */
  variant?: 'horizontal' | 'sidebar';
}

/** Relógio isolado de 1 segundo para não causar re-render do Dashboard inteiro (PERF-001) */
function LiveClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const timeFormatted = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const secondsFormatted = String(now.getSeconds()).padStart(2, '0');
  return (
    <div className="flex items-baseline gap-1.5">
      <span
        className={cn(
          'font-black tabular-nums tracking-tighter text-white leading-none',
          compact ? 'text-4xl' : 'text-4xl sm:text-[44px]'
        )}
      >
        {timeFormatted}
      </span>
      <span className="text-xs font-mono font-bold text-teal-300/90 tabular-nums">
        :{secondsFormatted}
      </span>
    </div>
  );
}

function WeatherIcon({ icon, className }: { icon?: string; className?: string }) {
  if (icon === 'sun') return <Sun className={className} />;
  if (icon === 'rain') return <CloudRain className={className} />;
  if (icon === 'storm') return <CloudLightning className={className} />;
  return <Cloud className={className} />;
}

/** Anel de progresso SVG fino e elegante (zero aparência grosseira) */
function PrecisionRing({ percent, colorClass, empty = false }: { percent: number; colorClass: string; empty?: boolean }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = c - (c * clamped) / 100;
  return (
    <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 44 44" className="w-11 h-11 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="4" className="text-white/15" />
        {!empty && (
          <circle
            cx="22"
            cy="22"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeDasharray={c}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={cn('transition-all duration-700', colorClass)}
          />
        )}
      </svg>
      <span className="absolute text-[10px] font-black tabular-nums text-white">
        {empty ? '--' : `${clamped}%`}
      </span>
    </div>
  );
}

export function CockpitCluster({
  familyName,
  greetingText,
  userFirstName,
  dateLabel,
  isKioskMode,
  isPrivacyMode,
  weather,
  pendingBillsCount,
  pendingShopCount,
  pendingTasksCount,
  completedTasksCount,
  upcomingEventsCount,
  maintAlertsCount,
  warrantyAlertsCount,
  healthAlertsCount,
  activeFeverCount,
  overdueVaccinesCount,
  backpackCount,
  onOpenQuickAction,
  variant = 'horizontal',
}: CockpitClusterProps) {
  const [weatherModalOpen, setWeatherModalOpen] = useState(false);
  const totalTasks = pendingTasksCount + completedTasksCount;
  const housePacePercent =
    totalTasks > 0
      ? Math.round((completedTasksCount / totalTasks) * 100)
      : 0;

  const paceRingColor =
    housePacePercent >= 75
      ? 'text-emerald-400'
      : housePacePercent >= 40
      ? 'text-teal-300'
      : 'text-amber-400';

  const tempVal = typeof weather?.temperature === 'number' ? weather.temperature : null;
  const isRainy = weather?.icon === 'rain' || weather?.icon === 'storm';
  const isSunny = weather?.icon === 'sun';

  const weatherBadgeBg = isRainy
    ? 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sky-600/25'
    : isSunny
    ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-amber-500/25'
    : 'bg-gradient-to-br from-slate-500 to-slate-600 text-white shadow-slate-500/20';

  const statusPills = [
    {
      id: 'bills',
      label: isPrivacyMode ? 'Contas ocultas' : pendingBillsCount > 0 ? `${pendingBillsCount} conta(s)` : 'Sem contas pendentes',
      active: !isPrivacyMode && pendingBillsCount > 0,
      icon: Receipt,
      to: '/financas',
    },
    {
      id: 'fever',
      label: activeFeverCount > 0 ? 'Febre ativa' : 'Sem febre ativa',
      active: activeFeverCount > 0,
      icon: Thermometer,
      to: '/saude?tab=sintomas',
    },
    {
      id: 'vaccines',
      label: overdueVaccinesCount > 0 ? `${overdueVaccinesCount} vacina(s)` : 'Sem vacinas atrasadas',
      active: overdueVaccinesCount > 0,
      icon: Syringe,
      to: '/saude?tab=vacinas',
    },
    {
      id: 'maint',
      label: maintAlertsCount + warrantyAlertsCount > 0 ? `${maintAlertsCount + warrantyAlertsCount} revisão(ões)` : 'Casa & Veículos',
      active: maintAlertsCount + warrantyAlertsCount > 0,
      icon: Wrench,
      to: '/manutencao?tab=garagem',
    },
    {
      id: 'rain',
      label: weather?.rainAlert ? 'Chuva hoje' : 'Tempo seco',
      active: Boolean(weather?.rainAlert),
      icon: Umbrella,
      onClick: () => setWeatherModalOpen(true),
    },
  ];

  // Medalhões com gradiente próprio + brilho especular (visual executivo de Command Center)
  const quickModules = [
    {
      label: 'Finanças',
      sub: isPrivacyMode ? 'Oculto' : pendingBillsCount > 0 ? `${pendingBillsCount} pendente(s)` : 'Abrir painel',
      count: isPrivacyMode ? 0 : pendingBillsCount,
      badgeText: isPrivacyMode ? '••' : undefined,
      to: '/financas',
      icon: Wallet,
      medallion: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-600/25',
      badgeClass: 'bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-500/40',
    },
    {
      label: 'Alimentação',
      sub: pendingShopCount > 0 ? `${pendingShopCount} na lista` : 'Lista & Cardápio',
      count: pendingShopCount,
      to: '/alimentacao',
      icon: ShoppingCart,
      medallion: 'bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-orange-600/25',
      badgeClass: 'bg-orange-500/15 text-orange-900 dark:text-orange-300 border-orange-500/40',
    },
    {
      label: 'Tarefas',
      sub: pendingTasksCount > 0 ? `${pendingTasksCount} aberta(s)` : completedTasksCount > 0 ? 'Tudo feito' : 'Sem tarefas',
      count: pendingTasksCount,
      to: '/tarefas',
      icon: CheckSquare,
      medallion: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sky-600/25',
      badgeClass: 'bg-sky-500/15 text-sky-900 dark:text-sky-300 border-sky-500/40',
    },
    {
      label: 'Agenda',
      sub: upcomingEventsCount > 0 ? `${upcomingEventsCount} evento(s)` : 'Ver calendário',
      count: upcomingEventsCount,
      to: '/calendario',
      icon: CalendarDays,
      medallion: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-indigo-600/25',
      badgeClass: 'bg-indigo-500/15 text-indigo-900 dark:text-indigo-300 border-indigo-500/40',
    },
    {
      label: 'Saúde',
      sub: healthAlertsCount > 0 ? `${healthAlertsCount} alerta(s)` : 'Prontuário',
      count: healthAlertsCount,
      to: '/saude',
      icon: HeartPulse,
      medallion: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-rose-600/25',
      badgeClass: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/40',
    },
    {
      label: 'Escola',
      sub: backpackCount > 0 ? `${backpackCount} item(ns)` : 'Mochila',
      count: backpackCount,
      to: '/escola',
      icon: GraduationCap,
      medallion: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-violet-600/25',
      badgeClass: 'bg-violet-500/15 text-violet-900 dark:text-violet-300 border-violet-500/40',
    },
    {
      label: 'Manutenção',
      sub: maintAlertsCount + warrantyAlertsCount > 0 ? `${maintAlertsCount + warrantyAlertsCount} alerta(s)` : 'Casa & Veículos',
      count: maintAlertsCount + warrantyAlertsCount,
      to: '/manutencao',
      icon: Car,
      medallion: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-600/25',
      badgeClass: 'bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-500/40',
    },
    {
      label: 'S.O.S.',
      sub: 'Farmacinha',
      count: activeFeverCount,
      badgeText: activeFeverCount > 0 ? '!' : undefined,
      to: '/saude?sos=1',
      icon: ShieldAlert,
      medallion: 'bg-gradient-to-br from-rose-600 to-red-700 text-white shadow-rose-700/30',
      badgeClass: 'bg-rose-600 text-white border-rose-700',
    },
  ];

  const isSidebar = variant === 'sidebar';

  return (
    <section
      aria-label="Centro de comando da casa"
      className={cn(
        'relative overflow-hidden rounded-[22px] border border-slate-700/80 bg-gradient-to-br from-[#1d2e40] via-[#172536] to-[#111b28] text-white shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35),0_20px_44px_-12px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]',
        isSidebar ? 'p-4 flex flex-col gap-4' : 'p-4 sm:p-6 space-y-4'
      )}
    >
      {/* Brilho atmosférico sutil no topo */}
      <div className="pointer-events-none absolute -top-24 right-8 w-72 h-48 rounded-full bg-teal-400/15 blur-3xl" />
      <div className="pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-teal-400 via-emerald-400 to-sky-400" />

      {/* CABEÇALHO + PODS DE TELEMETRIA + BOTÃO PRINCIPAL */}
      <div
        className={cn(
          'relative',
          isSidebar
            ? 'space-y-3.5'
            : 'flex flex-col lg:flex-row lg:items-center justify-between gap-4'
        )}
      >
        {/* Identificação, Relógio e Saudação */}
        <div className="flex items-start justify-between gap-3 min-w-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-extrabold uppercase tracking-wider text-teal-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="truncate">{familyName}</span>
              </span>
              {isPrivacyMode && (
                <Badge
                  variant="secondary"
                  className="bg-amber-500/20 text-amber-200 border-amber-400/35 text-[10px] font-bold gap-1 h-5"
                >
                  <EyeOff className="w-3 h-3" /> Modo Visitas
                </Badge>
              )}
            </div>

            {!isKioskMode || isSidebar ? (
              <LiveClock compact={isSidebar} />
            ) : (
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                {greetingText}, {userFirstName}!
              </h2>
            )}

            <p className="text-xs font-medium text-slate-300 capitalize">
              {!isKioskMode || isSidebar ? `${greetingText}, ${userFirstName} • ` : ''}
              {dateLabel}
            </p>
          </div>

          {isSidebar && (
            <button
              type="button"
              onClick={onOpenQuickAction}
              title="Lançamento Rápido (Alt + N)"
              className="touch-compact inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-gradient-to-b from-teal-400 to-teal-600 hover:from-teal-400 hover:to-teal-500 text-white border border-teal-300/40 border-b-[4px] border-b-teal-900 text-xs font-extrabold shadow-[0_4px_14px_rgba(20,184,166,0.35),inset_0_1px_0_rgba(255,255,255,0.4)] active:translate-y-[2px] active:border-b-[2px] transition-all shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.75]" />
              <span>Lançar</span>
            </button>
          )}
        </div>

        {/* Pods de Telemetria (Ritmo + Clima) + Botão Primário 3D */}
        <div
          className={cn(
            'grid gap-2.5',
            isSidebar
              ? 'grid-cols-2'
              : 'grid-cols-2 sm:flex sm:items-stretch lg:gap-3 shrink-0'
          )}
        >
          {/* Pod: Ritmo da Casa (com anel SVG fino) */}
          <Link
            to="/tarefas"
            className={cn(
              'group rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] px-3.5 py-2.5 flex items-center gap-3 transition-all hover:border-teal-400/50',
              !isSidebar && 'sm:min-w-[186px]'
            )}
          >
            <PrecisionRing percent={housePacePercent} colorClass={paceRingColor} empty={totalTasks === 0} />
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                Ritmo da Casa
              </p>
              <p className="text-xs font-bold text-white truncate mt-0.5">
                {totalTasks > 0
                  ? `${completedTasksCount}/${totalTasks} feitas`
                  : 'Sem tarefas'}
              </p>
            </div>
          </Link>

          {/* Pod: Clima com medalhão atmosférico (abre detalhes do clima) */}
          <button
            type="button"
            onClick={() => setWeatherModalOpen(true)}
            className={cn(
              'group rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] px-3.5 py-2.5 flex items-center gap-3 text-left transition-all hover:border-sky-400/50 cursor-pointer',
              !isSidebar && 'sm:min-w-[186px]'
            )}
          >
            <div
              className={cn(
                'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-md',
                weatherBadgeBg
              )}
            >
              <WeatherIcon icon={weather?.icon} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-black tabular-nums text-white leading-none">
                  {tempVal !== null ? `${tempVal}°` : '--'}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-300 truncate">
                  {weather?.city || 'Clima'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300/90 truncate mt-1">
                {weather?.tempMin !== null && weather?.tempMin !== undefined
                  ? `${weather.tempMin}° / ${weather.tempMax}° • ${weather?.rainProbability ?? 0}%`
                  : weather?.condition || 'Atualizando...'}
              </p>
            </div>
          </button>

          {/* Botão Primário + Lançar */}
          {!isSidebar && (
            <button
              type="button"
              onClick={onOpenQuickAction}
              title="Lançamento Rápido (Alt + N)"
              className="col-span-2 sm:col-span-1 sm:min-w-[138px] rounded-2xl bg-gradient-to-b from-teal-400 via-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 border border-teal-300/40 border-b-[4px] border-b-teal-950 text-white px-4 py-2.5 shadow-[0_6px_18px_-3px_rgba(20,184,166,0.45),inset_0_1px_0_rgba(255,255,255,0.45)] active:translate-y-[2px] active:border-b-[2px] transition-all flex sm:flex-col items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-5 h-5 stroke-[2.75]" />
              <span className="text-xs font-black leading-none tracking-tight">Lançamento</span>
              <span className="hidden lg:inline text-[9.5px] text-teal-50 font-semibold leading-none bg-black/25 px-1.5 py-0.5 rounded">
                Alt + N
              </span>
            </button>
          )}
        </div>
      </div>

      {/* STATUS DO DIA */}
      <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-white/10">
        {statusPills.map((pill) => {
          const Icon = pill.icon;
          const classes = cn(
            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all',
            pill.active
              ? 'bg-amber-400/20 text-amber-200 border-amber-400/45 border-b-[3px] border-b-amber-600/60 hover:bg-amber-400/30 active:translate-y-[1px]'
              : 'bg-white/[0.07] text-slate-300 border-white/10 hover:bg-white/[0.14] hover:text-white'
          );
          const content = (
            <>
              <Icon className={cn('w-3.5 h-3.5 shrink-0', pill.active ? '' : 'text-slate-400')} />
              <span className="truncate">{pill.label}</span>
              {pill.active && <ChevronRight className="w-3 h-3 opacity-85 shrink-0 -ml-0.5" />}
            </>
          );
          if (pill.onClick) {
            return (
              <button key={pill.id} type="button" onClick={pill.onClick} className={cn(classes, 'cursor-pointer')}>
                {content}
              </button>
            );
          }
          return (
            <Link key={pill.id} to={pill.to!} className={classes}>
              {content}
            </Link>
          );
        })}
      </div>

      {/* GRADE DE ATALHOS RÁPIDOS (Botões porcelana em relevo 3D contrastando com o painel escuro!) */}
      <div
        className={cn(
          'grid gap-2.5',
          isSidebar
            ? 'grid-cols-2'
            : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8'
        )}
      >
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          const showBadge = Boolean(mod.badgeText) || mod.count > 0;
          return (
            <Link
              key={mod.to}
              to={mod.to}
              className="group rounded-2xl border border-white/60 dark:border-slate-700/85 border-b-[4px] border-b-slate-400 dark:border-b-slate-950 bg-gradient-to-b from-[#ffffff] via-[#f2f6fb] to-[#e2e9f2] hover:from-white hover:to-[#eef3f9] dark:from-slate-800/95 dark:via-slate-800/85 dark:to-slate-900 hover:border-teal-400 hover:-translate-y-[1px] active:translate-y-[2px] active:border-b-[2px] shadow-[0_4px_10px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,1)] p-2.5 transition-all flex flex-col justify-between gap-2.5 min-h-[88px] text-slate-900 dark:text-white"
            >
              <div className="flex items-start justify-between gap-1">
                <span
                  className={cn(
                    'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-md transition-transform group-hover:scale-105',
                    mod.medallion
                  )}
                >
                  <Icon className="w-[18px] h-[18px] stroke-[2.2]" />
                </span>
                {showBadge ? (
                  <span
                    className={cn(
                      'inline-flex items-center justify-center min-w-[21px] h-5 px-1.5 rounded-full border text-[10px] font-black tabular-nums',
                      mod.badgeClass
                    )}
                  >
                    {mod.badgeText ?? mod.count}
                  </span>
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all mt-1" />
                )}
              </div>

              <div className="min-w-0">
                <p className="text-xs font-extrabold text-foreground leading-tight truncate flex items-center justify-between gap-1">
                  <span className="truncate">{mod.label}</span>
                  {showBadge && (
                    <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-teal-600 shrink-0" />
                  )}
                </p>
                <p className="text-[10px] text-muted-foreground font-medium leading-tight truncate mt-0.5">
                  {mod.sub}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Modal de Previsão do Tempo */}
      <Dialog open={weatherModalOpen} onOpenChange={setWeatherModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <WeatherIcon icon={weather?.icon} className="w-5 h-5 text-sky-600" />
              Previsão do Tempo — {weather?.city || 'Sua Cidade'}
            </DialogTitle>
            <DialogDescription>
              Condições climáticas atuais configuradas para a casa.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="flex items-center justify-between p-4 rounded-xl border bg-muted/30">
              <div>
                <p className="text-3xl font-black tabular-nums">
                  {tempVal !== null ? `${tempVal}°C` : '--'}
                </p>
                <p className="text-xs font-semibold text-muted-foreground mt-0.5">
                  {weather?.condition || 'Sem dados no momento'}
                </p>
              </div>
              <div className={cn('w-12 h-12 rounded-2xl flex items-center justify-center shadow-md', weatherBadgeBg)}>
                <WeatherIcon icon={weather?.icon} className="w-6 h-6" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl border bg-muted/20">
                <p className="text-muted-foreground">Mínima / Máxima</p>
                <p className="font-bold text-sm mt-0.5">
                  {weather?.tempMin !== null && weather?.tempMin !== undefined
                    ? `${weather.tempMin}° / ${weather.tempMax}°`
                    : '--'}
                </p>
              </div>
              <div className="p-3 rounded-xl border bg-muted/20">
                <p className="text-muted-foreground">Chance de Chuva</p>
                <p className="font-bold text-sm mt-0.5">
                  {weather?.rainProbability ?? 0}% {weather?.rainAlert ? '(Leve guarda-chuva)' : ''}
                </p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button asChild variant="outline" size="sm" className="gap-1.5 w-full sm:w-auto">
              <Link to="/configuracoes" onClick={() => setWeatherModalOpen(false)}>
                <MapPin className="w-3.5 h-3.5" /> Alterar cidade nas Configurações
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
