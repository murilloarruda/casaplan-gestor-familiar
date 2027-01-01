import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Upload,
  Plus,
  Trash2,
  ExternalLink,
  Search,
  TrendingUp,
  X,
  Pencil,
  Receipt,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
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
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { LAB_MARKER_PRESETS, type HealthProfile, type HealthExam } from '@/lib/health-standards';
import { useConfirm } from '@/components/ConfirmDialog';
import { HealthReimbursementDialog, type ReimbursementSeed } from '@/components/health/HealthReimbursementDialog';

const EXAM_CATEGORIES = ['Laboratorial', 'Imagem', 'Cardiológico', 'Oftalmológico', 'Odontológico', 'Preventivo', 'Outro'];
const STATUS_META: Record<string, { label: string; cls: string }> = {
  normal: { label: 'Normal ✓', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  attention: { label: 'Atenção', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35' },
  altered: { label: 'Alterado', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35' },
  pending: { label: 'Aguardando', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
};

export function HealthExamsPanel({ profile }: { profile: HealthProfile }) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [selectedMarker, setSelectedMarker] = useState<string>('');
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reimbSeed, setReimbSeed] = useState<ReimbursementSeed | null>(null);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    exam_name: '',
    category: 'Laboratorial',
    exam_date: new Date().toISOString().slice(0, 10),
    lab_or_clinic: '',
    doctor_name: profile.pediatrician_name || '',
    result_summary: '',
    status: 'normal' as HealthExam['status'],
    attachment_url: '',
    markers: [] as Array<{ name: string; value: string; unit: string }>,
  });

  const { data } = useQuery({
    queryKey: ['health-exams', profile.id],
    queryFn: () => api.get<{ exams: HealthExam[] }>(`/api/health/exams?profile_id=${profile.id}`),
  });

  const exams = data?.exams || [];

  // Mapa de marcadores numéricos ao longo do tempo (para gráfico de evolução!)
  const markersHistory = useMemo(() => {
    const map = new Map<string, Array<{ date: string; value: number; unit: string }>>();
    const sortedAsc = [...exams].sort((a, b) => a.exam_date.localeCompare(b.exam_date));
    for (const ex of sortedAsc) {
      for (const m of ex.markers || []) {
        const list = map.get(m.name) || [];
        list.push({ date: formatDateBR(ex.exam_date), value: m.value, unit: m.unit });
        map.set(m.name, list);
      }
    }
    return map;
  }, [exams]);

  const availableMarkers = useMemo(() => Array.from(markersHistory.keys()), [markersHistory]);
  const activeMarkerName = selectedMarker && markersHistory.has(selectedMarker) ? selectedMarker : availableMarkers[0] || '';
  const activeMarkerPoints = activeMarkerName ? markersHistory.get(activeMarkerName) || [] : [];

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((ex) => {
      if (catFilter !== 'all' && ex.category !== catFilter) return false;
      if (!q) return true;
      return (
        ex.exam_name.toLowerCase().includes(q) ||
        (ex.lab_or_clinic || '').toLowerCase().includes(q) ||
        (ex.result_summary || '').toLowerCase().includes(q) ||
        (ex.doctor_name || '').toLowerCase().includes(q)
      );
    });
  }, [exams, catFilter, search]);

  const handleUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post<{ url: string }>('/api/uploads', fd);
      setForm((p) => ({ ...p, attachment_url: res.url }));
      toast.success('Laudo anexado!');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      exam_name: '',
      category: 'Laboratorial',
      exam_date: new Date().toISOString().slice(0, 10),
      lab_or_clinic: '',
      doctor_name: profile.pediatrician_name || '',
      result_summary: '',
      status: 'normal',
      attachment_url: '',
      markers: [],
    });
  };

  const openEditExam = (ex: HealthExam) => {
    setEditingId(ex.id);
    setForm({
      exam_name: ex.exam_name,
      category: ex.category || 'Laboratorial',
      exam_date: ex.exam_date || new Date().toISOString().slice(0, 10),
      lab_or_clinic: ex.lab_or_clinic || '',
      doctor_name: ex.doctor_name || '',
      result_summary: ex.result_summary || '',
      status: ex.status || 'normal',
      attachment_url: ex.attachment_url || '',
      markers: (ex.markers || []).map((m) => ({ name: m.name, value: String(m.value), unit: m.unit || '' })),
    });
    setOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      editingId
        ? api.put(`/api/health/exams/${editingId}`, form)
        : api.post('/api/health/exams', { ...form, profile_id: profile.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-exams', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
      toast.success(editingId ? 'Exame atualizado!' : 'Exame e laudo salvos!');
      setOpen(false);
      resetForm();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/health/exams/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-exams', profile.id] });
      queryClient.invalidateQueries({ queryKey: ['vaccine-profiles'] });
    },
  });

  return (
    <div className="space-y-4">
      {/* Gráfico de Evolução de Marcadores Laboratoriais */}
      {availableMarkers.length > 0 && (
        <Card className="border-b-[3px] border-teal-500/25">
          <CardHeader className="pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-extrabold flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-teal-600" />
                Evolução de Marcadores de Check-up
              </CardTitle>
              <CardDescription className="text-xs">
                Acompanhe seus resultados numéricos ao longo do tempo sem precisar abrir vários PDFs
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableMarkers.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMarker(m)}
                  className={cn(
                    'px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors',
                    activeMarkerName === m
                      ? 'bg-teal-600 text-white border-teal-700'
                      : 'bg-background text-muted-foreground hover:text-foreground border-border'
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            {activeMarkerPoints.length >= 2 ? (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeMarkerPoints}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: any) => [`${val} ${activeMarkerPoints[0]?.unit || ''}`, activeMarkerName]} />
                    <Line type="monotone" dataKey="value" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Último valor de <strong>{activeMarkerName}</strong>:{' '}
                <strong className="text-teal-700 dark:text-teal-300">
                  {activeMarkerPoints[0]?.value} {activeMarkerPoints[0]?.unit}
                </strong>{' '}
                em {activeMarkerPoints[0]?.date} (adicione mais 1 exame com este marcador para ver o gráfico de evolução).
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Barra de Busca e Upload de Novo Exame */}
      <Card>
        <CardContent className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar exame, laboratório, médico ou resultado..."
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Select value={catFilter} onValueChange={setCatFilter}>
              <SelectTrigger className="w-36 h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas categorias</SelectItem>
                {EXAM_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <Button size="sm" onClick={() => { resetForm(); setOpen(true); }} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
            <Plus className="w-4 h-4" /> Novo Exame / Upload Laudo
          </Button>
        </CardContent>
      </Card>

      {/* Lista de Exames e Laudos */}
      {filteredExams.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-2">
            <FileText className="w-10 h-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Nenhum exame ou laudo guardado para {profile.name}</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Faça upload de PDFs e fotos de hemogramas, ultrassons, raios-X e check-ups — e opcionalmente registre os marcadores numéricos para acompanhar a evolução.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredExams.map((ex) => {
            const st = STATUS_META[ex.status] || STATUS_META.normal;
            return (
              <Card key={ex.id} className="border-b-[3px]">
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">{ex.category}</Badge>
                        <Badge className={cn('text-[10px] font-bold border', st.cls)}>{st.label}</Badge>
                        <span className="text-[11px] font-bold text-muted-foreground tabular-nums">
                          {formatDateBR(ex.exam_date)}
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold mt-1">{ex.exam_name}</h4>
                      <p className="text-xs text-muted-foreground">
                        {ex.lab_or_clinic || 'Laboratório não informado'}
                        {ex.doctor_name ? ` • Solicitante: ${ex.doctor_name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-teal-600"
                        title="Solicitar reembolso ao convênio"
                        onClick={() =>
                          setReimbSeed({
                            patient_name: profile.name,
                            provider_name: profile.health_plan || 'Plano de Saúde',
                            procedure_title: `Exame: ${ex.exam_name}`,
                            service_date: ex.exam_date,
                            notes: ex.lab_or_clinic || undefined,
                          })
                        }
                      >
                        <Receipt className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        title="Editar exame / anexar laudo"
                        onClick={() => openEditExam(ex)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: 'Excluir exame?',
                            description: `Remover "${ex.exam_name}" do prontuário de ${profile.name}?`,
                            confirmText: 'Excluir',
                            variant: 'destructive',
                          });
                          if (ok) deleteMutation.mutate(ex.id);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {ex.result_summary && (
                    <p className="text-xs bg-muted/40 rounded-lg px-2.5 py-1.5 leading-relaxed">{ex.result_summary}</p>
                  )}

                  {(ex.markers || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {ex.markers.map((m, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-lg bg-teal-500/10 border border-teal-500/20 text-[11px] font-semibold">
                          {m.name}: <strong className="tabular-nums">{m.value}</strong> {m.unit}
                        </span>
                      ))}
                    </div>
                  )}

                  {ex.attachment_url ? (
                    <div className="pt-1 space-y-2">
                      {/\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(ex.attachment_url) && (
                        <a href={ex.attachment_url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border bg-muted/20">
                          <img
                            src={ex.attachment_url}
                            alt={`Laudo ${ex.exam_name}`}
                            className="w-full max-h-40 object-cover hover:opacity-95 transition-opacity"
                          />
                        </a>
                      )}
                      <a
                        href={ex.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-2xs"
                      >
                        <FileText className="w-3.5 h-3.5" /> Abrir Laudo / Receita (PDF / Foto) <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ) : (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => openEditExam(ex)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-dashed border-border hover:border-teal-500/60 hover:bg-teal-500/5 text-[11px] font-bold text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 transition-colors cursor-pointer"
                      >
                        <Upload className="w-3 h-3" /> Anexar Laudo / Receita (PDF ou Foto)
                      </button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Novo / Editar Exame / Upload de Laudo */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Exame / Anexar Laudo' : 'Adicionar Exame / Laudo'} — {profile.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Nome do Exame *</Label>
                <Input
                  value={form.exam_name}
                  onChange={(e) => setForm((p) => ({ ...p, exam_name: e.target.value }))}
                  placeholder="Ex: Check-up Sangue Completo, Ultrassom Abdominal, Raio-X..."
                />
              </div>
              <div className="space-y-1">
                <Label>Categoria</Label>
                <Select value={form.category} onValueChange={(v) => setForm((p) => ({ ...p, category: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EXAM_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Data do Exame *</Label>
                <Input type="date" value={form.exam_date} onChange={(e) => setForm((p) => ({ ...p, exam_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Laboratório / Clínica</Label>
                <Input value={form.lab_or_clinic} onChange={(e) => setForm((p) => ({ ...p, lab_or_clinic: e.target.value }))} placeholder="Ex: Fleury, Sabin, Unimed..." />
              </div>
              <div className="space-y-1">
                <Label>Situação do Resultado</Label>
                <Select value={form.status} onValueChange={(v: any) => setForm((p) => ({ ...p, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal ✓</SelectItem>
                    <SelectItem value="attention">Ponto de Atenção</SelectItem>
                    <SelectItem value="altered">Alterado</SelectItem>
                    <SelectItem value="pending">Aguardando Resultado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Upload do Laudo (PDF ou Foto)</Label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border bg-background hover:bg-muted text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-teal-600" />
                  <span>{uploading ? 'Enviando...' : form.attachment_url ? 'Trocar Laudo' : 'Selecionar PDF / Imagem'}</span>
                  <input type="file" accept=".pdf,image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
                </label>
                {form.attachment_url && <Badge variant="secondary" className="text-[10px]">✓ Laudo anexado</Badge>}
              </div>
            </div>

            <div className="space-y-1">
              <Label>Resumo / Conclusão do Laudo</Label>
              <Textarea
                rows={2}
                value={form.result_summary}
                onChange={(e) => setForm((p) => ({ ...p, result_summary: e.target.value }))}
                placeholder="Ex: Sem alterações; Vitamina D um pouco baixa (suplementar)..."
              />
            </div>

            {/* Marcadores Numéricos Opcionais */}
            <div className="space-y-2 p-3 rounded-xl bg-muted/35 border">
              <Label className="text-xs font-bold">Marcadores Numéricos (opcional — gera gráfico de evolução)</Label>
              <div className="flex flex-wrap gap-1">
                {LAB_MARKER_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      if (form.markers.some((m) => m.name === preset.name)) return;
                      setForm((p) => ({
                        ...p,
                        markers: [...p.markers, { name: preset.name, value: '', unit: preset.unit }],
                      }));
                    }}
                    className="px-2 py-0.5 rounded-md bg-card border hover:border-teal-500 text-[10px] font-semibold cursor-pointer"
                  >
                    + {preset.name}
                  </button>
                ))}
              </div>

              {form.markers.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {form.markers.map((m, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        value={m.name}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            markers: p.markers.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)),
                          }))
                        }
                        className="h-8 text-xs flex-1"
                        placeholder="Marcador"
                      />
                      <Input
                        type="number"
                        step="0.1"
                        value={m.value}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            markers: p.markers.map((it, i) => (i === idx ? { ...it, value: e.target.value } : it)),
                          }))
                        }
                        className="h-8 text-xs w-24"
                        placeholder="Valor"
                      />
                      <Input
                        value={m.unit}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            markers: p.markers.map((it, i) => (i === idx ? { ...it, unit: e.target.value } : it)),
                          }))
                        }
                        className="h-8 text-xs w-20"
                        placeholder="Unid."
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive"
                        onClick={() => setForm((p) => ({ ...p, markers: p.markers.filter((_, i) => i !== idx) }))}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!form.exam_name.trim() || saveMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              {editingId ? 'Salvar Alterações' : 'Salvar Exame'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <HealthReimbursementDialog seed={reimbSeed} onClose={() => setReimbSeed(null)} />
    </div>
  );
}
