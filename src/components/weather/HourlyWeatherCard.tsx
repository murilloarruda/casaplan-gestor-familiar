import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronRight,
  Cloud,
  CloudLightning,
  CloudRain,
  Droplets,
  LayoutList,
  LineChart as LineChartIcon,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export interface HourlyForecastPoint {
  time: string;
  hour: string;
  temperature: number;
  rainProbability: number;
  precipitationMm?: number;
  windSpeedKmh?: number;
  humidity?: number;
  condition: string;
  icon: string;
}

export interface ForecastResponse {
  provider: string;
  city: string;
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    windSpeedKmh: number;
    precipitationMm: number;
    condition: string;
    icon: string;
    rainAlert: boolean;
  };
  hourly: HourlyForecastPoint[];
  daily: Array<{
    date: string;
    tempMax: number;
    tempMin: number;
    rainProbability: number;
    rainSumMm: number;
    uvMax: number;
    sunrise: string | null;
    sunset: string | null;
    condition: string;
    icon: string;
  }>;
}

export function WeatherGlyph({ icon, className }: { icon?: string; className?: string }) {
  if (icon === 'sun') return <Sun className={className} />;
  if (icon === 'rain') return <CloudRain className={className} />;
  if (icon === 'storm') return <CloudLightning className={className} />;
  return <Cloud className={className} />;
}

type MetricMode = 'combo' | 'temperature' | 'rain' | 'wind' | 'humidity';
type ViewMode = 'chart' | 'list';

interface HourlyWeatherCardProps {
  data?: ForecastResponse;
  isLoading?: boolean;
  compact?: boolean;
  showLinkToFull?: boolean;
}

const METRIC_OPTIONS: Array<{
  id: MetricMode;
  label: string;
  icon: typeof Thermometer;
  activeClass: string;
}> = [
  {
    id: 'combo',
    label: 'Temp & Chuva',
    icon: Thermometer,
    activeClass: 'bg-gradient-to-r from-red-600 to-blue-600 text-white border-transparent shadow-sm',
  },
  {
    id: 'temperature',
    label: 'Temperatura',
    icon: Thermometer,
    activeClass: 'bg-red-600 text-white border-red-700 shadow-sm',
  },
  {
    id: 'rain',
    label: 'Chuva',
    icon: CloudRain,
    activeClass: 'bg-blue-600 text-white border-blue-700 shadow-sm',
  },
  {
    id: 'wind',
    label: 'Vento',
    icon: Wind,
    activeClass: 'bg-teal-600 text-white border-teal-700 shadow-sm',
  },
  {
    id: 'humidity',
    label: 'Umidade',
    icon: Droplets,
    activeClass: 'bg-indigo-600 text-white border-indigo-700 shadow-sm',
  },
];

function CustomTooltip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload as HourlyForecastPoint | undefined;
  if (!pt) return null;

  return (
    <div className="rounded-xl border border-slate-300/80 dark:border-slate-700 bg-popover/95 backdrop-blur-md px-3 py-2.5 shadow-lg text-xs space-y-1.5 min-w-[165px]">
      <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-1.5">
        <span className="font-black text-foreground tabular-nums">{pt.hour}</span>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
          <WeatherGlyph icon={pt.icon} className="w-3.5 h-3.5 text-sky-500" />
          {pt.condition}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums">
        <span className="text-muted-foreground">Temperatura</span>
        <span className="font-extrabold text-right text-red-600 dark:text-red-400">{pt.temperature}°C</span>

        <span className="text-muted-foreground">Chance chuva</span>
        <span className="font-extrabold text-right text-blue-600 dark:text-blue-400">
          {pt.rainProbability}%
          {typeof pt.precipitationMm === 'number' && pt.precipitationMm > 0 ? ` (${pt.precipitationMm}mm)` : ''}
        </span>

        {typeof pt.windSpeedKmh === 'number' && (
          <>
            <span className="text-muted-foreground">Vento</span>
            <span className="font-bold text-right text-teal-600 dark:text-teal-400">{pt.windSpeedKmh} km/h</span>
          </>
        )}

        {typeof pt.humidity === 'number' && (
          <>
            <span className="text-muted-foreground">Umidade</span>
            <span className="font-bold text-right text-indigo-600 dark:text-indigo-400">{pt.humidity}%</span>
          </>
        )}
      </div>
    </div>
  );
}

