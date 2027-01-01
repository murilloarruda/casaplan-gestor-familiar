import type { Member, Transaction } from './api';

export type FinanceLens = 'family' | 'shared' | string; // string = member.id

export interface MemberBalanceSummary {
  member_id: string;
  name: string;
  color: string;
  relationship: string;
  monthly_income: number;
  income_launched: number;
  income_received: number;
  effective_income: number;
  using_base_income: boolean;
  income_share_pct: number;
  paid_out_of_pocket: number;
  paid_shared_out_of_pocket: number;
  bill_expenses: number;
  card_expenses: number;
  member_surplus: number;
  shared_fair_share: number;
  shared_paid_share: number;
  shared_pending_share: number;
  personal_expenses: number;
  personal_pending: number;
  total_responsibility: number;
  free_balance: number;
  fair_share: number;
  unsettled_share: number;
  reimbursement_to_receive: number;
  reimbursement_to_pay: number;
  net_settlement: number;
  balance: number;
}

export interface SettlementTransfer {
  from_member_id: string;
  from_member_name: string;
  from_member_color: string;
  to_member_id: string;
  to_member_name: string;
  to_member_color: string;
  amount: number;
}

export interface FinanceSummaryResponse {
  month: string;
  defaultSplitMode: 'proportional' | 'equal';
  totals: {
    totalIncome: number;
    effectiveFamilyIncome: number;
    usingBaseIncomeFallback: boolean;
    receivedIncome: number;
    totalExpenses: number;
    paidExpenses: number;
    pendingExpenses: number;
    overdueExpenses: number;
    sharedExpenses: number;
    sharedPaidExpenses: number;
    sharedPendingExpenses: number;
    personalExpenses: number;
    projectedBalance: number;
    realizedBalance: number;
  };
  byCategory: Array<{
    name: string;
    color: string;
    total: number;
    shared_total?: number;
    personal_total?: number;
  }>;
  memberBalances: MemberBalanceSummary[];
  settlementTransfers: SettlementTransfer[];
  upcomingBills: Transaction[];
  history: Array<{ month: string; income: number; expense: number; balance: number }>;
}

export interface SplitPreviewItem {
  member_id: string;
  member_name: string;
  member_color: string;
  share_percentage: number;
  share_amount: number;
}

export function isSharedTransaction(tx: Pick<Transaction, 'type' | 'split_type' | 'splits'>): boolean {
  return tx.type === 'expense' && tx.split_type !== 'none' && Array.isArray(tx.splits) && tx.splits.length > 0;
}

/**
 * Retorna quanto efetivamente cabe a um membro específico em uma transação:
 * - Receita: valor total se ele for o titular (owner_id), senão 0
 * - Despesa rateada: a cota (share_amount) dele no rateio
 * - Despesa individual: valor total se ele for o titular (owner_id), senão 0
 */
export function getMemberEffectiveAmount(tx: Transaction, memberId: string): number {
  if (tx.type === 'income') {
    return tx.owner_id === memberId ? tx.amount : 0;
  }
  if (isSharedTransaction(tx)) {
    const hit = tx.splits.find((s) => s.member_id === memberId);
    return hit ? Number(hit.share_amount) : 0;
  }
  return tx.owner_id === memberId ? tx.amount : 0;
}

/**
 * Filtra lançamentos conforme a Lente Familiar ativa:
 * - 'family': todos os lançamentos visíveis
 * - 'shared': somente despesas compartilhadas / rateadas da casa
 * - '<memberId>': receitas do membro + despesas onde ele participa (cota > 0 ou titular ou pagador)
 */
export function filterTransactionsByLens(transactions: Transaction[], lens: FinanceLens): Transaction[] {
  if (lens === 'family') return transactions;
  if (lens === 'shared') return transactions.filter((tx) => isSharedTransaction(tx));

  return transactions.filter((tx) => {
    if (tx.type === 'income') return tx.owner_id === lens;
    if (isSharedTransaction(tx)) {
      return tx.splits.some((s) => s.member_id === lens && s.share_amount > 0) || tx.paid_by_id === lens;
    }
    return tx.owner_id === lens || tx.paid_by_id === lens;
  });
}

/**
 * Calcula prévia em tempo real das cotas no formulário de lançamento (igualitário, proporcional à renda ou personalizado)
 */
