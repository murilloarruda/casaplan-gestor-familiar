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
  Layers,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR, getLocalTodayISO } from '@/lib/format';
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

type TimelineScale = 'years' | 'months' | 'weeks' | 'days';

const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const MONTHS_SHORT_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const WEEKDAYS_PT = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function isImageAttachment(url?: string | null): boolean {
  if (!url) return false;
  return /\.(png|jpe?g|webp|gif|bmp)(\?.*)?$/i.test(url);
}

function parseIsoParts(iso: string) {
  const clean = String(iso || '').slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  return { y: y || 2026, m: m || 1, d: d || 1, clean };
}

function getWeekBounds(iso: string) {
  const { y, m, d } = parseIsoParts(iso);
  const dt = new Date(y, m - 1, d);
  const start = new Date(dt);
  start.setDate(dt.getDate() - dt.getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const fmtShort = (x: Date) => `${String(x.getDate()).padStart(2, '0')} ${MONTHS_SHORT_PT[x.getMonth()]}`;
  const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  return {
    key,
    label: `Semana de ${fmtShort(start)} a ${fmtShort(end)}`,
    year: String(start.getFullYear()),
  };
}

export function HealthTimelinePanel({ profile }: { profile: HealthProfile }) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [scale, setScale] = useState<TimelineScale>('months');
  const [filterType, setFilterType] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Modo Google Photos: selecionar itens para agrupar em um único Evento/Episódio
  const [groupingMode, setGroupingMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reimbSeed, setReimbSeed] = useState<ReimbursementSeed | null>(null);
  const [uploading, setUploading] = useState(false);

  const todayISO = getLocalTodayISO();

  const [form, setForm] = useState({
    event_type: 'illness' as TimelineEvent['event_type'],
    title: '',
    event_date: todayISO,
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
        notes:
          [
            v.lot_number ? `Lote ${v.lot_number}` : '',
            v.reactions && v.reactions !== 'Sem reações' ? `Reação: ${v.reactions}` : '',
          ]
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

  // Agrupamento estilo Google Photos por Anos | Meses | Semanas | Dias
  const groupedSections = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; subLabel?: string; year: string; items: UnifiedEntry[] }
    >();

    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayISO = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;

    for (const item of filtered) {
      const { y, m, d, clean } = parseIsoParts(item.date);
      let key = '';
      let label = '';
      let subLabel: string | undefined;

      if (scale === 'years') {
        key = String(y);
        label = String(y);
      } else if (scale === 'months') {
        key = `${y}-${String(m).padStart(2, '0')}`;
        label = `${MONTHS_PT[m - 1]} de ${y}`;
      } else if (scale === 'weeks') {
        const wb = getWeekBounds(clean);
        key = wb.key;
        label = wb.label;
        subLabel = wb.year;
      } else {
        key = clean;
        const dt = new Date(y, m - 1, d);
        if (clean === todayISO) label = `Hoje • ${formatDateBR(clean)}`;
        else if (clean === yesterdayISO) label = `Ontem • ${formatDateBR(clean)}`;
        else label = `${WEEKDAYS_PT[dt.getDay()]}, ${String(d).padStart(2, '0')} de ${MONTHS_PT[m - 1]} de ${y}`;
      }

      const existing = map.get(key) || { key, label, subLabel, year: String(y), items: [] };
      existing.items.push(item);
      map.set(key, existing);
    }

    return Array.from(map.values());
  }, [filtered, scale, todayISO]);

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(groupedSections.map((g) => g.year)));
    return years.sort((a, b) => b.localeCompare(a));
  }, [groupedSections]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openGroupedEventModal = () => {
    const chosen = unifiedEntries
      .filter((e) => selectedIds.includes(e.id))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (chosen.length === 0) return;

    const firstDate = chosen[0].date;
    const lastDate = chosen[chosen.length - 1].date;
    const doctors = Array.from(new Set(chosen.map((c) => c.doctor).filter(Boolean))).join(', ');
    const places = Array.from(new Set(chosen.map((c) => c.place).filter(Boolean))).join(' / ');
    const meds = Array.from(new Set(chosen.map((c) => c.meds).filter(Boolean))).join(', ');
    const outcomes = Array.from(new Set(chosen.map((c) => c.outcome).filter(Boolean))).join(' • ');
    const firstAttachment = chosen.find((c) => c.attachmentUrl)?.attachmentUrl || '';

    const summaryLines = chosen
      .map((c) => `• ${formatDateBR(c.date)} — ${c.title}${c.outcome ? ` (${c.outcome})` : ''}`)
      .join('\n');

    setEditingId(null);
    setForm({
      event_type: chosen.some((c) => c.type === 'hospitalization')
        ? 'hospitalization'
        : chosen.some((c) => c.type === 'illness')
        ? 'illness'
        : 'consultation',
      title: chosen.length <= 2 ? chosen.map((c) => c.title).join(' + ').slice(0, 140) : `Episódio agrupado (${chosen.length} registros)`,
      event_date: firstDate,
      end_date: lastDate !== firstDate ? lastDate : '',
      specialty_or_place: places.slice(0, 150),
      doctor_name: doctors.slice(0, 120) || profile.pediatrician_name || '',
      symptoms: '',
      diagnosis_or_outcome: outcomes.slice(0, 500),
      medications_used: meds.slice(0, 300),
      follow_up_date: '',
      attachment_url: firstAttachment,
      notes: `Itens agrupados:\n${summaryLines}`,
    });
    setOpen(true);
  };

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
      event_date: todayISO,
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
      setGroupingMode(false);
      setSelectedIds([]);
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

  const scrollToYear = (year: string) => {
    const el = document.getElementById(`tl-year-${year}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-4">
      {/* Barra Estilo Google Photos: Escala Temporal + Busca + Agrupar + Novo */}
      <Card>
        <CardContent className="p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Seletor de Escala (Anos | Meses | Semanas | Dias) */}
            <div className="inline-flex items-center rounded-xl bg-[#dbe3ee] dark:bg-slate-900 border border-slate-400/50 dark:border-slate-700 p-1 gap-1 self-start">
              {(
                [
                  { id: 'years', label: 'Anos' },
                  { id: 'months', label: 'Meses' },
                  { id: 'weeks', label: 'Semanas' },
                  { id: 'days', label: 'Dias' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScale(s.id)}
                  className={cn(
                    'touch-compact px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer',
                    scale === s.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Busca + Ações (Agrupar itens | Registrar) */}
            <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar doença, exame, médico, remédio..."
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Button
                type="button"
                size="sm"
                variant={groupingMode ? 'default' : 'outline'}
                onClick={() => {
                  setGroupingMode((v) => !v);
                  setSelectedIds([]);
                }}
                className={cn(
                  'h-9 text-xs font-bold gap-1.5',
                  groupingMode && 'bg-indigo-600 hover:bg-indigo-700 text-white'
                )}
                title="Selecionar vários itens (consultas, exames, vacinas) para gerar um evento único"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{groupingMode ? 'Sair do Agrupamento' : 'Agrupar itens'}</span>
              </Button>

              <Button
                size="sm"
                onClick={() => {
                  resetForm();
                  setOpen(true);
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 h-9 text-xs font-bold border-b-[2px] border-teal-800"
              >
                <Plus className="w-4 h-4" /> Registrar Episódio
              </Button>
            </div>
          </div>

          {/* Filtros de Tipo */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/60">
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
                  'touch-compact px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer',
                  filterType === f.id
                    ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                    : 'bg-white/75 dark:bg-slate-800/70 text-muted-foreground hover:text-foreground border-border'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {groupingMode && (
        <div className="rounded-2xl border border-indigo-500/40 bg-indigo-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-indigo-900 dark:text-indigo-200">
            Modo Agrupamento: toque nos cards abaixo para juntá-los em um único evento na Linha do Tempo (ex.: ida ao PS + exame + receita).
          </span>
          <Badge className="bg-indigo-600 text-white font-black">{selectedIds.length} selecionado(s)</Badge>
        </div>
      )}

      {/* Feed estilo Google Photos com Scrubber de Anos na lateral */}
      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-2">
            <Clock className="w-10 h-10 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-bold">Linha do tempo pronta para registrar o histórico de {profile.name}</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Registre doenças, consultas, receitas, internações, pronto-socorro e marcos. Exames e vacinas aparecem aqui automaticamente!
            </p>
            <Button size="sm" onClick={() => setOpen(true)} className="mt-2 bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
              <Plus className="w-4 h-4" /> Adicionar Primeiro Registro
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex gap-4 items-start">
          {/* Grade Principal por Períodos */}
          <div className="flex-1 min-w-0 space-y-6">
            {(() => {
              let lastYearAnchor = '';
              return groupedSections.map((section) => {
                const isNewYear = section.year !== lastYearAnchor;
                if (isNewYear) lastYearAnchor = section.year;
                const isCollapsed = Boolean(collapsedGroups[section.key]);

                // Contagem rápida por tipo na seção
                const examsInSec = section.items.filter((i) => i.type === 'exam').length;
                const vacsInSec = section.items.filter((i) => i.type === 'vaccine').length;

                return (
                  <section
                    key={section.key}
                    id={isNewYear ? `tl-year-${section.year}` : undefined}
                    className="space-y-3 scroll-mt-20"
                  >
                    {/* Cabeçalho Limpo do Período (estilo Google Photos) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [section.key]: !prev[section.key] }))
                        }
                        className="flex items-center gap-2 text-left group cursor-pointer"
                      >
                        <span className="w-6 h-6 rounded-lg bg-card border border-border flex items-center justify-center text-muted-foreground group-hover:text-foreground">
                          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                        <h3 className="text-base sm:text-lg font-black tracking-tight text-foreground">
                          {section.label}
                        </h3>
                        {section.subLabel && (
                          <span className="text-xs font-bold text-muted-foreground">{section.subLabel}</span>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground">
                        <Badge variant="secondary" className="text-[10px] font-extrabold">
                          {section.items.length} registro(s)
                        </Badge>
                        {examsInSec > 0 && (
                          <Badge variant="outline" className="text-[10px] bg-card">
                            {examsInSec} exame(s)
                          </Badge>
                        )}
                        {vacsInSec > 0 && (
                          <Badge variant="outline" className="text-[10px] bg-card">
                            {vacsInSec} vacina(s)
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* Grid Responsivo de Cards (Google Photos Masonry/Grid Feel) */}
                    {!isCollapsed && (
                      <div
                        className={cn(
                          'grid gap-3.5',
                          scale === 'days'
                            ? 'grid-cols-1 md:grid-cols-2'
                            : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                        )}
                      >
                        {section.items.map((item) => {
                          const meta = TIMELINE_EVENT_META[item.type] || TIMELINE_EVENT_META.other;
                          const isSelected = selectedIds.includes(item.id);
                          const hasImg = isImageAttachment(item.attachmentUrl);

                          return (
                            <Card
                              key={item.id}
                              onClick={groupingMode ? () => toggleSelect(item.id) : undefined}
                              className={cn(
                                'overflow-hidden flex flex-col justify-between transition-all relative',
                                groupingMode && 'cursor-pointer hover:border-indigo-500/60',
                                isSelected && 'ring-2 ring-indigo-600 border-indigo-600 bg-indigo-500/[0.04]'
                              )}
                            >
                              {/* Faixa de cor da categoria */}
                              <div className="h-1.5 w-full" style={{ backgroundColor: meta.color }} />

                              {/* Miniatura Visual estilo Google Photos quando há foto anexada */}
                              {hasImg && item.attachmentUrl && (
                                <a
                                  href={item.attachmentUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => groupingMode && e.preventDefault()}
                                  className="relative block h-32 w-full bg-slate-200 dark:bg-slate-800 overflow-hidden group"
                                >
                                  <img
                                    src={item.attachmentUrl}
                                    alt={item.title}
                                    loading="lazy"
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  />
                                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-bold inline-flex items-center gap-1">
                                    <ImageIcon className="w-3 h-3" /> Ver foto
                                  </span>
                                </a>
                              )}

                              <CardContent className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5">
                                <div className="space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge className={cn('text-[10px] font-bold border', meta.badgeClass)}>
                                        {meta.emoji} {meta.label}
                                      </Badge>
                                      <span className="text-[11px] font-extrabold tabular-nums text-muted-foreground flex items-center gap-1">
                                        <CalendarDays className="w-3 h-3" />
                                        {formatDateBR(item.date)}
                                        {item.endDate ? ` → ${formatDateBR(item.endDate)}` : ''}
                                      </span>
                                    </div>

                                    {groupingMode ? (
                                      <span
                                        className={cn(
                                          'w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                                          isSelected
                                            ? 'bg-indigo-600 border-indigo-600 text-white'
                                            : 'border-slate-400 bg-white dark:bg-slate-900'
                                        )}
                                      >
                                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                      </span>
                                    ) : (
                                      <div className="flex items-center gap-0.5 shrink-0">
                                        {item.attachmentUrl && !hasImg && (
                                          <a
                                            href={item.attachmentUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-500/12 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 text-[10px] font-bold"
                                          >
                                            <FileText className="w-3 h-3" /> PDF <ExternalLink className="w-2.5 h-2.5" />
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
                                    )}
                                  </div>

                                  <h4 className="text-sm font-extrabold text-foreground leading-snug line-clamp-2">
                                    {item.title}
                                  </h4>

                                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                    {item.place && <span className="truncate">🏥 {item.place}</span>}
                                    {item.doctor && (
                                      <span className="inline-flex items-center gap-1 truncate">
                                        <Stethoscope className="w-3 h-3 shrink-0" /> {item.doctor}
                                      </span>
                                    )}
                                  </div>

                                  {item.symptoms && (
                                    <p className="text-[11px] bg-muted/60 rounded-lg px-2.5 py-1.5 line-clamp-2">
                                      <strong>Sintomas:</strong> {item.symptoms}
                                    </p>
                                  )}
                                  {item.outcome && (
                                    <p className="text-[11px] bg-teal-500/[0.08] rounded-lg px-2.5 py-1.5 line-clamp-2">
                                      <strong>Conduta:</strong> {item.outcome}
                                    </p>
                                  )}
                                  {item.meds && (
                                    <p className="text-[11px] flex items-center gap-1 text-rose-700 dark:text-rose-300 font-semibold line-clamp-1">
                                      <Pill className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{item.meds}</span>
                                    </p>
                                  )}
                                  {item.notes && (
                                    <p className="text-[11px] text-muted-foreground whitespace-pre-line line-clamp-3">
                                      {item.notes}
                                    </p>
                                  )}
                                </div>

                                {item.followUp && (
                                  <p className="text-[11px] text-teal-700 dark:text-teal-400 font-bold pt-1 border-t border-border/50">
                                    📅 Retorno: {formatDateBR(item.followUp)}
                                  </p>
                                )}
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              });
            })()}
          </div>

          {/* Barra Lateral Estilo Google Photos (Scrubber rápido de Anos) */}
          {availableYears.length > 1 && (
            <aside className="hidden lg:flex flex-col items-end gap-1 sticky top-20 shrink-0 pl-1">
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-muted-foreground mb-1">
                Ir p/ ano
              </span>
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => scrollToYear(yr)}
                  className="touch-compact px-2.5 py-1 rounded-lg text-xs font-extrabold text-muted-foreground hover:text-teal-700 hover:bg-card border border-transparent hover:border-border transition-all cursor-pointer tabular-nums"
                >
                  {yr}
                </button>
              ))}
            </aside>
          )}
        </div>
      )}

      {/* Barra Flutuante ao Selecionar Itens para Agrupar */}
      {groupingMode && selectedIds.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white border border-slate-700 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3">
          <span className="text-xs font-extrabold">
            {selectedIds.length} item(ns) selecionado(s)
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-xs text-slate-300 hover:text-white hover:bg-slate-800 gap-1"
            onClick={() => setSelectedIds([])}
          >
            <X className="w-3.5 h-3.5" /> Limpar
          </Button>
          <Button
            size="sm"
            onClick={openGroupedEventModal}
            className="h-8 text-xs font-extrabold bg-teal-500 hover:bg-teal-600 text-white gap-1.5"
          >
            <Layers className="w-3.5 h-3.5" /> Criar Evento Agrupado
          </Button>
        </div>
      )}

      {/* Modal Novo / Editar Episódio */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Editar Registro Clínico' : 'Registrar na Linha do Tempo'} — {profile.name}
            </DialogTitle>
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
              <Label>Observações / Itens Agrupados</Label>
              <Textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Anotações adicionais..."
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
