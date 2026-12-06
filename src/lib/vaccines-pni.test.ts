import { describe, it, expect } from 'vitest';
import {
  computeVaccinationPlan,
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
    lot_number: null,
    manufacturer: null,
    network_type: partial.network_type || 'sus',
    location_name: null,
    professional_name: null,
    application_site: null,
    reactions: null,
    attachment_url: null,
    notes: null,
  };
}

describe('Motor do Calendário Nacional de Vacinação (PNI)', () => {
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
    // Criança nascida em 2026-01-01.
    // Penta 1ª dose era prevista p/ 2026-03-01 (2m), mas foi aplicada em 2026-04-01 (3m).
    const doses: VaccineDoseRecord[] = [
      makeDose({ id: '1', schedule_code: 'bcg_du', applied_date: '2026-01-01' }),
      makeDose({ id: '2', schedule_code: 'hepb_d0', applied_date: '2026-01-01' }),
      makeDose({ id: '3', schedule_code: 'penta_d1', applied_date: '2026-04-01' }),
    ];

    const plan = computeVaccinationPlan('2026-01-01', doses, { today: '2026-04-10' });
    const pentaD2 = plan.items.find((i) => i.schedule.code === 'penta_d2')!;
    const pentaD3 = plan.items.find((i) => i.schedule.code === 'penta_d3')!;

    // 2026-04-01 + 60 dias = 2026-05-31 (deslocada de 2026-05-01!)
    expect(pentaD2.scheduledDate).toBe('2026-05-31');
    expect(pentaD2.wasRecalculatedByInterval).toBe(true);
    expect(pentaD2.status).toBe('upcoming');

    // Penta D3 deve acompanhar em cascata: 2026-05-31 + 60 dias = 2026-07-30
    expect(pentaD3.scheduledDate).toBe('2026-07-30');
    expect(pentaD3.wasRecalculatedByInterval).toBe(true);
  });

  it('agrupa vacinas em atraso e próximas visitas na UBS de forma organizada', () => {
    const doses: VaccineDoseRecord[] = [
      makeDose({ id: '1', schedule_code: 'bcg_du', applied_date: '2026-01-01' }),
      makeDose({ id: '2', schedule_code: 'hepb_d0', applied_date: '2026-01-01' }),
    ];

    // Aos 2 meses e 10 dias sem tomar as de 2m -> 4 doses em atraso agrupadas na visita de regularização
    const plan = computeVaccinationPlan('2026-01-01', doses, { today: '2026-03-10' });
    expect(plan.stats.overdueCount).toBe(4);
    expect(plan.plannedVisits[0].urgency).toBe('overdue');
    expect(plan.plannedVisits[0].doses).toHaveLength(4);

    // Próxima visita futura deve ser a dos 3 meses (Meningo C em 2026-04-01)
    const nextFuture = plan.plannedVisits.find((v) => v.urgency !== 'overdue')!;
    expect(nextFuture.date).toBe('2026-04-01');
    expect(nextFuture.doses.some((d) => d.scheduleCode === 'meningo_d1')).toBe(true);
  });

  it('inclui lembrete de próxima dose de vacinas extras / rede privada nas visitas planejadas', () => {
    const doses: VaccineDoseRecord[] = [
      makeDose({
        id: 'extra-1',
        schedule_code: null,
        vaccine_name: 'Meningocócica B (Bexsero)',
        dose_label: '1ª dose',
        applied_date: '2026-04-01',
        next_due_date: '2026-06-05',
        network_type: 'private',
      }),
    ];

    const plan = computeVaccinationPlan('2026-01-01', doses, { today: '2026-05-20', includePreadolescent: false });
    const hasExtraInVisits = plan.plannedVisits.some((v) =>
      v.doses.some((d) => d.isExtra && d.vaccineName.includes('Meningocócica B'))
    );
    expect(hasExtraInVisits).toBe(true);
  });
});
