import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Ruler,
  Scale,
  Pill,
  Plus,
  Trash2,
  ShoppingCart,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Baby,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

const MED_FORMS = ['Gotas / Líquido', 'Xarope / Suspensão', 'Comprimido / Cápsula', 'Spray Nasal', 'Pomada / Creme', 'Colírio / Otoscópico', 'Outros'];

export function GrowthAndCabinetPanel({ onlyCabinet = false }: { onlyCabinet?: boolean } = {}) {
  const queryClient = useQueryClient();

  // Estados Curva de Crescimento
  const [selectedChild, setSelectedChild] = useState<string>('all');
  const [growthOpen, setGrowthOpen] = useState(false);
  const [growthForm, setGrowthForm] = useState({
    profile_id: '',
    child_name: '',
    measured_date: new Date().toISOString().slice(0, 10),
    weight_kg: '',
    height_cm: '',
    head_cm: '',
    notes: '',
  });

  // Estados Farmacinha
  const [medOpen, setMedOpen] = useState(false);
  const [medForm, setMedForm] = useState({
    name: '',
    active_ingredient: '',
    form_type: 'Gotas / Líquido',
    quantity_label: '',
    expiry_date: '',
    location_hint: 'Caixa de remédios',
    for_who: 'Criança',
    notes: '',
  });

  const { data: profilesData } = useQuery({
    queryKey: ['vaccine-profiles'],
    queryFn: () => api.get<{ profiles: Array<{ id: string; name: string; birth_date: string }> }>('/api/vaccines/profiles'),
  });
  const { data: growthData } = useQuery({
    queryKey: ['child-growth'],
    queryFn: () => api.get<{ logs: any[] }>('/api/health/growth'),
  });
  const { data: cabinetData } = useQuery({
    queryKey: ['medicine-cabinet'],
    queryFn: () => api.get<{ items: any[] }>('/api/health/cabinet'),
  });

  const profiles = profilesData?.profiles || [];
  const allGrowth = growthData?.logs || [];
  const cabinetItems = cabinetData?.items || [];

  const childNames = useMemo(() => {
    const set = new Set<string>();
    profiles.forEach((p) => set.add(p.name));
    allGrowth.forEach((g) => set.add(g.child_name));
    return Array.from(set).sort();
  }, [profiles, allGrowth]);

  const activeChild = selectedChild === 'all' ? childNames[0] || '' : selectedChild;
  const filteredGrowth = useMemo(
    () => (activeChild ? allGrowth.filter((g) => g.child_name === activeChild) : allGrowth),
    [allGrowth, activeChild]
  );

  const latestGrowth = filteredGrowth[filteredGrowth.length - 1] || null;
  const chartData = filteredGrowth.map((g) => ({
    date: formatDateBR(g.measured_date).slice(0, 5) + '/' + g.measured_date.slice(2, 4),
    peso: g.weight_kg,
    altura: g.height_cm,
  }));

  // Mutations
  const addGrowthMutation = useMutation({
    mutationFn: () => api.post('/api/health/growth', growthForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['child-growth'] });
      toast.success('Medição registrada na curva de crescimento!');
      setGrowthOpen(false);
      setGrowthForm((p) => ({ ...p, weight_kg: '', height_cm: '', head_cm: '', notes: '' }));
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteGrowthMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/growth/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['child-growth'] }),
  });

  const syncProfileMutation = useMutation({
    mutationFn: (profile_id: string) => api.post('/api/health/sync-child-profile', { profile_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emergency-profiles'] });
      toast.success('Dados da criança sincronizados com o Cartão S.O.S.!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const addMedMutation = useMutation({
    mutationFn: () => api.post('/api/health/cabinet', medForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medicine-cabinet'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success('Medicamento salvo na Farmacinha!');
      setMedOpen(false);
      setMedForm({
        name: '',
        active_ingredient: '',
        form_type: 'Gotas / Líquido',
        quantity_label: '',
        expiry_date: '',
        location_hint: 'Caixa de remédios',
        for_who: 'Criança',
        notes: '',
      });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const toggleLowStockMutation = useMutation({
    mutationFn: ({ id, is_low_stock }: { id: string; is_low_stock: boolean }) =>
      api.patch(`/api/health/cabinet/${id}`, { is_low_stock }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medicine-cabinet'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
    },
  });

  const sendMedToShoppingMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/health/cabinet/${id}/to-shopping`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      queryClient.invalidateQueries({ queryKey: ['medicine-cabinet'] });
      toast.success('Medicamento enviado para a Lista de Compras (Farmácia)!');
    },
  });

  const deleteMedMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/cabinet/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medicine-cabinet'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
    },
  });

  const getExpiryInfo = (expiryDate?: string | null) => {
    if (!expiryDate) return { label: 'Sem validade', tone: 'neutral' as const };
    const diffDays = Math.ceil((new Date(`${expiryDate}T00:00:00`).getTime() - Date.now()) / 86_400_000);
    if (diffDays < 0) return { label: `Vencido há ${Math.abs(diffDays)}d`, tone: 'expired' as const };
    if (diffDays <= 30) return { label: `Vence em ${diffDays}d`, tone: 'soon' as const };
    return { label: `Val. ${formatDateBR(expiryDate)}`, tone: 'ok' as const };
  };

  const activeProfileObj = profiles.find((p) => p.name === activeChild);

  return (
    <div className="space-y-6">
      {/* ==================== 1. CURVA DE CRESCIMENTO INFANTIL ==================== */}
      {!onlyCabinet && (
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Ruler className="w-5 h-5 text-cyan-600" />
              Curva de Crescimento &amp; Peso
            </CardTitle>
            <CardDescription>
              Acompanhe peso, estatura e IMC da criança — essencial para consultas pediátricas e conferência de doses
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {childNames.length > 0 && (
              <Select value={activeChild} onValueChange={setSelectedChild}>
                <SelectTrigger className="w-40 h-8 text-xs"><SelectValue placeholder="Criança" /></SelectTrigger>
                <SelectContent>
                  {childNames.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {activeProfileObj && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => syncProfileMutation.mutate(activeProfileObj.id)}
                className="h-8 text-xs gap-1.5"
                title="Sincronizar sangue, alergias e pediatra da Carteira de Vacinas para o Cartão S.O.S."
              >
                <RefreshCw className="w-3.5 h-3.5 text-teal-600" /> Sincronizar c/ S.O.S.
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => {
                setGrowthForm((p) => ({
                  ...p,
                  profile_id: activeProfileObj?.id || '',
                  child_name: activeChild || profiles[0]?.name || '',
                  measured_date: new Date().toISOString().slice(0, 10),
                }));
                setGrowthOpen(true);
              }}
              className="h-8 text-xs bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> Nova Medição
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {latestGrowth && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                <p className="text-[11px] font-bold text-muted-foreground uppercase">Último Peso</p>
                <p className="text-xl font-black tabular-nums text-cyan-800 dark:text-cyan-300">
                  {latestGrowth.weight_kg !== null ? `${latestGrowth.weight_kg} kg` : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground">{formatDateBR(latestGrowth.measured_date)}</p>
              </div>
              <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20">
                <p className="text-[11px] font-bold text-muted-foreground uppercase">Altura</p>
                <p className="text-xl font-black tabular-nums text-teal-800 dark:text-teal-300">
                  {latestGrowth.height_cm !== null ? `${latestGrowth.height_cm} cm` : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground">Estatura registrada</p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                <p className="text-[11px] font-bold text-muted-foreground uppercase">IMC</p>
                <p className="text-xl font-black tabular-nums text-indigo-800 dark:text-indigo-300">
                  {latestGrowth.bmi !== null ? latestGrowth.bmi : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground">kg/m²</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <p className="text-[11px] font-bold text-muted-foreground uppercase">Perím. Cefálico</p>
                <p className="text-xl font-black tabular-nums text-amber-800 dark:text-amber-300">
                  {latestGrowth.head_cm !== null ? `${latestGrowth.head_cm} cm` : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground">Opcional (bebês)</p>
              </div>
            </div>
          )}

          {chartData.length >= 2 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} unit="kg" />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="cm" />
                  <Tooltip />
                  <Legend />
                  <Line yAxisId="left" type="monotone" dataKey="peso" name="Peso (kg)" stroke="#0891b2" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line yAxisId="right" type="monotone" dataKey="altura" name="Altura (cm)" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : filteredGrowth.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground space-y-1">
              <Baby className="w-8 h-8 mx-auto opacity-40" />
              <p className="font-semibold">Nenhuma medição registrada ainda.</p>
              <p>Clique em "Nova Medição" para começar a montar a curva de peso e altura da criança.</p>
            </div>
          ) : null}

          {filteredGrowth.length > 0 && (
            <div className="divide-y divide-border rounded-xl border overflow-hidden">
              {[...filteredGrowth].reverse().slice(0, 8).map((g) => (
                <div key={g.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-card">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold tabular-nums">{formatDateBR(g.measured_date)}</span>
                    <Badge variant="outline" className="text-[10px]">{g.child_name}</Badge>
                    {g.weight_kg !== null && (
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Scale className="w-3 h-3 text-cyan-600" /> {g.weight_kg} kg
                      </span>
                    )}
                    {g.height_cm !== null && (
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Ruler className="w-3 h-3 text-teal-600" /> {g.height_cm} cm
                      </span>
                    )}
                    {g.notes && <span className="text-muted-foreground italic">{g.notes}</span>}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive shrink-0"
                    onClick={() => deleteGrowthMutation.mutate(g.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {/* ==================== 2. FARMACINHA DE CASA (ESTOQUE & VALIDADE) ==================== */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Pill className="w-5 h-5 text-rose-600" />
              Farmacinha de Casa (Validade &amp; Reposição)
            </CardTitle>
            <CardDescription>
              Controle os remédios que vocês têm em casa para não descobrir na madrugada que algum venceu ou acabou
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() => setMedOpen(true)}
            className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5 font-bold self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar Remédio
          </Button>
        </CardHeader>

        <CardContent>
          {cabinetItems.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed text-center text-xs text-muted-foreground space-y-1">
              <Pill className="w-8 h-8 mx-auto opacity-40" />
              <p className="font-semibold">Farmacinha vazia</p>
              <p>Cadastre Dipirona, Paracetamol, Soro Fisiológico, Antialérgico, Termômetro etc. com validade.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {cabinetItems.map((med) => {
                const exp = getExpiryInfo(med.expiry_date);
                return (
                  <div
                    key={med.id}
                    className={cn(
                      'p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 bg-card',
                      exp.tone === 'expired' && 'border-rose-500/50 bg-rose-500/[0.04]',
                      exp.tone === 'soon' && 'border-amber-500/45 bg-amber-500/[0.04]'
                    )}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold leading-tight">{med.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {med.form_type}{med.quantity_label ? ` • ${med.quantity_label}` : ''} • {med.for_who}
                          </p>
                        </div>
                        <Badge
                          className={cn(
                            'text-[10px] font-bold shrink-0 gap-1',
                            exp.tone === 'expired'
                              ? 'bg-rose-600 text-white'
                              : exp.tone === 'soon'
                                ? 'bg-amber-500 text-amber-950'
                                : exp.tone === 'ok'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                  : 'bg-muted text-muted-foreground'
                          )}
                        >
                          {exp.tone === 'expired' ? <AlertTriangle className="w-3 h-3" /> : exp.tone === 'ok' ? <CheckCircle2 className="w-3 h-3" /> : null}
                          {exp.label}
                        </Badge>
                      </div>
                      {med.location_hint && (
                        <p className="text-[11px] text-muted-foreground">📍 Local: {med.location_hint}</p>
                      )}
                      {med.is_low_stock && (
                        <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-700 dark:text-amber-300">
                          ⚠️ Estoque baixo / Acabando
                        </Badge>
                      )}
                      {med.notes && <p className="text-[11px] text-muted-foreground italic">{med.notes}</p>}
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-2 border-t border-border/60">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] gap-1"
                        onClick={() => sendMedToShoppingMutation.mutate(med.id)}
                      >
                        <ShoppingCart className="w-3 h-3 text-orange-600" /> Comprar
                      </Button>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[11px]"
                          onClick={() => toggleLowStockMutation.mutate({ id: med.id, is_low_stock: !med.is_low_stock })}
                        >
                          {med.is_low_stock ? 'Reposto ✓' : 'Acabando'}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          onClick={() => deleteMedMutation.mutate(med.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Nova Medição */}
      <Dialog open={growthOpen} onOpenChange={setGrowthOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Peso &amp; Altura</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label>Criança *</Label>
              <Input
                value={growthForm.child_name}
                onChange={(e) => setGrowthForm((p) => ({ ...p, child_name: e.target.value }))}
                placeholder="Nome da criança"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Data *</Label>
                <Input
                  type="date"
                  value={growthForm.measured_date}
                  onChange={(e) => setGrowthForm((p) => ({ ...p, measured_date: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Peso (kg)</Label>
                <Input
                  type="number"
                  step="0.05"
                  value={growthForm.weight_kg}
                  onChange={(e) => setGrowthForm((p) => ({ ...p, weight_kg: e.target.value }))}
                  placeholder="Ex: 12.4"
                />
              </div>
              <div className="space-y-1">
                <Label>Altura (cm)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={growthForm.height_cm}
                  onChange={(e) => setGrowthForm((p) => ({ ...p, height_cm: e.target.value }))}
                  placeholder="Ex: 86.5"
                />
              </div>
              <div className="space-y-1">
                <Label>Perím. Cefálico (cm)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={growthForm.head_cm}
                  onChange={(e) => setGrowthForm((p) => ({ ...p, head_cm: e.target.value }))}
                  placeholder="Opcional"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Observação (consulta pediátrica)</Label>
              <Input
                value={growthForm.notes}
                onChange={(e) => setGrowthForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Ex: Consulta de 1 ano — percentil normal"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrowthOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => addGrowthMutation.mutate()}
              disabled={!growthForm.child_name.trim() || addGrowthMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              Salvar Medição
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Novo Remédio */}
      <Dialog open={medOpen} onOpenChange={setMedOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adicionar à Farmacinha de Casa</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label>Nome do Medicamento *</Label>
              <Input
                value={medForm.name}
                onChange={(e) => setMedForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ex: Dipirona Gotas 500mg/mL, Soro Fisiológico..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Formato</Label>
                <Select value={medForm.form_type} onValueChange={(v) => setMedForm((p) => ({ ...p, form_type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MED_FORMS.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Validade</Label>
                <Input
                  type="date"
                  value={medForm.expiry_date}
                  onChange={(e) => setMedForm((p) => ({ ...p, expiry_date: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Para quem</Label>
                <Input
                  value={medForm.for_who}
                  onChange={(e) => setMedForm((p) => ({ ...p, for_who: e.target.value }))}
                  placeholder="Criança / Adultos / Família"
                />
              </div>
              <div className="space-y-1">
                <Label>Quantidade / Frasco</Label>
                <Input
                  value={medForm.quantity_label}
                  onChange={(e) => setMedForm((p) => ({ ...p, quantity_label: e.target.value }))}
                  placeholder="Ex: 1 frasco cheio"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Onde fica guardado</Label>
              <Input
                value={medForm.location_hint}
                onChange={(e) => setMedForm((p) => ({ ...p, location_hint: e.target.value }))}
                placeholder="Ex: Caixa no armário do banheiro"
              />
            </div>
            <div className="space-y-1">
              <Label>Posologia / Observação</Label>
              <Input
                value={medForm.notes}
                onChange={(e) => setMedForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Ex: Pediatra indicou 1 gota/kg em febre > 37,8°C"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMedOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => addMedMutation.mutate()}
              disabled={!medForm.name.trim() || addMedMutation.isPending}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              Guardar na Farmacinha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
