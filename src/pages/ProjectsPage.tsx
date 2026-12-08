import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, FolderKanban, CheckCircle2, Circle, Trash2, Calendar, Wallet, Pencil, Receipt } from 'lucide-react';
import { api, Project } from '@/lib/api';
import { formatCurrency, formatDateBR } from '@/lib/format';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { CardsGridSkeleton } from '@/components/PageSkeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const STATUS_LABELS: Record<string, string> = {
  planning: 'Planejando',
  active: 'Em andamento',
  paused: 'Pausado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

export default function ProjectsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expenseProject, setExpenseProject] = useState<Project | null>(null);
  const [expForm, setExpForm] = useState({ title: '', amount: '', due_date: new Date().toISOString().slice(0, 10), split_type: 'proportional' });
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    title: '',
    description: '',
    status: 'active' as Project['status'],
    budget: '',
    start_date: new Date().toISOString().slice(0, 10),
    target_date: '',
    visibility: 'family' as 'family' | 'private',
    color: '#0f766e',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api.get<{ projects: Project[] }>('/api/projects'),
  });

  const projects = data?.projects || [];

  const saveProjectMutation = useMutation({
    mutationFn: () => {
      const payload = { ...form, budget: Number(form.budget || 0) };
      return editingId ? api.put(`/api/projects/${editingId}`, payload) : api.post('/api/projects', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success(editingId ? 'Projeto atualizado!' : 'Projeto criado!');
      setOpen(false);
      setEditingId(null);
      setForm({ ...form, title: '', description: '', budget: '', target_date: '' });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const addProjectExpenseMutation = useMutation({
    mutationFn: () => {
      if (!expenseProject) return Promise.resolve();
      return api.post('/api/transactions', {
        title: expForm.title.trim(),
        type: 'expense',
        amount: Number(String(expForm.amount).replace(',', '.')),
        due_date: expForm.due_date,
        status: 'paid',
        payment_method: 'pix',
        project_id: expenseProject.id,
        visibility: 'family',
        split_type: expForm.split_type,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['transactions-hub'] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
      toast.success('Gasto lançado no projeto e no Financeiro!');
      setExpenseProject(null);
      setExpForm({ title: '', amount: '', due_date: new Date().toISOString().slice(0, 10), split_type: 'proportional' });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openNewProject = () => {
    setEditingId(null);
    setForm({
      title: '',
      description: '',
      status: 'active',
      budget: '',
      start_date: new Date().toISOString().slice(0, 10),
      target_date: '',
      visibility: 'family',
      color: '#0f766e',
    });
    setOpen(true);
  };

  const openEditProject = (p: Project) => {
    setEditingId(p.id);
    setForm({
      title: p.title,
      description: p.description || '',
      status: p.status,
      budget: p.budget ? String(p.budget) : '',
      start_date: p.start_date || new Date().toISOString().slice(0, 10),
      target_date: p.target_date || '',
      visibility: p.visibility === 'private' ? 'private' : 'family',
      color: p.color || '#0f766e',
    });
    setOpen(true);
  };

  const deleteProjectMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/projects/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Projeto excluído.');
    },
  });

  const addMilestoneMutation = useMutation({
    mutationFn: ({ projectId, title }: { projectId: string; title: string }) =>
      api.post(`/api/projects/${projectId}/milestones`, { title }),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setMilestoneInputs((prev) => ({ ...prev, [vars.projectId]: '' }));
    },
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: ({ id, is_completed }: { id: string; is_completed: boolean }) =>
      api.patch(`/api/milestones/${id}`, { is_completed }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects'] }),
  });

  const deleteMilestoneMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/milestones/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects'] }),
  });

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Projetos da Família"
          subtitle="Planeje reformas, viagens e objetivos com checklist de etapas e orçamento integrado às finanças"
          actions={
            <Button size="sm" onClick={openNewProject} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
              <Plus className="w-4 h-4" /> Novo Projeto
            </Button>
          }
        />
      ) : (
        <div className="flex justify-end mb-4">
          <Button size="sm" onClick={openNewProject} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
            <Plus className="w-4 h-4" /> Novo Projeto
          </Button>
        </div>
      )}

      <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-6'}>
        {isLoading ? (
          <CardsGridSkeleton count={2} />
        ) : projects.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center space-y-2">
              <FolderKanban className="w-10 h-10 mx-auto text-muted-foreground/50" />
              <p className="font-semibold">Nenhum projeto cadastrado</p>
              <p className="text-xs text-muted-foreground">Crie projetos como "Viagem de Férias" ou "Reforma da Sala" e vincule despesas diretamente a eles.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {projects.map((p) => {
              const budgetPct = p.budget > 0 ? Math.min(100, Math.round((p.total_spent / p.budget) * 100)) : 0;
              const overBudget = p.budget > 0 && p.total_spent > p.budget;

              return (
                <Card key={p.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.color }} />
                          <CardTitle className="text-base">{p.title}</CardTitle>
                        </div>
                        {p.description && <CardDescription className="mt-1">{p.description}</CardDescription>}
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge variant="secondary">{STATUS_LABELS[p.status] || p.status}</Badge>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-teal-600"
                          title="Lançar gasto neste projeto"
                          onClick={() => {
                            setExpenseProject(p);
                            setExpForm({
                              title: `${p.title} — `,
                              amount: '',
                              due_date: new Date().toISOString().slice(0, 10),
                              split_type: 'proportional',
                            });
                          }}
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground"
                          title="Editar projeto"
                          onClick={() => openEditProject(p)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={async () => {
                            if (await confirmDialog({ title: `Excluir projeto "${p.title}"?`, confirmText: 'Excluir', variant: 'destructive' })) deleteProjectMutation.mutate(p.id);
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 flex-1">
                    {/* Métricas de Orçamento & Progresso */}
                    <div className="grid grid-cols-2 gap-3 p-3 rounded-lg border bg-muted/20 text-xs">
                      <div className="space-y-1">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Wallet className="w-3 h-3" /> Orçamento Integrado
                        </span>
                        <p className={`font-bold text-sm ${overBudget ? 'text-rose-600' : ''}`}>
                          {formatCurrency(p.total_spent)} / {formatCurrency(p.budget)}
                        </p>
                        <Progress value={budgetPct} className="h-1.5" />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Progresso & Meta
                        </span>
                        <p className="font-bold text-sm">{p.progress}% concluído</p>
                        <p className="text-[11px] text-muted-foreground">
                          Meta: {p.target_date ? formatDateBR(p.target_date) : 'Sem prazo'}
                        </p>
                      </div>
                    </div>

                    {/* Etapas / Checklist */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Etapas ({p.milestones.filter((m) => m.is_completed).length}/{p.milestones.length})
                      </p>

                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {p.milestones.map((m) => (
                          <div key={m.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border bg-card text-xs">
                            <button
                              type="button"
                              onClick={() => toggleMilestoneMutation.mutate({ id: m.id, is_completed: !m.is_completed })}
                              className="flex items-center gap-2 text-left min-w-0 flex-1"
                            >
                              {m.is_completed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 text-muted-foreground shrink-0" />
                              )}
                              <span className={m.is_completed ? 'line-through text-muted-foreground truncate' : 'truncate'}>
                                {m.title}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMilestoneMutation.mutate(m.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = (milestoneInputs[p.id] || '').trim();
                          if (val) addMilestoneMutation.mutate({ projectId: p.id, title: val });
                        }}
                        className="flex gap-2 pt-1"
                      >
                        <Input
                          value={milestoneInputs[p.id] || ''}
                          onChange={(e) => setMilestoneInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder="Adicionar nova etapa..."
                          className="h-8 text-xs"
                        />
                        <Button type="submit" size="sm" variant="outline" className="h-8">
                          <Plus className="w-3.5 h-3.5" />
                        </Button>
                      </form>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Novo / Editar Projeto */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Projeto Familiar' : 'Novo Projeto Familiar'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveProjectMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Nome do Projeto</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex: Reforma da Cozinha, Viagem Julho" required />
            </div>
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Orçamento Previsto (R$)</Label>
                <Input type="number" step="0.01" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="0,00" />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v: any) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="planning">Planejando</SelectItem>
                    <SelectItem value="active">Em andamento</SelectItem>
                    <SelectItem value="paused">Pausado</SelectItem>
                    <SelectItem value="completed">Concluído</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Data de Início</Label>
                <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Meta / Prazo Final</Label>
                <Input type="date" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white font-bold" disabled={saveProjectMutation.isPending}>
                {editingId ? 'Salvar Alterações' : 'Criar Projeto'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Lançar Gasto Direto no Projeto */}
      <Dialog open={Boolean(expenseProject)} onOpenChange={(o) => !o && setExpenseProject(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Lançar Gasto — {expenseProject?.title}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addProjectExpenseMutation.mutate();
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1">
              <Label>Descrição do Gasto *</Label>
              <Input value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Valor (R$) *</Label>
                <Input type="number" step="0.01" min="0.01" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label>Data</Label>
                <Input type="date" value={expForm.due_date} onChange={(e) => setExpForm({ ...expForm, due_date: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Rateio Familiar</Label>
              <Select value={expForm.split_type} onValueChange={(v) => setExpForm({ ...expForm, split_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Proporcional à Renda</SelectItem>
                  <SelectItem value="equal">Igualitário (50/50)</SelectItem>
                  <SelectItem value="none">Sem rateio</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setExpenseProject(null)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white font-bold" disabled={addProjectExpenseMutation.isPending}>
                Lançar no Projeto
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
