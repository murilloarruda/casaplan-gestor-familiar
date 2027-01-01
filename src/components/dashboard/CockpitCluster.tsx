import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
  Droplets,
  Wind,
  Sparkles,
  Sunrise,
  Sunset,
  Clock,
  Plus,
  EyeOff,
  ChevronRight,
  MapPin,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { ForecastResponse } from '@/components/weather/HourlyWeatherCard';
import type { ExtraWeatherLocation } from '@/pages/WeatherPage';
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
  extraLocations?: ExtraWeatherLocation[];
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
  extraLocations = [],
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

  const { data: modalForecast } = useQuery({
    queryKey: ['weather-forecast'],
    queryFn: () => api.get<ForecastResponse>('/api/weather/forecast'),
    enabled: weatherModalOpen,
    staleTime: 15 * 60_000,
  });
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

  // Medalhões com gradiente próprio + brilho especular (visual executivo de Command Center)
  const pendingBadgeClass = 'bg-red-600 text-white border-red-700 shadow-xs';
  const quickModules = [
    {
      label: 'Finanças',
      sub: isPrivacyMode ? 'Oculto' : pendingBillsCount > 0 ? `${pendingBillsCount} pendente(s)` : 'Abrir painel',
      count: isPrivacyMode ? 0 : pendingBillsCount,
      badgeText: isPrivacyMode ? '••' : undefined,
      to: '/financas',
      icon: Wallet,
      medallion: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-600/25',
      badgeClass: isPrivacyMode ? 'bg-slate-500/20 text-slate-700 dark:text-slate-200 border-slate-400/40' : pendingBadgeClass,
    },
    {
      label: 'Alimentação',
      sub: pendingShopCount > 0 ? `${pendingShopCount} na lista` : 'Lista & Cardápio',
      count: pendingShopCount,
      to: '/alimentacao',
      icon: ShoppingCart,
      medallion: 'bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-orange-600/25',
      badgeClass: pendingBadgeClass,
    },
    {
      label: 'Tarefas',
      sub: pendingTasksCount > 0 ? `${pendingTasksCount} aberta(s)` : completedTasksCount > 0 ? 'Tudo feito' : 'Sem tarefas',
      count: pendingTasksCount,
      to: '/tarefas',
      icon: CheckSquare,
      medallion: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sky-600/25',
      badgeClass: pendingBadgeClass,
    },
    {
      label: 'Agenda',
      sub: upcomingEventsCount > 0 ? `${upcomingEventsCount} evento(s)` : 'Ver calendário',
      count: upcomingEventsCount,
      to: '/calendario',
      icon: CalendarDays,
      medallion: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-indigo-600/25',
      badgeClass: pendingBadgeClass,
    },
    {
      label: 'Saúde',
      sub: healthAlertsCount > 0 ? `${healthAlertsCount} pendência(s)` : 'Prontuário',
      count: healthAlertsCount,
      to: '/saude',
      icon: HeartPulse,
      medallion: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-rose-600/25',
      badgeClass: pendingBadgeClass,
    },
    {
      label: 'Escola',
      sub: backpackCount > 0 ? `${backpackCount} item(ns)` : 'Mochila',
      count: backpackCount,
      to: '/escola',
      icon: GraduationCap,
      medallion: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-violet-600/25',
      badgeClass: pendingBadgeClass,
    },
    {
      label: 'Manutenção',
      sub: maintAlertsCount + warrantyAlertsCount > 0 ? `${maintAlertsCount + warrantyAlertsCount} alerta(s)` : 'Casa & Veículos',
      count: maintAlertsCount + warrantyAlertsCount,
      to: maintAlertsCount + warrantyAlertsCount > 0 ? '/manutencao/veiculos?tab=preventivas' : '/manutencao',
      icon: Car,
      medallion: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-600/25',
      badgeClass: pendingBadgeClass,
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
              <div className="flex items-center gap-1.5 mt-1">
                <p className="text-[11px] text-slate-300/90 truncate">
                  {weather?.tempMin !== null && weather?.tempMin !== undefined
                    ? `${weather.tempMin}° / ${weather.tempMax}°`
                    : weather?.condition || 'Atualizando...'}
                </p>
                {weather?.rainAlert && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-500/25 border border-sky-400/40 text-[10px] font-extrabold text-sky-200 shrink-0">
                    <Umbrella className="w-2.5 h-2.5" />
                    Chuva hoje ({weather?.rainProbability ?? 0}%)
                  </span>
                )}
              </div>
              {extraLocations.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  {extraLocations.slice(0, 2).map((loc) => (
                    <span
                      key={loc.id}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-semibold text-slate-200 truncate max-w-[160px]"
                    >
                      <MapPin className="w-2.5 h-2.5 text-teal-300 shrink-0" />
                      <span className="truncate">{loc.name}:</span>
                      <strong className="tabular-nums">{loc.temperature !== null ? `${loc.temperature}°` : '--'}</strong>
                      {loc.rainAlert && <span className="text-sky-300">💧{loc.rainProbability}%</span>}
                    </span>
                  ))}
                </div>
              )}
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

      {/* GRADE DE ATALHOS RÁPIDOS (Botões porcelana em relevo 3D contrastando com o painel escuro!) */}
      <div
        className={cn(
          'grid gap-2.5',
          isSidebar
            ? 'grid-cols-2'
            : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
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

      {/* Modal de Previsão do Tempo (Retangular Completo) */}
      <Dialog open={weatherModalOpen} onOpenChange={setWeatherModalOpen}>
        <DialogContent className="max-w-2xl w-[95vw]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <WeatherIcon icon={weather?.icon} className="w-5 h-5 text-sky-600" />
              Previsão do Tempo — {modalForecast?.city || weather?.city || 'Sua Cidade'}
            </DialogTitle>
            <DialogDescription>
              Condições atuais, horários com previsão de chuva e tendência dos próximos dias.
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const cur = modalForecast?.current;
            const todayDaily = modalForecast?.daily?.[0];
            const hourlyList = modalForecast?.hourly || [];
            const next12h = hourlyList.slice(0, 12);
            const rainyHours = hourlyList.filter((h) => h.rainProbability >= 40 || (h.precipitationMm ?? 0) > 0);
            const peakRain = hourlyList.reduce(
              (best, h) => (h.rainProbability > best.rainProbability ? h : best),
              { hour: '--:--', rainProbability: 0 }
            );
            const next3Days = (modalForecast?.daily || []).slice(0, 3);

            return (
              <div className="space-y-4 py-1">
                {/* Banner Principal Retangular */}
                <div className="rounded-2xl border border-slate-700/60 bg-gradient-to-br from-[#1d2e40] via-[#172536] to-[#0f172a] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className={cn('w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg shrink-0', weatherBadgeBg)}>
                      <WeatherIcon icon={cur?.icon || weather?.icon} className="w-7 h-7" />
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-4xl font-black tabular-nums">
                          {cur?.temperature ?? tempVal ?? '--'}°C
                        </span>
                        <span className="text-sm font-semibold text-slate-200">
                          {cur?.condition || weather?.condition || 'Sem dados'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Mín {todayDaily?.tempMin ?? weather?.tempMin ?? '--'}° • Máx {todayDaily?.tempMax ?? weather?.tempMax ?? '--'}°
                        {cur ? ` • Sensação ${cur.apparentTemperature}°C` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/10">
                      <p className="text-slate-300 flex items-center gap-1 text-[10px]"><Droplets className="w-3 h-3 text-sky-300" /> Umidade</p>
                      <p className="font-black text-sm tabular-nums mt-0.5">{cur ? `${cur.humidity}%` : '--'}</p>
                    </div>
                    <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/10">
                      <p className="text-slate-300 flex items-center gap-1 text-[10px]"><Wind className="w-3 h-3 text-teal-300" /> Vento</p>
                      <p className="font-black text-sm tabular-nums mt-0.5">{cur ? `${cur.windSpeedKmh} km/h` : '--'}</p>
                    </div>
                    <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/10">
                      <p className="text-slate-300 flex items-center gap-1 text-[10px]"><Sparkles className="w-3 h-3 text-amber-300" /> UV Máx.</p>
                      <p className="font-black text-sm tabular-nums mt-0.5">{todayDaily ? todayDaily.uvMax : '--'}</p>
                    </div>
                    <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/10">
                      <p className="text-slate-300 flex items-center gap-1 text-[10px]"><Sunrise className="w-3 h-3 text-amber-300" /> Sol</p>
                      <p className="font-bold text-[11px] tabular-nums mt-0.5">
                        {todayDaily?.sunrise ? `${todayDaily.sunrise}–${todayDaily.sunset}` : '--'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Alerta Inteligente: Que horas vai chover */}
                <div
                  className={cn(
                    'rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2.5',
                    rainyHours.length > 0
                      ? 'bg-sky-500/10 border-sky-500/35 text-sky-900 dark:text-sky-100'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-100'
                  )}
                >
                  {rainyHours.length > 0 ? (
                    <>
                      <Umbrella className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span>
                        Chuva prevista a partir das <strong>{rainyHours[0].hour}</strong> (pico de{' '}
                        <strong>{peakRain.rainProbability}%</strong> às <strong>{peakRain.hour}</strong>
                        {todayDaily && todayDaily.rainSumMm > 0 ? ` • acumulado de ${todayDaily.rainSumMm} mm hoje` : ''}).
                      </span>
                    </>
                  ) : (
                    <>
                      <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>
                        Sem previsão de chuva significativa nas próximas 24 horas (máx. {peakRain.rainProbability}%).
                      </span>
                    </>
                  )}
                </div>

                {/* Próximas 12 horas */}
                {next12h.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-sky-600" /> Próximas 12 horas (Temperatura &amp; Chuva)
                    </p>
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {next12h.map((h) => {
                        const isRainHour = h.rainProbability >= 40 || (h.precipitationMm ?? 0) > 0;
                        return (
                          <div
                            key={h.time}
                            className={cn(
                              'p-2 rounded-xl border text-center flex flex-col items-center gap-0.5',
                              isRainHour
                                ? 'bg-sky-500/12 border-sky-500/40'
                                : 'bg-muted/30 border-border/70'
                            )}
                          >
                            <span className="text-[10px] font-bold text-muted-foreground tabular-nums">{h.hour}</span>
                            <WeatherIcon icon={h.icon} className="w-4 h-4 text-sky-600 dark:text-sky-400 my-0.5" />
                            <span className="text-xs font-black tabular-nums">{h.temperature}°</span>
                            <span
                              className={cn(
                                'text-[10px] font-bold tabular-nums',
                                isRainHour ? 'text-blue-600 dark:text-blue-300' : 'text-muted-foreground'
                              )}
                            >
                              💧 {h.rainProbability}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Resumo Próximos 3 Dias */}
                {next3Days.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    {next3Days.map((d, i) => (
                      <div key={d.date} className="p-2.5 rounded-xl border bg-muted/20 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <WeatherIcon icon={d.icon} className="w-4 h-4 text-sky-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-bold truncate">{i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : 'Depois'}</p>
                            <p className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">💧 {d.rainProbability}%</p>
                          </div>
                        </div>
                        <span className="font-black tabular-nums shrink-0">
                          {d.tempMin}°/{d.tempMax}°
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Outras Localidades Salvas (ex: Praia Grande) */}
                {extraLocations.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-border/60">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-600" /> Outras Localidades
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {extraLocations.map((loc) => (
                        <div key={loc.id} className="p-2.5 rounded-xl border bg-muted/20 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <WeatherIcon icon={loc.icon} className="w-4 h-4 text-sky-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-bold truncate">{loc.name}</p>
                              <p className="text-[10px] text-muted-foreground truncate">
                                💧 {loc.rainProbability}%{loc.nextRainHour ? ` • Chuva às ${loc.nextRainHour}` : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-black text-sm tabular-nums shrink-0">
                            {loc.temperature !== null ? `${loc.temperature}°` : '--'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <DialogFooter>
            <Button asChild size="sm" className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 w-full sm:w-auto">
              <Link to="/clima" onClick={() => setWeatherModalOpen(false)}>
                Ver gráfico completo e 7 dias →
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5 w-full sm:w-auto">
              <Link to="/configuracoes" onClick={() => setWeatherModalOpen(false)}>
                <MapPin className="w-3.5 h-3.5" /> Alterar cidade
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
