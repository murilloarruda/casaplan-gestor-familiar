import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Thermometer,
  Pill,
  Plus,
  Trash2,
  Copy,
  Clock,
  Zap,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTimeBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ConfirmDialog';
import type { HealthProfile, HealthMedication } from '@/lib/health-standards';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

const QUICK_MEDS = ['Dipirona', 'Paracetamol', 'Ibuprofeno', 'Antialérgico'];
const QUICK_INTERVALS = [4, 6, 8, 12];

function getLocalDateTimeValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${mi}`;
}

function detectIntervalHours(freqLabel?: string | null): string {
  if (!freqLabel) return '6';
  const m = freqLabel.match(/(\d+)\s*[/h]/i);
  if (m && ['4', '6', '8', '12', '24'].includes(m[1])) return m[1];
  return '6';
}

interface FeverLog {
  id: string;
  patient_name: string;
  measured_at: string;
  temperature: number | null;
  medication_name: string | null;
  medication_dose: string | null;
  interval_hours: number | null;
  next_dose_at: string | null;
  symptoms: string | null;
  notes: string | null;
}

export function HealthFeverTracker({
  profile,
  prescribedGuides = [],
}: {
  profile: HealthProfile;
  prescribedGuides?: HealthMedication[];
}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [showAllFamily, setShowAllFamily] = useState(false);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    measured_at: getLocalDateTimeValue(),
    temperature: '',
    medication_name: '',
    medication_dose: '',
    interval_hours: '6',
    symptoms: '',
    notes: '',
  });

  const { data } = useQuery({
    queryKey: ['fever-logs'],
    queryFn: () => api.get<{ logs: FeverLog[] }>('/api/fever-logs'),
    refetchInterval: 60_000,
  });

  const allLogs = data?.logs || [];
  const filteredLogs = useMemo(() => {
    if (showAllFamily) return allLogs;
    const target = profile.name.trim().toLowerCase();
    return allLogs.filter((l) => l.patient_name.trim().toLowerCase() === target);
  }, [allLogs, profile.name, showAllFamily]);

  const latestActiveDose = useMemo(() => {
    const myLogs = allLogs.filter(
      (l) => l.patient_name.trim().toLowerCase() === profile.name.trim().toLowerCase() && l.next_dose_at
    );
    if (myLogs.length === 0) return null;
    const latest = myLogs[0];
    const nextMs = new Date(String(latest.next_dose_at).replace(' ', 'T')).getTime();
    // Mostra destaque se a dose foi nas últimas 24h
    const measuredMs = new Date(String(latest.measured_at).replace(' ', 'T')).getTime();
    if (Date.now() - measuredMs > 24 * 3600_000) return null;
    return { ...latest, isReady: Date.now() >= nextMs };
  }, [allLogs, profile.name]);

  const openNewEntry = (preset?: { name: string; dose?: string; interval?: string }) => {
    setForm({
      measured_at: getLocalDateTimeValue(),
      temperature: '',
      medication_name: preset?.name || '',
      medication_dose: preset?.dose || '',
      interval_hours: preset?.interval || '6',
      symptoms: '',
      notes: '',
    });
    setOpen(true);
  };

  const addMutation = useMutation({
    mutationFn: () =>
      api.post('/api/fever-logs', {
        patient_name: profile.name,
        measured_at: form.measured_at,
        temperature: form.temperature ? Number(String(form.temperature).replace(',', '.')) : null,
        medication_name: form.medication_name || null,
        medication_dose: form.medication_dose || null,
        interval_hours: form.medication_name ? Number(form.interval_hours || 6) : null,
        symptoms: form.symptoms || null,
        notes: form.notes || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fever-logs'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success(`Registro salvo no Diário de Febre de ${profile.name}!`);
      setOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/fever-logs/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fever-logs'] });
      queryClient.invalidateQueries({ queryKey: ['health-dashboard-pulse'] });
      toast.success('Registro removido.');
    },
  });

  const copyReport = () => {
    if (filteredLogs.length === 0) {
      toast.info('Nenhum registro para copiar.');
      return;
    }
    const lines = [`🤒 *Diário de Febre & Doses — ${showAllFamily ? 'Família' : profile.name}*`, ''];
    for (const l of filteredLogs.slice(0, 25)) {
      const parts = [
        `• ${formatDateTimeBR(l.measured_at)}${showAllFamily ? ` (${l.patient_name})` : ''}`,
      ];
      if (l.temperature !== null) parts.push(`Temp: ${Number(l.temperature).toFixed(1)}°C`);
      if (l.medication_name) {
        parts.push(`Remédio: ${l.medication_name}${l.medication_dose ? ` (${l.medication_dose})` : ''}`);
      }
      if (l.symptoms) parts.push(`Sintomas: ${l.symptoms}`);
      lines.push(parts.join(' | '));
    }
    navigator.clipboard.writeText(lines.join('\n'));
    toast.success('Relatório de febre copiado para enviar ao médico / WhatsApp!');
  };

  return (
    <Card className="border-b-[3px] border-rose-500/25">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Thermometer className="w-5 h-5 text-rose-600" />
            Diário de Febre &amp; Doses Agudas — {profile.name}
          </CardTitle>
          <CardDescription>
            Registre temperatura e antitérmico administrado — o CasaPlan calcula a próxima janela e avisa no WhatsApp
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filteredLogs.length > 0 && (
            <Button size="sm" variant="outline" onClick={copyReport} className="h-8 text-xs gap-1.5 font-bold">
              <Copy className="w-3.5 h-3.5" /> Copiar p/ Médico
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => openNewEntry()}
            className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5 font-bold"
          >
            <Plus className="w-3.5 h-3.5" /> Registrar Febre / Dose
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5">
        {/* BANNER DE PRÓXIMA DOSE ATIVA NAS ÚLTIMAS 24H */}
        {latestActiveDose && (
          <div
            className={cn(
              'p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs',
              latestActiveDose.isReady
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-900 dark:text-amber-200'
            )}
          >
            <div className="flex items-center gap-2 font-bold">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                Última dose: <strong>{latestActiveDose.medication_name}</strong>
                {latestActiveDose.medication_dose ? ` (${latestActiveDose.medication_dose})` : ''} •{' '}
                {latestActiveDose.isReady ? 'Janela liberada se houver febre' : `Próxima janela: ${formatDateTimeBR(latestActiveDose.next_dose_at!)}`}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[11px] font-bold"
              onClick={() =>
                openNewEntry({
                  name: latestActiveDose.medication_name || '',
                  dose: latestActiveDose.medication_dose || '',
                  interval: String(latestActiveDose.interval_hours || 6),
                })
              }
            >
              Repetir Dose Agora
            </Button>
          </div>
        )}

        {/* ATALHOS EM 1 CLIQUE A PARTIR DA TABELA DE DOSES PRESCRITAS */}
        {prescribedGuides.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" /> Administrar direto da Tabela Prescrita de {profile.name}:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {prescribedGuides.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() =>
                    openNewEntry({
                      name: g.name,
                      dose: g.dose_instruction,
                      interval: detectIntervalHours(g.frequency_label),
                    })
                  }
                  className="px-2.5 py-1.5 rounded-xl border bg-cyan-500/[0.06] hover:bg-cyan-500/15 border-cyan-500/25 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Pill className="w-3.5 h-3.5 text-cyan-600" />
                  <span>{g.name}</span>
                  <span className="text-teal-700 dark:text-teal-300 font-black">({g.dose_instruction})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* FILTRO MEMBRO VS FAMÍLIA TODA */}
        {allLogs.length > filteredLogs.length && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAllFamily((v) => !v)}
              className="text-[11px] font-bold text-teal-600 hover:underline cursor-pointer"
            >
              {showAllFamily ? `Mostrar apenas ${profile.name}` : `Ver registros de toda a família (${allLogs.length})`}
            </button>
          </div>
        )}

        {/* LISTA DE REGISTROS */}
        {filteredLogs.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground">
            Nenhum episódio recente de febre registrado para <strong>{profile.name}</strong>.
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border overflow-hidden">
            {filteredLogs.slice(0, 15).map((l) => {
              const highFever = l.temperature !== null && Number(l.temperature) >= 37.8;
              return (
                <div key={l.id} className="p-3 flex items-start justify-between gap-3 bg-card text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold tabular-nums">{formatDateTimeBR(l.measured_at)}</span>
                      {showAllFamily && (
                        <Badge variant="secondary" className="text-[10px] font-bold">
                          {l.patient_name}
                        </Badge>
                      )}
                      {l.temperature !== null && (
                        <Badge
                          className={cn(
                            'text-[11px] font-black border',
                            highFever
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          )}
                        >
                          🌡️ {Number(l.temperature).toFixed(1)}°C
                        </Badge>
                      )}
                      {l.medication_name && (
                        <Badge variant="outline" className="text-[11px] gap-1 font-bold">
                          <Pill className="w-3 h-3 text-rose-600" />
                          {l.medication_name} {l.medication_dose ? `(${l.medication_dose})` : ''}
                        </Badge>
                      )}
                    </div>
                    {l.next_dose_at && (
                      <p className="text-[11px] text-teal-700 dark:text-teal-300 font-semibold">
                        ⏰ Próxima dose ({l.interval_hours}h): {formatDateTimeBR(l.next_dose_at)}
                      </p>
                    )}
                    {l.symptoms && <p className="text-[11px] text-muted-foreground">Sintomas: {l.symptoms}</p>}
                    {l.notes && <p className="text-[11px] text-muted-foreground italic">{l.notes}</p>}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive shrink-0"
                    onClick={async () => {
                      const ok = await confirmDialog({
                        title: 'Excluir registro de febre?',
                        description: 'Este horário de temperatura/medicação será removido do diário.',
                        confirmText: 'Excluir',
                        variant: 'destructive',
                      });
                      if (ok) deleteMutation.mutate(l.id);
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* MODAL NOVO REGISTRO DE FEBRE */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Thermometer className="w-5 h-5 text-rose-600" />
              Registrar Temperatura / Dose — {profile.name}
            </DialogTitle>
            <DialogDescription>
              Ao informar o medicamento e o intervalo, você receberá aviso automático no WhatsApp quando chegar o horário da próxima dose.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Data e Hora</Label>
                <Input
                  type="datetime-local"
                  value={form.measured_at}
                  onChange={(e) => setForm((p) => ({ ...p, measured_at: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Temperatura (°C)</Label>
                <Input
                  placeholder="Ex: 38,4"
                  value={form.temperature}
                  onChange={(e) => setForm((p) => ({ ...p, temperature: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <Label>Medicamento administrado (opcional)</Label>
              <Input
                placeholder="Ex: Dipirona, Paracetamol..."
                value={form.medication_name}
                onChange={(e) => setForm((p) => ({ ...p, medication_name: e.target.value }))}
              />
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {prescribedGuides.length > 0
                  ? prescribedGuides.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            medication_name: g.name,
                            medication_dose: g.dose_instruction,
                            interval_hours: detectIntervalHours(g.frequency_label),
                          }))
                        }
                        className="px-2 py-0.5 rounded-lg border bg-cyan-500/10 text-[11px] font-bold cursor-pointer hover:bg-cyan-500/20"
                      >
                        {g.name} ({g.dose_instruction})
                      </button>
                    ))
                  : QUICK_MEDS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, medication_name: m }))}
                        className="px-2 py-0.5 rounded-lg border bg-muted text-[11px] font-semibold cursor-pointer hover:bg-muted/80"
                      >
                        {m}
                      </button>
                    ))}
              </div>
            </div>

            {form.medication_name.trim() && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Dose dada</Label>
                  <Input
                    placeholder="Ex: 15 gotas, 5 mL, 1 comp"
                    value={form.medication_dose}
                    onChange={(e) => setForm((p) => ({ ...p, medication_dose: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Intervalo p/ próx. dose</Label>
                  <div className="flex gap-1 mt-1">
                    {QUICK_INTERVALS.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, interval_hours: String(h) }))}
                        className={cn(
                          'flex-1 py-1.5 rounded-lg border text-xs font-bold cursor-pointer',
                          form.interval_hours === String(h)
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-card hover:bg-muted'
                        )}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div>
              <Label>Sintomas / Observação</Label>
              <Input
                placeholder="Ex: Coriza, dor de garganta, prostração..."
                value={form.symptoms}
                onChange={(e) => setForm((p) => ({ ...p, symptoms: e.target.value }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              disabled={addMutation.isPending || (!form.temperature.trim() && !form.medication_name.trim())}
              onClick={() => addMutation.mutate()}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              Salvar no Diário
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
