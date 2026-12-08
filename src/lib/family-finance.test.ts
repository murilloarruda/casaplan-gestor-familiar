import { describe, it, expect } from 'vitest';
import {
  previewSplits,
  computeNetTransfers,
  getMemberEffectiveAmount,
  filterTransactionsByLens,
} from './family-finance';
import type { Transaction } from './api';

const MOCK_MEMBERS = [
  { id: 'u1', name: 'Murilo', color: '#0d9488', monthly_income: 6000 },
  { id: 'u2', name: 'Ana', color: '#db2777', monthly_income: 4000 },
];

describe('family-finance (equilíbrio familiar, rateio e compensação Pix)', () => {
  it('calcula divisão proporcional à renda sem erro de arredondamento de centavos', () => {
    const res = previewSplits(1000, 'proportional', MOCK_MEMBERS, ['u1', 'u2']);
    expect(res).toHaveLength(2);
    expect(res[0]).toMatchObject({ member_id: 'u1', share_percentage: 60, share_amount: 600 });
    expect(res[1]).toMatchObject({ member_id: 'u2', share_percentage: 40, share_amount: 400 });
  });

  it('calcula divisão igualitária (50/50) ajustando centavo residual', () => {
    const res = previewSplits(100.01, 'equal', MOCK_MEMBERS, ['u1', 'u2']);
    expect(res[0].share_amount + res[1].share_amount).toBeCloseTo(100.01, 2);
  });

  it('calcula divisão personalizada (%) e (R$)', () => {
    const byPct = previewSplits(500, 'custom', MOCK_MEMBERS, [], { u1: '70', u2: '30' }, 'pct');
    expect(byPct[0].share_amount).toBe(350);
    expect(byPct[1].share_amount).toBe(150);

    const byAmt = previewSplits(500, 'custom', MOCK_MEMBERS, [], { u1: '320', u2: '180' }, 'amount');
    expect(byAmt[0].share_amount).toBe(320);
    expect(byAmt[1].share_amount).toBe(180);
  });

  it('gera compensação líquida Pix exata apenas para saldos não quitados', () => {
    // Murilo pagou R$ 1.000 de aluguel (60/40) -> Ana deve R$ 400 para Murilo
    // Ana pagou R$ 300 de luz (60/40) -> Murilo deve R$ 180 para Ana
    // Saldo líquido: Murilo +220, Ana -220 -> Ana transfere R$ 220,00 para Murilo!
    const transfers = computeNetTransfers([
      { member_id: 'u1', name: 'Murilo', color: '#0d9488', net_settlement: 220 },
      { member_id: 'u2', name: 'Ana', color: '#db2777', net_settlement: -220 },
    ]);
    expect(transfers).toEqual([
      {
        from_member_id: 'u2',
        from_member_name: 'Ana',
        from_member_color: '#db2777',
        to_member_id: 'u1',
        to_member_name: 'Murilo',
        to_member_color: '#0d9488',
        amount: 220,
      },
    ]);

    // Quando ninguém pagou nada ainda (início do mês), não gera cobrança falsa!
    expect(
      computeNetTransfers([
        { member_id: 'u1', name: 'Murilo', color: '#0d9488', net_settlement: 0 },
        { member_id: 'u2', name: 'Ana', color: '#db2777', net_settlement: 0 },
      ])
    ).toEqual([]);
  });

  it('filtra e calcula o peso efetivo de cada transação na lente individual do membro', () => {
    const txs = [
      {
        id: 't1',
        title: 'Condomínio',
        type: 'expense',
        amount: 1000,
        owner_id: 'u1',
        paid_by_id: 'u1',
        split_type: 'proportional',
        splits: [
          { id: 's1', transaction_id: 't1', member_id: 'u1', member_name: 'Murilo', member_color: '', share_percentage: 60, share_amount: 600, is_settled: true },
          { id: 's2', transaction_id: 't1', member_id: 'u2', member_name: 'Ana', member_color: '', share_percentage: 40, share_amount: 400, is_settled: false },
        ],
      },
      {
        id: 't2',
        title: 'Academia Pessoal Murilo',
        type: 'expense',
        amount: 150,
        owner_id: 'u1',
        paid_by_id: null,
        split_type: 'none',
        splits: [],
      },
    ] as unknown as Transaction[];

    expect(filterTransactionsByLens(txs, 'shared')).toHaveLength(1);
    expect(filterTransactionsByLens(txs, 'u2')).toHaveLength(1); // Ana só vê o Condomínio, não a academia individual do Murilo
    expect(getMemberEffectiveAmount(txs[0], 'u2')).toBe(400);
    expect(getMemberEffectiveAmount(txs[1], 'u2')).toBe(0);
    expect(getMemberEffectiveAmount(txs[1], 'u1')).toBe(150);
  });
});
