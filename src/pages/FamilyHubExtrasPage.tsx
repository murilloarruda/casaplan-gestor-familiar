import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Trophy, Gift, Bell, MessageCircle, Copy, Plus, Trash2, CheckCircle2, Vote } from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatDateBR, getInitials } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

export default function FamilyHubExtrasPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { familyName, user } = useAuth();
  const queryClient = useQueryClient();
  const [rewardOpen, setRewardOpen] = useState(false);
  const [rewardForm, setRewardForm] = useState({ title: '', points_cost: '50', allowance_value: '0' });
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('');

  const { data: gamData } = useQuery({
    queryKey: ['gamification'],
    queryFn: () => api.get<{ leaderboard: any[]; rewards: any[]; history: any[] }>('/api/gamification'),
  });

  const { data: digest } = useQuery({
    queryKey: ['digest-today'],
    queryFn: () => api.get<any>('/api/digest/today'),
  });

  const { data: pollsData } = useQuery({
    queryKey: ['polls'],
    queryFn: () => api.get<{ polls: any[] }>('/api/polls'),
  });

  const createPollMutation = useMutation({
    mutationFn: () =>
      api.post('/api/polls', {
        question: pollQuestion,
        options: pollOptionsText.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['polls'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
      setPollQuestion('');
      setPollOptionsText('');
      toast.success('Enquete criada!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const votePollMutation = useMutation({
    mutationFn: ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      api.post(`/api/polls/${pollId}/vote`, { option_id: optionId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['polls'] });
      queryClient.invalidateQueries({ queryKey: ['wallboard'] });
      toast.success('Voto registrado!');
    },
  });

  const deletePollMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/polls/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['polls'] }),
  });

  const createRewardMutation = useMutation({
    mutationFn: () =>
      api.post('/api/rewards', {
        title: rewardForm.title,
        points_cost: Number(rewardForm.points_cost),
        allowance_value: Number(rewardForm.allowance_value || 0),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gamification'] });
      toast.success('Recompensa criada!');
      setRewardOpen(false);
      setRewardForm({ title: '', points_cost: '50', allowance_value: '0' });
    },
  });

  const redeemMutation = useMutation({
    mutationFn: (rewardId: string) => api.post(`/api/rewards/${rewardId}/redeem`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gamification'] });
      toast.success('Recompensa resgatada com sucesso! 🎉');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteRewardMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/rewards/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gamification'] }),
  });

  const buildDigestText = () => {
    if (!digest) return '';
    const lines = [`🏠 *Resumo Diário — ${familyName}* (${formatDateBR(digest.date)})`, ''];
    if (digest.bills?.length) {
      lines.push('🧾 *Contas Próximas / Pendentes:*');
      digest.bills.forEach((b: any) => lines.push(`• ${b.title}: ${formatCurrency(b.amount)} (venc. ${formatDateBR(b.due_date)})`));
      lines.push('');
    }
    if (digest.events?.length) {
      lines.push('📅 *Compromissos de Hoje:*');
      digest.events.forEach((e: any) => lines.push(`• ${e.start_at.slice(11, 16)} — ${e.title}${e.location ? ` (${e.location})` : ''}`));
      lines.push('');
    }
    if (digest.tasks?.length) {
      lines.push('✅ *Tarefas Prioritárias:*');
      digest.tasks.forEach((t: any) => lines.push(`• ${t.title}${t.assignee_name ? ` [${t.assignee_name}]` : ''}`));
      lines.push('');
    }
    const alertsCount = (digest.alerts?.maintenance?.length || 0) + (digest.alerts?.health?.length || 0) + (digest.alerts?.warranties?.length || 0);
    if (alertsCount > 0) {
      lines.push('⚠️ *Alertas (30 dias):*');
      digest.alerts?.maintenance?.forEach((m: any) => lines.push(`• Manutenção: ${m.asset_name} - ${m.service_title} (${formatDateBR(m.next_due_date)})`));
      digest.alerts?.health?.forEach((h: any) => lines.push(`• Saúde/Pet: ${h.subject_name} - ${h.title} (${formatDateBR(h.next_due_date)})`));
      digest.alerts?.warranties?.forEach((w: any) => lines.push(`• Garantia vencendo: ${w.title} (${formatDateBR(w.warranty_expiry)})`));
    }
    return lines.join('\n');
  };

  const triggerBrowserNotification = async () => {
    if (!('Notification' in window)) {
      toast.error('Este navegador não suporta notificações.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification(`CasaPlan — ${familyName}`, {
        body: `Hoje: ${digest?.bills?.length || 0} conta(s), ${digest?.events?.length || 0} compromisso(s) e ${digest?.tasks?.length || 0} tarefa(s).`,
        icon: '/icon-192.png',
      });
      toast.success('Notificações ativadas neste dispositivo!');
    }
  };

  const leaderboard = gamData?.leaderboard || [];
  const rewards = gamData?.rewards || [];
  const history = gamData?.history || [];

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded && (
        <PageHeader
          title="Rotinas, Pontos & Resumo Diário"
          subtitle="Gamificação de tarefas com recompensas/mesada e resumo matinal pronto para o grupo do WhatsApp"
        />
      )}

      <div className={embedded ? '' : 'max-w-7xl mx-auto p-4 sm:p-6'}>
        <Tabs defaultValue="digest" className="space-y-5">
          <TabsList className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 w-full max-w-lg h-auto gap-1 p-1">
            <TabsTrigger value="digest" className="gap-1.5 py-2"><Bell className="w-4 h-4" /> Resumo Diário</TabsTrigger>
            <TabsTrigger value="points" className="gap-1.5 py-2"><Trophy className="w-4 h-4" /> Pontos & Mesada</TabsTrigger>
            <TabsTrigger value="polls" className="gap-1.5 py-2"><Vote className="w-4 h-4" /> Enquetes</TabsTrigger>
          </TabsList>

          {/* ABA 1: RESUMO DIÁRIO + WHATSAPP */}
          <TabsContent value="digest" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Resumo de Hoje ({digest?.date ? formatDateBR(digest.date) : '—'})</CardTitle>
                  <CardDescription>Envie o boletim da casa para o grupo da família no WhatsApp em 1 toque</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={triggerBrowserNotification} className="gap-1.5">
                    <Bell className="w-4 h-4" /> Testar Notificação Push
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      navigator.clipboard.writeText(buildDigestText());
                      toast.success('Resumo copiado!');
                    }}
                  >
                    <Copy className="w-4 h-4" /> Copiar Texto
                  </Button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(buildDigestText())}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                      <MessageCircle className="w-4 h-4" /> Enviar no WhatsApp
                    </Button>
                  </a>
                </div>
              </CardHeader>
              <CardContent>
                <pre className="p-4 rounded-xl bg-muted/40 border text-xs sm:text-sm whitespace-pre-wrap font-sans leading-relaxed">
                  {buildDigestText() || 'Carregando resumo...'}
                </pre>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 2: PONTOS, RECOMPENSAS & MESADA */}
          <TabsContent value="points" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Placar */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500" /> Placar da Família
                  </CardTitle>
                  <CardDescription>Concluir tarefas gera pontos automaticamente (+10 a +25 pts)</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {leaderboard.map((m, idx) => (
                    <div key={m.id} className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-sm w-5 text-muted-foreground">#{idx + 1}</span>
                        <Avatar className="w-9 h-9">
                          <AvatarFallback style={{ backgroundColor: m.color }} className="text-white text-xs font-bold">
                            {getInitials(m.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="text-sm font-semibold">{m.name}</p>
                          <p className="text-[11px] text-muted-foreground">{m.relationship}</p>
                        </div>
                      </div>
                      <Badge className="bg-amber-500 text-white font-bold">{m.points} pts</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Loja de Recompensas / Mesada */}
              <Card className="lg:col-span-2">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Gift className="w-4 h-4 text-teal-600" /> Recompensas & Mesada
                    </CardTitle>
                    <CardDescription>Troque pontos por recompensas da família ou bônus de mesada</CardDescription>
                  </div>
                  <Button size="sm" onClick={() => setRewardOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1">
                    <Plus className="w-4 h-4" /> Nova
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {rewards.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Cadastre recompensas (ex: Escolher o filme de sexta, Bônus R$ 20 de mesada, Noite da Pizza).
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {rewards.map((r) => (
                        <div key={r.id} className="p-3.5 rounded-xl border flex flex-col justify-between gap-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-sm">{r.title}</p>
                              {r.allowance_value > 0 && (
                                <p className="text-xs text-emerald-600 font-medium">Valor mesada: {formatCurrency(r.allowance_value)}</p>
                              )}
                            </div>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteRewardMutation.mutate(r.id)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                          <div className="flex items-center justify-between">
                            <Badge variant="outline">{r.points_cost} pts</Badge>
                            <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => redeemMutation.mutate(r.id)}>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Resgatar
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {history.length > 0 && (
                    <div className="pt-4 border-t space-y-1.5">
                      <p className="text-xs font-semibold uppercase text-muted-foreground">Últimas movimentações</p>
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {history.map((h) => (
                          <div key={h.id} className="text-xs flex justify-between py-1">
                            <span><strong>{h.member_name}</strong> — {h.reason}</span>
                            <span className={`font-bold ${h.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {h.points >= 0 ? `+${h.points}` : h.points} pts
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ABA 3: ENQUETES / VOTAÇÕES DA FAMÍLIA */}
          <TabsContent value="polls" className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Nova Votação da Família</CardTitle>
                <CardDescription>Decida junto o filme de sexta, o almoço de domingo ou o destino das férias</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => { e.preventDefault(); createPollMutation.mutate(); }} className="space-y-3">
                  <Input value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} placeholder="Pergunta (ex: Onde vamos almoçar domingo?)" required />
                  <Input value={pollOptionsText} onChange={(e) => setPollOptionsText(e.target.value)} placeholder="Opções separadas por vírgula (ex: Churrasco, Pizza, Comida Japonesa)" required />
                  <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                    <Plus className="w-4 h-4" /> Criar Enquete
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(pollsData?.polls || []).map((poll) => {
                const totalVotes = poll.options.reduce((s: number, o: any) => s + (o.votes?.length || 0), 0);
                return (
                  <Card key={poll.id}>
                    <CardHeader className="pb-2 flex flex-row items-start justify-between">
                      <div>
                        <CardTitle className="text-base">{poll.question}</CardTitle>
                        <CardDescription>{totalVotes} voto(s) registrados</CardDescription>
                      </div>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deletePollMutation.mutate(poll.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {poll.options.map((opt: any) => {
                        const count = opt.votes?.length || 0;
                        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                        const myVote = opt.votes?.includes(user?.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => votePollMutation.mutate({ pollId: poll.id, optionId: opt.id })}
                            className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                              myVote ? 'border-teal-600 bg-teal-600/10' : 'hover:bg-muted/40'
                            }`}
                          >
                            <div className="flex justify-between text-sm font-medium">
                              <span>{opt.label} {myVote ? '✓' : ''}</span>
                              <span>{count} ({pct}%)</span>
                            </div>
                          </button>
                        );
                      })}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal Nova Recompensa */}
      <Dialog open={rewardOpen} onOpenChange={setRewardOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Recompensa / Mesada</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createRewardMutation.mutate(); }} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Título</Label>
              <Input value={rewardForm.title} onChange={(e) => setRewardForm({ ...rewardForm, title: e.target.value })} placeholder="Ex: Escolher o filme, Bônus Mesada R$ 20" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Custo em Pontos</Label>
                <Input type="number" min="5" value={rewardForm.points_cost} onChange={(e) => setRewardForm({ ...rewardForm, points_cost: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Valor Mesada (R$, opcional)</Label>
                <Input type="number" step="0.01" value={rewardForm.allowance_value} onChange={(e) => setRewardForm({ ...rewardForm, allowance_value: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRewardOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
