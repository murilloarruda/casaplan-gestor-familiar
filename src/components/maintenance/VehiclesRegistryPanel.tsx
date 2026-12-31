import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Car, Plus, Pencil, Trash2, ShieldCheck, Fuel, Gauge, FileText, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface FamilyVehicle {
  id: string;
  name: string;
  brand_model: string | null;
  plate: string | null;
  year_model: string | null;
  color: string | null;
  fuel_type: string | null;
  current_km: number | null;
  renavam: string | null;
  chassi: string | null;
  insurance_company: string | null;
  insurance_policy: string | null;
  insurance_expires_at: string | null;
  licensing_month: string | null;
  notes: string | null;
}

const EMPTY_FORM = {
  name: '',
  brand_model: '',
  plate: '',
  year_model: '',
  color: '',
  fuel_type: 'Flex',
  current_km: '',
  renavam: '',
  chassi: '',
  insurance_company: '',
  insurance_policy: '',
  insurance_expires_at: '',
  licensing_month: '',
  notes: '',
};

export function VehiclesRegistryPanel() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyVehicle | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const { data, isLoading } = useQuery({
    queryKey: ['maintenance-vehicles'],
    queryFn: () => api.get<{ vehicles: FamilyVehicle[] }>('/api/maintenance/vehicles'),
  });

  const vehicles = data?.vehicles || [];

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? api.put(`/api/maintenance/vehicles/${editing.id}`, form)
        : api.post('/api/maintenance/vehicles', form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-vehicles'] });
      setModalOpen(false);
      setEditing(null);
      toast.success(editing ? 'Veículo atualizado!' : 'Veículo cadastrado!');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar veículo.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/maintenance/vehicles/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-vehicles'] });
      toast.success('Veículo removido.');
    },
  });

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (v: FamilyVehicle) => {
    setEditing(v);
    setForm({
      name: v.name || '',
      brand_model: v.brand_model || '',
      plate: v.plate || '',
      year_model: v.year_model || '',
      color: v.color || '',
      fuel_type: v.fuel_type || 'Flex',
      current_km: v.current_km !== null && v.current_km !== undefined ? String(v.current_km) : '',
      renavam: v.renavam || '',
      chassi: v.chassi || '',
      insurance_company: v.insurance_company || '',
      insurance_policy: v.insurance_policy || '',
      insurance_expires_at: v.insurance_expires_at ? String(v.insurance_expires_at).slice(0, 10) : '',
      licensing_month: v.licensing_month || '',
      notes: v.notes || '',
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <Car className="w-5 h-5 text-amber-600" /> Cadastro de Veículos da Família
          </h2>
          <p className="text-xs text-muted-foreground">
            Placa, Renavam, Chassi, quilometragem atual, dados do seguro e licenciamento.
          </p>
        </div>
        <Button onClick={openNew} size="sm" className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5">
          <Plus className="w-4 h-4" /> Novo Veículo
        </Button>
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-xs text-muted-foreground">Carregando veículos...</div>
      ) : vehicles.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-2">
            <Car className="w-9 h-9 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Nenhum veículo cadastrado ainda.</p>
            <p className="text-xs text-muted-foreground">
              Cadastre os carros ou motos da casa para ter placa, Renavam, seguro e KM sempre à mão.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {vehicles.map((v) => (
            <Card key={v.id} className="border-b-[3px]">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Car className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-extrabold text-sm truncate">{v.name}</h3>
                        {v.plate && (
                          <Badge variant="outline" className="font-mono text-[11px] uppercase">
                            {v.plate}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {[v.brand_model, v.year_model, v.color].filter(Boolean).join(' • ') || 'Sem modelo informado'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(v)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      onClick={async () => {
                        if (await confirmDialog({ title: `Remover "${v.name}"?`, confirmText: 'Excluir', variant: 'destructive' })) {
                          deleteMutation.mutate(v.id);
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t text-xs">
                  {v.current_km !== null && (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Gauge className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="font-semibold text-foreground">{Number(v.current_km).toLocaleString('pt-BR')} km</span>
                    </div>
                  )}
                  {v.fuel_type && (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Fuel className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>{v.fuel_type}</span>
                    </div>
                  )}
                  {v.licensing_month && (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Licenc.: {v.licensing_month}</span>
                    </div>
                  )}
                </div>

                {(v.renavam || v.chassi || v.insurance_company) && (
                  <div className="p-2.5 rounded-xl bg-muted/40 border text-[11px] space-y-1">
                    {(v.renavam || v.chassi) && (
                      <p className="text-muted-foreground font-mono">
                        {v.renavam ? `Renavam: ${v.renavam}` : ''}
                        {v.renavam && v.chassi ? ' • ' : ''}
                        {v.chassi ? `Chassi: ${v.chassi}` : ''}
                      </p>
                    )}
                    {v.insurance_company && (
                      <p className="flex items-center gap-1.5 text-foreground font-medium">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Seguro: {v.insurance_company}
                          {v.insurance_policy ? ` (Apólice ${v.insurance_policy})` : ''}
                          {v.insurance_expires_at ? ` • Vence ${formatDateBR(v.insurance_expires_at)}` : ''}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {v.notes && <p className="text-xs text-muted-foreground">{v.notes}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Criar / Editar Veículo */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Car className="w-5 h-5 text-amber-600" />
              {editing ? 'Editar Veículo' : 'Cadastrar Veículo'}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Nome / Apelido *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Carro da Família, Compass"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Marca / Modelo</Label>
                <Input
                  value={form.brand_model}
                  onChange={(e) => setForm({ ...form, brand_model: e.target.value })}
                  placeholder="Ex: Jeep Compass Longitude"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label>Placa</Label>
                <Input
                  value={form.plate}
                  onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })}
                  placeholder="ABC1D23"
                />
              </div>
              <div className="space-y-1">
                <Label>Ano / Modelo</Label>
                <Input
                  value={form.year_model}
                  onChange={(e) => setForm({ ...form, year_model: e.target.value })}
                  placeholder="2023/2024"
                />
              </div>
              <div className="space-y-1">
                <Label>Cor</Label>
                <Input
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  placeholder="Prata"
                />
              </div>
              <div className="space-y-1">
                <Label>Combustível</Label>
                <Select value={form.fuel_type} onValueChange={(v) => setForm({ ...form, fuel_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Flex">Flex</SelectItem>
                    <SelectItem value="Gasolina">Gasolina</SelectItem>
                    <SelectItem value="Etanol">Etanol</SelectItem>
                    <SelectItem value="Diesel">Diesel</SelectItem>
                    <SelectItem value="Híbrido">Híbrido</SelectItem>
                    <SelectItem value="Elétrico">Elétrico</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>KM Atual</Label>
                <Input
                  type="number"
                  value={form.current_km}
                  onChange={(e) => setForm({ ...form, current_km: e.target.value })}
                  placeholder="45000"
                />
              </div>
              <div className="space-y-1">
                <Label>Renavam</Label>
                <Input
                  value={form.renavam}
                  onChange={(e) => setForm({ ...form, renavam: e.target.value })}
                  placeholder="00000000000"
                />
              </div>
              <div className="space-y-1">
                <Label>Chassi</Label>
                <Input
                  value={form.chassi}
                  onChange={(e) => setForm({ ...form, chassi: e.target.value.toUpperCase() })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Seguradora</Label>
                <Input
                  value={form.insurance_company}
                  onChange={(e) => setForm({ ...form, insurance_company: e.target.value })}
                  placeholder="Ex: Porto Seguro"
                />
              </div>
              <div className="space-y-1">
                <Label>Vencimento Seguro</Label>
                <Input
                  type="date"
                  value={form.insurance_expires_at}
                  onChange={(e) => setForm({ ...form, insurance_expires_at: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Mês Licenc. / IPVA</Label>
                <Input
                  value={form.licensing_month}
                  onChange={(e) => setForm({ ...form, licensing_month: e.target.value })}
                  placeholder="Ex: Agosto"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Nº da Apólice</Label>
                <Input
                  value={form.insurance_policy}
                  onChange={(e) => setForm({ ...form, insurance_policy: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Observações</Label>
                <Textarea
                  rows={1}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Tag pedágio, calibragem pneu..."
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5">
                {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Salvar Veículo
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
