import { useEffect, useState } from 'react';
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
  Plus,
  X,
  Home,
  Pencil,
  Trash2,
  SlidersHorizontal,
  Star,
  Check,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { formatDateBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { HourlyWeatherCard, ForecastResponse, WeatherGlyph } from '@/components/weather/HourlyWeatherCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

export interface ExtraWeatherLocation {
  id: string;
  name: string;
  lat: string;
  lon: string;
  temperature: number | null;
  tempMin: number | null;
  tempMax: number | null;
  rainProbability: number;
  condition: string;
  icon: string;
  rainAlert: boolean;
  nextRainHour: string | null;
}

interface SearchSuggestion {
  name: string;
  state: string;
  country: string;
  lat: string;
  lon: string;
  displayLabel: string;
}

interface WeatherPagePrefs {
  showLocationsBar: boolean;
  showMetrics: boolean;
  showHourly: boolean;
  showDaily: boolean;
  dailyCompactGrid: boolean;
}

const DEFAULT_WEATHER_PREFS: WeatherPagePrefs = {
  showLocationsBar: true,
  showMetrics: true,
  showHourly: true,
  showDaily: true,
  dailyCompactGrid: false,
};

const WEATHER_PREFS_KEY = 'casaplan_weather_prefs_v2';

function loadWeatherPrefs(): WeatherPagePrefs {
  try {
    const raw = localStorage.getItem(WEATHER_PREFS_KEY);
    if (!raw) return DEFAULT_WEATHER_PREFS;
    return { ...DEFAULT_WEATHER_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_WEATHER_PREFS;
  }
}

function weekdayLabel(iso: string, index: number) {
  if (index === 0) return 'Hoje';
  if (index === 1) return 'Amanhã';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
}

function CityAutocompleteInput({
  value,
  onChange,
  onSelectSuggestion,
  placeholder = 'Buscar cidade no Open-Meteo...',
}: {
  value: string;
  onChange: (val: string) => void;
  onSelectSuggestion: (sug: SearchSuggestion) => void;
  placeholder?: string;
}) {
  const [debounced, setDebounced] = useState(value);
  const [openList, setOpenList] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value.trim()), 280);
    return () => clearTimeout(t);
  }, [value]);

  const { data, isFetching } = useQuery({
    queryKey: ['weather-city-search', debounced],
    queryFn: () => api.get<{ results: SearchSuggestion[] }>(`/api/weather/search?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
    staleTime: 5 * 60_000,
  });

  const suggestions = data?.results || [];

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          value={value}
          onFocus={() => setOpenList(true)}
          onBlur={() => setTimeout(() => setOpenList(false), 180)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpenList(true);
          }}
          placeholder={placeholder}
          className="h-9 pl-8 pr-8 text-xs"
        />
        {isFetching && (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600 absolute right-2.5 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {openList && debounced.length >= 2 && suggestions.length > 0 && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border bg-popover shadow-xl divide-y max-h-56 overflow-y-auto">
          {suggestions.map((sug, i) => (
            <button
              key={`${sug.lat}-${sug.lon}-${i}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectSuggestion(sug);
                setOpenList(false);
              }}
              className="w-full text-left px-3 py-2 text-xs hover:bg-muted flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span className="font-semibold truncate">{sug.displayLabel}</span>
              </span>
              <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                {Number(sug.lat).toFixed(2)}, {Number(sug.lon).toFixed(2)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function WeatherPage() {
  const { isTabletUser } = useAuth();
  const queryClient = useQueryClient();

  const [selectedExtraId, setSelectedExtraId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<WeatherPagePrefs>(() => loadWeatherPrefs());
  const [customizeOpen, setCustomizeOpen] = useState(false);

  // Adicionar nova localidade com autocomplete inline
  const [addingOpen, setAddingOpen] = useState(false);
  const [newCitySearch, setNewCitySearch] = useState('');
  const [pickedSuggestion, setPickedSuggestion] = useState<SearchSuggestion | null>(null);

  // Edição inline de nome (principal ou extra)
  const [editingTarget, setEditingTarget] = useState<'primary' | string | null>(null);
  const [editingName, setEditingName] = useState('');

  const updatePrefs = (next: WeatherPagePrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(WEATHER_PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const { data: locationsData } = useQuery({
    queryKey: ['weather-locations'],
    queryFn: () => api.get<{ locations: ExtraWeatherLocation[] }>('/api/weather/locations'),
    refetchInterval: 15 * 60 * 1000,
  });

  const extraLocations = locationsData?.locations || [];
  const activeExtra = extraLocations.find((l) => l.id === selectedExtraId) || null;

  const { data, isLoading, error } = useQuery({
    queryKey: ['weather-forecast', activeExtra ? activeExtra.id : 'primary'],
    queryFn: () =>
      activeExtra
        ? api.get<ForecastResponse>(
            `/api/weather/forecast?lat=${encodeURIComponent(activeExtra.lat)}&lon=${encodeURIComponent(activeExtra.lon)}&label=${encodeURIComponent(activeExtra.name)}`
          )
        : api.get<ForecastResponse>('/api/weather/forecast'),
    refetchInterval: 15 * 60 * 1000,
  });

  const { data: primaryData } = useQuery({
    queryKey: ['weather-forecast', 'primary'],
    queryFn: () => api.get<ForecastResponse>('/api/weather/forecast'),
    enabled: Boolean(activeExtra),
    initialData: !activeExtra ? data : undefined,
    refetchInterval: 15 * 60 * 1000,
  });

  const savePrimaryMutation = useMutation({
    mutationFn: (payload: { city: string; label?: string; lat?: string; lon?: string }) =>
      api.put('/api/weather/city', payload),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['weather-forecast'] });
      queryClient.invalidateQueries({ queryKey: ['weather'] });
      setEditingTarget(null);
      toast.success(`Cidade principal atualizada para ${res.city}!`);
    },
    onError: (err: any) => toast.error(err.message || 'Cidade não encontrada.'),
  });

  const addExtraMutation = useMutation({
    mutationFn: (payload: { city: string; label?: string; lat?: string; lon?: string }) =>
      api.post('/api/weather/locations', payload),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['weather-locations'] });
      setNewCitySearch('');
      setPickedSuggestion(null);
      setAddingOpen(false);
      if (res?.location?.id) setSelectedExtraId(res.location.id);
      toast.success(`${res?.location?.name || 'Localidade'} adicionada!`);
    },
    onError: (err: any) => toast.error(err.message || 'Não foi possível adicionar a localidade.'),
  });

  const renameExtraMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api.put(`/api/weather/locations/${id}`, { name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['weather-locations'] });
      queryClient.invalidateQueries({ queryKey: ['weather-forecast'] });
      setEditingTarget(null);
      toast.success('Nome da localidade atualizado!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao renomear.'),
  });

  const removeExtraMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/weather/locations/${id}`),
    onSuccess: (_res, id) => {
      if (selectedExtraId === id) setSelectedExtraId(null);
      queryClient.invalidateQueries({ queryKey: ['weather-locations'] });
      toast.success('Localidade removida.');
    },
  });

  const today = data?.daily?.[0];

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Previsão do Tempo"
        subtitle="Acompanhe a casa principal e outras localidades com previsão hora a hora e 7 dias"
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setCustomizeOpen(true)}
            className="h-8 gap-1.5 text-xs font-bold"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600" />
            <span className="hidden sm:inline">Personalizar</span>
          </Button>
        }
      />

      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {/* ==================== GRADE ÚNICA DE LOCALIDADES (SELECIONAR, RENOMEAR, PROMOVER, EXCLUIR E ADICIONAR) ==================== */}
        {prefs.showLocationsBar && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-teal-600" />
                Minhas Localidades ({1 + extraLocations.length})
              </p>
              {!isTabletUser && !addingOpen && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAddingOpen(true)}
                  className="h-7 px-2.5 text-xs font-bold gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-teal-600" /> Adicionar cidade
                </Button>
              )}
            </div>

            {addingOpen && !isTabletUser && (
              <Card className="border-teal-500/40 bg-teal-500/[0.04]">
                <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex-1">
                    <CityAutocompleteInput
                      value={newCitySearch}
                      onChange={(v) => {
                        setNewCitySearch(v);
                        setPickedSuggestion(null);
                      }}
                      onSelectSuggestion={(sug) => {
                        setPickedSuggestion(sug);
                        setNewCitySearch(sug.displayLabel);
                        addExtraMutation.mutate({
                          city: sug.name,
                          label: sug.name,
                          lat: sug.lat,
                          lon: sug.lon,
                        });
                      }}
                      placeholder="Digite a cidade (ex: Praia Grande, Campos do Jordão)..."
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={!newCitySearch.trim() || addExtraMutation.isPending}
                      onClick={() => {
                        if (pickedSuggestion) {
                          addExtraMutation.mutate({
                            city: pickedSuggestion.name,
                            label: pickedSuggestion.name,
                            lat: pickedSuggestion.lat,
                            lon: pickedSuggestion.lon,
                          });
                        } else if (newCitySearch.trim()) {
                          addExtraMutation.mutate({ city: newCitySearch.trim() });
                        }
                      }}
                      className="h-9 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold gap-1"
                    >
                      {addExtraMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                      Adicionar
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9"
                      onClick={() => {
                        setAddingOpen(false);
                        setNewCitySearch('');
                      }}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Card Cidade Principal */}
              <div
                className={cn(
                  'p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-2',
                  !selectedExtraId
                    ? 'border-teal-500 bg-teal-500/10 ring-1 ring-teal-500/30 shadow-xs'
                    : 'bg-card hover:bg-muted/40'
                )}
              >
                {editingTarget === 'primary' ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      placeholder="Nome exibido..."
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="icon"
                      className="h-8 w-8 bg-teal-600 hover:bg-teal-700 text-white shrink-0"
                      onClick={() => {
                        if (editingName.trim()) {
                          savePrimaryMutation.mutate({ city: editingName.trim(), label: editingName.trim() });
                        }
                      }}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => setEditingTarget(null)}>
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedExtraId(null)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-600 flex items-center gap-1">
                          <Home className="w-3 h-3" /> Principal
                        </p>
                        <p className="font-extrabold text-sm truncate mt-0.5">{primaryData?.city || 'Casa Principal'}</p>
                      </button>
                      <span className="text-2xl font-black tabular-nums shrink-0">
                        {primaryData?.current ? `${primaryData.current.temperature}°` : '--'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50 text-[11px] text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => setSelectedExtraId(null)}
                        className="truncate cursor-pointer"
                      >
                        {primaryData?.daily?.[0] ? `${primaryData.daily[0].tempMin}°/${primaryData.daily[0].tempMax}°` : '--'} • 💧 {primaryData?.daily?.[0]?.rainProbability ?? 0}%
                      </button>
                      {!isTabletUser && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTarget('primary');
                            setEditingName(primaryData?.city || '');
                          }}
                          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Renomear cidade principal"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Cards das Localidades Extras */}
              {extraLocations.map((loc) => {
                const active = selectedExtraId === loc.id;
                return (
                  <div
                    key={loc.id}
                    className={cn(
                      'p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-2',
                      active
                        ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500/30 shadow-xs'
                        : 'bg-card hover:bg-muted/40'
                    )}
                  >
                    {editingTarget === loc.id ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          autoFocus
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          placeholder="Nome exibido..."
                          className="h-8 text-xs"
                        />
                        <Button
                          type="button"
                          size="icon"
                          className="h-8 w-8 bg-teal-600 hover:bg-teal-700 text-white shrink-0"
                          onClick={() => {
                            if (editingName.trim()) {
                              renameExtraMutation.mutate({ id: loc.id, name: editingName.trim() });
                            }
                          }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => setEditingTarget(null)}>
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedExtraId(loc.id)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-600 flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> Localidade
                            </p>
                            <p className="font-extrabold text-sm truncate mt-0.5">{loc.name}</p>
                          </button>
                          <span className="text-2xl font-black tabular-nums shrink-0">
                            {loc.temperature !== null ? `${loc.temperature}°` : '--'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-border/50 text-[11px] text-muted-foreground">
                          <button
                            type="button"
                            onClick={() => setSelectedExtraId(loc.id)}
                            className="truncate cursor-pointer"
                          >
                            {loc.tempMin !== null ? `${loc.tempMin}°/${loc.tempMax}°` : '--'} • 💧 {loc.rainProbability}%
                          </button>
                          {!isTabletUser && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  savePrimaryMutation.mutate({
                                    city: loc.name,
                                    label: loc.name,
                                    lat: loc.lat,
                                    lon: loc.lon,
                                  })
                                }
                                className="p-1 rounded hover:bg-muted text-amber-600 cursor-pointer"
                                title="Definir como Principal"
                              >
                                <Star className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTarget(loc.id);
                                  setEditingName(loc.name);
                                }}
                                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                                title="Renomear"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeExtraMutation.mutate(loc.id)}
                                className="p-1 rounded hover:bg-destructive/15 text-muted-foreground hover:text-destructive cursor-pointer"
                                title="Excluir"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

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

                {prefs.showMetrics && (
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
                )}
              </CardContent>
              {data.current.rainAlert && (
                <div className="px-6 py-2.5 bg-sky-500/20 border-t border-sky-400/25 text-xs font-semibold text-sky-100 flex items-center gap-2">
                  <Umbrella className="w-4 h-4 shrink-0" />
                  <span>Previsão de chuva hoje ({today?.rainProbability ?? 0}% • {today?.rainSumMm ?? 0} mm) — leve guarda-chuva ao sair!</span>
                </div>
              )}
            </Card>

            {/* Previsão Horária Interativa (24h — Gráfico Temperatura + Chuva em linha azul / Lista) */}
            {prefs.showHourly && <HourlyWeatherCard data={data} isLoading={isLoading} />}

            {/* Previsão 7 Dias */}
            {prefs.showDaily && (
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
                <CardContent className={prefs.dailyCompactGrid ? 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5' : 'space-y-2'}>
                  {data.daily.map((d, idx) =>
                    prefs.dailyCompactGrid ? (
                      <div key={d.date} className="p-3 rounded-xl border bg-muted/20 flex flex-col items-center text-center gap-1.5">
                        <p className="text-xs font-bold capitalize">{weekdayLabel(d.date, idx)}</p>
                        <WeatherGlyph icon={d.icon} className="w-6 h-6 text-sky-600 dark:text-sky-400" />
                        <p className="text-xs font-black tabular-nums">{d.tempMin}° / {d.tempMax}°</p>
                        <p className="text-[10px] font-semibold text-sky-700 dark:text-sky-300">💧 {d.rainProbability}%</p>
                      </div>
                    ) : (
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
                    )
                  )}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      {/* Modal: Personalizar Tela de Clima */}
      <Dialog open={customizeOpen} onOpenChange={setCustomizeOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <SlidersHorizontal className="w-4 h-4 text-sky-600" />
              Personalizar Tela de Clima
            </DialogTitle>
            <DialogDescription>
              Escolha quais blocos deseja ver na página Previsão do Tempo.
            </DialogDescription>
          </DialogHeader>

          <div className="divide-y rounded-xl border overflow-hidden">
            {[
              { key: 'showLocationsBar' as const, label: 'Minhas localidades' },
              { key: 'showMetrics' as const, label: 'Métricas (Umidade, Vento, UV)' },
              { key: 'showHourly' as const, label: 'Gráfico hora a hora (24h)' },
              { key: 'showDaily' as const, label: 'Previsão dos próximos 7 dias' },
              { key: 'dailyCompactGrid' as const, label: '7 dias em grade compacta' },
            ].map((item) => (
              <label key={item.key} className="p-3 flex items-center justify-between gap-3 text-xs font-bold cursor-pointer">
                <span>{item.label}</span>
                <Switch
                  checked={prefs[item.key]}
                  onCheckedChange={(v) => updatePrefs({ ...prefs, [item.key]: v })}
                />
              </label>
            ))}
          </div>

          <DialogFooter>
            <Button type="button" onClick={() => setCustomizeOpen(false)} className="bg-teal-600 hover:bg-teal-700 text-white font-bold">
              Concluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
