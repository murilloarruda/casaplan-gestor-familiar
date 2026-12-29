import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, PhoneCall, MapPin, Plus, Trash2, Droplets, HeartPulse, Pill, Thermometer } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

const QUICK_EMERGENCY_NUMBERS = [
  { label: 'SAMU', number: '192' },
  { label: 'Bombeiros', number: '193' },
  { label: 'Polícia', number: '190' },
  { label: 'Defesa Civil', number: '199' },
];

export default function EmergencyPage({ embedded = false }: { embedded?: boolean } = {}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    member_name: '',
    blood_type: '',
    allergies: '',
    health_plan_name: '',
    health_plan_number: '',
    emergency_medications: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    notes: '',
  });

  const { data: profilesData } = useQuery({
    queryKey: ['emergency-profiles'],
    queryFn: () => api.get<{ profiles: any[] }>('/api/emergency/profiles'),
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
  });

  const { data: contactsData } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => api.get<{ contacts: any[] }>('/api/contacts'),
  });

  const profiles = profilesData?.profiles || [];
  const settings = settingsData?.settings || {};
  const emergencyContacts = (contactsData?.contacts || []).filter((c) => c.category === 'Emergência' || c.category === 'Saúde');

  const createMutation = useMutation({
    mutationFn: () => api.post('/api/emergency/profiles', form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emergency-profiles'] });
      toast.success('Ficha de emergência salva!');
      setOpen(false);
      setForm({ member_name: '', blood_type: '', allergies: '', health_plan_name: '', health_plan_number: '', emergency_medications: '', emergency_contact_name: '', emergency_contact_phone: '', notes: '' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/emergency/profiles/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['emergency-profiles'] }),
  });

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Cartão de Emergência da Família"
          subtitle="Acesso rápido a fichas médicas, planos de saúde, alergias, endereço e ligações de emergência"
          actions={
            <div className="flex items-center gap-2">
              <Link to="/saude?tab=sintomas">
                <Button variant="outline" size="sm" className="gap-1.5 border-rose-500/40 text-rose-600 hover:bg-rose-500/10">
                  <Thermometer className="w-4 h-4" />
                  <span className="hidden sm:inline">Diário de Febre</span>
                </Button>
              </Link>
              <Button size="sm" onClick={() => setOpen(true)} className="bg-rose-600 hover:bg-rose-700 text-white gap-1.5">
                <Plus className="w-4 h-4" /> Adicionar Ficha
              </Button>
            </div>
          }
        />
      ) : (
        <div className="flex justify-end mb-4">
          <Button size="sm" onClick={() => setOpen(true)} className="bg-rose-600 hover:bg-rose-700 text-white gap-1.5">
            <Plus className="w-4 h-4" /> Adicionar Ficha Médica
          </Button>
        </div>
      )}

      <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-6'}>
        {/* Ligação 1-Toque + Endereço da Casa */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="border-rose-500/30 bg-rose-500/5">
            <CardHeader className="pb-2.5">
              <CardTitle className="text-base flex items-center gap-2 text-rose-700 dark:text-rose-400">
                <ShieldAlert className="w-5 h-5" /> Emergência Nacional (1 toque)
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_EMERGENCY_NUMBERS.map((n) => (
                <a
                  key={n.number}
                  href={`tel:${n.number}`}
                  className="p-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-center transition-colors"
                >
                  <p className="text-lg font-bold leading-none">{n.number}</p>
                  <p className="text-[11px] opacity-90 mt-1">{n.label}</p>
                </a>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2.5">
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="w-4 h-4 text-teal-600" /> Endereço da Residência
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              {settings.home_address ? (
                <>
                  <p className="font-semibold">{settings.home_address}</p>
                  {settings.home_reference && <p className="text-xs text-muted-foreground">Referência / Portaria: {settings.home_reference}</p>}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Configure o endereço completo da casa em <strong>Configurações</strong> para exibir aqui em emergências.</p>
              )}
              {emergencyContacts.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {emergencyContacts.map((c) => (
                    <a key={c.id} href={`tel:${String(c.phone).replace(/\D/g, '')}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-600/10 text-teal-700 dark:text-teal-300 text-xs font-medium">
                      <PhoneCall className="w-3 h-3" /> {c.name} ({c.phone})
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Fichas Médicas dos Membros */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {profiles.length === 0 ? (
            <Card className="col-span-full">
              <CardContent className="p-10 text-center text-sm text-muted-foreground">
                Cadastre as fichas médicas dos membros da família (tipo sanguíneo, alergias, plano de saúde e contato de emergência).
              </CardContent>
            </Card>
          ) : (
            profiles.map((p) => (
              <Card key={p.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-base">{p.member_name}</h3>
                      {p.blood_type && (
                        <Badge variant="destructive" className="mt-1 gap-1 text-xs">
                          <Droplets className="w-3 h-3" /> Tipo {p.blood_type}
                        </Badge>
                      )}
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteMutation.mutate(p.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {p.allergies && (
                      <p className="p-2 rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300 font-medium">
                        ⚠️ Alergias: {p.allergies}
                      </p>
                    )}
                    {p.health_plan_name && (
                      <p className="flex items-center gap-1.5">
                        <HeartPulse className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span><strong>Plano:</strong> {p.health_plan_name} {p.health_plan_number ? `• Nº ${p.health_plan_number}` : ''}</span>
                      </p>
                    )}
                    {p.emergency_medications && (
                      <p className="flex items-center gap-1.5">
                        <Pill className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span><strong>Medicações:</strong> {p.emergency_medications}</span>
                      </p>
                    )}
                    {p.emergency_contact_phone && (
                      <a
                        href={`tel:${String(p.emergency_contact_phone).replace(/\D/g, '')}`}
                        className="mt-2 flex items-center justify-center gap-2 p-2 rounded-lg bg-teal-600/10 text-teal-700 dark:text-teal-300 font-semibold"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        Ligar: {p.emergency_contact_name || 'Contato'} ({p.emergency_contact_phone})
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Modal Ficha */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Ficha de Emergência</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }} className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <Label>Nome do Membro</Label>
                <Input value={form.member_name} onChange={(e) => setForm({ ...form, member_name: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label>Tipo Sanguíneo</Label>
                <Input value={form.blood_type} onChange={(e) => setForm({ ...form, blood_type: e.target.value })} placeholder="Ex: O+" />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Alergias Conhecidas</Label>
              <Input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="Ex: Dipirona, Penicilina, Amendoim (ou Nenhuma)" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Plano de Saúde</Label>
                <Input value={form.health_plan_name} onChange={(e) => setForm({ ...form, health_plan_name: e.target.value })} placeholder="Ex: Unimed, Bradesco" />
              </div>
              <div className="space-y-1">
                <Label>Nº da Carteirinha</Label>
                <Input value={form.health_plan_number} onChange={(e) => setForm({ ...form, health_plan_number: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Medicações de Uso Contínuo</Label>
              <Input value={form.emergency_medications} onChange={(e) => setForm({ ...form, emergency_medications: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Contato de Emergência</Label>
                <Input value={form.emergency_contact_name} onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })} placeholder="Ex: Avó Maria / Pediatra" />
              </div>
              <div className="space-y-1">
                <Label>Telefone</Label>
                <Input value={form.emergency_contact_phone} onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-rose-600 hover:bg-rose-700 text-white">Salvar Ficha</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
