import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  CheckCircle2,
  Circle,
  Clock,
  Repeat,
  Trash2,
  Pencil,
  FolderKanban,
  Lock,
  Sparkles,
  Flame,
  CalendarDays,
  ListTodo,
} from 'lucide-react';
import { api, Member, Project, TaskItem } from '@/lib/api';
import { formatDateBR, getInitials, getLocalTodayISO } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { ListSkeleton } from '@/components/PageSkeleton';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const TASK_CATEGORIES = ['Casa', 'Compras', 'Manutenção', 'Financeiro', 'Filhos', 'Pets', 'Saúde', 'Outros'];

const ROUTINE_PRESETS = [
  { title: 'Trocar roupa de cama e toalhas', category: 'Casa', interval: 'weekly' as const },
  { title: 'Colocar lixo reciclável para fora', category: 'Casa', interval: 'weekly' as const },
  { title: 'Limpar geladeira e conferir validades', category: 'Casa', interval: 'weekly' as const },
  { title: 'Regar plantas da casa', category: 'Casa', interval: 'weekly' as const },
  { title: 'Limpar filtros do ar-condicionado', category: 'Manutenção', interval: 'monthly' as const },
  { title: 'Lavar tapetes e panos de chão', category: 'Casa', interval: 'weekly' as const },
];

