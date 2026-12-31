import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Thermometer, Shirt, Sun, Cloud, CloudRain, CloudLightning, CalendarDays, StickyNote, Umbrella } from 'lucide-react';
import { api } from '@/lib/api';
import { getLocalTodayISO } from '@/lib/format';

function WeatherGlyph({ icon }: { icon?: string }) {
  if (icon === 'sun') return <Sun className="w-7 h-7 text-amber-400/90" />;
  if (icon === 'rain') return <CloudRain className="w-7 h-7 text-sky-400/90" />;
  if (icon === 'storm') return <CloudLightning className="w-7 h-7 text-violet-400/90" />;
  return <Cloud className="w-7 h-7 text-slate-400" />;
}

export function TabletStandbyClock({
  familyName,
  onWake,
}: {
  familyName: string;
  onWake: () => void;
}) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);

  // Leve deslocamento anti-burn-in a cada minuto para telas OLED/IPS
  const shiftX = (now.getMinutes() % 5) * 4 - 8;
  const shiftY = (now.getHours() % 5) * 3 - 6;

  const { data: weather } = useQuery({
    queryKey: ['weather'],
    queryFn: () => api.get<any>('/api/weather'),
    staleTime: 10 * 60_000,
  });

  const { data: healthPulse } = useQuery({
    queryKey: ['health-dashboard-pulse'],
    queryFn: () => api.get<any>('/api/health/dashboard-pulse'),
    refetchInterval: 60_000,
  });

  const { data: peaceHub } = useQuery({
    queryKey: ['peace-hub'],
    queryFn: () => api.get<any>('/api/routine/peace-hub'),
    refetchInterval: 60_000,
  });

  const todayStr = getLocalTodayISO(now);
  const { data: calData } = useQuery({
    queryKey: ['calendar-dashboard', todayStr],
    queryFn: () => api.get<{ events: Array<{ id: string; title: string; start_at: string; all_day?: boolean }> }>(`/api/calendar/unified?start=${todayStr}&end=${todayStr}`),
    staleTime: 60_000,
  });

  const { data: notesData } = useQuery({
    queryKey: ['notes'],
    queryFn: () => api.get<{ notes: Array<{ id: string; content: string; author_name: string; is_pinned?: boolean }> }>('/api/notes'),
    staleTime: 60_000,
  });

  const isDaytime = now.getHours() >= 6 && now.getHours() < 21;
  const nextEvent = (calData?.events || [])[0] || null;
  const pinnedNote = (notesData?.notes || []).find((n) => n.is_pinned) || (notesData?.notes || [])[0] || null;

  const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const activeFevers: any[] = healthPulse?.activeFever || [];
  const activeLaundry: any[] = (peaceHub?.laundry || []).filter((l: any) => l.status !== 'done');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onWake}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') onWake();
      }}
      className={
        isDaytime
          ? 'fixed inset-0 z-[9998] bg-gradient-to-br from-[#0f172a] via-[#172536] to-[#111827] text-slate-100 flex flex-col items-center justify-center p-8 select-none cursor-pointer animate-in fade-in duration-300'
          : 'fixed inset-0 z-[9998] bg-black text-slate-200 flex flex-col items-center justify-center p-8 select-none cursor-pointer animate-in fade-in duration-300'
      }
    >
      <div
        className="flex flex-col items-center text-center space-y-6 transition-transform duration-1000 max-w-2xl"
        style={{ transform: `translate(${shiftX}px, ${shiftY}px)` }}
      >
        <p className="text-xs uppercase tracking-[0.28em] text-slate-500 font-bold">
          {isDaytime ? `Bancada Viva • ${familyName}` : `CasaPlan • ${familyName}`}
        </p>

        <div className="text-[5.5rem] sm:text-[8.5rem] md:text-[10rem] font-black leading-none tracking-tight tabular-nums text-slate-100/90">
          {timeStr}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-base sm:text-xl text-slate-400 font-medium capitalize">
          <span>{dateStr}</span>
          {weather?.temperature !== undefined && weather?.temperature !== null && (
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.05] border border-white/10 normal-case text-slate-300">
              <WeatherGlyph icon={weather?.icon} />
              <strong className="tabular-nums">{weather.temperature}°C</strong>
              {weather?.condition && <span className="text-sm text-slate-400">• {weather.condition}</span>}
            </span>
          )}
        </div>

        {/* Alertas críticos da madrugada (Febre / Próxima dose ou Máquina aguardando estender) */}
        {(activeFevers.length > 0 || activeLaundry.length > 0) && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
            {activeFevers.map((f) => (
              <div
                key={f.id}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-sm font-bold"
              >
                <Thermometer className="w-4 h-4 text-rose-400" />
                <span>
                  {f.patient_name}
                  {f.temperature !== null ? ` (${Number(f.temperature).toFixed(1)}°C)` : ''}
                  {f.next_dose_at
                    ? ` • Próx. ${f.medication_name || 'dose'} às ${String(f.next_dose_at).slice(11, 16)}`
                    : ''}
                </span>
              </div>
            ))}

            {activeLaundry.map((l) => (
              <div
                key={l.id}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-sky-500/15 border border-sky-500/35 text-sky-300 text-sm font-bold"
              >
                <Shirt className="w-4 h-4 text-sky-400" />
                <span>
                  {l.status === 'waiting_hang' ? 'Máquina terminou — estender roupa' : `${l.label} lavando`}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Bancada Viva diurna: próximo compromisso + recado + alerta de chuva */}
        {isDaytime && (nextEvent || pinnedNote || weather?.rainAlert) && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {weather?.rainAlert && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-sky-200 text-sm font-bold">
                <Umbrella className="w-4 h-4 text-sky-400" />
                <span>Chuva hoje ({weather?.rainProbability ?? 0}%)</span>
              </div>
            )}
            {nextEvent && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-sm font-bold">
                <CalendarDays className="w-4 h-4 text-indigo-400" />
                <span>
                  Hoje: {nextEvent.title}
                  {!nextEvent.all_day ? ` (${String(nextEvent.start_at).slice(11, 16)})` : ''}
                </span>
              </div>
            )}
            {pinnedNote && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-sm font-bold max-w-md truncate">
                <StickyNote className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">{pinnedNote.content}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="fixed bottom-6 text-xs text-slate-600 font-semibold tracking-wide">
        Toque em qualquer lugar para abrir o Painel da Casa
      </p>
    </div>
  );
}