export function HourlyWeatherCard({
  data,
  isLoading = false,
  compact = false,
  showLinkToFull = false,
}: HourlyWeatherCardProps) {
  const [metric, setMetric] = useState<MetricMode>('combo');
  const [viewMode, setViewMode] = useState<ViewMode>('chart');

  const chartData = useMemo(() => {
    if (!data?.hourly?.length) return [];
    // No painel compacto, 18h-24h ficam ótimas; mantemos 24 pontos completos com ticks espaçados
    return data.hourly.map((h, idx) => ({
      ...h,
      idx,
      windSpeedKmh: h.windSpeedKmh ?? 0,
      humidity: h.humidity ?? 0,
      precipitationMm: h.precipitationMm ?? 0,
    }));
  }, [data]);

  const tempDomain = useMemo<[number, number]>(() => {
    if (!chartData.length) return [0, 40];
    const temps = chartData.map((d) => d.temperature);
    const minT = Math.floor(Math.min(...temps) - 3);
    const maxT = Math.ceil(Math.max(...temps) + 4);
    return [minT, maxT];
  }, [chartData]);

  return (
    <Card className="border-b-sky-600/45 overflow-hidden">
      <CardHeader className="pb-2.5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Umbrella className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <CardTitle className="text-sm sm:text-base truncate">
                Previsão hora a hora {data?.city ? `em ${data.city}` : ''}
              </CardTitle>
              {data?.current && (
                <p className="text-[11px] text-muted-foreground">
                  Agora: <strong className="text-foreground">{data.current.temperature}°C</strong> ({data.current.condition}) • Máx. chuva hoje{' '}
                  <strong className="text-blue-600 dark:text-blue-400">{data.daily?.[0]?.rainProbability ?? 0}%</strong>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-xl border border-border bg-muted/60 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('chart')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  viewMode === 'chart'
                    ? 'bg-background text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5" />
                Gráfico
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  viewMode === 'list'
                    ? 'bg-background text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                Lista
              </button>
            </div>

            {showLinkToFull && (
              <Link
                to="/clima"
                className="touch-compact inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-slate-300/90 dark:border-slate-700 border-b-[3px] border-b-slate-400/75 dark:border-b-slate-950 bg-gradient-to-b from-white to-[#ebf0f7] dark:from-slate-800 dark:to-slate-900 hover:border-sky-600/60 text-xs font-extrabold text-foreground transition-all"
              >
                7 dias <ChevronRight className="w-3.5 h-3.5 text-sky-600" />
              </Link>
            )}
          </div>
        </div>

        {/* Seletor de Métricas (estilo Climatempo) */}
        {viewMode === 'chart' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {METRIC_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = metric === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMetric(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold transition-all ${
                      active
                        ? opt.activeClass
                        : 'border-border/80 bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {metric === 'combo' && (
              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
                  Temperatura (°C)
                </span>
                <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                  Chuva (%)
                </span>
              </div>
            )}
          </div>
        )}
      </CardHeader>

      <CardContent className="pt-1">
        {isLoading ? (
          <div className={`${compact ? 'h-[215px]' : 'h-[270px]'} w-full rounded-xl bg-muted/40 animate-pulse flex items-center justify-center text-xs text-muted-foreground`}>
            Carregando previsão hora a hora...
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-[160px] flex items-center justify-center text-xs text-muted-foreground">
            Dados horários indisponíveis no momento.
          </div>
        ) : viewMode === 'list' ? (
          <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar">
            {chartData.map((h) => (
              <div
                key={h.time}
                className="min-w-[82px] p-2.5 rounded-xl border bg-muted/25 flex flex-col items-center gap-1 text-center shrink-0"
              >
                <span className="text-[11px] font-bold text-muted-foreground tabular-nums">{h.hour}</span>
                <WeatherGlyph icon={h.icon} className="w-5 h-5 text-sky-600 dark:text-sky-400 my-0.5" />
                <span className="text-sm font-black tabular-nums text-red-600 dark:text-red-400">{h.temperature}°</span>
                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  💧 {h.rainProbability}%
                </span>
                <span className="text-[10px] text-muted-foreground tabular-nums">{h.windSpeedKmh} km/h</span>
              </div>
            ))}
          </div>
        ) : (
          <div className={compact ? 'h-[215px] w-full' : 'h-[270px] w-full'}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 20, right: 12, left: -12, bottom: 4 }}>
                <defs>
                  <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#dc2626" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#dc2626" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="rainBlueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="windFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="humidityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-border/50" />

                <XAxis
                  dataKey="hour"
                  interval={2}
                  tick={{ fontSize: 11, fill: 'currentColor' }}
                  className="text-muted-foreground"
                  axisLine={false}
                  tickLine={false}
                />

                {(metric === 'combo' || metric === 'temperature') && (
                  <YAxis
                    yAxisId="temp"
                    width={36}
                    domain={tempDomain}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}°`}
                  />
                )}

                {(metric === 'combo' || metric === 'rain') && (
                  <YAxis
                    yAxisId="rain"
                    orientation={metric === 'combo' ? 'right' : 'left'}
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#2563eb' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                )}

                {metric === 'wind' && (
                  <YAxis
                    yAxisId="wind"
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}`}
                  />
                )}

                {metric === 'humidity' && (
                  <YAxis
                    yAxisId="humidity"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                )}

                <Tooltip content={<CustomTooltip />} />

                {/* Linha azul de possibilidade de chuva (Combo e Chuva) */}
                {(metric === 'combo' || metric === 'rain') && (
                  <Area
                    yAxisId="rain"
                    type="monotone"
                    dataKey="rainProbability"
                    name="Chuva (%)"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    fill="url(#rainBlueFill)"
                    dot={(props: any) => {
                      const { cx, cy, index, payload } = props;
                      if (index % 3 !== 0 || !cx || !cy) return <g key={index} />;
                      return (
                        <g key={index}>
                          <circle cx={cx} cy={cy} r={3.5} fill="#ffffff" stroke="#2563eb" strokeWidth={2} />
                          {metric === 'rain' && (
                            <text
                              x={cx}
                              y={cy - 10}
                              textAnchor="middle"
                              fontSize={11}
                              fontWeight={700}
                              fill="#2563eb"
                            >
                              {payload.rainProbability}%
                            </text>
                          )}
                        </g>
                      );
                    }}
                    activeDot={{ r: 5, fill: '#2563eb', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                )}

                {/* Linha de temperatura (Combo e Temperatura) */}
                {(metric === 'combo' || metric === 'temperature') && (
                  <Area
                    yAxisId="temp"
                    type="monotone"
                    dataKey="temperature"
                    name="Temperatura (°C)"
                    stroke="#dc2626"
                    strokeWidth={2.75}
                    fill="url(#tempFill)"
                    dot={(props: any) => {
                      const { cx, cy, index, payload } = props;
                      if (index % 3 !== 0 || !cx || !cy) return <g key={index} />;
                      return (
                        <g key={index}>
                          <circle cx={cx} cy={cy} r={4} fill="#ffffff" stroke="#dc2626" strokeWidth={2.2} />
                          <text
                            x={cx}
                            y={cy - 10}
                            textAnchor="middle"
                            fontSize={11}
                            fontWeight={800}
                            fill="#dc2626"
                          >
                            {payload.temperature}°C
                          </text>
                        </g>
                      );
                    }}
                    activeDot={{ r: 5.5, fill: '#dc2626', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                )}

                {/* Vento */}
                {metric === 'wind' && (
                  <Line
                    yAxisId="wind"
                    type="monotone"
                    dataKey="windSpeedKmh"
                    name="Vento (km/h)"
                    stroke="#0d9488"
                    strokeWidth={2.75}
                    dot={{ r: 3, fill: '#ffffff', stroke: '#0d9488', strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: '#0d9488', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                )}

                {/* Umidade */}
                {metric === 'humidity' && (
                  <Area
                    yAxisId="humidity"
                    type="monotone"
                    dataKey="humidity"
                    name="Umidade (%)"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fill="url(#humidityFill)"
                    dot={{ r: 3, fill: '#ffffff', stroke: '#4f46e5', strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
