import { describe, it, expect } from 'vitest';
import {
  getWhoReferenceAtMonths,
  evaluateChildGrowth,
  LAB_MARKER_PRESETS,
  ADULT_VACCINE_SCHEDULE,
  PET_VACCINE_SCHEDULE,
  TIMELINE_EVENT_META,
  calculateBmi,
  classifyAdultBmi,
  getHealthyWeightRange,
  computeWeightGoalProgress,
  estimateWorkoutCalories,
} from './health-standards';

describe('health-standards (OMS & referências clínicas)', () => {
  it('retorna os pontos exatos da curva OMS ao nascer e aos 12 meses', () => {
    const girlBirth = getWhoReferenceAtMonths(0, 'F');
    expect(girlBirth).toEqual({
      m: 0,
      w3: 2.4,
      w50: 3.2,
      w97: 4.2,
      h3: 45.6,
      h50: 49.1,
      h97: 52.7,
    });

    const boy12m = getWhoReferenceAtMonths(12, 'M');
    expect(boy12m).toEqual({
      m: 12,
      w3: 7.8,
      w50: 9.6,
      w97: 11.8,
      h3: 71.3,
      h50: 75.7,
      h97: 80.2,
    });
  });

  it('interpola linearmente idades intermediárias entre pontos OMS (ex.: 15 meses)', () => {
    const boy15m = getWhoReferenceAtMonths(15, 'M');
    expect(boy15m).not.toBeNull();
    // 15 meses está exatamente no meio entre 12m (w50=9.6, h50=75.7) e 18m (w50=10.9, h50=82.3)
    expect(boy15m!.w50).toBe(10.3);
    expect(boy15m!.h50).toBe(79);
  });

  it('retorna null fora da faixa 0–60 meses', () => {
    expect(getWhoReferenceAtMonths(-1, 'F')).toBeNull();
    expect(getWhoReferenceAtMonths(61, 'M')).toBeNull();
  });

  it('calcula percentil OMS atual e diagnóstico de crescimento infantil', () => {
    // Menino de 12 meses na mediana exata (w50 = 9.6 kg, h50 = 75.7 cm)
    const median = evaluateChildGrowth(12, 'M', 9.6, 75.7);
    expect(median.supportedByWho).toBe(true);
    expect(median.overallWithinCurves).toBe(true);
    expect(median.weight?.percentile).toBe(50);
    expect(median.weight?.percentileLabel).toBe('P50');
    expect(median.height?.percentile).toBe(50);

    // Menina ao nascer abaixo de P3 em peso (w3 = 2.4 kg) e dentro em altura (49.1 cm)
    const lowWeight = evaluateChildGrowth(0, 'F', 2.1, 49.1);
    expect(lowWeight.overallWithinCurves).toBe(false);
    expect(lowWeight.weight?.withinCurves).toBe(false);
    expect(lowWeight.weight?.percentileLabel).toBe('< P3');
    expect(lowWeight.height?.withinCurves).toBe(true);
  });

  it('disponibiliza presets laboratoriais, calendário adulto e metadados da linha do tempo', () => {
    expect(LAB_MARKER_PRESETS.length).toBeGreaterThanOrEqual(10);
    expect(ADULT_VACCINE_SCHEDULE.some((v) => v.code === 'adult_dt_dtpa')).toBe(true);
    expect(PET_VACCINE_SCHEDULE.some((v) => v.code === 'pet_antirrabica')).toBe(true);
    expect(TIMELINE_EVENT_META.hospitalization.label).toContain('Internação');
  });

  it('calcula IMC adulto, faixa saudável OMS e progresso de metas de peso', () => {
    expect(calculateBmi(75, 175)).toBe(24.5);
    expect(classifyAdultBmi(24.5).label).toBe('Peso saudável');
    expect(classifyAdultBmi(27.5).label).toBe('Sobrepeso');
    expect(classifyAdultBmi(17.5).label).toBe('Abaixo do peso');

    const range = getHealthyWeightRange(175);
    expect(range).toEqual({ minKg: 56.7, maxKg: 76.3 });

    // Meta perder peso: 85 -> 75, atual 80 (50%)
    const lose = computeWeightGoalProgress('lose', 85, 80, 75);
    expect(lose.progressPct).toBe(50);
    expect(lose.remainingKg).toBe(5);
    expect(lose.reached).toBe(false);

    // Meta ganhar peso: 60 -> 68, atual 68 (100%)
    const gain = computeWeightGoalProgress('gain', 60, 68, 68);
    expect(gain.progressPct).toBe(100);
    expect(gain.reached).toBe(true);

    // Estimativa calórica (Corrida 60 min moderada, 70kg -> 8.5 * 1.0 * 70 * 1 = 595 kcal)
    expect(estimateWorkoutCalories('Corrida', 60, 70, 'moderate')).toBe(595);
  });
});
