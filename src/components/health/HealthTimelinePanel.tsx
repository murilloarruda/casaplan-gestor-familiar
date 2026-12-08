import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Search,
  Upload,
  FileText,
  ExternalLink,
  CalendarDays,
  Stethoscope,
  Pill,
  Clock,
  Pencil,
  Receipt,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  TIMELINE_EVENT_META,
  type HealthProfile,
  type TimelineEvent,
  type HealthExam,
} from '@/lib/health-standards';
import type { VaccineDoseRecord } from '@/lib/vaccines-pni';
import { useConfirm } from '@/components/ConfirmDialog';
import { HealthReimbursementDialog, type ReimbursementSeed } from '@/components/health/HealthReimbursementDialog';

interface UnifiedEntry {
  id: string;
  source: 'timeline' | 'exam' | 'vaccine';
  type: string;
  title: string;
  date: string;
  endDate?: string | null;
  place?: string | null;
  doctor?: string | null;
  symptoms?: string | null;
  outcome?: string | null;
  meds?: string | null;
  followUp?: string | null;
  attachmentUrl?: string | null;
  notes?: string | null;
}

export function HealthTimelinePanel({ profile }: { profile: HealthProfile }) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [filterType, setFilterType] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reimbSeed, setReimbSeed] = useState<ReimbursementSeed | null>(null);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    event_type: 'illness' as TimelineEvent['event_type'],
    title: '',
    event_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    specialty_or_place: '',
    doctor_name: profile.pediatrician_name || '',
    symptoms: '',
    diagnosis_or_outcome: '',
    medications_used: '',
    follow_up_date: '',
    attachment_url: '',
    notes: '',
  });

  const { data: tlData } = useQuery({
    queryKey: ['health-timeline', profile.id],
    queryFn: () => api.get<{ events: TimelineEvent[] }>(`/api/health/timeline?profile_id=${profile.id}`),
  });
  const { data: examsData } = useQuery({
    queryKey: ['health-exams', profile.id],
    queryFn: () => api.get<{ exams: HealthExam[] }>(`/api/health/exams?profile_id=${profile.id}`),
  });
  const { data: dosesData } = useQuery({
    queryKey: ['vaccine-doses', profile.id],
    queryFn: () => api.get<{ doses: VaccineDoseRecord[] }>(`/api/vaccines/doses?profile_id=${profile.id}`),
  });

  const unifiedEntries = useMemo<UnifiedEntry[]>(() => {
    const list: UnifiedEntry[] = [];

    for (const e of tlData?.events || []) {
      list.push({
        id: e.id,
        source: 'timeline',
        type: e.event_type,
        title: e.title,
        date: e.event_date,
        endDate: e.end_date,
        place: e.specialty_or_place,
        doctor: e.doctor_name,
        symptoms: e.symptoms,
        outcome: e.diagnosis_or_outcome,
        meds: e.medications_used,
        followUp: e.follow_up_date,
        attachmentUrl: e.attachment_url,
        notes: e.notes,
      });
    }

    for (const ex of examsData?.exams || []) {
      list.push({
        id: `exam-${ex.id}`,
        source: 'exam',
        type: 'exam',
        title: `Exame: ${ex.exam_name}`,
        date: ex.exam_date,
        place: ex.lab_or_clinic || ex.category,
        doctor: ex.doctor_name,
        outcome: ex.result_summary,
        attachmentUrl: ex.attachment_url,
      });
    }

    for (const v of dosesData?.doses || []) {
      list.push({
        id: `vac-${v.id}`,
        source: 'vaccine',
        type: 'vaccine',
        title: `Vacina: ${v.vaccine_name} (${v.dose_label})`,
        date: v.applied_date,
        place: v.location_name || (v.network_type === 'private' ? 'Rede Privada' : 'SUS'),
        notes: [v.lot_number ? `Lote ${v.lot_number}` : '', v.reactions && v.reactions !== 'Sem reações' ? `Reação: ${v.reactions}` : '']
          .filter(Boolean)
          .join(' • ') || null,
        attachmentUrl: v.attachment_url,
      });
    }

    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [tlData, examsData, dosesData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedEntries.filter((e) => {
      if (filterType !== 'all' && e.type !== filterType) return false;
      if (!q) return true;
      return [e.title, e.place, e.doctor, e.symptoms, e.outcome, e.meds, e.notes]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [unifiedEntries, filterType, search]);

  const handleUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post<{ url: string }>('/api/uploads', fd);
      setForm((p) => ({ ...p, attachment_url: res.url }));
      toast.success('Arquivo/receita anexado!');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      event_type: 'illness',
      title: '',
      event_date: new Date().toISOString().slice(0, 10),
      end_date: '',
      specialty_or_place: '',
      doctor_name: profile.pediatrician_name || '',
      symptoms: '',
      diagnosis_or_outcome: '',
      medications_used: '',
      follow_up_date: '',
      attachment_url: '',
      notes: '',
    });
  };

  const openEditEvent = (id: string) => {
    const raw = (tlData?.events || []).find((e) => e.id === id);
    if (!raw) return;
    setEditingId(raw.id);
    setForm({
      event_type: raw.event_type,
      title: raw.title,
      event_date: raw.event_date,
      end_date: raw.end_date || '',
      specialty_or_place: raw.specialty_or_place || '',
      doctor_name: raw.doctor_name || '',
      symptoms: raw.symptoms || '',
      diagnosis_or_outcome: raw.diagnosis_or_outcome || '',
      medications_used: raw.medications_used || '',
      follow_up_date: raw.follow_up_date || '',
      attachment_url: raw.attachment_url || '',
      notes: raw.notes || '',
    });
    setOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      editingId
        ? api.put(`/api/health/timeline/${editingId}`, form)
        : api.post('/api/health/timeline', { ...form, profile_id: profile.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-timeline', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-dashboard'] });
      toast.success(editingId ? 'Episódio atualizado!' : 'Episódio salvo na Linha do Tempo!');
      setOpen(false);
      resetForm();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/timeline/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-timeline', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success('Registro removido.');
    },
  });

  return (
    <div className="space-y-4">
      {/* Barra de Busca, Filtros e Novo Episódio */}
      <Card>
        <CardContent className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar episódio, doença, antibiótico, médico, hospital..."
              className="pl-9 h-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `Tudo (${unifiedEntries.length})` },
              { id: 'illness', label: '🤒 Doenças' },
              { id: 'consultation', label: '🩺 Consultas' },
              { id: 'hospitalization', label: '🏥 Internações' },
              { id: 'er_visit', label: '🚑 PS' },
              { id: 'exam', label: '📄 Exames' },
              { id: 'vaccine', label: '💉 Vacinas' },
              ...(profile.profile_type === 'child'
                ? [{ id: 'milestone', label: '🌟 Marcos' }, { id: 'allergy_reaction', label: '⚠️ Reações' }]
                : []),
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id)}
                className={cn(
                  'px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer',
                  filterType === f.id
                    ? 'bg-teal-600 text-white border-teal-700'
                    : 'bg-background text-muted-foreground hover:text-foreground border-border'
                )}
              >
                {f.label}
              </button>
            ))}

            <Button
              size="sm"
              onClick={() => { resetForm(); setOpen(true); }}
              className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 h-8 text-xs font-bold ml-auto"
            >
              <Plus className="w-3.5 h-3.5" /> Registrar Episódio
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Feed Cronológico Vertical */}
      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-2">
            <Clock className="w-10 h-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Linha do tempo pronta para registrar o histórico de {profile.name}</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Registre doenças, consultas, receitas, internações, pronto-socorro, reações alimentares e marcos. Exames e vacinas aparecem aqui automaticamente!
            </p>
            <Button size="sm" onClick={() => setOpen(true)} className="mt-2 bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
              <Plus className="w-4 h-4" /> Adicionar Primeiro Registro
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="relative pl-6 sm:pl-8 space-y-3.5 before:content-[''] before:absolute before:left-2.5 sm:before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
          {filtered.map((item) => {
            const meta = TIMELINE_EVENT_META[item.type] || TIMELINE_EVENT_META.other;
            return (
              <div key={item.id} className="relative">
                <span
                  className="absolute -left-6 sm:-left-8 top-4 w-5 h-5 rounded-full border-2 border-background flex items-center justify-center text-[10px] shadow-xs"
                  style={{ backgroundColor: meta.color }}
                />

                <Card className="border-b-[3px] overflow-hidden">
                  <CardContent className="p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge className={cn('text-[10px] font-bold border', meta.badgeClass)}>
                            {meta.emoji} {meta.label}
                          </Badge>
                          <span className="text-xs font-extrabold tabular-nums text-foreground flex items-center gap-1">
                            <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
                            {formatDateBR(item.date)}
                            {item.endDate ? ` até ${formatDateBR(item.endDate)}` : ''}
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-extrabold text-foreground leading-snug">
                          {item.title}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1">
                        {item.attachmentUrl && (
                          <a
                            href={item.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 text-xs font-bold"
                          >
                            <FileText className="w-3.5 h-3.5" /> Anexo <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {item.source === 'timeline' && (
                          <>
                            {['consultation', 'er_visit', 'hospitalization', 'surgery'].includes(item.type) && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-teal-600"
                                title="Solicitar reembolso ao convênio"
                                onClick={() =>
                                  setReimbSeed({
                                    patient_name: profile.name,
                                    provider_name: profile.health_plan || 'Plano de Saúde',
                                    procedure_title: item.title,
                                    service_date: item.date,
                                    notes: [item.doctor, item.place].filter(Boolean).join(' • ') || undefined,
                                  })
                                }
                              >
                                <Receipt className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              title="Editar episódio"
                              onClick={() => openEditEvent(item.id)}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-destructive"
                              onClick={async () => {
                                const ok = await confirmDialog({
                                  title: 'Excluir registro da Linha do Tempo?',
                                  description: `Remover "${item.title}" do histórico de ${profile.name}?`,
                                  confirmText: 'Excluir',
                                  variant: 'destructive',
                                });
                                if (ok) deleteMutation.mutate(item.id);
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {item.place && <span>🏥 <strong>Local/Esp.:</strong> {item.place}</span>}
                      {item.doctor && (
                        <span className="inline-flex items-center gap-1">
                          <Stethoscope className="w-3.5 h-3.5" /> <strong>Médico:</strong> {item.doctor}
                        </span>
                      )}
                      {item.followUp && (
                        <span className="text-teal-700 dark:text-teal-400 font-semibold">
                          📅 Retorno: {formatDateBR(item.followUp)} (sincronizado na Agenda)
                        </span>
                      )}
                    </div>

                    {item.symptoms && (
                      <p className="text-xs bg-muted/40 rounded-lg px-2.5 py-1.5">
                        <strong>Sintomas:</strong> {item.symptoms}
                      </p>
                    )}
                    {item.outcome && (
                      <p className="text-xs bg-teal-500/[0.06] rounded-lg px-2.5 py-1.5">
                        <strong>Diagnóstico / Conduta:</strong> {item.outcome}
                      </p>
                    )}
                    {item.meds && (
                      <p className="text-xs flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-medium">
                        <Pill className="w-3.5 h-3.5 shrink-0" />
                        <span><strong>Medicações usadas:</strong> {item.meds}</span>
                      </p>
                    )}
                    {item.notes && <p className="text-xs text-muted-foreground italic">{item.notes}</p>}
                  </CardContent>
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Novo / Editar Episódio */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Registro Clínico' : 'Registrar na Linha do Tempo'} — {profile.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Tipo de Episódio</Label>
                <Select value={form.event_type} onValueChange={(v: any) => setForm((p) => ({ ...p, event_type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="illness">🤒 Doença / Virose / Infecção</SelectItem>
                    <SelectItem value="consultation">🩺 Consulta Médica</SelectItem>
                    <SelectItem value="er_visit">🚑 Ida ao Pronto-Socorro</SelectItem>
                    <SelectItem value="hospitalization">🏥 Internação Hospitalar</SelectItem>
                    <SelectItem value="surgery">🩹 Cirurgia / Procedimento</SelectItem>
                    <SelectItem value="allergy_reaction">⚠️ Reação Alérgica / Alimentar</SelectItem>
                    <SelectItem value="milestone">🌟 Marco / Dentição / Alimentação</SelectItem>
                    <SelectItem value="other">📝 Outro Registro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Data de Início *</Label>
                <Input type="date" value={form.event_date} onChange={(e) => setForm((p) => ({ ...p, event_date: e.target.value }))} />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Título / O que aconteceu *</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Ex: Otite média aguda, Consulta Pediatra, Internação Bronquiolite, 1º dentinho..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Data de Término / Alta (opcional)</Label>
                <Input type="date" value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Retorno Previsto (opcional)</Label>
                <Input type="date" value={form.follow_up_date} onChange={(e) => setForm((p) => ({ ...p, follow_up_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Especialidade / Hospital / Clínica</Label>
                <Input
                  value={form.specialty_or_place}
                  onChange={(e) => setForm((p) => ({ ...p, specialty_or_place: e.target.value }))}
                  placeholder="Ex: Pediatria, PS Sabará, Cardiologia..."
                />
              </div>
              <div className="space-y-1">
                <Label>Médico</Label>
                <Input
                  value={form.doctor_name}
                  onChange={(e) => setForm((p) => ({ ...p, doctor_name: e.target.value }))}
                  placeholder="Nome do profissional"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Sintomas</Label>
              <Input
                value={form.symptoms}
                onChange={(e) => setForm((p) => ({ ...p, symptoms: e.target.value }))}
                placeholder="Ex: Febre 38.8°C, dor de ouvido, coriza..."
              />
            </div>

            <div className="space-y-1">
              <Label>Diagnóstico / Conduta</Label>
              <Textarea
                rows={2}
                value={form.diagnosis_or_outcome}
                onChange={(e) => setForm((p) => ({ ...p, diagnosis_or_outcome: e.target.value }))}
                placeholder="O que o médico orientou ou concluiu..."
              />
            </div>

            <div className="space-y-1">
              <Label>Medicações Usadas</Label>
              <Input
                value={form.medications_used}
                onChange={(e) => setForm((p) => ({ ...p, medications_used: e.target.value }))}
                placeholder="Ex: Amoxicilina 7 dias, Dipirona se febre..."
              />
            </div>

            <div className="space-y-1">
              <Label>Anexar Receita / Sumário de Alta / Atestado (PDF ou Foto)</Label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border bg-background hover:bg-muted text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-teal-600" />
                  <span>{uploading ? 'Enviando...' : form.attachment_url ? 'Trocar arquivo' : 'Anexar PDF / Foto'}</span>
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleUpload} disabled={uploading} />
                </label>
                {form.attachment_url && <Badge variant="secondary" className="text-[10px]">✓ Anexado</Badge>}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!form.title.trim() || saveMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              {editingId ? 'Salvar Alterações' : 'Salvar na Linha do Tempo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <HealthReimbursementDialog seed={reimbSeed} onClose={() => setReimbSeed(null)} />
    </div>
  );
}
