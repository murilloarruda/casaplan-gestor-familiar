import { useState, lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plane,
  Cake,
  Gift,
  Trophy,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  ExternalLink,
  Luggage,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatDateBR } from '@/lib/format';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

function daysUntilNext(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [, m, d] = dateStr.split('-').map(Number);
  let target = new Date(today.getFullYear(), (m || 1) - 1, d || 1);
  if (target < today) target = new Date(today.getFullYear() + 1, (m || 1) - 1, d || 1);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

const FamilyHubExtrasPage = lazy(() => import('@/pages/FamilyHubExtrasPage'));
const VALID_LIFESTYLE_TABS = ['trips', 'dates', 'wishlist', 'familia'] as const;

export default function LifestylePage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'trips';
  const activeTab = VALID_LIFESTYLE_TABS.includes(rawTab as any) ? rawTab : 'trips';

  // Viagens
  const [tripOpen, setTripOpen] = useState(false);
  const [tripForm, setTripForm] = useState({
    title: '', destination: '', start_date: '', end_date: '', template_type: 'beach', hotel_info: '', transport_info: '',
  });
  const [packInputs, setPackInputs] = useState<Record<string, { item: string; person: string }>>({});

  // Datas Especiais
  const [dateForm, setDateForm] = useState({ title: '', person_name: '', event_date: '', category: 'birthday' });

  // Wishlist
  const [wishForm, setWishForm] = useState({ member_name: '', title: '', estimated_price: '', link_url: '', priority: 'medium' });

  const { data: tripsData } = useQuery({ queryKey: ['trips'], queryFn: () => api.get<{ trips: any[] }>('/api/trips') });
  const { data: datesData } = useQuery({ queryKey: ['special-dates'], queryFn: () => api.get<{ dates: any[] }>('/api/special-dates') });
  const { data: wishData } = useQuery({ queryKey: ['wishlist'], queryFn: () => api.get<{ items: any[] }>('/api/wishlist') });

  const trips = tripsData?.trips || [];
  const dates = (datesData?.dates || []).map((d) => ({ ...d, daysLeft: daysUntilNext(d.event_date) })).sort((a, b) => a.daysLeft - b.daysLeft);
  const wishlist = wishData?.items || [];

  const createTripMutation = useMutation({
    mutationFn: () => api.post('/api/trips', tripForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Viagem criada com checklist de mala pronto!');
      setTripOpen(false);
      setTripForm({ title: '', destination: '', start_date: '', end_date: '', template_type: 'beach', hotel_info: '', transport_info: '' });
    },
  });

  const deleteTripMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/trips/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trips'] }),
  });

  const addPackMutation = useMutation({
    mutationFn: ({ tripId, item, person }: { tripId: string; item: string; person: string }) =>
      api.post(`/api/trips/${tripId}/packing`, { item_name: item, person_name: person || 'Família' }),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      setPackInputs((p) => ({ ...p, [vars.tripId]: { item: '', person: vars.person } }));
    },
  });

  const togglePackMutation = useMutation({
    mutationFn: ({ id, is_packed }: { id: string; is_packed: boolean }) => api.patch(`/api/packing/${id}`, { is_packed }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trips'] }),
  });

  const deletePackMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/packing/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trips'] }),
  });

  const addDateMutation = useMutation({
    mutationFn: () => api.post('/api/special-dates', dateForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['special-dates'] });
      setDateForm({ title: '', person_name: '', event_date: '', category: 'birthday' });
      toast.success('Data especial salva!');
    },
  });

  const deleteDateMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/special-dates/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['special-dates'] }),
  });

  const addWishMutation = useMutation({
    mutationFn: () => api.post('/api/wishlist', { ...wishForm, estimated_price: Number(wishForm.estimated_price || 0) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      setWishForm({ member_name: '', title: '', estimated_price: '', link_url: '', priority: 'medium' });
      toast.success('Desejo adicionado!');
    },
  });

  const toggleWishMutation = useMutation({
    mutationFn: (it: any) => api.patch(`/api/wishlist/${it.id}`, { is_fulfilled: !it.is_fulfilled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });

  const deleteWishMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/wishlist/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Viagens & Datas"
        subtitle="Roteiros com checklist de malas, aniversários, lista de presentes e enquetes/pontos da família"
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
          className="space-y-5"
        >
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 w-full h-auto gap-1 p-1">
            <TabsTrigger value="trips" className="gap-1.5 py-2 text-xs sm:text-sm font-bold"><Plane className="w-4 h-4 text-pink-600 dark:text-pink-400" /> Viagens &amp; Malas</TabsTrigger>
            <TabsTrigger value="dates" className="gap-1.5 py-2 text-xs sm:text-sm font-bold"><Cake className="w-4 h-4 text-rose-500" /> Aniversários</TabsTrigger>
            <TabsTrigger value="wishlist" className="gap-1.5 py-2 text-xs sm:text-sm font-bold"><Gift className="w-4 h-4 text-teal-600 dark:text-teal-400" /> Lista de Desejos</TabsTrigger>
            <TabsTrigger value="familia" className="gap-1.5 py-2 text-xs sm:text-sm font-bold"><Trophy className="w-4 h-4 text-amber-500" /> Família &amp; Pontos</TabsTrigger>
          </TabsList>

          {/* ABA 1: VIAGENS & MALAS */}
          <TabsContent value="trips" className="space-y-4">
            <div className="flex justify-end">
              <Button onClick={() => setTripOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                <Plus className="w-4 h-4" /> Nova Viagem
              </Button>
            </div>

            {trips.length === 0 ? (
              <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Planeje a próxima viagem com modelos prontos de mala (Praia, Frio, Fim de Semana)!</CardContent></Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {trips.map((t) => {
                  const total = t.packing.length;
                  const packed = t.packing.filter((p: any) => p.is_packed).length;
                  const pct = total > 0 ? Math.round((packed / total) * 100) : 0;
                  const inputState = packInputs[t.id] || { item: '', person: 'Família' };

                  return (
                    <Card key={t.id}>
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-base flex items-center gap-2">
                              <Luggage className="w-4 h-4 text-teal-600" /> {t.title} — {t.destination}
                            </CardTitle>
                            <CardDescription>
                              {t.start_date ? `${formatDateBR(t.start_date)} até ${formatDateBR(t.end_date)}` : 'Sem data definida'}
                              {t.hotel_info ? ` • 🏨 ${t.hotel_info}` : ''}
                            </CardDescription>
                          </div>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteTripMutation.mutate(t.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                        <div className="pt-2 space-y-1">
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>Malas prontas: {packed}/{total}</span>
                            <span>{pct}%</span>
                          </div>
                          <Progress value={pct} className="h-2" />
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3">
                        <div className="max-h-56 overflow-y-auto divide-y divide-border border rounded-lg">
                          {t.packing.map((p: any) => (
                            <div key={p.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                              <button type="button" onClick={() => togglePackMutation.mutate({ id: p.id, is_packed: !p.is_packed })} className="flex items-center gap-2 flex-1 text-left">
                                {p.is_packed ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Circle className="w-4 h-4 text-muted-foreground shrink-0" />}
                                <span className={p.is_packed ? 'line-through text-muted-foreground' : 'font-medium'}>{p.item_name}</span>
                                <Badge variant="outline" className="text-[10px]">{p.person_name}</Badge>
                              </button>
                              <button type="button" onClick={() => deletePackMutation.mutate(p.id)} className="text-muted-foreground hover:text-destructive">
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (inputState.item.trim()) addPackMutation.mutate({ tripId: t.id, item: inputState.item, person: inputState.person });
                          }}
                          className="flex gap-2"
                        >
                          <Input
                            value={inputState.person}
                            onChange={(e) => setPackInputs((p) => ({ ...p, [t.id]: { ...inputState, person: e.target.value } }))}
                            placeholder="Pessoa"
                            className="w-24 h-8 text-xs"
                          />
                          <Input
                            value={inputState.item}
                            onChange={(e) => setPackInputs((p) => ({ ...p, [t.id]: { ...inputState, item: e.target.value } }))}
                            placeholder="Adicionar item na mala..."
                            className="flex-1 h-8 text-xs"
                          />
                          <Button type="submit" size="sm" variant="outline" className="h-8"><Plus className="w-3.5 h-3.5" /></Button>
                        </form>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* ABA 2: ANIVERSÁRIOS & DATAS ESPECIAIS */}
          <TabsContent value="dates" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <form onSubmit={(e) => { e.preventDefault(); addDateMutation.mutate(); }} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <Input value={dateForm.title} onChange={(e) => setDateForm({ ...dateForm, title: e.target.value })} placeholder="Ex: Aniversário Vó Ana, Casamento" required />
                  <Input value={dateForm.person_name} onChange={(e) => setDateForm({ ...dateForm, person_name: e.target.value })} placeholder="Pessoa (opcional)" />
                  <Input type="date" value={dateForm.event_date} onChange={(e) => setDateForm({ ...dateForm, event_date: e.target.value })} required />
                  <Button type="submit" className="bg-pink-600 hover:bg-pink-700 text-white gap-1"><Plus className="w-4 h-4" /> Salvar Data</Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dates.map((d) => (
                <Card key={d.id} className={d.daysLeft <= 7 ? 'border-pink-500/50 bg-pink-500/5' : ''}>
                  <CardContent className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm">{d.title}</p>
                      <p className="text-xs text-muted-foreground">{formatDateBR(d.event_date)} {d.person_name ? `• ${d.person_name}` : ''}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge className={d.daysLeft <= 7 ? 'bg-pink-600 text-white' : ''} variant={d.daysLeft <= 7 ? 'default' : 'secondary'}>
                        {d.daysLeft === 0 ? 'HOJE! 🎉' : `em ${d.daysLeft} dias`}
                      </Badge>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteDateMutation.mutate(d.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ABA 3: LISTA DE DESEJOS (WISHLISTS) */}
          <TabsContent value="wishlist" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <form onSubmit={(e) => { e.preventDefault(); addWishMutation.mutate(); }} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <Input value={wishForm.member_name} onChange={(e) => setWishForm({ ...wishForm, member_name: e.target.value })} placeholder="Para quem?" required />
                  <Input value={wishForm.title} onChange={(e) => setWishForm({ ...wishForm, title: e.target.value })} placeholder="Presente / Desejo" className="sm:col-span-2" required />
                  <Input type="number" step="0.01" value={wishForm.estimated_price} onChange={(e) => setWishForm({ ...wishForm, estimated_price: e.target.value })} placeholder="Preço aprox." />
                  <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1"><Plus className="w-4 h-4" /> Adicionar</Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wishlist.map((w) => (
                <Card key={w.id}>
                  <CardContent className="p-4 flex items-start justify-between gap-2">
                    <button type="button" onClick={() => toggleWishMutation.mutate(w)} className="flex items-start gap-2.5 text-left flex-1">
                      {w.is_fulfilled ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" /> : <Circle className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />}
                      <div>
                        <Badge variant="outline" className="text-[10px] mb-1">{w.member_name}</Badge>
                        <p className={`text-sm font-semibold ${w.is_fulfilled ? 'line-through text-muted-foreground' : ''}`}>{w.title}</p>
                        {w.estimated_price > 0 && <p className="text-xs text-muted-foreground mt-0.5">{formatCurrency(w.estimated_price)}</p>}
                        {w.link_url && (
                          <a href={w.link_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs text-teal-600 hover:underline mt-1">
                            <ExternalLink className="w-3 h-3" /> Ver link
                          </a>
                        )}
                      </div>
                    </button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteWishMutation.mutate(w.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ABA 4: PONTOS, MESADA, ENQUETES & RESUMO */}
          <TabsContent value="familia" className="mt-0">
            <Suspense fallback={<div className="py-12 text-center text-xs text-muted-foreground">Carregando...</div>}>
              <FamilyHubExtrasPage embedded />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal Nova Viagem */}
      <Dialog open={tripOpen} onOpenChange={setTripOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Planejar Nova Viagem</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createTripMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nome da Viagem</Label>
                <Input value={tripForm.title} onChange={(e) => setTripForm({ ...tripForm, title: e.target.value })} placeholder="Ex: Férias de Julho" required />
              </div>
              <div className="space-y-1.5">
                <Label>Destino</Label>
                <Input value={tripForm.destination} onChange={(e) => setTripForm({ ...tripForm, destination: e.target.value })} placeholder="Ex: Gramado, Maceió" required />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Modelo de Mala</Label>
                <Select value={tripForm.template_type} onValueChange={(v) => setTripForm({ ...tripForm, template_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="beach">🏖️ Praia</SelectItem>
                    <SelectItem value="cold">🧥 Frio</SelectItem>
                    <SelectItem value="weekend">🚗 Fim de Semana</SelectItem>
                    <SelectItem value="custom">Personalizado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Ida</Label>
                <Input type="date" value={tripForm.start_date} onChange={(e) => setTripForm({ ...tripForm, start_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Volta</Label>
                <Input type="date" value={tripForm.end_date} onChange={(e) => setTripForm({ ...tripForm, end_date: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Hotel / Hospedagem (opcional)</Label>
              <Input value={tripForm.hotel_info} onChange={(e) => setTripForm({ ...tripForm, hotel_info: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTripOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Criar & Gerar Checklist</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