export default function TasksPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const today = getLocalTodayISO();

  // Criação Rápida em 1 linha
  const [quickTitle, setQuickTitle] = useState('');
  const [quickAssignee, setQuickAssignee] = useState<string>('me');
  const [quickDueDate, setQuickDueDate] = useState<string>(today);
  const [showPresets, setShowPresets] = useState(false);

  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [showDone, setShowDone] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);

  const defaultForm = () => ({
    title: '',
    description: '',
    status: 'todo' as 'todo' | 'in_progress' | 'done',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
    category: 'Casa',
    due_date: today,
    due_time: '',
    is_recurring: false,
    recurrence_interval: 'weekly' as 'daily' | 'weekly' | 'monthly',
    assigned_to: user?.id || '',
    project_id: '',
    visibility: 'family' as 'family' | 'selected' | 'private',
  });

  const [form, setForm] = useState(defaultForm);

  const { data: tasksData, isLoading } = useQuery({
    queryKey: ['tasks', 'all', 'all'],
    queryFn: () => api.get<{ tasks: TaskItem[] }>('/api/tasks'),
  });

  const { data: membersData } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects-select'],
    queryFn: () => api.get<{ projects: Project[] }>('/api/projects'),
  });

  const allTasks = tasksData?.tasks || [];
  const members = (membersData?.members || []).filter((m) => m.role !== 'tablet');
  const projects = projectsData?.projects || [];

  // Equilíbrio de carga da casa por membro
  const memberWorkload = useMemo(() => {
    return members.map((m) => {
      const mTasks = allTasks.filter((t) => t.assigned_to === m.id);
      const openCount = mTasks.filter((t) => t.status !== 'done').length;
      const doneCount = mTasks.filter((t) => t.status === 'done').length;
      return { ...m, openCount, doneCount };
    });
  }, [members, allTasks]);

  const filteredTasks = useMemo(() => {
    if (assigneeFilter === 'all') return allTasks;
    return allTasks.filter((t) => t.assigned_to === assigneeFilter);
  }, [allTasks, assigneeFilter]);

  const { overdueTasks, todayTasks, upcomingTasks, doneTasks } = useMemo(() => {
    const overdue: TaskItem[] = [];
    const dueToday: TaskItem[] = [];
    const upcoming: TaskItem[] = [];
    const done: TaskItem[] = [];

    for (const t of filteredTasks) {
      if (t.status === 'done') {
        done.push(t);
      } else if (t.due_date && t.due_date < today) {
        overdue.push(t);
      } else if (t.due_date === today) {
        dueToday.push(t);
      } else {
        upcoming.push(t);
      }
    }
    return { overdueTasks: overdue, todayTasks: dueToday, upcomingTasks: upcoming, doneTasks: done };
  }, [filteredTasks, today]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
  };

  const quickAddMutation = useMutation({
    mutationFn: (payload: any) => api.post('/api/tasks', payload),
    onSuccess: () => {
      invalidate();
      setQuickTitle('');
      toast.success('Tarefa adicionada!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        due_date: form.due_date || null,
        due_time: form.due_time || null,
        assigned_to: form.assigned_to || null,
        project_id: form.project_id || null,
      };
      return editing ? api.put(`/api/tasks/${editing.id}`, payload) : api.post('/api/tasks', payload);
    },
    onSuccess: () => {
      invalidate();
      toast.success(editing ? 'Tarefa atualizada!' : 'Tarefa criada!');
      setOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const toggleDoneMutation = useMutation({
    mutationFn: (task: TaskItem) =>
      api.put(`/api/tasks/${task.id}`, { status: task.status === 'done' ? 'todo' : 'done' }),
    onSuccess: (_data, task) => {
      invalidate();
      const msg =
        task.status !== 'done'
          ? task.is_recurring
            ? 'Tarefa concluída! Próxima recorrência agendada.'
            : 'Tarefa concluída! (+pontos)'
          : 'Tarefa reaberta!';
      toast.success(msg, {
        action: {
          label: 'Desfazer',
          onClick: () => {
            api.put(`/api/tasks/${task.id}`, { status: task.status }).then(invalidate);
          },
        },
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/tasks/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success('Tarefa removida.');
    },
  });

  const openNew = () => {
    setEditing(null);
    setForm(defaultForm());
    setOpen(true);
  };

  const openEdit = (t: TaskItem) => {
    setEditing(t);
    setForm({
      title: t.title,
      description: t.description || '',
      status: t.status,
      priority: t.priority,
      category: t.category || 'Casa',
      due_date: t.due_date || '',
      due_time: t.due_time || '',
      is_recurring: t.is_recurring,
      recurrence_interval: t.recurrence_interval || 'weekly',
      assigned_to: t.assigned_to || '',
      project_id: t.project_id || '',
      visibility: t.visibility,
    });
    setOpen(true);
  };

  const renderTaskRow = (t: TaskItem) => (
    <div key={t.id} className="p-3.5 sm:p-4 flex items-start justify-between gap-3 hover:bg-muted/30 transition-colors">
      <div className="flex items-start gap-3 min-w-0">
        <button
          type="button"
          onClick={() => toggleDoneMutation.mutate(t)}
          className="mt-0.5 shrink-0 cursor-pointer"
        >
          {t.status === 'done' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          ) : (
            <Circle className="w-5 h-5 text-muted-foreground hover:text-teal-600" />
          )}
        </button>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn('font-semibold text-sm', t.status === 'done' && 'line-through text-muted-foreground')}>
              {t.title}
            </span>
            <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
            {(t.priority === 'urgent' || t.priority === 'high') && (
              <Badge variant="destructive" className="text-[10px]">
                {t.priority === 'urgent' ? 'Urgente' : 'Alta'}
              </Badge>
            )}
            {t.is_recurring && (
              <Badge variant="secondary" className="text-[10px] gap-1">
                <Repeat className="w-2.5 h-2.5" />
                {t.recurrence_interval === 'daily' ? 'Diária' : t.recurrence_interval === 'monthly' ? 'Mensal' : 'Semanal'}
              </Badge>
            )}
            {t.project_title && (
              <Badge variant="secondary" className="text-[10px] gap-1">
                <FolderKanban className="w-2.5 h-2.5" /> {t.project_title}
              </Badge>
            )}
            {t.visibility === 'private' && <Lock className="w-3 h-3 text-muted-foreground" />}
          </div>

          {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {t.assignee_name && (
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.assignee_color || '#0f766e' }} />
                {t.assignee_name}
              </span>
            )}
            {t.due_date && (
              <span className={cn('flex items-center gap-1', t.status !== 'done' && t.due_date < today && 'text-rose-600 font-bold')}>
                <Clock className="w-3 h-3" /> {formatDateBR(t.due_date)} {t.due_time ? `às ${t.due_time}` : ''}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
          <Pencil className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-destructive"
          onClick={async () => {
            if (await confirmDialog({ title: `Excluir tarefa "${t.title}"?`, confirmText: 'Excluir', variant: 'destructive' })) {
              deleteMutation.mutate(t.id);
            }
          }}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded && (
        <PageHeader
          title="Tarefas da Casa & Família"
          subtitle="Lançamento rápido, divisão justa entre membros e rotinas recorrentes"
          actions={
            <Button size="sm" onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
              <Plus className="w-4 h-4" /> Detalhada
            </Button>
          }
        />
      )}

      <div className={embedded ? 'space-y-4' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-4'}>
        {/* BARRA DE CRIAÇÃO RÁPIDA EM 1 LINHA */}
        <Card className="border-b-[3px] border-teal-500/30">
          <CardContent className="p-3.5 space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickTitle.trim()) return;
                quickAddMutation.mutate({
                  title: quickTitle.trim(),
                  category: 'Casa',
                  priority: 'medium',
                  status: 'todo',
                  due_date: quickDueDate || null,
                  assigned_to: quickAssignee === 'me' ? user?.id || null : quickAssignee === 'none' ? null : quickAssignee,
                  visibility: 'family',
                });
              }}
              className="flex flex-wrap gap-2"
            >
              <Input
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Nova tarefa rápida... Ex: Tirar lixo, Lavar quintal, Comprar gás (Enter)"
                className="flex-1 min-w-[200px] h-10"
                required
              />
              <Select value={quickAssignee} onValueChange={setQuickAssignee}>
                <SelectTrigger className="w-36 h-10 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="me">Para mim</SelectItem>
                  <SelectItem value="none">Sem dono</SelectItem>
                  {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input
                type="date"
                value={quickDueDate}
                onChange={(e) => setQuickDueDate(e.target.value)}
                className="w-36 h-10 text-xs"
              />
              <Button type="submit" disabled={quickAddMutation.isPending} className="h-10 bg-teal-600 hover:bg-teal-700 text-white gap-1 font-bold">
                <Plus className="w-4 h-4" /> Adicionar
              </Button>
              <Button type="button" variant="outline" onClick={openNew} className="h-10 text-xs font-bold">
                + Completa
              </Button>
            </form>

            {/* Modelos Prontos de Rotina da Casa */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setShowPresets((v) => !v)}
                className="text-xs font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {showPresets ? 'Ocultar rotinas prontas da casa' : 'Rotinas prontas da casa (1 clique)'}
              </button>
              <span className="text-[11px] text-muted-foreground">
                Concluir tarefas gera pontos no ranking da família!
              </span>
            </div>

            {showPresets && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ROUTINE_PRESETS.map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() =>
                      quickAddMutation.mutate({
                        title: p.title,
                        category: p.category,
                        priority: 'medium',
                        status: 'todo',
                        due_date: today,
                        is_recurring: true,
                        recurrence_interval: p.interval,
                        assigned_to: user?.id || null,
                        visibility: 'family',
                      })
                    }
                    className="px-2.5 py-1 rounded-xl border bg-muted/40 hover:bg-teal-500/10 hover:border-teal-500/40 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-teal-600" /> {p.title}{' '}
                    <span className="text-[10px] text-muted-foreground">({p.interval === 'monthly' ? 'mensal' : 'semanal'})</span>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* EQUILÍBRIO DE CARGA POR MEMBRO (TAMBÉM FILTRA EM 1 CLIQUE) */}
        {memberWorkload.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setAssigneeFilter('all')}
              className={cn(
                'px-3.5 py-2 rounded-2xl border text-xs font-extrabold shrink-0 cursor-pointer transition-all',
                assigneeFilter === 'all'
                  ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                  : 'bg-card hover:bg-muted border-border'
              )}
            >
              Todos ({allTasks.filter((t) => t.status !== 'done').length} abertas)
            </button>

            {memberWorkload.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setAssigneeFilter(assigneeFilter === m.id ? 'all' : m.id)}
                className={cn(
                  'flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-2xl border shrink-0 cursor-pointer transition-all',
                  assigneeFilter === m.id
                    ? 'bg-card border-teal-500 border-b-[3px] shadow-xs ring-1 ring-teal-500/20'
                    : 'bg-card/70 hover:bg-card border-border/80'
                )}
              >
                <div
                  className="w-7 h-7 rounded-xl flex items-center justify-center text-white text-[10px] font-black shrink-0"
                  style={{ backgroundColor: m.color || '#0d9488' }}
                >
                  {getInitials(m.name)}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs font-extrabold truncate max-w-[110px]">{m.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    <strong>{m.openCount}</strong> abertas • {m.doneCount} feitas ✓
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* GRUPOS POR URGÊNCIA REAL */}
        {isLoading ? (
          <Card><CardContent className="p-0"><ListSkeleton rows={5} /></CardContent></Card>
        ) : filteredTasks.length === 0 ? (
          <Card>
            <CardContent className="p-10 text-center text-sm text-muted-foreground">
              Nenhuma tarefa encontrada. Digite acima para criar em segundos!
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {overdueTasks.length > 0 && (
              <Card className="border-b-[3px] border-rose-500/40 overflow-hidden">
                <div className="px-4 py-2 bg-rose-500/10 border-b text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5" /> Atrasadas ({overdueTasks.length})
                </div>
                <CardContent className="p-0 divide-y divide-border">
                  {overdueTasks.map(renderTaskRow)}
                </CardContent>
              </Card>
            )}

            {todayTasks.length > 0 && (
              <Card className="border-b-[3px] border-teal-500/35 overflow-hidden">
                <div className="px-4 py-2 bg-teal-500/10 border-b text-xs font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" /> Para Hoje ({todayTasks.length})
                </div>
                <CardContent className="p-0 divide-y divide-border">
                  {todayTasks.map(renderTaskRow)}
                </CardContent>
              </Card>
            )}

            {upcomingTasks.length > 0 && (
              <Card className="border-b-[3px] overflow-hidden">
                <div className="px-4 py-2 bg-muted/40 border-b text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <ListTodo className="w-3.5 h-3.5" /> Próximas &amp; Rotina ({upcomingTasks.length})
                </div>
                <CardContent className="p-0 divide-y divide-border">
                  {upcomingTasks.map(renderTaskRow)}
                </CardContent>
              </Card>
            )}

            {doneTasks.length > 0 && (
              <Card className="overflow-hidden opacity-90">
                <button
                  type="button"
                  onClick={() => setShowDone((v) => !v)}
                  className="w-full px-4 py-2.5 bg-emerald-500/10 border-b text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Concluídas ({doneTasks.length})
                  </span>
                  <span className="text-[11px]">{showDone ? 'Ocultar' : 'Mostrar'}</span>
                </button>
                {showDone && (
                  <CardContent className="p-0 divide-y divide-border">
                    {doneTasks.slice(0, 20).map(renderTaskRow)}
                  </CardContent>
                )}
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Modal Criar / Editar Tarefa Detalhada */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Tarefa' : 'Nova Tarefa Detalhada'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Título *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex: Levar carro na revisão, Agendar pediatra" required />
            </div>

            <div className="space-y-1.5">
              <Label>Descrição (opcional)</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TASK_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Prioridade</Label>
                <Select value={form.priority} onValueChange={(v: any) => setForm({ ...form, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Baixa</SelectItem>
                    <SelectItem value="medium">Média</SelectItem>
                    <SelectItem value="high">Alta</SelectItem>
                    <SelectItem value="urgent">Urgente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Responsável</Label>
                <Select value={form.assigned_to || 'none'} onValueChange={(v) => setForm({ ...form, assigned_to: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem responsável</SelectItem>
                    {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Projeto (opcional)</Label>
                <Select value={form.project_id || 'none'} onValueChange={(v) => setForm({ ...form, project_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Prazo</Label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Horário (opcional)</Label>
                <Input type="time" value={form.due_time} onChange={(e) => setForm({ ...form, due_time: e.target.value })} />
              </div>
            </div>

            <div className="p-3 rounded-lg border bg-muted/20 space-y-3">
              <div className="flex items-center gap-2">
                <Checkbox id="task_rec" checked={form.is_recurring} onCheckedChange={(v) => setForm({ ...form, is_recurring: Boolean(v) })} />
                <Label htmlFor="task_rec" className="cursor-pointer">Tarefa recorrente (gera próxima automaticamente ao concluir)</Label>
              </div>
              {form.is_recurring && (
                <Select value={form.recurrence_interval} onValueChange={(v: any) => setForm({ ...form, recurrence_interval: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Diária</SelectItem>
                    <SelectItem value="weekly">Semanal</SelectItem>
                    <SelectItem value="monthly">Mensal</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white font-bold" disabled={saveMutation.isPending}>
                Salvar Tarefa
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
