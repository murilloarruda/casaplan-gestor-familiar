import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, CheckCircle2, Circle, Clock, Repeat, Trash2, Pencil, FolderKanban, Lock } from 'lucide-react';
import { api, Member, Project, TaskItem } from '@/lib/api';
import { formatDateBR } from '@/lib/format';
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

export default function TasksPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const [statusFilter, setStatusFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);

  const defaultForm = () => ({
    title: '',
    description: '',
    status: 'todo' as 'todo' | 'in_progress' | 'done',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
    category: 'Casa',
    due_date: '',
    due_time: '',
    is_recurring: false,
    recurrence_interval: 'weekly' as 'daily' | 'weekly' | 'monthly',
    assigned_to: user?.id || '',
    project_id: '',
    visibility: 'family' as 'family' | 'selected' | 'private',
  });

  const [form, setForm] = useState(defaultForm);

  const { data: tasksData, isLoading } = useQuery({
    queryKey: ['tasks', statusFilter, assigneeFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (assigneeFilter !== 'all') qs.set('assigned_to', assigneeFilter);
      return api.get<{ tasks: TaskItem[] }>(`/api/tasks?${qs.toString()}`);
    },
  });

  const { data: membersData } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects-select'],
    queryFn: () => api.get<{ projects: Project[] }>('/api/projects'),
  });

  const tasks = tasksData?.tasks || [];
  const members = membersData?.members || [];
  const projects = projectsData?.projects || [];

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
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
      toast.success(editing ? 'Tarefa atualizada!' : 'Tarefa criada!');
      setOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const toggleDoneMutation = useMutation({
    mutationFn: (task: TaskItem) =>
      api.put(`/api/tasks/${task.id}`, { status: task.status === 'done' ? 'todo' : 'done' }),
    onSuccess: (_data, task) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
      const msg = task.status !== 'done'
        ? (task.is_recurring ? 'Tarefa concluída! Próxima recorrência agendada.' : 'Tarefa concluída!')
        : 'Tarefa reaberta!';
      toast.success(msg, {
        action: {
          label: 'Desfazer',
          onClick: () => {
            api.put(`/api/tasks/${task.id}`, { status: task.status }).then(() => {
              queryClient.invalidateQueries({ queryKey: ['tasks'] });
              queryClient.invalidateQueries({ queryKey: ['tasks-dashboard'] });
            });
          },
        },
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/tasks/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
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

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Tarefas da Casa & Família"
          subtitle="Distribua afazeres, prazos e rotinas recorrentes entre os membros"
          actions={
            <Button size="sm" onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
              <Plus className="w-4 h-4" /> Nova Tarefa
            </Button>
          }
        />
      ) : (
        <div className="flex justify-end mb-4">
          <Button size="sm" onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
            <Plus className="w-4 h-4" /> Nova Tarefa
          </Button>
        </div>
      )}

      <div className={embedded ? 'space-y-5' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-5'}>
        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-3">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos status</SelectItem>
              <SelectItem value="todo">A fazer</SelectItem>
              <SelectItem value="in_progress">Em andamento</SelectItem>
              <SelectItem value="done">Concluídas</SelectItem>
            </SelectContent>
          </Select>

          <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
            <SelectTrigger className="w-48 h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os membros</SelectItem>
              {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Lista */}
        <Card>
          <CardContent className="p-0 divide-y divide-border">
            {isLoading ? (
              <ListSkeleton rows={5} />
            ) : tasks.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                Nenhuma tarefa encontrada. Clique em "Nova Tarefa" para criar a primeira!
              </div>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="p-4 flex items-start justify-between gap-3 hover:bg-muted/30 transition-colors">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleDoneMutation.mutate(t)}
                      className="mt-0.5 shrink-0"
                    >
                      {t.status === 'done' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Circle className="w-5 h-5 text-muted-foreground hover:text-teal-600" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-semibold text-sm ${t.status === 'done' ? 'line-through text-muted-foreground' : ''}`}>
                          {t.title}
                        </span>
                        <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                        <Badge
                          variant={t.priority === 'urgent' || t.priority === 'high' ? 'destructive' : 'secondary'}
                          className="text-[10px]"
                        >
                          {t.priority === 'urgent' ? 'Urgente' : t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Média' : 'Baixa'}
                        </Badge>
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
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.assignee_color || '#0f766e' }} />
                            {t.assignee_name}
                          </span>
                        )}
                        {t.due_date && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {formatDateBR(t.due_date)} {t.due_time ? `às ${t.due_time}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      onClick={async () => {
                        if (await confirmDialog({ title: `Excluir tarefa "${t.title}"?`, confirmText: 'Excluir' })) {
                          deleteMutation.mutate(t.id);
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Tarefa */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Tarefa' : 'Nova Tarefa Familiar'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Título</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex: Fazer compras da semana, Pagar IPTU" required />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Responsável</Label>
                <Select value={form.assigned_to || 'none'} onValueChange={(v) => setForm({ ...form, assigned_to: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Qualquer membro</SelectItem>
                    {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TASK_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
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
              <div className="space-y-1.5">
                <Label>Prazo</Label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Horário</Label>
                <Input type="time" value={form.due_time} onChange={(e) => setForm({ ...form, due_time: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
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
              <div className="space-y-1.5">
                <Label>Visibilidade</Label>
                <Select value={form.visibility} onValueChange={(v: any) => setForm({ ...form, visibility: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="family">Toda a família</SelectItem>
                    <SelectItem value="private">Somente eu</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-lg border bg-muted/20">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox checked={form.is_recurring} onCheckedChange={(v) => setForm({ ...form, is_recurring: Boolean(v) })} />
                <span>Tarefa recorrente</span>
              </label>
              {form.is_recurring && (
                <Select value={form.recurrence_interval} onValueChange={(v: any) => setForm({ ...form, recurrence_interval: v })}>
                  <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Diária</SelectItem>
                    <SelectItem value="weekly">Semanal</SelectItem>
                    <SelectItem value="monthly">Mensal</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Detalhes</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
