import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CheckCircle2, Circle, Scale } from 'lucide-react';
import { api, Transaction } from '@/lib/api';
import { formatCurrency, formatDateBR, formatMonthLabel, getCurrentMonth, getInitials, shiftMonth } from '@/lib/format';
import { toast } from 'sonner';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

export default function SplitsPage() {
  const [month, setMonth] = useState(getCurrentMonth());
  const queryClient = useQueryClient();

  const { data: summary } = useQuery({
    queryKey: ['finance-summary', month],
    queryFn: () => api.get<any>(`/api/finance/summary?month=${month}`),
  });

  const { data: txData } = useQuery({
    queryKey: ['transactions-splits', month],
    queryFn: () => api.get<{ transactions: Transaction[] }>(`/api/transactions?month=${month}&type=expense`),
  });

  const settleMutation = useMutation({
    mutationFn: ({ splitId, isSettled }: { splitId: string; isSettled: boolean }) =>
      api.patch(`/api/splits/${splitId}/settle`, { is_settled: isSettled }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions-splits', month] });
      queryClient.invalidateQueries({ queryKey: ['finance-summary', month] });
      toast.success('Acerto atualizado!');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const memberBalances = summary?.memberBalances || [];
  const splitTransactions = (txData?.transactions || []).filter((t) => t.splits && t.splits.length > 0);

  return (
    <div className="min-h-screen">
      <PageHeader
        title="Rateio & Acerto Familiar"
        subtitle="Acompanhe quanto cada membro pagou, sua cota justa no mês e os acertos pendentes"
        actions={
          <div className="flex items-center gap-1 bg-muted/60 rounded-lg p-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, -1))}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-xs sm:text-sm font-medium px-2 capitalize min-w-[125px] text-center">
              {formatMonthLabel(month)}
            </span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(shiftMonth(month, 1))}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Balanço por Membro */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {memberBalances.map((m: any) => (
            <Card key={m.member_id}>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar className="w-10 h-10">
                    <AvatarFallback style={{ backgroundColor: m.color }} className="text-white font-bold text-xs">
                      {getInitials(m.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold">{m.name}</p>
                    <p className="text-xs text-muted-foreground">{m.relationship}</p>
                  </div>
                </div>

                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pagou do bolso:</span>
                    <span className="font-semibold">{formatCurrency(m.paid_out_of_pocket)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Cota justa do mês:</span>
                    <span className="font-semibold">{formatCurrency(m.fair_share)}</span>
                  </div>
                </div>

                <div className="pt-3 border-t flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Saldo do Acerto</span>
                  <Badge variant={m.balance >= 0 ? 'default' : 'destructive'} className={m.balance >= 0 ? 'bg-emerald-600' : ''}>
                    {m.balance >= 0
                      ? `A receber ${formatCurrency(m.balance)}`
                      : `A acertar ${formatCurrency(Math.abs(m.balance))}`}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Detalhamento de Despesas Rateadas */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Scale className="w-4 h-4 text-teal-600" />
              Despesas Rateadas em {formatMonthLabel(month)}
            </CardTitle>
            <CardDescription>Clique em cada cota para marcar como acertada entre os membros</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {splitTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nenhuma despesa com rateio neste mês. Ao lançar uma conta em "Contas & Salários", selecione "Dividir igualmente" ou "Proporcional ao salário".
              </p>
            ) : (
              splitTransactions.map((tx) => (
                <div key={tx.id} className="py-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm">{tx.title}</p>
                      <p className="text-xs text-muted-foreground">
                        Venc.: {formatDateBR(tx.due_date)} • Total: <strong>{formatCurrency(tx.amount)}</strong> • Modo:{' '}
                        {tx.split_type === 'proportional' ? 'Proporcional ao salário' : 'Igualitário'}
                      </p>
                    </div>
                    {tx.paid_by_name && (
                      <Badge variant="outline">Pago por {tx.paid_by_name}</Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {tx.splits.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => settleMutation.mutate({ splitId: s.id, isSettled: !s.is_settled })}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                          s.is_settled
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-card hover:bg-muted'
                        }`}
                      >
                        {s.is_settled ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5 text-muted-foreground" />}
                        <span className="font-medium">{s.member_name}</span>
                        <span>{formatCurrency(s.share_amount)} ({s.share_percentage}%)</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
