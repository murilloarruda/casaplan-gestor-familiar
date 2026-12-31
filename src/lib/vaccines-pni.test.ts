import { describe, it, expect } from 'vitest';
import {
  VACCINE_CATALOG,
  computeVaccinationPlan,
  computeNextDoseSuggestion,
  buildPrintableBookletRows,
  formatChildAge,
  addMonthsDateOnly,
  addDaysDateOnly,
  type VaccineDoseRecord,
} from './vaccines-pni';

function makeDose(partial: Partial<VaccineDoseRecord>): VaccineDoseRecord {
  return {
    id: partial.id || 'd-1',
    profile_id: 'p-1',
    schedule_code: partial.schedule_code ?? null,
    vaccine_name: partial.vaccine_name || 'Vacina Teste',
    dose_label: partial.dose_label || '1ª dose',
    applied_date: partial.applied_date || '2026-01-01',
    next_due_date: partial.next_due_date ?? null,
    lot_number: partial.lot_number ?? null,
    manufacturer: partial.manufacturer ?? null,
    network_type: partial.network_type || 'sus',
    location_name: null,
    professional_name: null,
    application_site: null,
    reactions: null,
    attachment_url: null,
    notes: null,
  };
}

describe('Motor do Calendário de Vacinação (PNI / SUS + Rede Privada SBIm/SBP)', () => {
  it('calcula datas base pela idade corretamente (inclusive final de mês)', () => {
    expect(addMonthsDateOnly('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsDateOnly('2026-01-15', 2)).toBe('2026-03-15');
    expect(addDaysDateOnly('2026-03-01', 60)).toBe('2026-04-30');
  });

  it('formata a idade da criança de forma legível em português', () => {
    expect(formatChildAge('2026-01-10', '2026-01-25')).toBe('15 dias');
    expect(formatChildAge('2026-01-10', '2026-04-10')).toBe('3 meses');
    expect(formatChildAge('2025-01-10', '2026-04-10')).toBe('1 ano e 3 meses');
    expect(formatChildAge('2022-05-01', '2026-05-01')).toBe('4 anos');
  });

  it('recalcula automaticamente as próximas doses quando uma dose anterior atrasa', () => {
    const doses: VaccineDoseRecord[] = [
      makeDose({ id: '1', schedule_code: 'bcg_du', applied_date: '2026-01-01' }),
      makeDose({ id: '2', schedule_code: 'hepb_d0', applied_date: '2026-01-01' }),
      makeDose({ id: '3', schedule_code: 'penta_d1', applied_date: '2026-04-01' }),
    ];

    const plan = computeVaccinationPlan('2026-01-01', doses, { today: '2026-04-10' });
    const pentaD2 = plan.items.find((i) => i.schedule.code === 'penta_d2')!;
    const pentaD3 = plan.items.find((i) => i.schedule.code === 'penta_d3')!;

    expect(pentaD2.scheduledDate).toBe('2026-05-31');
    expect(pentaD2.wasRecalculatedByInterval).toBe(true);
    expect(pentaD2.status).toBe('upcoming');

    expect(pentaD3.scheduledDate).toBe('2026-07-30');
    expect(pentaD3.wasRecalculatedByInterval).toBe(true);
  });

  it('agrupa vacinas em atraso com título "Regularizar as seguintes vacinas:"', () => {
    const doses: VaccineDoseRecord[] = [
      makeDose({ id: '1', schedule_code: 'bcg_du', applied_date: '2026-01-01' }),
      makeDose({ id: '2', schedule_code: 'hepb_d0', applied_date: '2026-01-01' }),
    ];

    const plan = computeVaccinationPlan('2026-01-01', doses, { today: '2026-03-10' });
    expect(plan.stats.overdueCount).toBe(4);
    expect(plan.plannedVisits[0].urgency).toBe('overdue');
    expect(plan.plannedVisits[0].title).toBe('Regularizar as seguintes vacinas:');
    expect(plan.plannedVisits[0].doses).toHaveLength(4);
  });

  it('reconhece equivalência da Rede Privada (Hexavalente Acelular cobre Penta + VIP no PNI)', () => {
    const doses: VaccineDoseRecord[] = [
      makeDose({ id: '1', schedule_code: 'bcg_du', applied_date: '2026-01-01' }),
      makeDose({ id: '2', schedule_code: 'hepb_d0', applied_date: '2026-01-01' }),
      makeDose({
        id: '3',
        schedule_code: null,
        vaccine_name: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)',
        dose_label: '1ª dose',
        applied_date: '2026-03-01',
        next_due_date: '2026-05-01',
        network_type: 'private',
      }),
    ];

    const plan = computeVaccinationPlan('2026-01-01', doses, { today: '2026-03-15' });
    const pentaD1 = plan.items.find((i) => i.schedule.code === 'penta_d1')!;
    const vipD1 = plan.items.find((i) => i.schedule.code === 'vip_d1')!;

    expect(pentaD1.status).toBe('applied');
    expect(pentaD1.coveredByEquivalent).toBe(true);
    expect(vipD1.status).toBe('applied');
    expect(vipD1.coveredByEquivalent).toBe(true);
  });

  it('calcula automaticamente a próxima dose conforme esquema SUS vs Rede Privada', () => {
    const pneumoSus = VACCINE_CATALOG.find((v) => v.id === 'pneumo10_sus')!;
    const pneumoPriv = VACCINE_CATALOG.find((v) => v.id === 'pneumo15_20_priv')!;
    const meningoB = VACCINE_CATALOG.find((v) => v.id === 'meningo_b_priv')!;
    const hpvSus = VACCINE_CATALOG.find((v) => v.id === 'hpv4_sus')!;
    const hpvPriv = VACCINE_CATALOG.find((v) => v.id === 'hpv9_priv')!;

    // Pneumo 10 (SUS) 2ª dose aos 4m -> Reforço aos 12 meses
    const sugSus = computeNextDoseSuggestion(pneumoSus.doses[1], '2026-05-01', '2026-01-01');
    expect(sugSus.hasNext).toBe(true);
    expect(sugSus.suggestedDate).toBe('2027-01-01');

    // Pneumo 15/20 (Privada) 2ª dose aos 4m -> 3ª dose aos 6 meses (+60 dias)
    const sugPriv = computeNextDoseSuggestion(pneumoPriv.doses[1], '2026-05-01', '2026-01-01');
    expect(sugPriv.hasNext).toBe(true);
    expect(sugPriv.suggestedDate).toBe('2026-07-01');

    // Meningo B 1ª dose -> 2ª dose +60 dias
    const sugMenB = computeNextDoseSuggestion(meningoB.doses[0], '2026-04-01', '2026-01-01');
    expect(sugMenB.hasNext).toBe(true);
    expect(sugMenB.suggestedDate).toBe('2026-06-01');

    // HPV4 (SUS) dose única -> sem próxima dose; HPV9 (Privada) 1ª dose -> 2ª dose +180 dias
    expect(computeNextDoseSuggestion(hpvSus.doses[0], '2026-04-01', '2016-01-01').hasNext).toBe(false);
    const sugHpv9 = computeNextDoseSuggestion(hpvPriv.doses[0], '2026-04-01', '2016-01-01');
    expect(sugHpv9.hasNext).toBe(true);
    expect(sugHpv9.suggestedDate).toBe('2026-09-28');
  });

  it('inclui próxima dose de vacina privada na agenda e remove quando a dose seguinte é aplicada', () => {
    const d1 = makeDose({
      id: 'menb-1',
      vaccine_name: 'Meningocócica B (Bexsero)',
      dose_label: '1ª dose',
      applied_date: '2026-04-01',
      next_due_date: '2026-06-01',
      network_type: 'private',
    });

    const planBefore = computeVaccinationPlan('2026-01-01', [d1], { today: '2026-05-15', includePreadolescent: false });
    expect(
      planBefore.plannedVisits.some((v) => v.doses.some((d) => d.vaccineName.includes('Meningocócica B')))
    ).toBe(true);

    const d2 = makeDose({
      id: 'menb-2',
      vaccine_name: 'Meningocócica B (Bexsero)',
      dose_label: '2ª dose',
      applied_date: '2026-06-02',
      next_due_date: null,
      network_type: 'private',
    });

    const planAfter = computeVaccinationPlan('2026-01-01', [d1, d2], { today: '2026-06-10', includePreadolescent: false });
    expect(
      planAfter.plannedVisits.some((v) => v.doses.some((d) => d.vaccineName.includes('Meningocócica B')))
    ).toBe(false);
  });

  it('monta tabela inteligente de impressão (modelo caderneta do posto) com doses básicas e adicionais', () => {
    const doses: VaccineDoseRecord[] = [
      makeDose({ id: '1', schedule_code: 'bcg_du', vaccine_name: 'BCG', dose_label: 'Dose única', applied_date: '2026-01-01', lot_number: 'L123' }),
      makeDose({ id: '2', schedule_code: null, vaccine_name: 'Meningocócica B (Bexsero)', dose_label: '1ª dose', applied_date: '2026-04-01', network_type: 'private' }),
      makeDose({ id: '3', schedule_code: null, vaccine_name: 'Anticorpo VSR (Nirsevimabe — Beyfortus)', dose_label: 'Dose única sazonal', applied_date: '2026-01-02', network_type: 'private' }),
    ];

    const plan = computeVaccinationPlan('2026-01-01', doses, { today: '2026-04-15' });
    const printable = buildPrintableBookletRows(plan, doses);

    const bcgRow = printable.matrixRows.find((r) => r.vaccineLabel === 'BCG')!;
    expect(bcgRow.d1.status).toBe('applied');
    expect(bcgRow.d1.lot).toBe('L123');
    expect(bcgRow.d2.status).toBe('na');

    const menbRow = printable.matrixRows.find((r) => r.vaccineLabel.includes('Meningocócica B'))!;
    expect(menbRow.d1.status).toBe('applied');
    expect(printable.additionalDoses.some((d) => d.vaccine_name.includes('Nirsevimabe'))).toBe(true);
  });

  it('expande o calendário quando o modo + Rede Privada (SBIm) está ativado sem duplicar doses já tomadas', () => {
    const d1 = makeDose({
      id: 'menb-1',
      schedule_code: null,
      vaccine_name: 'Meningocócica B (Bexsero)',
      dose_label: '1ª dose',
      applied_date: '2026-04-01',
      next_due_date: '2026-06-01',
      network_type: 'private',
    });

    const planSbim = computeVaccinationPlan('2026-01-01', [d1], {
      today: '2026-04-10',
      includePrivateSbim: true,
    });

    const menbSlot1 = planSbim.items.find((i) => i.schedule.code === 'menb_d1')!;
    const menbSlot2 = planSbim.items.find((i) => i.schedule.code === 'menb_d2')!;
    const hepaSlot2 = planSbim.items.find((i) => i.schedule.code === 'hepa_priv_d2')!;

    expect(menbSlot1.status).toBe('applied');
    expect(menbSlot2.status).toBe('upcoming');
    expect(hepaSlot2.schedule.targetMonths).toBe(18);
  });

  it('cobre automaticamente Penta e VIP do PNI quando toma Hepatite B (SUS) + Hexavalente (Privada)', () => {
    const hepb0 = makeDose({
      id: 'hb0',
      schedule_code: 'hepb_d0',
      vaccine_name: 'Hepatite B (Recombinante)',
      dose_label: 'Dose ao nascer',
      applied_date: '2026-01-01',
      network_type: 'sus',
    });
    const hexa1 = makeDose({
      id: 'hx1',
      schedule_code: null,
      vaccine_name: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)',
      dose_label: '1ª dose',
      applied_date: '2026-03-01',
      network_type: 'private',
    });

    const plan = computeVaccinationPlan('2026-01-01', [hepb0, hexa1], { today: '2026-03-10' });
    const penta1 = plan.items.find((i) => i.schedule.code === 'penta_d1')!;
    const vip1 = plan.items.find((i) => i.schedule.code === 'vip_d1')!;
    const penta2 = plan.items.find((i) => i.schedule.code === 'penta_d2')!;

    expect(penta1.status).toBe('applied');
    expect(penta1.coveredByEquivalent).toBe(true);
    expect(vip1.status).toBe('applied');
    expect(vip1.coveredByEquivalent).toBe(true);
    expect(penta2.status).toBe('upcoming');
  });
});
