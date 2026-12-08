import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  CalendarClock,
  Receipt,
  FileSpreadsheet,
  Copy,
  Plus,
  Trash2,
  CheckCircle2,
  HeartHandshake,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatDateBR, formatMonthLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const REIMB_STATUS: Record<string, { label: string; color: string }> = {
  submitted: { label: 'Enviado', color: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  in_review: { label: 'Em análise', color: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  approved: { label: 'Aprovado', color: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  paid: { label: 'Recebido ✓', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  denied: { label: 'Negado', color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
};

export function InsightsAndAnnualPanel({ month }: { month: string }) {
  const queryClient = useQueryClient();
  const [provOpen, setProvOpen] = useState(false);
  const [provForm, setProvForm] = useState({
    title: '',
    category: 'Imposto / Taxa',
    estimated_amount: '',
    due_month: '1',
    saved_amount: '0',
    notes: '',
  });

  const { data: insights } = useQuery({
    queryKey: ['finance-insights', month],
    queryFn: () => api.get<any>(`/api/finance/insights?month=${month}`),
  });

  const { data: provData } = useQuery({
    queryKey: ['annual-provisions'],
    queryFn: () => api.get<{ items: any[]; summary: any }>('/api/finance/annual-provisions'),
  });

  const addProvMutation = useMutation({
    mutationFn: () => api.post('/api/finance/annual-provisions', provForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['annual-provisions'] });
      toast.success('Conta anual adicionada à provisão!');
      setProvOpen(false);
      setProvForm({ title: '', category: 'Imposto / Taxa', estimated_amount: '', due_month: '1', saved_amount: '0', notes: '' });
    },
  });

  const updateProvMutation = useMutation({
    mutationFn: ({ id, saved_amount }: { id: string; saved_amount: number }) =>
      api.patch(`/api/finance/annual-provisions/${id}`, { saved_amount }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['annual-provisions'] });
      toast.success('Valor reservado atualizado!');
    },
  });

  const deleteProvMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/finance/annual-provisions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['annual-provisions'] }),
  });

  const provisions = provData?.items || [];
  const summary = provData?.summary || { totalAnnual: 0, totalSaved: 0, monthlyReserve: 0 };

  return (
    <div className="space-y-6">
      {/* 1. RADAR DE INSIGHTS FINANCEIROS */}
      <Card className="border-b-[3px]">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyan-600" />
            Radar de Insights ({formatMonthLabel(month)})
          </CardTitle>
          <CardDescription>
            Comparativo automático vs. {insights?.prevMonth ? formatMonthLabel(insights.prevMonth) : 'mês anterior'} e parcelas que terminam este mês
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl border bg-muted/30">
              <p className="text-xs font-bold text-muted-foreground uppercase">Despesas do Mês</p>
              <p className="text-xl font-black tabular-nums mt-1">{formatCurrency(insights?.curTotal || 0)}</p>
              {insights?.totalDiffPct !== null && insights?.totalDiffPct !== undefined && (
                <p className={cn('text-xs font-bold mt-1 flex items-center gap-1', insights.totalDiffPct > 0 ? 'text-rose-600' : 'text-emerald-600')}>
                  {insights.totalDiffPct > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {insights.totalDiffPct > 0 ? `+${insights.totalDiffPct}%` : `${insights.totalDiffPct}%`} vs. mês anterior
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl border bg-emerald-500/[0.06] border-emerald-500/25">
              <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase">Alívio no Próximo Mês</p>
              <p className="text-xl font-black tabular-nums mt-1 text-emerald-700 dark:text-emerald-300">
                + {formatCurrency(insights?.freedNextMonth || 0)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {insights?.endingInstallments?.length || 0} parcela(s) encerrando este mês
              </p>
            </div>

            <div className="p-4 rounded-xl border bg-sky-500/[0.06] border-sky-500/25">
              <p className="text-xs font-bold text-sky-800 dark:text-sky-300 uppercase">Reserva p/ Contas Anuais</p>
              <p className="text-xl font-black tabular-nums mt-1 text-sky-700 dark:text-sky-300">
                {formatCurrency(summary.monthlyReserve)}/mês
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Total anual mapeado: {formatCurrency(summary.totalAnnual)}
              </p>
            </div>
          </div>

          {(insights?.comparisons || []).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Maiores variações por categoria
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {insights.comparisons.map((c: any) => (
                  <div key={c.category} className="p-3 rounded-xl border bg-card flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                      <div className="min-w-0">
                        <p className="font-bold truncate">{c.category}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Antes: {formatCurrency(c.previous)} → Agora: <strong className="text-foreground">{formatCurrency(c.current)}</strong>
                        </p>
                      </div>
                    </div>
                    <Badge
                      className={cn(
                        'font-bold tabular-nums shrink-0',
                        c.diff > 0
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      )}
                    >
                      {c.diff > 0 ? '+' : ''}{formatCurrency(c.diff)}
                      {c.pct !== null ? ` (${c.pct > 0 ? '+' : ''}${c.pct}%)` : ''}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(insights?.endingInstallments || []).length > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1.5">
              <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                🎉 Parcelas chegando ao fim neste mês (liberam caixa no próximo):
              </p>
              <div className="flex flex-wrap gap-2">
                {insights.endingInstallments.map((it: any) => (
                  <Badge key={it.id} variant="outline" className="bg-background text-xs font-semibold">
                    {it.title} — {formatCurrency(it.amount)}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. PROVISÃO DE CONTAS ANUAIS (IPVA, IPTU, SEGURO, MATERIAL ESCOLAR) */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-amber-600" />
              Provisão de Contas Anuais (Sem susto em Janeiro!)
            </CardTitle>
            <CardDescription>
              Mapeie IPVA, IPTU, Seguro do Carro, Matrícula e Material Escolar para saber exatamente quanto guardar por mês
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setProvOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
            <Plus className="w-4 h-4" /> Nova Conta Anual
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {provisions.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground space-y-2">
              <p className="font-semibold">Nenhuma conta anual mapeada ainda.</p>
              <p>Exemplos: IPVA, IPTU, Seguro Auto, Material Escolar, Anuidade de Conselhos.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {provisions.map((p) => {
                const pct = p.estimated_amount > 0 ? Math.min(100, Math.round((p.saved_amount / p.estimated_amount) * 100)) : 0;
                return (
                  <div key={p.id} className="p-4 rounded-xl border bg-card space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-extrabold">{p.title}</p>
                          <Badge variant="outline" className="text-[10px]">Venc. {MONTH_NAMES[(p.due_month || 1) - 1]}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {p.category} • Guardar <strong className="text-teal-700 dark:text-teal-300">{formatCurrency(p.monthly_slice)}/mês</strong>
                        </p>
                      </div>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteProvMutation.mutate(p.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                    <Progress value={pct} className="h-2" />
                    <div className="flex items-center justify-between text-xs">
                      <span className="tabular-nums">
                        Reservado: <strong>{formatCurrency(p.saved_amount)}</strong> / {formatCurrency(p.estimated_amount)} ({pct}%)
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() =>
                          updateProvMutation.mutate({
                            id: p.id,
                            saved_amount: Number((p.saved_amount + p.monthly_slice).toFixed(2)),
                          })
                        }
                      >
                        +1 cota ({formatCurrency(p.monthly_slice)})
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={provOpen} onOpenChange={setProvOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nova Conta Anual</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label>Descrição *</Label>
              <Input
                value={provForm.title}
                onChange={(e) => setProvForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Ex: IPVA Carro, IPTU, Seguro Auto, Material Escolar"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Valor Anual Estimado (R$) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={provForm.estimated_amount}
                  onChange={(e) => setProvForm((p) => ({ ...p, estimated_amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Mês de Vencimento</Label>
                <Select value={provForm.due_month} onValueChange={(v) => setProvForm((p) => ({ ...p, due_month: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MONTH_NAMES.map((m, idx) => <SelectItem key={m} value={String(idx + 1)}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Categoria</Label>
                <Input value={provForm.category} onChange={(e) => setProvForm((p) => ({ ...p, category: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Já Reservado (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={provForm.saved_amount}
                  onChange={(e) => setProvForm((p) => ({ ...p, saved_amount: e.target.value }))}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProvOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => addProvMutation.mutate()}
              disabled={!provForm.title.trim() || addProvMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              Salvar Provisão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function IrpfAndReimbursementsPanel() {
  const queryClient = useQueryClient();
  const [irpfYear, setIrpfYear] = useState(String(new Date().getFullYear()));
  const [reimbOpen, setReimbOpen] = useState(false);
  const [reimbForm, setReimbForm] = useState({
    patient_name: '',
    provider_name: '',
    procedure_title: '',
    service_date: new Date().toISOString().slice(0, 10),
    amount_paid: '',
    expected_refund: '',
    protocol_number: '',
    notes: '',
  });

  const { data: reimbData } = useQuery({
    queryKey: ['health-reimbursements'],
    queryFn: () => api.get<{ items: any[] }>('/api/finance/reimbursements'),
  });

  const { data: irpfData } = useQuery({
    queryKey: ['finance-irpf', irpfYear],
    queryFn: () => api.get<{ year: number; total: number; byCategory: Record<string, number>; items: any[] }>(`/api/finance/irpf?year=${irpfYear}`),
  });

  const addReimbMutation = useMutation({
    mutationFn: () => api.post('/api/finance/reimbursements', reimbForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-reimbursements'] });
      toast.success('Reembolso cadastrado!');
      setReimbOpen(false);
      setReimbForm({ patient_name: '', provider_name: '', procedure_title: '', service_date: new Date().toISOString().slice(0, 10), amount_paid: '', expected_refund: '', protocol_number: '', notes: '' });
    },
  });

  const updateReimbMutation = useMutation({
    mutationFn: ({ id, status, received_amount, create_income }: { id: string; status: string; received_amount?: number; create_income?: boolean }) =>
      api.patch(`/api/finance/reimbursements/${id}`, { status, received_amount, create_income }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['health-reimbursements'] });
      if (vars.create_income) {
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        toast.success('Reembolso marcado como recebido e lançado como entrada nas Finanças!');
      } else {
        toast.success('Status atualizado!');
      }
    },
  });

  const deleteReimbMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/finance/reimbursements/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-reimbursements'] }),
  });

  const reimbursements = reimbData?.items || [];
  const pendingRefundTotal = reimbursements
    .filter((r) => ['submitted', 'in_review', 'approved'].includes(r.status))
    .reduce((s, r) => s + Number(r.expected_refund || 0), 0);

  const exportIrpfCsv = () => {
    const items = irpfData?.items || [];
    if (items.length === 0) return toast.info('Nenhuma despesa marcada como dedutível neste ano.');
    const header = 'Data;Categoria IRPF;Descrição;Valor (R$);Titular';
    const rows = items.map((i) =>
      `${formatDateBR(i.paid_date || i.due_date)};${i.irpf_category || 'Saúde'};"${String(i.title).replace(/"/g, '""')}";${i.amount.toFixed(2).replace('.', ',')};${i.owner_name || ''}`
    );
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `casaplan-irpf-${irpfYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV de despesas dedutíveis exportado!');
  };

  return (
    <div className="space-y-6">
      {/* 1. REEMBOLSOS DE PLANO DE SAÚDE */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <HeartHandshake className="w-5 h-5 text-emerald-600" />
              Reembolsos de Plano de Saúde / Convênio
            </CardTitle>
            <CardDescription>
              Acompanhe pedidos de reembolso médico e lance o recebimento automaticamente nas Finanças (em aberto: <strong>{formatCurrency(pendingRefundTotal)}</strong>)
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setReimbOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 font-bold">
            <Plus className="w-4 h-4" /> Novo Pedido
          </Button>
        </CardHeader>
        <CardContent>
          {reimbursements.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground">
              Nenhum reembolso cadastrado ainda.
            </div>
          ) : (
            <div className="space-y-2.5">
              {reimbursements.map((r) => {
                const st = REIMB_STATUS[r.status] || REIMB_STATUS.submitted;
                return (
                  <div key={r.id} className="p-3.5 rounded-xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold">{r.procedure_title}</span>
                        <Badge className={cn('text-[10px] font-bold', st.color)}>{st.label}</Badge>
                        <Badge variant="outline" className="text-[10px]">{r.patient_name}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatDateBR(r.service_date)} • {r.provider_name}
                        {r.protocol_number ? ` • Prot. ${r.protocol_number}` : ''} • Pago: <strong>{formatCurrency(r.amount_paid)}</strong> • Previsto: <strong>{formatCurrency(r.expected_refund)}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {r.status !== 'paid' && (
                        <>
                          <Select
                            value={r.status}
                            onValueChange={(v) => updateReimbMutation.mutate({ id: r.id, status: v })}
                          >
                            <SelectTrigger className="w-28 h-8 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="submitted">Enviado</SelectItem>
                              <SelectItem value="in_review">Em análise</SelectItem>
                              <SelectItem value="approved">Aprovado</SelectItem>
                              <SelectItem value="denied">Negado</SelectItem>
                            </SelectContent>
                          </Select>
                          <Button
                            size="sm"
                            onClick={() =>
                              updateReimbMutation.mutate({
                                id: r.id,
                                status: 'paid',
                                received_amount: r.expected_refund || r.amount_paid,
                                create_income: true,
                              })
                            }
                            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-bold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Recebi (+Finanças)
                          </Button>
                        </>
                      )}
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => deleteReimbMutation.mutate(r.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. RELATÓRIO DE DESPESAS DEDUTÍVEIS IRPF */}
      <Card className="border-b-[3px]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="w-5 h-5 text-indigo-600" />
              Relatório IRPF — Despesas Dedutíveis
            </CardTitle>
            <CardDescription>
              Reúne automaticamente todas as contas marcadas com a tag <strong>"Dedutível IRPF"</strong> (Saúde e Educação) em Finanças
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select value={irpfYear} onValueChange={setIrpfYear}>
              <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[0, 1, 2].map((delta) => {
                  const y = String(new Date().getFullYear() - delta);
                  return <SelectItem key={y} value={y}>{y}</SelectItem>;
                })}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" onClick={exportIrpfCsv} className="h-8 text-xs gap-1.5 font-bold">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Exportar CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const lines = [`📄 Despesas Dedutíveis IRPF ${irpfYear} — Total: ${formatCurrency(irpfData?.total || 0)}`];
                (irpfData?.items || []).forEach((i) =>
                  lines.push(`• ${formatDateBR(i.paid_date || i.due_date)} | ${i.irpf_category || 'Saúde'} | ${i.title}: ${formatCurrency(i.amount)}`)
                );
                navigator.clipboard.writeText(lines.join('\n'));
                toast.success('Resumo IRPF copiado!');
              }}
              className="h-8 text-xs gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Copiar
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="px-4 py-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Total Dedutível ({irpfYear})</p>
              <p className="text-lg font-black tabular-nums text-indigo-800 dark:text-indigo-300">
                {formatCurrency(irpfData?.total || 0)}
              </p>
            </div>
            {Object.entries(irpfData?.byCategory || {}).map(([cat, val]) => (
              <div key={cat} className="px-4 py-2.5 rounded-xl border bg-card">
                <p className="text-[11px] font-bold uppercase text-muted-foreground">{cat}</p>
                <p className="text-lg font-black tabular-nums">{formatCurrency(val)}</p>
              </div>
            ))}
          </div>

          {(irpfData?.items || []).length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed text-center text-xs text-muted-foreground">
              Nenhuma conta marcada como dedutível em {irpfYear}. Ao lançar uma despesa médica ou escolar em <strong>Finanças do Mês</strong>, marque a opção <em>"Dedutível no IRPF"</em>.
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border overflow-hidden">
              {(irpfData?.items || []).map((i) => (
                <div key={i.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-card">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold tabular-nums">{formatDateBR(i.paid_date || i.due_date)}</span>
                    <Badge variant="secondary" className="text-[10px]">{i.irpf_category || 'Saúde'}</Badge>
                    <span className="font-semibold">{i.title}</span>
                  </div>
                  <span className="font-extrabold tabular-nums">{formatCurrency(i.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={reimbOpen} onOpenChange={setReimbOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Pedido de Reembolso (Convênio)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Paciente *</Label>
                <Input value={reimbForm.patient_name} onChange={(e) => setReimbForm((p) => ({ ...p, patient_name: e.target.value }))} placeholder="Ex: Laura" />
              </div>
              <div className="space-y-1">
                <Label>Convênio</Label>
                <Input value={reimbForm.provider_name} onChange={(e) => setReimbForm((p) => ({ ...p, provider_name: e.target.value }))} placeholder="Ex: Unimed, Bradesco" />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Consulta / Exame / Procedimento *</Label>
              <Input value={reimbForm.procedure_title} onChange={(e) => setReimbForm((p) => ({ ...p, procedure_title: e.target.value }))} placeholder="Ex: Consulta Pediatra, Fonoaudiologia..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Data</Label>
                <Input type="date" value={reimbForm.service_date} onChange={(e) => setReimbForm((p) => ({ ...p, service_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Protocolo</Label>
                <Input value={reimbForm.protocol_number} onChange={(e) => setReimbForm((p) => ({ ...p, protocol_number: e.target.value }))} placeholder="Opcional" />
              </div>
              <div className="space-y-1">
                <Label>Valor Pago (R$)</Label>
                <Input type="number" step="0.01" value={reimbForm.amount_paid} onChange={(e) => setReimbForm((p) => ({ ...p, amount_paid: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Reembolso Esperado (R$)</Label>
                <Input type="number" step="0.01" value={reimbForm.expected_refund} onChange={(e) => setReimbForm((p) => ({ ...p, expected_refund: e.target.value }))} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReimbOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => addReimbMutation.mutate()}
              disabled={!reimbForm.patient_name.trim() || !reimbForm.procedure_title.trim() || addReimbMutation.isPending}
              className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
            >
              Salvar Pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
