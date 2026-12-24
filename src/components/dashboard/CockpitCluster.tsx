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
  Power,
  EyeOff,
} from 'lucide-react';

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
  /** 'horizontal' = topo clássico; 'sidebar' = coluna esquerda estilo cockpit vertical no Tablet */
  variant?: 'horizontal' | 'sidebar';
}

/** Relógio isolado de 1 segundo para não causar re-render do Dashboard inteiro (PERF-001) */
function LiveCockpitClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const timeFormatted = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const secondsFormatted = String(now.getSeconds()).padStart(2, '0');
  return (
    <div className="flex items-baseline gap-2 pt-0.5">
      <span
        className={`${
          compact ? 'text-4xl' : 'text-4xl sm:text-5xl'
        } font-black tabular-nums tracking-tight text-white drop-shadow-[0_0_14px_rgba(45,212,191,0.22)]`}
      >
        {timeFormatted}
      </span>
      <span className="text-sm font-mono font-bold text-teal-400/80 tabular-nums">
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

/** Mostrador circular SVG estilo conta-giros / velocímetro automotivo */
function AutomotiveGauge({
  percent,
  valueLabel,
  unitLabel,
  title,
  subtitle,
  accentColor,
}: {
  percent: number;
  valueLabel: string;
  unitLabel?: string;
  title: string;
  subtitle: string;
  accentColor: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  // Arco de 240° (de 150° a 390°) — clássico de velocímetro de carro
  const arcLength = circumference * (240 / 360);
  const dashOffset = arcLength - (arcLength * clamped) / 100;

  return (
    <div className="relative flex flex-col items-center justify-center rounded-2xl bg-[#0c121d] border border-slate-800/90 px-3 py-3.5 shadow-[inset_0_2px_12px_rgba(0,0,0,0.65)]">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 mb-1">
        {title}
      </p>
      <div className="relative w-32 h-28 flex items-center justify-center">
        <svg viewBox="0 0 130 130" className="w-32 h-32 -rotate-[210deg]">
          {/* Trilha de fundo com marcações */}
          <circle
            cx="65"
            cy="65"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.14)"
            strokeWidth="10"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />
          {/* Arco ativo iluminado */}
          <circle
            cx="65"
            cy="65"
            r={radius}
            fill="none"
            stroke={accentColor}
            strokeWidth="10"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 6px ${accentColor})`,
              transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
          <div className="flex items-baseline gap-0.5">
            <span className="text-2xl font-black tabular-nums text-white tracking-tight">
              {valueLabel}
            </span>
            {unitLabel && (
              <span className="text-xs font-bold text-slate-400">{unitLabel}</span>
            )}
          </div>
          <span className="text-[10px] font-semibold text-slate-400 max-w-[92px] truncate text-center mt-0.5">
            {subtitle}
          </span>
        </div>
      </div>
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
  // Índice de "Ritmo da Casa" (0 a 100%) para o mostrador esquerdo
  const totalTasks = pendingTasksCount + completedTasksCount;
  const housePacePercent =
    totalTasks > 0
      ? Math.round((completedTasksCount / totalTasks) * 100)
      : pendingTasksCount === 0
      ? 100
      : 50;

  // Temperatura normalizada (0°C a 42°C) para o mostrador direito
  const tempVal = typeof weather?.temperature === 'number' ? weather.temperature : null;
  const tempPercent = tempVal !== null ? Math.round(((tempVal - 5) / 35) * 100) : 40;
  const tempColor =
    tempVal === null
      ? '#38bdf8'
      : tempVal >= 30
      ? '#f97316'
      : tempVal <= 16
      ? '#38bdf8'
      : '#2dd4bf';

  // Luzes-espia (tell-tales) estilo painel automotivo
  const warningLights = [
    {
      id: 'bills',
      label: isPrivacyMode ? 'Contas' : `${pendingBillsCount} conta(s)`,
      active: !isPrivacyMode && pendingBillsCount > 0,
      color: 'text-amber-400 border-amber-500/40 bg-amber-500/15 shadow-[0_0_12px_rgba(245,158,11,0.35)]',
      icon: Receipt,
      to: '/financas',
    },
    {
      id: 'fever',
      label: activeFeverCount > 0 ? 'Febre ativa' : 'Febre OK',
      active: activeFeverCount > 0,
      color: 'text-rose-400 border-rose-500/50 bg-rose-500/20 shadow-[0_0_14px_rgba(244,63,94,0.45)] animate-pulse',
      icon: Thermometer,
      to: '/saude?tab=febre',
    },
    {
      id: 'vaccines',
      label: overdueVaccinesCount > 0 ? `${overdueVaccinesCount} vacina(s)` : 'Vacinas OK',
      active: overdueVaccinesCount > 0,
      color: 'text-cyan-300 border-cyan-400/45 bg-cyan-500/15 shadow-[0_0_12px_rgba(34,211,238,0.35)]',
      icon: Syringe,
      to: '/saude?tab=vacinas',
    },
    {
      id: 'maint',
      label: maintAlertsCount + warrantyAlertsCount > 0 ? `${maintAlertsCount + warrantyAlertsCount} revisão` : 'Casa/Carro OK',
      active: maintAlertsCount + warrantyAlertsCount > 0,
      color: 'text-orange-400 border-orange-500/45 bg-orange-500/15 shadow-[0_0_12px_rgba(249,115,22,0.35)]',
      icon: Wrench,
      to: '/casa-veiculos?tab=garagem',
    },
    {
      id: 'rain',
      label: weather?.rainAlert ? 'Chuva hoje' : 'Tempo seco',
      active: Boolean(weather?.rainAlert),
      color: 'text-sky-300 border-sky-400/45 bg-sky-500/15 shadow-[0_0_12px_rgba(56,189,248,0.35)]',
      icon: Umbrella,
      to: '/calendario',
    },
  ];

  // Botões táteis estilo console central automotivo (piano keys com LED de status)
  const consoleButtons = [
    {
      label: 'Finanças',
      sub: isPrivacyMode ? 'Oculto' : pendingBillsCount > 0 ? `${pendingBillsCount} pendente(s)` : 'Em dia',
      badge: isPrivacyMode ? '••' : String(pendingBillsCount),
      to: '/financas',
      icon: Wallet,
      led: pendingBillsCount > 0 && !isPrivacyMode ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]' : 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
      iconColor: 'text-emerald-400',
    },
    {
      label: 'Mercado',
      sub: pendingShopCount > 0 ? `${pendingShopCount} na lista` : 'Abastecido',
      badge: String(pendingShopCount),
      to: '/casa',
      icon: ShoppingCart,
      led: pendingShopCount > 0 ? 'bg-orange-400 shadow-[0_0_8px_#fb923c]' : 'bg-slate-600',
      iconColor: 'text-orange-400',
    },
    {
      label: 'Tarefas',
      sub: pendingTasksCount > 0 ? `${pendingTasksCount} abertas` : 'Tudo feito',
      badge: String(pendingTasksCount),
      to: '/tarefas',
      icon: CheckSquare,
      led: pendingTasksCount > 0 ? 'bg-sky-400 shadow-[0_0_8px_#38bdf8]' : 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
      iconColor: 'text-sky-400',
    },
    {
      label: 'Agenda',
      sub: upcomingEventsCount > 0 ? `${upcomingEventsCount} evento(s)` : 'Semana livre',
      badge: String(upcomingEventsCount),
      to: '/calendario',
      icon: CalendarDays,
      led: upcomingEventsCount > 0 ? 'bg-indigo-400 shadow-[0_0_8px_#818cf8]' : 'bg-slate-600',
      iconColor: 'text-indigo-400',
    },
    {
      label: 'Saúde',
      sub: healthAlertsCount > 0 ? `${healthAlertsCount} alerta(s)` : 'Prontuário',
      badge: String(healthAlertsCount),
      to: '/saude',
      icon: HeartPulse,
      led: healthAlertsCount > 0 || activeFeverCount > 0 ? 'bg-rose-500 shadow-[0_0_10px_#f43f5e]' : 'bg-teal-400 shadow-[0_0_8px_#2dd4bf]',
      iconColor: 'text-rose-400',
    },
    {
      label: 'Escola',
      sub: backpackCount > 0 ? `${backpackCount} item(ns)` : 'Mochila & Provas',
      badge: String(backpackCount),
      to: '/escola',
      icon: GraduationCap,
      led: backpackCount > 0 ? 'bg-violet-400 shadow-[0_0_8px_#a78bfa]' : 'bg-slate-600',
      iconColor: 'text-violet-400',
    },
    {
      label: 'Casa & Carro',
      sub: maintAlertsCount + warrantyAlertsCount > 0 ? `${maintAlertsCount + warrantyAlertsCount} alerta(s)` : 'Revisões OK',
      badge: String(maintAlertsCount + warrantyAlertsCount),
      to: '/casa-veiculos',
      icon: Car,
      led: maintAlertsCount + warrantyAlertsCount > 0 ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]' : 'bg-slate-600',
      iconColor: 'text-amber-400',
    },
    {
      label: 'S.O.S.',
      sub: 'Farmacinha & Ficha',
      badge: activeFeverCount > 0 ? '!' : 'OK',
      to: '/farmacinha-sos',
      icon: ShieldAlert,
      led: activeFeverCount > 0 ? 'bg-rose-500 shadow-[0_0_10px_#f43f5e] animate-pulse' : 'bg-rose-500/60',
      iconColor: 'text-rose-400',
    },
  ];

  const isSidebar = variant === 'sidebar';

  return (
    <section
      aria-label="Painel Cockpit da Casa"
      className={`rounded-[28px] bg-gradient-to-b from-[#0b1019] via-[#0f1623] to-[#090d15] text-white ${
        isSidebar ? 'p-4 h-full flex flex-col justify-between gap-3.5' : 'p-4 sm:p-5 space-y-4'
      } border border-slate-700/75 shadow-[0_20px_50px_-15px_rgba(2,6,23,0.75),inset_0_1px_0_rgba(255,255,255,0.1)] relative overflow-hidden`}
    >
      {/* Filete de LED ambiente no topo (estilo iluminação interna automotiva) */}
      <div className="pointer-events-none absolute top-0 inset-x-10 h-[2px] bg-gradient-to-r from-transparent via-teal-400/90 to-transparent shadow-[0_0_16px_rgba(45,212,191,0.85)]" />

      {/* CLUSTER PRINCIPAL: 3 Módulos (Horizontal 12-col ou Vertical Sidebar) */}
      <div className={isSidebar ? 'space-y-3' : 'grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch'}>
        {/* Display Central + Luzes-Espia (fica no topo quando em modo sidebar) */}
        <div
          className={`${
            isSidebar ? 'order-1' : 'lg:col-span-6 lg:order-2'
          } rounded-2xl bg-[#070b12] border border-slate-800/90 p-4 flex flex-col justify-between gap-3 shadow-[inset_0_2px_18px_rgba(0,0,0,0.75)]`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-teal-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
                <span className="truncate">COCKPIT • {familyName}</span>
                {isPrivacyMode && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px]">
                    <EyeOff className="w-2.5 h-2.5" /> VISITAS
                  </span>
                )}
              </div>

              {/* Relógio grande quando não está duplicado no header do Kiosk (ou sempre no modo sidebar) */}
              {!isKioskMode || isSidebar ? (
                <LiveCockpitClock compact={isSidebar} />
              ) : (
                <h2 className="text-xl sm:text-2xl font-black text-white pt-1">
                  {greetingText}, {userFirstName}!
                </h2>
              )}

              <p className="text-xs text-slate-300 capitalize">
                {!isKioskMode || isSidebar ? `${greetingText}, ${userFirstName} • ` : ''}
                {dateLabel}
              </p>
            </div>

            {/* Botão estilo ENGINE START/STOP -> Lançamento Rápido */}
            <button
              type="button"
              onClick={onOpenQuickAction}
              title="Lançamento Rápido (Alt + N)"
              aria-label="Abrir Lançamento Rápido"
              className="group relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full bg-gradient-to-b from-slate-800 to-slate-950 border-2 border-teal-400/70 shadow-[0_0_20px_rgba(45,212,191,0.3),inset_0_2px_4px_rgba(255,255,255,0.15)] hover:border-teal-300 hover:shadow-[0_0_26px_rgba(45,212,191,0.55)] active:scale-95 transition-all flex flex-col items-center justify-center shrink-0 cursor-pointer"
            >
              <Power className="w-5 h-5 text-teal-300 group-hover:text-white transition-colors" />
              <span className="text-[9px] font-black uppercase tracking-wider text-teal-200 mt-0.5">
                Lançar
              </span>
            </button>
          </div>

          {/* Barra de Luzes-Espia (Tell-Tales) com contraste WCAG AA (UI-002) */}
          <div className="pt-2.5 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center gap-1.5">
              {warningLights.map((light) => {
                const Icon = light.icon;
                return (
                  <Link
                    key={light.id}
                    to={light.to}
                    title={light.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                      light.active
                        ? light.color
                        : 'text-slate-300/85 border-slate-700/80 bg-slate-900/70 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{light.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mostradores Circulares (lado a lado no sidebar, ou esquerda/direita no horizontal) */}
        {isSidebar ? (
          <div className="grid grid-cols-2 gap-2.5">
            <AutomotiveGauge
              percent={housePacePercent}
              valueLabel={`${housePacePercent}`}
              unitLabel="%"
              title="Ritmo"
              subtitle={pendingTasksCount === 0 ? 'Em ordem' : `${pendingTasksCount} aberta(s)`}
              accentColor={housePacePercent >= 75 ? '#2dd4bf' : housePacePercent >= 40 ? '#38bdf8' : '#f59e0b'}
            />
            <AutomotiveGauge
              percent={tempPercent}
              valueLabel={tempVal !== null ? `${tempVal}` : '--'}
              unitLabel="°C"
              title={weather?.city || 'Clima'}
              subtitle={
                weather?.tempMin !== null && weather?.tempMin !== undefined
                  ? `${weather.tempMin}° / ${weather.tempMax}°`
                  : weather?.condition || 'Atualizando...'
              }
              accentColor={tempColor}
            />
          </div>
        ) : (
          <>
            {/* Esquerda: Mostrador Circular de Ritmo da Casa */}
            <div className="hidden sm:block lg:col-span-3 lg:order-1">
              <AutomotiveGauge
                percent={housePacePercent}
                valueLabel={`${housePacePercent}`}
                unitLabel="%"
                title="Ritmo da Casa"
                subtitle={pendingTasksCount === 0 ? 'Casa em ordem' : `${pendingTasksCount} tarefa(s)`}
                accentColor={housePacePercent >= 75 ? '#2dd4bf' : housePacePercent >= 40 ? '#38bdf8' : '#f59e0b'}
              />
            </div>

            {/* Direita: Mostrador Circular de Clima Externo */}
            <div className="lg:col-span-3 lg:order-3">
              <div className="h-full flex flex-col justify-center">
                <AutomotiveGauge
                  percent={tempPercent}
                  valueLabel={tempVal !== null ? `${tempVal}` : '--'}
                  unitLabel="°C"
                  title={weather?.city || 'Clima Externo'}
                  subtitle={
                    weather?.tempMin !== null && weather?.tempMin !== undefined
                      ? `${weather.tempMin}° / ${weather.tempMax}° • ${weather?.rainProbability ?? 0}%`
                      : weather?.condition || 'Atualizando...'
                  }
                  accentColor={tempColor}
                />
                {weather?.condition && (
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-300">
                    <WeatherIcon icon={weather?.icon} className="w-3.5 h-3.5 text-teal-300" />
                    <span className="truncate">{weather.condition}</span>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* CONSOLE CENTRAL: Botões Físicos Estilo Painel de Carro (Teclas Táteis com LED de Status) */}
      <div className="pt-1">
        <div className={isSidebar ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2'}>
          {consoleButtons.map((btn) => {
            const Icon = btn.icon;
            return (
              <Link
                key={btn.to}
                to={btn.to}
                className={`group relative rounded-2xl bg-gradient-to-b from-[#1a2333] via-[#131a27] to-[#0d121c] hover:from-[#212d42] hover:to-[#111826] border border-slate-700/80 border-b-[4px] border-b-black/90 px-3 py-2.5 shadow-[0_6px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] active:translate-y-[2px] active:border-b-[2px] transition-all flex flex-col justify-between gap-2 ${
                  isSidebar ? 'min-h-[76px]' : 'min-h-[82px]'
                }`}
              >
                {/* Topo da tecla: LED indicador + contador odômetro */}
                <div className="flex items-center justify-between gap-1">
                  <span className={`w-5 h-1.5 rounded-full ${btn.led}`} />
                  <span className="text-[11px] font-mono font-black tabular-nums px-1.5 py-0.5 rounded bg-black/50 text-slate-200 border border-slate-700/60">
                    {btn.badge}
                  </span>
                </div>

                {/* Ícone + Rótulo tátil */}
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-5 h-5 shrink-0 ${btn.iconColor} group-hover:scale-110 transition-transform`} />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white leading-tight truncate">
                      {btn.label}
                    </p>
                    <p className="text-[10px] text-slate-300/85 leading-tight truncate mt-0.5">
                      {btn.sub}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
