import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  formatCurrency,
  formatMonthLabel,
  getCurrentMonth,
  getInitials,
  shiftMonth,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/PageHeader';
import type { FinanceSummaryResponse } from '@/lib/family-finance';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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

  const { data: summary } = useQuery({
    queryKey: ['finance-summary', month],
    queryFn: () => api.get<FinanceSummaryResponse>(`/api/finance/summary?month=${month}`),
  });

  const memberBalances = summary?.memberBalances || [];
  const totals = summary?.totals;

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
          title="Divisão & Saúde por Membro"
          subtitle="Visão individual de proventos, gastos pagos em contas, cartão e sobra no mês"
          actions={monthControl}
        />
      ) : monthControl ? (
        <div className="flex justify-end mb-4">{monthControl}</div>
      ) : null}

      <div className={embedded ? 'space-y-5' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-5'}>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Saúde Financeira por Membro</CardTitle>
            <CardDescription>
              Proventos do mês, contas pagas por quem quitou e compras no cartão de cada membro
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {memberBalances.map((m) => {
              const billExp = Number(m.bill_expenses ?? 0);
              const cardExp = Number(m.card_expenses ?? 0);
              const totalSpent = billExp + cardExp;
              const surplus = Number(m.member_surplus ?? m.effective_income - totalSpent);

              return (
                <div key={m.member_id} className="p-4 rounded-xl border bg-card space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="w-9 h-9">
                        <AvatarFallback style={{ backgroundColor: m.color }} className="text-white font-bold text-xs">
                          {getInitials(m.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{m.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {m.income_share_pct}% da renda da casa
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                        {m.using_base_income ? 'Provento (base):' : 'Proventos:'}
                      </span>
                      <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(m.effective_income)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <Receipt className="w-3.5 h-3.5 text-muted-foreground" />
                        Gastou em contas:
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(billExp)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
                        Gastou no cartão:
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(cardExp)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5" />
                      Sobra no mês
                    </span>
                    <span
                      className={cn(
                        'text-sm font-bold tabular-nums',
                        surplus >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'
                      )}
                    >
                      {formatCurrency(surplus)}
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {totals && (
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <span className="text-muted-foreground">Proventos da família: </span>
                <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(totals.effectiveFamilyIncome)}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground">Total já pago no mês: </span>
                <strong className="tabular-nums">{formatCurrency(totals.paidExpenses)}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Contas em aberto da casa: </span>
                <strong className="tabular-nums text-amber-700 dark:text-amber-400">
                  {formatCurrency(totals.pendingExpenses)}
                </strong>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
