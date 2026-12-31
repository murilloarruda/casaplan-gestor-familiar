import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Sun,
  Droplets,
  Wind,
  Umbrella,
  Sunrise,
  Sunset,
  MapPin,
  Search,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { formatDateBR } from '@/lib/format';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { HourlyWeatherCard, ForecastResponse, WeatherGlyph } from '@/components/weather/HourlyWeatherCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

function weekdayLabel(iso: string, index: number) {
  if (index === 0) return 'Hoje';
  if (index === 1) return 'Amanhã';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
}

export default function WeatherPage() {
  const { isTabletUser } = useAuth();
  const queryClient = useQueryClient();
  const [cityInput, setCityInput] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-forecast'],
    queryFn: () => api.get<ForecastResponse>('/api/weather/forecast'),
    refetchInterval: 15 * 60 * 1000,
  });

  const saveCityMutation = useMutation({
    mutationFn: (city: string) => api.put('/api/weather/city', { city }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['weather-forecast'] });
      queryClient.invalidateQueries({ queryKey: ['weather'] });
      setCityInput('');
      toast.success(`Cidade atualizada para ${res.city}!`);
    },
    onError: (err: any) => toast.error(err.message || 'Cidade não encontrada.'),
  });

  const today = data?.daily?.[0];

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Previsão do Tempo"
        subtitle="Clima ao vivo, próximas 24 horas e tendência dos próximos 7 dias para a sua cidade"
        actions={
          !isTabletUser && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (cityInput.trim()) saveCityMutation.mutate(cityInput.trim());
              }}
              className="flex items-center gap-1.5"
            >
              <Input
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="Trocar cidade..."
                className="h-8 w-36 sm:w-48 text-xs"
              />
              <Button type="submit" size="sm" variant="outline" disabled={saveCityMutation.isPending} className="h-8 gap-1 text-xs font-bold">
                {saveCityMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                Salvar
              </Button>
            </form>
          )
        }
      />

      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">Carregando previsão do tempo...</div>
        ) : error || !data ? (
          <Card>
            <CardContent className="p-10 text-center text-sm text-muted-foreground">
              Não foi possível obter os dados meteorológicos no momento.
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Card Principal Atual */}
            <Card className="overflow-hidden border-slate-700/80 bg-gradient-to-br from-[#1d2e40] via-[#172536] to-[#0f172a] text-white">
              <CardContent className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-center gap-5">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center shadow-lg shrink-0">
                    <WeatherGlyph icon={data.current.icon} className="w-9 h-9 text-white" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-300 font-semibold">
                      <MapPin className="w-3.5 h-3.5 text-teal-400" />
                      <span>{data.city}</span>
                      <Badge variant="outline" className="border-white/20 text-slate-200 text-[10px]">
                        {data.provider}
                      </Badge>
                    </div>
                    <div className="flex items-baseline gap-3 mt-1">
                      <span className="text-5xl font-black tabular-nums">{data.current.temperature}°C</span>
                      <span className="text-sm font-semibold text-slate-200">{data.current.condition}</span>
                    </div>
                    {today && (
                      <p className="text-xs text-slate-300 mt-1">
                        Mínima {today.tempMin}° • Máxima {today.tempMax}° • Sensação {data.current.apparentTemperature}°C
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10">
                    <p className="text-slate-300 flex items-center gap-1"><Droplets className="w-3.5 h-3.5 text-sky-300" /> Umidade</p>
                    <p className="text-base font-black mt-0.5 tabular-nums">{data.current.humidity}%</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10">
                    <p className="text-slate-300 flex items-center gap-1"><Wind className="w-3.5 h-3.5 text-teal-300" /> Vento</p>
                    <p className="text-base font-black mt-0.5 tabular-nums">{data.current.windSpeedKmh} km/h</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10">
                    <p className="text-slate-300 flex items-center gap-1"><Umbrella className="w-3.5 h-3.5 text-indigo-300" /> Chuva hoje</p>
                    <p className="text-base font-black mt-0.5 tabular-nums">{today?.rainProbability ?? 0}%</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/10 border border-white/10">
                    <p className="text-slate-300 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-amber-300" /> UV Máx.</p>
                    <p className="text-base font-black mt-0.5 tabular-nums">{today?.uvMax ?? 0}</p>
                  </div>
                </div>
              </CardContent>
              {data.current.rainAlert && (
                <div className="px-6 py-2.5 bg-sky-500/20 border-t border-sky-400/25 text-xs font-semibold text-sky-100 flex items-center gap-2">
                  <Umbrella className="w-4 h-4 shrink-0" />
                  <span>Previsão de chuva hoje ({today?.rainProbability ?? 0}% • {today?.rainSumMm ?? 0} mm) — leve guarda-chuva ao sair!</span>
                </div>
              )}
            </Card>

            {/* Previsão Horária Interativa (24h — Gráfico Temperatura + Chuva em linha azul / Lista) */}
            <HourlyWeatherCard data={data} isLoading={isLoading} />

            {/* Previsão 7 Dias */}
            <Card>
              <CardHeader className="pb-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Sun className="w-4 h-4 text-amber-500" /> Próximos 7 dias
                  </CardTitle>
                  {today?.sunrise && today?.sunset && (
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Sunrise className="w-3.5 h-3.5 text-amber-500" /> {today.sunrise}</span>
                      <span className="flex items-center gap-1"><Sunset className="w-3.5 h-3.5 text-orange-500" /> {today.sunset}</span>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.daily.map((d, idx) => (
                  <div
                    key={d.date}
                    className="p-3 rounded-xl border bg-muted/20 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-[150px]">
                      <WeatherGlyph icon={d.icon} className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <div>
                        <p className="font-bold capitalize">
                          {weekdayLabel(d.date, idx)}{' '}
                          <span className="text-[11px] font-normal text-muted-foreground">({formatDateBR(d.date).slice(0, 5)})</span>
                        </p>
                        <p className="text-[11px] text-muted-foreground">{d.condition}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 tabular-nums">
                      <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                        💧 {d.rainProbability}% {d.rainSumMm > 0 ? `(${d.rainSumMm}mm)` : ''}
                      </span>
                      <div className="font-bold text-sm">
                        <span className="text-muted-foreground">{d.tempMin}°</span>
                        <span className="mx-1 text-muted-foreground/50">/</span>
                        <span className="text-foreground">{d.tempMax}°</span>
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
