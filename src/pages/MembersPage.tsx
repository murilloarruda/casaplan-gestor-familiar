import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Pencil, Trash2, Shield, Wallet, Mail } from 'lucide-react';
import { api, Member } from '@/lib/api';
import { formatCurrency, getInitials } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#ca8a04', '#dc2626'];

export default function MembersPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'member' as 'admin' | 'member',
    relationship: 'Membro',
    monthly_income: '',
    color: '#2563eb',
  });

  const { data } = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<{ members: Member[] }>('/api/members'),
  });

  const members = data?.members || [];
  const totalFamilyIncome = members.reduce((sum, m) => sum + Number(m.monthly_income || 0), 0);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        return api.put(`/api/members/${editing.id}`, {
          name: form.name,
          role: form.role,
          relationship: form.relationship,
          monthly_income: Number(form.monthly_income || 0),
          color: form.color,
          ...(form.password ? { password: form.password } : {}),
        });
      }
      return api.post('/api/members', {
        ...form,
        monthly_income: Number(form.monthly_income || 0),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] });
      toast.success(editing ? 'Membro atualizado!' : 'Membro adicionado à família!');
      setOpen(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/members/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] });
      toast.success('Membro removido.');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      email: '',
      password: '',
      role: 'member',
      relationship: 'Cônjuge',
      monthly_income: '',
      color: COLORS[members.length % COLORS.length],
    });
    setOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setForm({
      name: m.name,
      email: m.email,
      password: '',
      role: m.role,
      relationship: m.relationship || 'Membro',
      monthly_income: String(m.monthly_income || ''),
      color: m.color || '#0f766e',
    });
    setOpen(true);
  };

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Membros da Família"
          subtitle="Gerencie acessos, cores de identificação e renda base para o rateio proporcional"
          actions={
            isAdmin && (
              <Button onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-2">
                <UserPlus className="w-4 h-4" />
                <span className="hidden sm:inline">Novo Membro</span>
              </Button>
            )
          }
        />
      ) : (
        isAdmin && (
          <div className="flex justify-end mb-4">
            <Button size="sm" onClick={openNew} className="bg-teal-600 hover:bg-teal-700 text-white gap-2">
              <UserPlus className="w-4 h-4" />
              <span>Novo Membro</span>
            </Button>
          </div>
        )
      )}

      <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-6'}>
        {/* Resumo de Renda Base */}
        <Card className="bg-teal-600/5 border-teal-600/20">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Renda Base Somada da Família ({members.length} membros)</p>
                <p className="text-xl font-bold text-teal-700 dark:text-teal-300">{formatCurrency(totalFamilyIncome)}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground max-w-md">
              A renda base de cada membro é usada automaticamente quando você escolhe a opção de <strong>Rateio Proporcional ao Salário</strong> em uma despesa compartilhada.
            </p>
          </CardContent>
        </Card>

        {/* Grid de Membros */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((m) => {
            const sharePct = totalFamilyIncome > 0
              ? ((Number(m.monthly_income || 0) / totalFamilyIncome) * 100).toFixed(1)
              : '0.0';
            return (
              <Card key={m.id}>
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar className="w-12 h-12">
                        {m.avatar_url && <AvatarImage src={m.avatar_url} alt={m.name} />}
                        <AvatarFallback style={{ backgroundColor: m.color }} className="text-white font-bold">
                          {getInitials(m.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold truncate">{m.name}</p>
                          {m.role === 'admin' && (
                            <Badge variant="secondary" className="text-[10px] gap-1">
                              <Shield className="w-2.5 h-2.5" /> Admin
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{m.relationship}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 truncate mt-0.5">
                          <Mail className="w-3 h-3" /> {m.email}
                        </p>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(m)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        {m.id !== user?.id && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={async () => {
                              if (await confirmDialog({ title: `Remover ${m.name} da família?`, description: 'O acesso deste membro será removido.', confirmText: 'Remover' })) {
                                deleteMutation.mutate(m.id);
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t flex items-center justify-between text-xs">
                    <div>
                      <span className="text-muted-foreground block">Renda Base</span>
                      <span className="font-semibold text-sm">{formatCurrency(m.monthly_income)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground block">Peso no Rateio</span>
                      <Badge variant="outline">{sharePct}%</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Modal Criar / Editar Membro */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Membro' : 'Adicionar Membro da Família'}</DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Nome Completo</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Parentesco</Label>
                <Input value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} placeholder="Ex: Esposa, Filho" />
              </div>
            </div>

            {!editing && (
              <div className="space-y-1.5">
                <Label>E-mail de Acesso</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{editing ? 'Nova Senha (opcional)' : 'Senha Inicial (mín. 6)'}</Label>
                <Input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required={!editing}
                  minLength={6}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Permissão</Label>
                <Select value={form.role} onValueChange={(v: any) => setForm({ ...form, role: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Membro</SelectItem>
                    <SelectItem value="admin">Administrador</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Salário / Renda Mensal Base (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={form.monthly_income}
                onChange={(e) => setForm({ ...form, monthly_income: e.target.value })}
                placeholder="0,00"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Cor de Identificação</Label>
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${form.color === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white" disabled={saveMutation.isPending}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
