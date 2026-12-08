import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Scale,
  ArrowRight,
  Copy,
  Sparkles,
  Clock,
  CheckCheck,
} from 'lucide-react';
import { api, Transaction } from '@/lib/api';
import {
  formatCurrency,
  formatDateBR,
  formatMonthLabel,
  getCurrentMonth,
  getInitials,
  shiftMonth,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { useConfirm } from '@/components/ConfirmDialog';
import type { FinanceSummaryResponse } from '@/lib/family-finance';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

export default function SplitsPage({
  embedded = false,
  controlledMonth,
}: {
  embedded?: boolean;
  controlledMonth?: string;
} = {}) {
  const [internalMonth, setInternalMonth] = useState(getCurrentMonth());
  const month = controlledMonth || internalMonth;
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();

  const { data: summary } = useQuery({
    queryKey: ['finance-summary', month],
    queryFn: () => api.get<FinanceSummaryResponse>(`/api/finance/summary?month=${month}`),
  });

  const { data: txData } = useQuery({
    queryKey: ['transactions-splits', month],
    queryFn: () => api.get<{ transactions: Transaction[] }>(`/api/transactions?month=${month}&type=expense`),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['transactions-splits', month] });
    queryClient.invalidateQueries({ queryKey: ['transactions-hub', month] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['finance-summary', month] });
  };

  const settleMutation = useMutation({
    mutationFn: ({ splitId, isSettled }: { splitId: string; isSettled: boolean }) =>
      api.patch(`/api/splits/${splitId}/settle`, { is_settled: isSettled }),
    onSuccess: () => {
      invalidate();
      toast.success('Acerto atualizado!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const settleMonthMutation = useMutation({
    mutationFn: (payload: { from_member_id?: string; to_member_id?: string }) =>
      api.post<{ settledCount: number }>('/api/splits/settle-month', { month, ...payload }),
    onSuccess: (res) => {
      invalidate();
      toast.success(`Acerto quitado com sucesso (${res.settledCount} cota(s) fechada(s))! 🎉`);
    },
    onError: (err: any) => toast.error(err.message),
  });

  const ruleMutation = useMutation({
    mutationFn: (mode: 'proportional' | 'equal') =>
      api.put('/api/finance/family-rule', { default_split_mode: mode }),
    onSuccess: (_d, mode) => {
      queryClient.invalidateQueries({ queryKey: ['finance-summary', month] });
      queryClient.invalidateQueries({ queryKey: ['finance-family-rule'] });
      toast.success(
        mode === 'proportional'
          ? 'Regra padrão da casa: Proporcional à Renda de cada membro.'
          : 'Regra padrão da casa: Divisão Igualitária (50/50).'
      );
    },
    onError: (err: any) => toast.error(err.message),
  });

  const memberBalances = summary?.memberBalances || [];
  const transfers = summary?.settlementTransfers || [];
  const defaultRule = summary?.defaultSplitMode || 'proportional';

  const splitTransactions = (txData?.transactions || []).filter(
    (t) => t.status !== 'cancelled' && t.split_type !== 'none' && t.splits && t.splits.length > 0
  );
  const paidSplits = splitTransactions.filter((t) => t.status === 'paid');
  const pendingSplits = splitTransactions.filter((t) => t.status !== 'paid');

  const copySettlementWhatsApp = () => {
    const lines = [`⚖️ *Fechamento & Rateio Familiar — ${formatMonthLabel(month)}*`, ''];
    if (transfers.length === 0) {
      lines.push('✅ Contas pagas 100% equilibradas! Nenhum Pix pendente entre os membros.');
    } else {
      lines.push('💸 *Acerto Pix Recomendado (contas já pagas):*');
      transfers.forEach((tr) => {
        lines.push(`• *${tr.from_member_name}* transfere *${formatCurrency(tr.amount)}* para *${tr.to_member_name}*`);
      });
    }
    lines.push('');
    lines.push('📊 *Resumo do Mês por Membro:*');
    memberBalances.forEach((m) => {
      lines.push(
        `• *${m.name}* (${m.income_share_pct}% da renda): Cota Casa ${formatCurrency(m.shared_fair_share)} | Pagou ${formatCurrency(m.paid_shared_out_of_pocket)} | Sobra Livre ${formatCurrency(m.free_balance)}`
      );
    });
    navigator.clipboard.writeText(lines.join('\n'));
    toast.success('Resumo do acerto copiado para o WhatsApp!');
  };

  const monthControl = !controlledMonth ? (
    <div className="flex items-center gap-1 bg-muted/60 rounded-lg p-1">
      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInternalMonth(shiftMonth(month, -1))}>
        <ChevronLeft className="w-4 h-4" />
      </Button>
      <span className="text-xs sm:text-sm font-medium px-2 capitalize min-w-[125px] text-center">
        {formatMonthLabel(month)}
      </span>
      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInternalMonth(shiftMonth(month, 1))}>
        <ChevronRight className="w-4 h-4" />
      </Button>
    </div>
  ) : null;

  return (
    <div className={embedded ? '' : 'min-h-screen'}>
      {!embedded ? (
        <PageHeader
          title="Divisão & Acerto Familiar"
          subtitle="Acerto real de bolso (quem transfere quanto para quem), justiça por renda e auditoria das contas rateadas"
          actions={monthControl}
        />
      ) : monthControl ? (
        <div className="flex justify-end mb-4">{monthControl}</div>
      ) : null}

      <div className={embedded ? 'space-y-5' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-5'}>
        {/* 1. FECHAMENTO & ACERTO PIX (APENAS SOBRE CONTAS RATEADAS JÁ PAGAS) */}
        <Card className="border-b-[3px] border-indigo-500/35 overflow-hidden">
          <div className="p-4 sm:p-5 bg-gradient-to-r from-indigo-600/10 via-card to-teal-500/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge className="bg-indigo-600 text-white text-[10px] font-bold">Acerto Real de Bolso</Badge>
                <span className="text-xs text-muted-foreground font-semibold">
                  Calculado somente sobre despesas rateadas já pagas
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black">
                {transfers.length === 0
                  ? 'Tudo equilibrado entre os membros! ✓'
                  : `${transfers.length} transferência(s) Pix para zerar o mês`}
              </h3>
              <p className="text-xs text-muted-foreground">
                {transfers.length === 0
                  ? pendingSplits.length > 0
                    ? `Existem ${pendingSplits.length} conta(s) compartilhada(s) ainda a vencer — elas entram no acerto automaticamente quando alguém pagá-las.`
                    : 'Nenhum valor pendente de reembolso entre vocês neste mês.'
                  : 'Compensação líquida automática: já desconta o que cada um pagou pelo outro e o que foi marcado como acertado.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={copySettlementWhatsApp} className="gap-1.5 text-xs font-bold">
                <Copy className="w-3.5 h-3.5" /> Copiar p/ WhatsApp
              </Button>
              {transfers.length > 1 && (
                <Button
                  size="sm"
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: 'Quitar todos os acertos do mês?',
                      description: 'Marca todas as cotas abertas das despesas já pagas neste mês como acertadas.',
                      confirmText: 'Quitar tudo',
                    });
                    if (ok) settleMonthMutation.mutate({});
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs font-bold"
                >
                  <CheckCheck className="w-4 h-4" /> Quitar Tudo
                </Button>
              )}
            </div>
          </div>

          {transfers.length > 0 && (
            <CardContent className="p-4 border-t bg-card space-y-2.5">
              {transfers.map((tr) => (
                <div
                  key={`${tr.from_member_id}-${tr.to_member_id}`}
                  className="p-3.5 rounded-2xl border bg-muted/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex flex-wrap items-center gap-2.5 text-sm">
                    <div className="flex items-center gap-2">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback style={{ backgroundColor: tr.from_member_color }} className="text-white text-[11px] font-bold">
                          {getInitials(tr.from_member_name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-extrabold">{tr.from_member_name}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground">
                      transfere <ArrowRight className="w-4 h-4 text-indigo-600" />
                    </span>
                    <div className="flex items-center gap-2">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback style={{ backgroundColor: tr.to_member_color }} className="text-white text-[11px] font-bold">
                          {getInitials(tr.to_member_name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-extrabold">{tr.to_member_name}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-lg font-black tabular-nums text-indigo-700 dark:text-indigo-300">
                      {formatCurrency(tr.amount)}
                    </span>
                    <Button
                      size="sm"
                      disabled={settleMonthMutation.isPending}
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: 'Confirmar transferência Pix realizada?',
                          description: `Confirmar que ${tr.from_member_name} acertou ${formatCurrency(tr.amount)} com ${tr.to_member_name}?`,
                          confirmText: 'Confirmar Acerto',
                        });
                        if (ok) {
                          settleMonthMutation.mutate({
                            from_member_id: tr.from_member_id,
                            to_member_id: tr.to_member_id,
                          });
                        }
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Marcar Quitado ✓
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          )}
        </Card>

        {/* 2. REGRA PADRÃO DA CASA + QUADRO COMPARATIVO POR MEMBRO */}
        <Card className="border-b-[3px]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-600" />
                Regra Padrão de Divisão da Família &amp; Equilíbrio do Mês
              </CardTitle>
              <CardDescription>
                Ao lançar uma conta como "Compartilhada da Casa", o CasaPlan já aplica automaticamente a regra escolhida abaixo
              </CardDescription>
            </div>
            <div className="inline-flex rounded-xl border p-0.5 bg-muted/50 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => ruleMutation.mutate('proportional')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all',
                  defaultRule === 'proportional'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Proporcional à Renda
              </button>
              <button
                type="button"
                onClick={() => ruleMutation.mutate('equal')}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all',
                  defaultRule === 'equal'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Igualitário (50/50)
              </button>
            </div>
          </CardHeader>

          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {memberBalances.map((m) => (
              <div key={m.member_id} className="p-4 rounded-2xl border bg-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="w-9 h-9">
                      <AvatarFallback style={{ backgroundColor: m.color }} className="text-white font-bold text-xs">
                        {getInitials(m.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm truncate">{m.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.income_share_pct}% da renda familiar
                      </p>
                    </div>
                  </div>
                  <Badge
                    className={cn(
                      'text-[10px] font-bold shrink-0',
                      m.net_settlement > 0.01
                        ? 'bg-emerald-600 text-white'
                        : m.net_settlement < -0.01
                          ? 'bg-amber-500 text-amber-950'
                          : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {m.net_settlement > 0.01
                      ? `Recebe ${formatCurrency(m.net_settlement)}`
                      : m.net_settlement < -0.01
                        ? `Acerta ${formatCurrency(Math.abs(m.net_settlement))}`
                        : 'Acerto ok ✓'}
                  </Badge>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Renda {m.using_base_income ? '(salário base)' : 'no mês'}:
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(m.effective_income)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Parte justa da Casa (total):</span>
                    <span className="font-bold tabular-nums">{formatCurrency(m.shared_fair_share)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gastos individuais:</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(m.personal_expenses)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Já pagou da Casa do bolso:</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(m.paid_shared_out_of_pocket)}</span>
                  </div>
                </div>

                <div className="pt-2.5 border-t flex items-center justify-between text-xs">
                  <span className="font-bold text-muted-foreground">Sobra Livre no Mês</span>
                  <span
                    className={cn(
                      'text-sm font-black tabular-nums',
                      m.free_balance >= 0 ? 'text-teal-700 dark:text-teal-300' : 'text-rose-600'
                    )}
                  >
                    {formatCurrency(m.free_balance)}
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* 3. AUDITORIA DAS DESPESAS RATEADAS (PAGAS vs. A VENCER) */}
        <Card className="border-b-[3px]">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Scale className="w-4 h-4 text-teal-600" />
              Detalhamento das Contas Compartilhadas ({splitTransactions.length})
            </CardTitle>
            <CardDescription>
              Clique na cota de um membro em contas já pagas para marcar/desmarcar como acertada individualmente
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {splitTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nenhuma despesa compartilhada neste mês. Ao lançar uma conta em "Contas &amp; Salários", escolha <strong>Compartilhada da Casa</strong>.
              </p>
            ) : (
              <>
                {paidSplits.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Contas Já Pagas ({paidSplits.length}) — entram no Acerto Pix
                    </p>
                    <div className="divide-y divide-border rounded-xl border overflow-hidden">
                      {paidSplits.map((tx) => (
                        <div key={tx.id} className="p-3.5 bg-card space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-sm">{tx.title}</p>
                              <p className="text-xs text-muted-foreground">
                                Venc. {formatDateBR(tx.due_date)} • Total: <strong>{formatCurrency(tx.amount)}</strong> •{' '}
                                {tx.split_type === 'proportional'
                                  ? 'Proporcional'
                                  : tx.split_type === 'custom'
                                    ? 'Personalizado'
                                    : 'Igualitário'}
                              </p>
                            </div>
                            <Badge variant="outline" className="text-xs font-bold">
                              Pago por {tx.paid_by_name || tx.owner_name}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {tx.splits.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => settleMutation.mutate({ splitId: s.id, isSettled: !s.is_settled })}
                                className={cn(
                                  'flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer',
                                  s.is_settled
                                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-300 font-semibold'
                                    : 'bg-amber-500/[0.06] border-amber-500/35 hover:bg-amber-500/15'
                                )}
                              >
                                {s.is_settled ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 text-amber-600" />
                                )}
                                <span className="font-bold">{s.member_name}</span>
                                <span className="tabular-nums">
                                  {formatCurrency(s.share_amount)} ({s.share_percentage}%)
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {pendingSplits.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> Contas a Vencer / Pendentes ({pendingSplits.length}) — planejamento
                    </p>
                    <div className="divide-y divide-border rounded-xl border overflow-hidden opacity-90">
                      {pendingSplits.map((tx) => (
                        <div key={tx.id} className="p-3.5 bg-muted/20 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-sm">{tx.title}</p>
                              <p className="text-xs text-muted-foreground">
                                Venc. {formatDateBR(tx.due_date)} • Total: <strong>{formatCurrency(tx.amount)}</strong>
                              </p>
                            </div>
                            <Badge variant="secondary" className="text-[10px]">
                              Aguardando pagamento
                            </Badge>
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                            {tx.splits.map((s) => (
                              <span key={s.id} className="px-2.5 py-1 rounded-lg border bg-card">
                                <strong>{s.member_name}</strong>: {formatCurrency(s.share_amount)} ({s.share_percentage}%)
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
