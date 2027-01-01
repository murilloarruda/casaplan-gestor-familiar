import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  GraduationCap,
  BookOpen,
  CalendarClock,
  Award,
  Backpack,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Clock,
  ShoppingCart,
  ExternalLink,
  Phone,
  Pencil,
  Check,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateBR, formatPhoneBRMask, getLocalTodayISO } from '@/lib/format';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const WEEKDAYS = [
  { value: 0, label: 'Domingo' },
  { value: 1, label: 'Segunda' },
  { value: 2, label: 'Terça' },
  { value: 3, label: 'Quarta' },
  { value: 4, label: 'Quinta' },
  { value: 5, label: 'Sexta' },
  { value: 6, label: 'Sábado' },
];

const SUBJECTS = ['Português', 'Matemática', 'Ciências', 'História', 'Geografia', 'Inglês', 'Artes', 'Educação Física', 'Redação', 'Música', 'Natação', 'Esporte', 'Outros'];
const STUDENT_COLORS = ['#7c3aed', '#2563eb', '#db2777', '#0f766e', '#ea580c', '#16a34a'];

export default function SchoolPage() {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');

  // Modais e estados de edição
  const [studentOpen, setStudentOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState({
    name: '', school_name: '', grade_level: '', shift: 'morning', teacher_name: '', school_phone: '', portal_url: '', color: '#7c3aed',
  });

  const [assignOpen, setAssignOpen] = useState(false);
  const [editingAssignId, setEditingAssignId] = useState<string | null>(null);
  const [assignForm, setAssignForm] = useState({
    student_id: '', subject: 'Matemática', title: '', assignment_type: 'exam', due_date: getLocalTodayISO(), notes: '',
  });

  const [schedOpen, setSchedOpen] = useState(false);
  const [editingSchedId, setEditingSchedId] = useState<string | null>(null);
  const [schedForm, setSchedForm] = useState({
    student_id: '', day_of_week: '1', start_time: '07:30', end_time: '12:00', subject: '', activity_type: 'class', bring_items: '', location: '',
  });

  const [gradeOpen, setGradeOpen] = useState(false);
  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);
  const [gradeForm, setGradeForm] = useState({
    student_id: '', subject: 'Matemática', term: '1º Bimestre', score: '', max_score: '10', notes: '',
  });

  const [supplyName, setSupplyName] = useState('');
  const [supplyQty, setSupplyQty] = useState('1 un');
  const [supplyCat, setSupplyCat] = useState('Material');

  const qs = selectedStudentId !== 'all' ? `?student_id=${selectedStudentId}` : '';

  const { data: studentsData } = useQuery({
    queryKey: ['school-students'],
    queryFn: () => api.get<{ students: any[] }>('/api/school/students'),
  });
  const { data: assignData } = useQuery({
    queryKey: ['school-assignments', selectedStudentId],
    queryFn: () => api.get<{ items: any[] }>(`/api/school/assignments${qs}`),
  });
  const { data: schedData } = useQuery({
    queryKey: ['school-schedule', selectedStudentId],
    queryFn: () => api.get<{ items: any[] }>(`/api/school/schedule${qs}`),
  });
  const { data: gradesData } = useQuery({
    queryKey: ['school-grades', selectedStudentId],
    queryFn: () => api.get<{ items: any[] }>(`/api/school/grades${qs}`),
  });
  const { data: suppliesData } = useQuery({
    queryKey: ['school-supplies', selectedStudentId],
    queryFn: () => api.get<{ items: any[] }>(`/api/school/supplies${qs}`),
  });

  const students = studentsData?.students || [];
  const assignments = assignData?.items || [];
  const schedule = schedData?.items || [];
  const grades = gradesData?.items || [];
  const supplies = suppliesData?.items || [];

  const activeStudentIdForForms = selectedStudentId !== 'all' ? selectedStudentId : students[0]?.id || '';

  // Agrupamento do boletim por matéria
  const gradesBySubject = useMemo(() => {
    const map = new Map<string, { subject: string; items: any[]; avg: number }>();
    for (const g of grades) {
      const key = `${g.student_name} — ${g.subject}`;
      const entry = map.get(key) || { subject: key, items: [], avg: 0 };
      entry.items.push(g);
      map.set(key, entry);
    }
    for (const entry of map.values()) {
      const sum = entry.items.reduce((acc, g) => acc + (g.score / (g.max_score || 10)) * 10, 0);
      entry.avg = Number((sum / entry.items.length).toFixed(1));
    }
    return Array.from(map.values());
  }, [grades]);

  const overallAverage = useMemo(() => {
    if (gradesBySubject.length === 0) return null;
    const sum = gradesBySubject.reduce((acc, s) => acc + s.avg, 0);
    return (sum / gradesBySubject.length).toFixed(1);
  }, [gradesBySubject]);

  // Mutations
  const saveStudentMutation = useMutation({
    mutationFn: () =>
      editingStudentId
        ? api.put(`/api/school/students/${editingStudentId}`, studentForm)
        : api.post('/api/school/students', studentForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-students'] });
      toast.success(editingStudentId ? 'Perfil escolar atualizado!' : 'Criança cadastrada!');
      setStudentOpen(false);
      setEditingStudentId(null);
      setStudentForm({ name: '', school_name: '', grade_level: '', shift: 'morning', teacher_name: '', school_phone: '', portal_url: '', color: STUDENT_COLORS[(students.length + 1) % STUDENT_COLORS.length] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteStudentMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/school/students/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-students'] });
      setSelectedStudentId('all');
      toast.success('Perfil removido.');
    },
  });

  const saveAssignMutation = useMutation({
    mutationFn: () => {
      const payload = { ...assignForm, student_id: assignForm.student_id || activeStudentIdForForms };
      return editingAssignId
        ? api.put(`/api/school/assignments/${editingAssignId}`, payload)
        : api.post('/api/school/assignments', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-unified'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
      toast.success(editingAssignId ? 'Atividade atualizada!' : 'Adicionado à agenda escolar e ao Calendário!');
      setAssignOpen(false);
      setEditingAssignId(null);
      setAssignForm({ ...assignForm, title: '', notes: '' });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const cycleAssignStatus = useMutation({
    mutationFn: (item: any) => {
      const next = item.status === 'pending' ? 'studying' : item.status === 'studying' ? 'done' : 'pending';
      return api.patch(`/api/school/assignments/${item.id}`, { status: next });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
    },
  });

  const deleteAssignMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/school/assignments/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['school-assignments'] }),
  });

  const saveSchedMutation = useMutation({
    mutationFn: () => {
      if (schedForm.end_time && schedForm.end_time < schedForm.start_time) {
        return Promise.reject(new Error('O horário de fim não pode ser anterior ao início.'));
      }
      const payload = { ...schedForm, student_id: schedForm.student_id || activeStudentIdForForms };
      return editingSchedId
        ? api.put(`/api/school/schedule/${editingSchedId}`, payload)
        : api.post('/api/school/schedule', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-schedule'] });
      queryClient.invalidateQueries({ queryKey: ['backpack-today'] });
      toast.success(editingSchedId ? 'Horário atualizado!' : 'Horário salvo na grade!');
      setSchedOpen(false);
      setEditingSchedId(null);
      setSchedForm({ ...schedForm, subject: '', bring_items: '', location: '' });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteSchedMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/school/schedule/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-schedule'] });
      queryClient.invalidateQueries({ queryKey: ['backpack-today'] });
    },
  });

  const saveGradeMutation = useMutation({
    mutationFn: () => {
      const scoreNum = Number(String(gradeForm.score).replace(',', '.'));
      const maxNum = Number(String(gradeForm.max_score || '10').replace(',', '.'));
      if (!Number.isFinite(scoreNum) || !Number.isFinite(maxNum) || maxNum <= 0 || scoreNum < 0 || scoreNum > maxNum) {
        return Promise.reject(new Error(`Informe uma nota válida entre 0 e ${maxNum || 10}.`));
      }
      const payload = { ...gradeForm, student_id: gradeForm.student_id || activeStudentIdForForms };
      return editingGradeId
        ? api.put(`/api/school/grades/${editingGradeId}`, payload)
        : api.post('/api/school/grades', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-grades'] });
      toast.success(editingGradeId ? 'Nota atualizada!' : 'Nota lançada no boletim!');
      setGradeOpen(false);
      setEditingGradeId(null);
      setGradeForm({ ...gradeForm, score: '', notes: '' });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteGradeMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/school/grades/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['school-grades'] }),
  });

  const addSupplyMutation = useMutation({
    mutationFn: () => api.post('/api/school/supplies', { student_id: activeStudentIdForForms, item_name: supplyName, quantity: supplyQty, category: supplyCat }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['school-supplies'] });
      setSupplyName('');
      setSupplyQty('1 un');
      toast.success('Item adicionado à lista escolar!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const toggleSupplyMutation = useMutation({
    mutationFn: (it: any) => api.patch(`/api/school/supplies/${it.id}`, { is_acquired: !it.is_acquired }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['school-supplies'] }),
  });

  const deleteSupplyMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/school/supplies/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['school-supplies'] }),
  });

  const sendSuppliesToShoppingMutation = useMutation({
    mutationFn: () => api.post<{ added: number }>('/api/school/supplies/to-shopping', { student_id: selectedStudentId === 'all' ? null : selectedStudentId }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['shopping'] });
      toast.success(`${res.added} material(is) faltante(s) enviados para a Lista de Compras!`);
    },
  });

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Gestão Escolar"
        subtitle="Provas, deveres de casa, grade horária, o que levar na mochila, boletim de notas e materiais"
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditingStudentId(null);
              setStudentForm({ name: '', school_name: '', grade_level: '', shift: 'morning', teacher_name: '', school_phone: '', portal_url: '', color: STUDENT_COLORS[students.length % STUDENT_COLORS.length] });
              setStudentOpen(true);
            }}
            className="bg-violet-600 hover:bg-violet-700 text-white gap-1.5"
          >
            <Plus className="w-4 h-4" /> Cadastrar Criança
          </Button>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Seletor de Crianças */}
        {students.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-10 text-center space-y-3">
              <GraduationCap className="w-12 h-12 mx-auto text-violet-600/70" />
              <h2 className="text-lg font-bold">Cadastre os filhos para começar</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Adicione o nome, escola, série e turno de cada criança para controlar provas, deveres, grade semanal, mochila, notas e materiais.
              </p>
              <Button onClick={() => setStudentOpen(true)} className="bg-violet-600 hover:bg-violet-700 text-white gap-1.5">
                <Plus className="w-4 h-4" /> Cadastrar Primeira Criança
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setSelectedStudentId('all')}
                className={`px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                  selectedStudentId === 'all' ? 'bg-violet-600 text-white border-violet-600' : 'bg-card hover:bg-muted'
                }`}
              >
                Todos ({students.length})
              </button>

              {students.map((st) => {
                const active = selectedStudentId === st.id;
                return (
                  <div
                    key={st.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedStudentId(st.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedStudentId(st.id);
                      }
                    }}
                    className={`cursor-pointer px-4 py-2.5 rounded-xl border flex items-center gap-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                      active ? 'ring-2 ring-violet-600 bg-violet-600/10 border-violet-600' : 'bg-card hover:bg-muted/50'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: st.color }} />
                    <div className="text-left">
                      <p className="text-sm font-bold leading-none">{st.name}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {st.school_name || 'Escola'} {st.grade_level ? `• ${st.grade_level}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 ml-2">
                      {st.school_phone && (
                        <a href={`tel:${String(st.school_phone).replace(/\D/g, '')}`} onClick={(e) => e.stopPropagation()} className="p-1 text-muted-foreground hover:text-foreground" title="Ligar para escola" aria-label={`Ligar para escola de ${st.name}`}>
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {st.portal_url && (
                        <a href={st.portal_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="p-1 text-muted-foreground hover:text-foreground" title="Abrir portal escolar" aria-label={`Abrir portal escolar de ${st.name}`}>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        aria-label={`Editar perfil escolar de ${st.name}`}
                        title="Editar perfil"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingStudentId(st.id);
                          setStudentForm({
                            name: st.name || '',
                            school_name: st.school_name || '',
                            grade_level: st.grade_level || '',
                            shift: st.shift || 'morning',
                            teacher_name: st.teacher_name || '',
                            school_phone: st.school_phone || '',
                            portal_url: st.portal_url || '',
                            color: st.color || '#7c3aed',
                          });
                          setStudentOpen(true);
                        }}
                        className="p-1 text-muted-foreground hover:text-foreground"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remover perfil escolar de ${st.name}`}
                        title="Remover perfil"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (await confirmDialog({ title: `Remover perfil escolar de ${st.name}?`, confirmText: 'Remover', destructive: true })) {
                            deleteStudentMutation.mutate(st.id);
                          }
                        }}
                        className="p-1 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Abas do Módulo Escolar */}
            <Tabs defaultValue="assignments" className="space-y-5">
              <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 w-full h-auto gap-1 p-1">
                <TabsTrigger value="assignments" className="gap-1.5 py-2"><BookOpen className="w-4 h-4" /> Provas & Deveres</TabsTrigger>
                <TabsTrigger value="schedule" className="gap-1.5 py-2"><CalendarClock className="w-4 h-4" /> Grade & Mochila</TabsTrigger>
                <TabsTrigger value="grades" className="gap-1.5 py-2"><Award className="w-4 h-4" /> Boletim & Notas</TabsTrigger>
                <TabsTrigger value="supplies" className="gap-1.5 py-2"><Backpack className="w-4 h-4" /> Materiais</TabsTrigger>
              </TabsList>

              {/* ABA 1: PROVAS, TRABALHOS & DEVERES */}
              <TabsContent value="assignments" className="space-y-4">
                <div className="flex justify-between items-center">
                  <p className="text-xs text-muted-foreground">Sincronizado automaticamente com o Calendário e o Painel do Tablet.</p>
                  <Button size="sm" onClick={() => { setAssignForm((p) => ({ ...p, student_id: activeStudentIdForForms })); setAssignOpen(true); }} className="bg-violet-600 hover:bg-violet-700 text-white gap-1.5">
                    <Plus className="w-4 h-4" /> Nova Prova / Dever
                  </Button>
                </div>

                <Card>
                  <CardContent className="p-0 divide-y divide-border">
                    {assignments.length === 0 ? (
                      <p className="p-10 text-center text-sm text-muted-foreground">Nenhuma prova ou dever de casa cadastrado.</p>
                    ) : (
                      assignments.map((a) => (
                        <div key={a.id} className="p-4 flex items-start justify-between gap-3 hover:bg-muted/30">
                          <div className="flex items-start gap-3 min-w-0">
                            <button type="button" onClick={() => cycleAssignStatus.mutate(a)} className="mt-0.5 shrink-0" title="Alternar status">
                              {a.status === 'done' ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                              ) : a.status === 'studying' ? (
                                <Clock className="w-5 h-5 text-amber-500" />
                              ) : (
                                <Circle className="w-5 h-5 text-muted-foreground" />
                              )}
                            </button>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`font-semibold text-sm ${a.status === 'done' ? 'line-through text-muted-foreground' : ''}`}>
                                  {a.title}
                                </span>
                                <Badge style={{ backgroundColor: a.student_color }} className="text-white text-[10px]">{a.student_name}</Badge>
                                <Badge variant="outline" className="text-[10px]">{a.subject}</Badge>
                                <Badge variant={a.assignment_type === 'exam' ? 'destructive' : 'secondary'} className="text-[10px]">
                                  {a.assignment_type === 'exam' ? 'Prova' : a.assignment_type === 'project' ? 'Trabalho' : a.assignment_type === 'event' ? 'Evento' : 'Dever'}
                                </Badge>
                                {a.status === 'studying' && <Badge className="bg-amber-500 text-white text-[10px]">Estudando</Badge>}
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Data: <strong>{formatDateBR(a.due_date)}</strong> {a.notes ? `• ${a.notes}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0"
                              aria-label={`Editar ${a.title}`}
                              onClick={() => {
                                setEditingAssignId(a.id);
                                setAssignForm({
                                  student_id: a.student_id,
                                  subject: a.subject || 'Matemática',
                                  title: a.title || '',
                                  assignment_type: a.assignment_type || 'homework',
                                  due_date: String(a.due_date || getLocalTodayISO()).slice(0, 10),
                                  notes: a.notes || '',
                                });
                                setAssignOpen(true);
                              }}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive shrink-0"
                              aria-label={`Excluir ${a.title}`}
                              onClick={() => deleteAssignMutation.mutate(a.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ABA 2: GRADE HORÁRIA & O QUE LEVAR NA MOCHILA */}
              <TabsContent value="schedule" className="space-y-4">
                <div className="flex justify-end">
                  <Button size="sm" onClick={() => { setSchedForm((p) => ({ ...p, student_id: activeStudentIdForForms })); setSchedOpen(true); }} className="bg-violet-600 hover:bg-violet-700 text-white gap-1.5">
                    <Plus className="w-4 h-4" /> Adicionar Aula / Atividade Extra
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {WEEKDAYS.map((day) => {
                    const dayItems = schedule.filter((s) => s.day_of_week === day.value);
                    return (
                      <Card key={day.value}>
                        <CardHeader className="pb-2.5 border-b">
                          <CardTitle className="text-base">{day.label}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-3.5 space-y-2.5">
                          {dayItems.length === 0 ? (
                            <p className="text-xs text-muted-foreground py-3 text-center">Sem registros.</p>
                          ) : (
                            dayItems.map((it) => (
                              <div key={it.id} className="p-2.5 rounded-lg border bg-muted/20 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-bold text-violet-700 dark:text-violet-300">
                                        {it.start_time}{it.end_time ? `-${it.end_time}` : ''}
                                      </span>
                                      <Badge variant={it.activity_type === 'extra' ? 'default' : 'outline'} className="text-[10px]">
                                        {it.activity_type === 'extra' ? 'Extra' : 'Aula'}
                                      </Badge>
                                    </div>
                                    <p className="text-sm font-semibold mt-0.5">{it.subject}</p>
                                    <p className="text-[11px] text-muted-foreground">{it.student_name}{it.location ? ` • ${it.location}` : ''}</p>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      aria-label={`Editar aula ${it.subject}`}
                                      onClick={() => {
                                        setEditingSchedId(it.id);
                                        setSchedForm({
                                          student_id: it.student_id,
                                          day_of_week: String(it.day_of_week),
                                          start_time: String(it.start_time || '07:30').slice(0, 5),
                                          end_time: it.end_time ? String(it.end_time).slice(0, 5) : '',
                                          subject: it.subject || '',
                                          activity_type: it.activity_type || 'class',
                                          bring_items: it.bring_items || '',
                                          location: it.location || '',
                                        });
                                        setSchedOpen(true);
                                      }}
                                      className="text-muted-foreground hover:text-foreground"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Excluir aula ${it.subject}`}
                                      onClick={() => deleteSchedMutation.mutate(it.id)}
                                      className="text-muted-foreground hover:text-destructive"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                {it.bring_items && (
                                  <p className="text-xs bg-amber-500/10 text-amber-800 dark:text-amber-300 px-2 py-1 rounded-md font-medium">
                                    🎒 Levar: {it.bring_items}
                                  </p>
                                )}
                              </div>
                            ))
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </TabsContent>

              {/* ABA 3: BOLETIM & NOTAS */}
              <TabsContent value="grades" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {overallAverage && (
                    <Card className="bg-violet-600/5 border-violet-600/20">
                      <CardContent className="px-4 py-2.5 flex items-center gap-3">
                        <Award className="w-5 h-5 text-violet-600" />
                        <div>
                          <p className="text-[11px] text-muted-foreground">Média Geral</p>
                          <p className="text-lg font-bold text-violet-700 dark:text-violet-300">{overallAverage} / 10</p>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                  <Button size="sm" onClick={() => { setGradeForm((p) => ({ ...p, student_id: activeStudentIdForForms })); setGradeOpen(true); }} className="bg-violet-600 hover:bg-violet-700 text-white gap-1.5 ml-auto">
                    <Plus className="w-4 h-4" /> Lançar Nota
                  </Button>
                </div>

                {gradesBySubject.length === 0 ? (
                  <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Nenhuma nota lançada no boletim ainda.</CardContent></Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {gradesBySubject.map((group) => (
                      <Card key={group.subject}>
                        <CardHeader className="pb-2 flex flex-row items-center justify-between">
                          <CardTitle className="text-sm">{group.subject}</CardTitle>
                          <Badge className={group.avg >= 7 ? 'bg-emerald-600 text-white' : group.avg >= 5 ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'}>
                            Média: {group.avg}
                          </Badge>
                        </CardHeader>
                        <CardContent className="divide-y divide-border">
                          {group.items.map((g) => (
                            <div key={g.id} className="py-2 flex items-center justify-between text-xs">
                              <div>
                                <span className="font-medium">{g.term}</span>
                                {g.notes && <span className="text-muted-foreground"> • {g.notes}</span>}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold">{g.score} / {g.max_score}</span>
                                <button
                                  type="button"
                                  aria-label={`Editar nota de ${g.subject}`}
                                  onClick={() => {
                                    setEditingGradeId(g.id);
                                    setGradeForm({
                                      student_id: g.student_id,
                                      subject: g.subject || 'Matemática',
                                      term: g.term || '1º Bimestre',
                                      score: String(g.score),
                                      max_score: String(g.max_score || 10),
                                      notes: g.notes || '',
                                    });
                                    setGradeOpen(true);
                                  }}
                                  className="text-muted-foreground hover:text-foreground"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Excluir nota de ${g.subject}`}
                                  onClick={() => deleteGradeMutation.mutate(g.id)}
                                  className="text-muted-foreground hover:text-destructive"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* ABA 4: LISTA DE MATERIAIS & UNIFORMES */}
              <TabsContent value="supplies" className="space-y-4">
                <Card>
                  <CardContent className="p-4">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (supplyName.trim()) addSupplyMutation.mutate();
                      }}
                      className="flex flex-wrap gap-2"
                    >
                      <Input value={supplyName} onChange={(e) => setSupplyName(e.target.value)} placeholder="Ex: Caderno 10 matérias, Camiseta uniforme, Livro de Ciências..." className="flex-1 min-w-[200px]" required />
                      <Input value={supplyQty} onChange={(e) => setSupplyQty(e.target.value)} placeholder="Qtd" className="w-24" />
                      <Select value={supplyCat} onValueChange={setSupplyCat}>
                        <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Material">Material</SelectItem>
                          <SelectItem value="Livro">Livro</SelectItem>
                          <SelectItem value="Uniforme">Uniforme</SelectItem>
                          <SelectItem value="Mochila">Mochila</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button type="submit" className="bg-violet-600 hover:bg-violet-700 text-white gap-1">
                        <Plus className="w-4 h-4" /> Adicionar
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                {supplies.some((s) => !s.is_acquired) && (
                  <div className="flex justify-end">
                    <Button variant="outline" size="sm" onClick={() => sendSuppliesToShoppingMutation.mutate()} className="gap-1.5">
                      <ShoppingCart className="w-4 h-4" /> Enviar itens faltantes para a Lista de Compras
                    </Button>
                  </div>
                )}

                <Card>
                  <CardContent className="p-0 divide-y divide-border">
                    {supplies.length === 0 ? (
                      <p className="p-10 text-center text-sm text-muted-foreground">Nenhum material ou uniforme na lista.</p>
                    ) : (
                      supplies.map((sp) => (
                        <div key={sp.id} className="p-3.5 flex items-center justify-between gap-3">
                          <button type="button" onClick={() => toggleSupplyMutation.mutate(sp)} className="flex items-center gap-3 flex-1 text-left">
                            {sp.is_acquired ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <Circle className="w-5 h-5 text-muted-foreground" />}
                            <div>
                              <p className={`text-sm font-medium ${sp.is_acquired ? 'line-through text-muted-foreground' : ''}`}>
                                {sp.item_name} <span className="text-xs text-muted-foreground">({sp.quantity})</span>
                              </p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <Badge variant="outline" className="text-[10px]">{sp.category}</Badge>
                                <span className="text-[11px] text-muted-foreground">{sp.student_name}</span>
                              </div>
                            </div>
                          </button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteSupplyMutation.mutate(sp.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>

      {/* Modal Cadastrar / Editar Criança */}
      <Dialog
        open={studentOpen}
        onOpenChange={(v) => {
          setStudentOpen(v);
          if (!v) setEditingStudentId(null);
        }}
      >
        <DialogContent>
          <DialogHeader><DialogTitle>{editingStudentId ? 'Editar Perfil Escolar' : 'Cadastrar Perfil Escolar'}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveStudentMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nome da Criança</Label>
                <Input value={studentForm.name} onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })} placeholder="Ex: Pedro, Sofia" required />
              </div>
              <div className="space-y-1.5">
                <Label>Série / Turma</Label>
                <Input value={studentForm.grade_level} onChange={(e) => setStudentForm({ ...studentForm, grade_level: e.target.value })} placeholder="Ex: 4º Ano B" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nome da Escola</Label>
                <Input value={studentForm.school_name} onChange={(e) => setStudentForm({ ...studentForm, school_name: e.target.value })} placeholder="Colégio..." />
              </div>
              <div className="space-y-1.5">
                <Label>Turno</Label>
                <Select value={studentForm.shift} onValueChange={(v) => setStudentForm({ ...studentForm, shift: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="morning">Manhã</SelectItem>
                    <SelectItem value="afternoon">Tarde</SelectItem>
                    <SelectItem value="full_time">Integral</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Professora / Coordenação</Label>
                <Input value={studentForm.teacher_name} onChange={(e) => setStudentForm({ ...studentForm, teacher_name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Telefone da Escola</Label>
                <Input
                  inputMode="tel"
                  placeholder="(11) 3333-4444"
                  value={studentForm.school_phone}
                  onChange={(e) => setStudentForm({ ...studentForm, school_phone: formatPhoneBRMask(e.target.value) })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Link do Portal Escolar (opcional)</Label>
              <Input type="url" value={studentForm.portal_url} onChange={(e) => setStudentForm({ ...studentForm, portal_url: e.target.value })} placeholder="https://..." />
            </div>
            <div className="flex gap-2 items-center">
              <Label className="text-xs">Cor:</Label>
              {STUDENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Cor ${c}`}
                  aria-pressed={studentForm.color === c}
                  onClick={() => setStudentForm({ ...studentForm, color: c })}
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform ${studentForm.color === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                >
                  {studentForm.color === c && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                </button>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStudentOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-violet-600 hover:bg-violet-700 text-white">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Prova / Dever */}
      <Dialog
        open={assignOpen}
        onOpenChange={(v) => {
          setAssignOpen(v);
          if (!v) setEditingAssignId(null);
        }}
      >
        <DialogContent>
          <DialogHeader><DialogTitle>{editingAssignId ? 'Editar Prova, Trabalho ou Dever' : 'Nova Prova, Trabalho ou Dever'}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveAssignMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Criança</Label>
                <Select value={assignForm.student_id || activeStudentIdForForms} onValueChange={(v) => setAssignForm({ ...assignForm, student_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{students.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={assignForm.assignment_type} onValueChange={(v) => setAssignForm({ ...assignForm, assignment_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exam">Prova</SelectItem>
                    <SelectItem value="homework">Dever de Casa</SelectItem>
                    <SelectItem value="project">Trabalho</SelectItem>
                    <SelectItem value="event">Reunião / Passeio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Matéria</Label>
                <Select value={assignForm.subject} onValueChange={(v) => setAssignForm({ ...assignForm, subject: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{SUBJECTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Data</Label>
                <Input type="date" value={assignForm.due_date} onChange={(e) => setAssignForm({ ...assignForm, due_date: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Título / Conteúdo</Label>
              <Input value={assignForm.title} onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })} placeholder="Ex: Prova de Frações, Maquete Sistema Solar" required />
            </div>
            <div className="space-y-1.5">
              <Label>Observações (páginas do livro, o que estudar...)</Label>
              <Textarea rows={2} value={assignForm.notes} onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAssignOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-violet-600 hover:bg-violet-700 text-white">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Grade Horária */}
      <Dialog
        open={schedOpen}
        onOpenChange={(v) => {
          setSchedOpen(v);
          if (!v) setEditingSchedId(null);
        }}
      >
        <DialogContent>
          <DialogHeader><DialogTitle>{editingSchedId ? 'Editar Horário da Grade' : 'Adicionar à Grade Semanal'}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveSchedMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Criança</Label>
                <Select value={schedForm.student_id || activeStudentIdForForms} onValueChange={(v) => setSchedForm({ ...schedForm, student_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{students.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Dia da Semana</Label>
                <Select value={schedForm.day_of_week} onValueChange={(v) => setSchedForm({ ...schedForm, day_of_week: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{WEEKDAYS.map((d) => <SelectItem key={d.value} value={String(d.value)}>{d.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={schedForm.activity_type} onValueChange={(v) => setSchedForm({ ...schedForm, activity_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="class">Aula Escolar</SelectItem>
                    <SelectItem value="extra">Atividade Extra</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Início</Label>
                <Input type="time" value={schedForm.start_time} onChange={(e) => setSchedForm({ ...schedForm, start_time: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Fim</Label>
                <Input type="time" value={schedForm.end_time} onChange={(e) => setSchedForm({ ...schedForm, end_time: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Matéria ou Atividade</Label>
              <Input value={schedForm.subject} onChange={(e) => setSchedForm({ ...schedForm, subject: e.target.value })} placeholder="Ex: Educação Física, Natação, Inglês" required />
            </div>
            <div className="space-y-1.5">
              <Label>🎒 O que levar na mochila (opcional)</Label>
              <Input value={schedForm.bring_items} onChange={(e) => setSchedForm({ ...schedForm, bring_items: e.target.value })} placeholder="Ex: Tênis, sunga/maiô, toalha, flauta" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSchedOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-violet-600 hover:bg-violet-700 text-white">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Nota */}
      <Dialog
        open={gradeOpen}
        onOpenChange={(v) => {
          setGradeOpen(v);
          if (!v) setEditingGradeId(null);
        }}
      >
        <DialogContent>
          <DialogHeader><DialogTitle>{editingGradeId ? 'Editar Nota no Boletim' : 'Lançar Nota no Boletim'}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveGradeMutation.mutate(); }} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Criança</Label>
                <Select value={gradeForm.student_id || activeStudentIdForForms} onValueChange={(v) => setGradeForm({ ...gradeForm, student_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{students.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Bimestre / Trimestre</Label>
                <Select value={gradeForm.term} onValueChange={(v) => setGradeForm({ ...gradeForm, term: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1º Bimestre">1º Bimestre</SelectItem>
                    <SelectItem value="2º Bimestre">2º Bimestre</SelectItem>
                    <SelectItem value="3º Bimestre">3º Bimestre</SelectItem>
                    <SelectItem value="4º Bimestre">4º Bimestre</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Matéria</Label>
                <Select value={gradeForm.subject} onValueChange={(v) => setGradeForm({ ...gradeForm, subject: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{SUBJECTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Nota</Label>
                <Input type="number" inputMode="decimal" step="0.1" value={gradeForm.score} onChange={(e) => setGradeForm({ ...gradeForm, score: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Valor Máx.</Label>
                <Input type="number" step="0.5" value={gradeForm.max_score} onChange={(e) => setGradeForm({ ...gradeForm, max_score: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Observação (opcional)</Label>
              <Input value={gradeForm.notes} onChange={(e) => setGradeForm({ ...gradeForm, notes: e.target.value })} placeholder="Ex: Prova mensal, trabalho em grupo" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGradeOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-violet-600 hover:bg-violet-700 text-white">Salvar Nota</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