export function previewSplits(
  totalAmount: number,
  splitType: 'none' | 'equal' | 'proportional' | 'custom',
  members: Array<Pick<Member, 'id' | 'name' | 'color' | 'monthly_income'>>,
  selectedMemberIds: string[],
  customValues: Record<string, string> = {},
  customMode: 'pct' | 'amount' = 'pct'
): SplitPreviewItem[] {
  const amount = Number(totalAmount || 0);
  if (splitType === 'none' || members.length === 0) return [];

  const activeMembers =
    splitType === 'custom'
      ? members
      : members.filter((m) => selectedMemberIds.includes(m.id));

  const pool = activeMembers.length > 0 ? activeMembers : members;

  if (splitType === 'custom') {
    const entries = pool
      .map((m) => ({
        member: m,
        raw: Number(String(customValues[m.id] || '0').replace(',', '.')) || 0,
      }))
      .filter((e) => e.raw > 0);

    if (entries.length === 0) return [];

    const sumRaw = entries.reduce((s, e) => s + e.raw, 0);
    let remaining = amount;
    return entries.map((e, idx) => {
      const ratio = sumRaw > 0 ? e.raw / sumRaw : 1 / entries.length;
      const pct = customMode === 'pct' ? Number(e.raw.toFixed(2)) : Number((ratio * 100).toFixed(2));
      const val =
        amount <= 0
          ? 0
          : customMode === 'amount' && Math.abs(sumRaw - amount) < 0.05
            ? Number(e.raw.toFixed(2))
            : idx === entries.length - 1
              ? Number(Math.max(0, remaining).toFixed(2))
              : Number((amount * ratio).toFixed(2));
      remaining -= val;
      return {
        member_id: e.member.id,
        member_name: e.member.name,
        member_color: e.member.color,
        share_percentage: pct,
        share_amount: val,
      };
    });
  }

  if (splitType === 'proportional') {
    const totalInc = pool.reduce((s, m) => s + Number(m.monthly_income || 0), 0);
    if (totalInc > 0) {
      let remaining = amount;
      return pool.map((m, idx) => {
        const ratio = Number(m.monthly_income || 0) / totalInc;
        const pct = Number((ratio * 100).toFixed(1));
        const val =
          amount <= 0
            ? 0
            : idx === pool.length - 1
              ? Number(Math.max(0, remaining).toFixed(2))
              : Number((amount * ratio).toFixed(2));
        remaining -= val;
        return {
          member_id: m.id,
          member_name: m.name,
          member_color: m.color,
          share_percentage: pct,
          share_amount: val,
        };
      });
    }
  }

  // equal
  const pct = Number((100 / pool.length).toFixed(1));
  let remaining = amount;
  return pool.map((m, idx) => {
    const val =
      amount <= 0
        ? 0
        : idx === pool.length - 1
          ? Number(Math.max(0, remaining).toFixed(2))
          : Number((amount / pool.length).toFixed(2));
    remaining -= val;
    return {
      member_id: m.id,
      member_name: m.name,
      member_color: m.color,
      share_percentage: pct,
      share_amount: val,
    };
  });
}

/**
 * Calcula as transferências líquidas (Pix) mínimas para zerar saldos entre devedores e credores
 */
export function computeNetTransfers(
  members: Array<{ member_id: string; name: string; color: string; net_settlement: number }>
): SettlementTransfer[] {
  const debtors = members
    .filter((m) => m.net_settlement < -0.01)
    .map((m) => ({ id: m.member_id, name: m.name, color: m.color, amount: Math.abs(m.net_settlement) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = members
    .filter((m) => m.net_settlement > 0.01)
    .map((m) => ({ id: m.member_id, name: m.name, color: m.color, amount: m.net_settlement }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const amt = Number(Math.min(debtors[di].amount, creditors[ci].amount).toFixed(2));
    if (amt >= 0.01) {
      transfers.push({
        from_member_id: debtors[di].id,
        from_member_name: debtors[di].name,
        from_member_color: debtors[di].color,
        to_member_id: creditors[ci].id,
        to_member_name: creditors[ci].name,
        to_member_color: creditors[ci].color,
        amount: amt,
      });
    }
    debtors[di].amount = Number((debtors[di].amount - amt).toFixed(2));
    creditors[ci].amount = Number((creditors[ci].amount - amt).toFixed(2));
    if (debtors[di].amount < 0.01) di++;
    if (creditors[ci].amount < 0.01) ci++;
  }
  return transfers;
}
