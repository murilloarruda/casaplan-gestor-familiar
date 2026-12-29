import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Stethoscope,
  Droplets,
  AlertTriangle,
  Copy,
  Thermometer,
  Pill,
  PhoneCall,
  Scale,
  CreditCard,
  ShieldAlert,
  MapPin,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { formatChildAge } from '@/lib/vaccines-pni';
import type { HealthProfile, HealthMedication } from '@/lib/health-standards';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface QuickMedicalCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialProfileId?: string;
}

export function QuickMedicalCardModal({
  open,
  onOpenChange,
  initialProfileId,
}: QuickMedicalCardModalProps) {
  const [selectedId, setSelectedId] = useState<string>(initialProfileId || '');

  const { data: profilesData } = useQuery({
    queryKey: ['vaccine-profiles'],
    queryFn: () => api.get<{ profiles: HealthProfile[] }>('/api/vaccines/profiles'),
    enabled: open,
  });

  const profiles = profilesData?.profiles || [];

  useEffect(() => {
    if (!open) return;
    if (initialProfileId && profiles.some((p) => p.id === initialProfileId)) {
      setSelectedId(initialProfileId);
    } else if ((!selectedId || !profiles.some((p) => p.id === selectedId)) && profiles.length > 0) {
      setSelectedId(profiles[0].id);
    }
  }, [open, initialProfileId, profiles, selectedId]);

  const profile = useMemo(
    () => profiles.find((p) => p.id === selectedId) || profiles[0] || null,
    [profiles, selectedId]
  );

  const { data: growthData } = useQuery({
    queryKey: ['growth-logs'],
    queryFn: () => api.get<{ logs: any[] }>('/api/growth'),
    enabled: open,
  });

  const { data: feverData } = useQuery({
    queryKey: ['fever-logs'],
    queryFn: () => api.get<{ logs: any[] }>('/api/fever-logs'),
    enabled: open,
  });

  const { data: medsData } = useQuery({
    queryKey: ['health-medications', profile?.id],
    queryFn: () => api.get<{ medications: HealthMedication[] }>(`/api/health/medications?profile_id=${profile?.id}`),
    enabled: open && Boolean(profile?.id),
  });

  const { data: cabinetData } = useQuery({
    queryKey: ['medicine-cabinet'],
    queryFn: () => api.get<{ items: any[] }>('/api/medicine-cabinet'),
    enabled: open,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ settings: Record<string, string> }>('/api/settings'),
    enabled: open,
  });

  const homeAddress = settingsData?.settings?.home_address || '';

  const latestGrowth = useMemo(() => {
    if (!profile) return null;
    const firstWord = profile.name.trim().toLowerCase().split(' ')[0];
    const logs = (growthData?.logs || []).filter((l: any) => {
      if (l.profile_id && l.profile_id === profile.id) return true;
      const cname = String(l.child_name || '').trim().toLowerCase();
      return cname === profile.name.trim().toLowerCase() || (firstWord && cname.includes(firstWord));
    });
    return logs[0] || null;
  }, [growthData, profile]);

  const recentFevers = useMemo(() => {
    if (!profile) return [];
    const firstWord = profile.name.trim().toLowerCase().split(' ')[0];
    return (feverData?.logs || [])
      .filter((f: any) => {
        const pname = String(f.patient_name || '').trim().toLowerCase();
        return !firstWord || pname.includes(firstWord) || profile.name.toLowerCase().includes(pname);
      })
      .slice(0, 3);
  }, [feverData, profile]);

  const activeMeds = useMemo(
    () => (medsData?.medications || []).filter((m) => m.is_active !== 0),
    [medsData]
  );

  const cabinetItems = (cabinetData?.items || []).slice(0, 8);

  const copyText = (label: string, val: string) => {
    navigator.clipboard.writeText(val);
    toast.success(`${label} copiado!`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Stethoscope className="w-5 h-5 text-rose-600" />
            <span>Ficha Rápida de Consulta &amp; S.O.S.</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Telefones de emergência, endereço e dados clínicos em 1 toque
          </DialogDescription>
        </DialogHeader>

        {/* Emergência 1-toque (192 / 193 / 190) + Endereço da Casa */}
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/[0.06] p-3 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'SAMU', num: '192' },
              { label: 'Bombeiros', num: '193' },
              { label: 'Polícia', num: '190' },
            ].map((em) => (
              <a
                key={em.num}
                href={`tel:${em.num}`}
                className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-xs"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>{em.label} {em.num}</span>
              </a>
            ))}
          </div>
          {homeAddress && (
            <div className="flex items-center justify-between gap-2 text-xs bg-card/90 rounded-xl px-2.5 py-1.5 border">
              <span className="truncate font-medium">
                <MapPin className="w-3.5 h-3.5 text-rose-600 inline mr-1" />
                {homeAddress}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 text-[11px] px-2 shrink-0"
                onClick={() => copyText('Endereço', homeAddress)}
              >
                <Copy className="w-3 h-3" />
              </Button>
            </div>
          )}
        </div>

        {profiles.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Nenhum perfil de saúde cadastrado ainda. Cadastre em Saúde &amp; Vacinas.
          </div>
        ) : (
          <div className="space-y-4 pt-1">
            {/* Seletor rápido de membro */}
            {profiles.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`touch-compact px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      profile?.id === p.id
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-background hover:bg-muted border-border text-foreground'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}

            {profile && (
              <>
                {/* Bloco Principal: Identidade + Sangue + Peso */}
                <div className="p-3.5 rounded-2xl border bg-muted/30 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-black leading-tight">{profile.name}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {profile.birth_date ? `Nasc. ${formatDateBR(profile.birth_date)} • ${formatChildAge(profile.birth_date)}` : 'Data de nascimento não informada'}
                      </p>
                    </div>
                    {profile.blood_type && (
                      <Badge className="bg-rose-600 text-white font-black text-xs gap-1 px-2.5 py-1">
                        <Droplets className="w-3.5 h-3.5" /> {profile.blood_type}
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-background border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                        <Scale className="w-3 h-3 text-teal-600" /> Peso / Altura
                      </p>
                      <p className="font-extrabold text-sm mt-0.5">
                        {latestGrowth?.weight_kg
                          ? `${latestGrowth.weight_kg} kg`
                          : profile.latest_weight_kg
                          ? `${profile.latest_weight_kg} kg`
                          : '—'}
                        {latestGrowth?.height_cm ? ` • ${latestGrowth.height_cm} cm` : ''}
                      </p>
                      {latestGrowth?.measured_at && (
                        <p className="text-[10px] text-muted-foreground">em {formatDateBR(latestGrowth.measured_at)}</p>
                      )}
                    </div>

                    <div className="p-2.5 rounded-xl bg-background border">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                        <Stethoscope className="w-3 h-3 text-sky-600" /> Médico / Pediatra
                      </p>
                      <p className="font-bold text-xs mt-0.5 truncate">
                        {profile.pediatrician_name || 'Não informado'}
                      </p>
                      {profile.emergency_contact && (
                        <a
                          href={`tel:${profile.emergency_contact.replace(/\D/g, '')}`}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-600 hover:underline mt-0.5"
                        >
                          <PhoneCall className="w-3 h-3" /> {profile.emergency_contact}
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Alergias em Destaque */}
                <div
                  className={`p-3 rounded-2xl border flex items-start gap-2.5 ${
                    profile.allergies
                      ? 'bg-rose-500/10 border-rose-500/40 text-rose-900 dark:text-rose-200'
                      : 'bg-emerald-500/5 border-emerald-500/25 text-emerald-900 dark:text-emerald-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-extrabold uppercase tracking-wide text-[11px]">Alergias</p>
                    <p className="font-semibold mt-0.5">
                      {profile.allergies || 'Nenhuma alergia registrada neste perfil.'}
                    </p>
                  </div>
                </div>

                {/* Convênio & SUS com Copiar 1 Toque */}
                {(profile.health_plan || profile.health_plan_card || profile.cns_sus) && (
                  <div className="p-3 rounded-2xl border bg-card space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-indigo-600" /> Convênio &amp; Documentos
                    </p>
                    {profile.health_plan && (
                      <p className="text-xs font-bold">{profile.health_plan}</p>
                    )}
                    {profile.health_plan_card && (
                      <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-muted/40">
                        <div className="min-w-0">
                          <span className="text-[10px] text-muted-foreground block">Carteirinha</span>
                          <span className="text-xs font-mono font-bold truncate block">{profile.health_plan_card}</span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1 shrink-0"
                          onClick={() => copyText('Carteirinha', profile.health_plan_card!)}
                        >
                          <Copy className="w-3 h-3" /> Copiar
                        </Button>
                      </div>
                    )}
                    {profile.cns_sus && (
                      <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-muted/40">
                        <div className="min-w-0">
                          <span className="text-[10px] text-muted-foreground block">Cartão SUS (CNS)</span>
                          <span className="text-xs font-mono font-bold truncate block">{profile.cns_sus}</span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1 shrink-0"
                          onClick={() => copyText('Cartão SUS', profile.cns_sus!)}
                        >
                          <Copy className="w-3 h-3" /> Copiar
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* Febre & Últimas Doses */}
                <div className="p-3 rounded-2xl border bg-card space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Thermometer className="w-3.5 h-3.5 text-pink-600" /> Febre &amp; Últimas Doses
                  </p>
                  {recentFevers.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum registro recente de febre.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {recentFevers.map((f: any) => (
                        <div key={f.id} className="text-xs p-2 rounded-xl bg-muted/30 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-bold">
                              {f.temperature ? `${f.temperature}°C` : 'Medicação'}
                              {f.medication_name ? ` • ${f.medication_name}` : ''}
                            </span>
                            {f.next_dose_at && (
                              <p className="text-[10px] text-pink-600 dark:text-pink-400 font-semibold">
                                Próxima dose: {new Date(f.next_dose_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {f.recorded_at ? new Date(f.recorded_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Medicações em Uso */}
                {activeMeds.length > 0 && (
                  <div className="p-3 rounded-2xl border bg-card space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 text-teal-600" /> Medicações em Uso ({activeMeds.length})
                    </p>
                    <div className="space-y-1.5">
                      {activeMeds.map((m) => (
                        <div key={m.id} className="text-xs p-2 rounded-xl bg-muted/30">
                          <span className="font-bold">{m.name}</span>
                          {m.dose_instruction && <span className="text-muted-foreground"> — {m.dose_instruction}</span>}
                          {m.frequency_label && <span className="text-muted-foreground"> ({m.frequency_label})</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Estoque rápido da Farmacinha (útil na farmácia!) */}
                {cabinetItems.length > 0 && (
                  <div className="p-3 rounded-2xl border bg-card space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 text-rose-600" /> Já temos na Farmacinha de Casa
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {cabinetItems.map((it: any) => (
                        <Badge key={it.id} variant="secondary" className="text-[11px] font-semibold">
                          {it.name}
                          {it.dosage_form ? ` (${it.dosage_form})` : ''}
                          {it.concentration_value
                            ? ` ${it.concentration_value}${it.concentration_unit || 'mg'}/${it.concentration_volume || 'ml'}`
                            : ''}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
