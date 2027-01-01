// ==============================================================================
// Referências Clínicas do Hub Pessoal de Saúde
// - Padrões OMS (WHO Child Growth Standards 0-60 meses — Peso e Altura P3/P50/P97)
// - Vacinas Essenciais do Adulto (PNI / SBIm)
// - Marcadores Laboratoriais Comuns & Tipos de Eventos da Linha do Tempo
// ==============================================================================
import type { VaccineProfile } from './vaccines-pni';

export interface HealthProfile extends VaccineProfile {
  profile_type: 'child' | 'adult' | 'pet';
  species?: string | null;
  breed?: string | null;
  is_neutered?: number | boolean | null;
  microchip?: string | null;
  chronic_conditions?: string | null;
  surgeries_history?: string | null;
  family_history?: string | null;
  health_plan: string | null;
  health_plan_card: string | null;
  emergency_contact: string | null;
  latest_weight_kg?: number | null;
  exams_count?: number;
  timeline_count?: number;
}

export interface TimelineEvent {
  id: string;
  profile_id: string;
  event_type:
    | 'illness'
    | 'consultation'
    | 'hospitalization'
    | 'er_visit'
    | 'surgery'
    | 'exam'
    | 'allergy_reaction'
    | 'milestone'
    | 'other';
  title: string;
  event_date: string;
  end_date: string | null;
  specialty_or_place: string | null;
  doctor_name: string | null;
  symptoms: string | null;
  diagnosis_or_outcome: string | null;
  medications_used: string | null;
  follow_up_date: string | null;
  attachment_url: string | null;
  notes: string | null;
}

export interface HealthExam {
  id: string;
  profile_id: string;
  exam_name: string;
  category: string;
  exam_date: string;
  lab_or_clinic: string | null;
  doctor_name: string | null;
  result_summary: string | null;
  status: 'normal' | 'attention' | 'altered' | 'pending';
  markers: Array<{ name: string; value: number; unit: string }>;
  attachment_url: string | null;
}

export interface HealthMedication {
  id: string;
  profile_id: string;
  med_mode: 'pediatric_guide' | 'continuous' | 'course';
  name: string;
  dose_instruction: string;
  frequency_label: string | null;
  indication: string | null;
  prescribed_by: string | null;
  weight_ref_kg: number | null;
  total_doses: number | null;
  taken_doses: number;
  stock_units: number | null;
  daily_units: number | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface HealthVital {
  id: string;
  profile_id: string;
  symptom_category?: string | null;
  measured_at: string;
  systolic: number | null;
  diastolic: number | null;
  heart_rate: number | null;
  spo2?: number | null;
  glucose_mgdl: number | null;
  weight_kg: number | null;
  pain_or_symptom: string | null;
  clinical_details?: Record<string, any> | null;
  notes: string | null;
}

export interface HealthCheckup {
  id: string;
  profile_id: string;
  title: string;
  frequency_months: number;
  last_done_date: string | null;
  next_due_date: string | null;
  doctor_or_clinic: string | null;
  notes: string | null;
}

// Tipos da Linha do Tempo
export const TIMELINE_EVENT_META: Record<
  string,
  { label: string; color: string; badgeClass: string; emoji: string }
> = {
  illness: {
    label: 'Doença / Virose',
    color: '#e11d48',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    emoji: '🤒',
  },
  consultation: {
    label: 'Consulta Médica',
    color: '#0284c7',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    emoji: '🩺',
  },
  hospitalization: {
    label: 'Internação',
    color: '#be123c',
    badgeClass: 'bg-red-600 text-white border-red-700',
    emoji: '🏥',
  },
  er_visit: {
    label: 'Pronto-Socorro',
    color: '#ea580c',
    badgeClass: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30',
    emoji: '🚑',
  },
  surgery: {
    label: 'Cirurgia / Procedimento',
    color: '#7c3aed',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    emoji: '🩹',
  },
  exam: {
    label: 'Exame / Laudo',
    color: '#0d9488',
    badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
    emoji: '📄',
  },
  allergy_reaction: {
    label: 'Reação / Alergia',
    color: '#d97706',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    emoji: '⚠️',
  },
  milestone: {
    label: 'Marco / Dentição / Alimentação',
    color: '#16a34a',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    emoji: '🌟',
  },
  vaccine: {
    label: 'Vacina',
    color: '#0891b2',
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
    emoji: '💉',
  },
  other: {
    label: 'Outro Registro',
    color: '#64748b',
    badgeClass: 'bg-muted text-foreground border-border',
    emoji: '📝',
  },
};

export const LAB_MARKER_PRESETS = [
  { name: 'Glicemia de Jejum', unit: 'mg/dL', ref: '70–99' },
  { name: 'Hemoglobina Glicada (HbA1c)', unit: '%', ref: '< 5,7' },
  { name: 'Colesterol Total', unit: 'mg/dL', ref: '< 190' },
  { name: 'Colesterol LDL', unit: 'mg/dL', ref: '< 130' },
  { name: 'Colesterol HDL', unit: 'mg/dL', ref: '> 40' },
  { name: 'Triglicerídeos', unit: 'mg/dL', ref: '< 150' },
  { name: 'TSH', unit: 'µUI/mL', ref: '0,4–4,5' },
  { name: 'Vitamina D (25-OH)', unit: 'ng/mL', ref: '30–60' },
  { name: 'Vitamina B12', unit: 'pg/mL', ref: '300–900' },
  { name: 'Ferritina', unit: 'ng/mL', ref: '30–300' },
  { name: 'Hemoglobina', unit: 'g/dL', ref: '12–16' },
  { name: 'Creatinina', unit: 'mg/dL', ref: '0,6–1,2' },
];

export const ADULT_VACCINE_SCHEDULE = [
  {
    code: 'adult_dt_dtpa',
    name: 'Dupla Adulto (dT) / dTpa',
    intervalYears: 10,
    note: 'Reforço a cada 10 anos (difteria e tétano; dTpa recomendada a cada gestação ou reforço na privada).',
  },
  {
    code: 'adult_influenza',
    name: 'Influenza (Gripe)',
    intervalYears: 1,
    note: 'Dose anual em campanha (trivalente SUS ou tetravalente na rede privada).',
  },
  {
    code: 'adult_hepb',
    name: 'Hepatite B',
    intervalYears: null,
    note: 'Esquema de 3 doses (0, 1 e 6 meses) caso não vacinado anteriormente.',
  },
  {
    code: 'adult_febre_amarela',
    name: 'Febre Amarela',
    intervalYears: null,
    note: 'Dose única para toda a vida (importante também para viagens internacionais / CIVP).',
  },
  {
    code: 'adult_triplice_viral',
    name: 'Tríplice Viral (SCR)',
    intervalYears: null,
    note: '2 doses até 29 anos; 1 dose dos 30 aos 59 anos (se não comprovou esquema anterior).',
  },
  {
    code: 'adult_covid',
    name: 'Covid-19',
    intervalYears: 1,
    note: 'Reforço conforme campanhas anuais e grupos prioritários do Ministério da Saúde.',
  },
  {
    code: 'adult_herpes_zoster',
    name: 'Herpes Zóster (Shingrix)',
    intervalYears: null,
    note: '2 doses (intervalo 2–6 meses). Recomendada na rede privada a partir de 50 anos ou imunossuprimidos 18+.',
  },
  {
    code: 'adult_pneumo',
    name: 'Pneumocócica (VPC15 / VPC20)',
    intervalYears: null,
    note: 'Proteção contra pneumonia e meningite pneumocócica (recomendada 50+/60+ ou grupos de risco).',
  },
  {
    code: 'adult_hpv9',
    name: 'HPV Nonavalente (HPV9)',
    intervalYears: null,
    note: 'Rede privada até 45 anos (protege contra 9 sorotipos de HPV).',
  },
  {
    code: 'adult_dengue',
    name: 'Dengue (Qdenga)',
    intervalYears: null,
    note: '2 doses (intervalo 3 meses). Disponível na rede privada dos 4 aos 60 anos.',
  },
  {
    code: 'adult_vsr',
    name: 'VSR (Vírus Sincicial Respiratório)',
    intervalYears: null,
    note: 'Indicada para idosos 60+ e gestantes na rede privada (prevenção de bronquiolite e pneumonia).',
  },
];

export const PET_VACCINE_SCHEDULE: Array<{
  code: string;
  name: string;
  intervalYears: number | null;
  note: string;
  species: ('dog' | 'cat')[];
}> = [
  {
    code: 'pet_polivalente',
    name: 'Polivalente (V8/V10 Cães • V4/V5 Gatos)',
    intervalYears: 1,
    note: 'Reforço anual obrigatório após protocolo inicial de filhote.',
    species: ['dog', 'cat'],
  },
  {
    code: 'pet_antirrabica',
    name: 'Antirrábica (Raiva)',
    intervalYears: 1,
    note: 'Dose anual obrigatória para cães e gatos.',
    species: ['dog', 'cat'],
  },
  {
    code: 'pet_felv',
    name: 'Leucemia Felina (FeLV / V5)',
    intervalYears: 1,
    note: 'Essencial para gatos com acesso à rua ou contato com outros felinos.',
    species: ['cat'],
  },
  {
    code: 'pet_giardia',
    name: 'Giárdia',
    intervalYears: 1,
    note: 'Reforço anual preventivo conforme orientação veterinária.',
    species: ['dog', 'cat'],
  },
  {
    code: 'pet_gripe',
    name: 'Gripe / Tosse dos Canis',
    intervalYears: 1,
    note: 'Reforço anual para cães (essencial para creche, hotel ou banho/tosa).',
    species: ['dog'],
  },
  {
    code: 'pet_leishmaniose',
    name: 'Leishmaniose',
    intervalYears: 1,
    note: 'Reforço anual em cães de regiões endêmicas conforme protocolo veterinário.',
    species: ['dog'],
  },
];

// ==============================================================================
// Curvas de Referência OMS (WHO 0–60 meses) — Peso (kg) e Altura (cm) P3 / P50 / P97
// ==============================================================================
interface WhoPoint {
  m: number;
  w3: number;
  w50: number;
  w97: number;
  h3: number;
  h50: number;
  h97: number;
}

const WHO_GIRLS: WhoPoint[] = [
  { m: 0, w3: 2.4, w50: 3.2, w97: 4.2, h3: 45.6, h50: 49.1, h97: 52.7 },
  { m: 3, w3: 4.6, w50: 5.8, w97: 7.4, h3: 55.8, h50: 59.8, h97: 63.8 },
  { m: 6, w3: 5.8, w50: 7.3, w97: 9.2, h3: 61.5, h50: 65.7, h97: 70.0 },
  { m: 9, w3: 6.6, w50: 8.2, w97: 10.4, h3: 65.6, h50: 70.1, h97: 74.7 },
  { m: 12, w3: 7.1, w50: 8.9, w97: 11.3, h3: 69.2, h50: 74.0, h97: 78.9 },
  { m: 18, w3: 8.2, w50: 10.2, w97: 13.0, h3: 75.2, h50: 80.7, h97: 86.2 },
  { m: 24, w3: 9.2, w50: 11.5, w97: 14.6, h3: 80.3, h50: 86.4, h97: 92.5 },
  { m: 36, w3: 11.0, w50: 13.9, w97: 17.8, h3: 87.9, h50: 95.1, h97: 102.2 },
  { m: 48, w3: 12.6, w50: 16.1, w97: 21.1, h3: 94.6, h50: 102.7, h97: 110.8 },
  { m: 60, w3: 14.0, w50: 18.2, w97: 24.4, h3: 100.5, h50: 109.4, h97: 118.4 },
];

const WHO_BOYS: WhoPoint[] = [
  { m: 0, w3: 2.5, w50: 3.3, w97: 4.3, h3: 46.3, h50: 49.9, h97: 53.4 },
  { m: 3, w3: 5.1, w50: 6.4, w97: 7.9, h3: 57.6, h50: 61.4, h97: 65.3 },
  { m: 6, w3: 6.4, w50: 7.9, w97: 9.7, h3: 63.6, h50: 67.6, h97: 71.6 },
  { m: 9, w3: 7.2, w50: 8.9, w97: 10.9, h3: 67.7, h50: 72.0, h97: 76.2 },
  { m: 12, w3: 7.8, w50: 9.6, w97: 11.8, h3: 71.3, h50: 75.7, h97: 80.2 },
  { m: 18, w3: 8.9, w50: 10.9, w97: 13.5, h3: 77.2, h50: 82.3, h97: 87.3 },
  { m: 24, w3: 9.8, w50: 12.2, w97: 15.1, h3: 82.1, h50: 87.8, h97: 93.6 },
  { m: 36, w3: 11.4, w50: 14.3, w97: 18.0, h3: 89.1, h50: 96.1, h97: 103.1 },
  { m: 48, w3: 12.9, w50: 16.3, w97: 20.9, h3: 95.4, h50: 103.3, h97: 111.2 },
  { m: 60, w3: 14.3, w50: 18.3, w97: 23.8, h3: 101.2, h50: 110.0, h97: 118.7 },
];

export function getWhoReferenceAtMonths(
  ageMonths: number,
  sex: 'F' | 'M' | 'O' | null
): WhoPoint | null {
  if (ageMonths < 0 || ageMonths > 60) return null;
  const table = sex === 'M' ? WHO_BOYS : WHO_GIRLS;
  for (let i = 0; i < table.length; i++) {
    if (table[i].m === ageMonths) return table[i];
    if (table[i].m > ageMonths && i > 0) {
      const a = table[i - 1];
      const b = table[i];
      const ratio = (ageMonths - a.m) / (b.m - a.m);
      const lerp = (x: number, y: number) => Number((x + (y - x) * ratio).toFixed(1));
      return {
        m: ageMonths,
        w3: lerp(a.w3, b.w3),
        w50: lerp(a.w50, b.w50),
        w97: lerp(a.w97, b.w97),
        h3: lerp(a.h3, b.h3),
        h50: lerp(a.h50, b.h50),
        h97: lerp(a.h97, b.h97),
      };
    }
  }
  return table[table.length - 1];
}

export interface WhoPercentileEvaluation {
  percentile: number;
  percentileLabel: string;
  withinCurves: boolean;
  status: 'below' | 'adequate' | 'above';
  diagnosis: string;
  p3: number;
  p50: number;
  p97: number;
}

export interface ChildGrowthDiagnosis {
  ageMonths: number;
  supportedByWho: boolean;
  weight: WhoPercentileEvaluation | null;
  height: WhoPercentileEvaluation | null;
  overallWithinCurves: boolean;
  summaryLabel: string;
}

function normalCDF(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

export function evaluateWhoPercentile(
  value: number,
  p3: number,
  p50: number,
  p97: number,
  metric: 'weight' | 'height'
): WhoPercentileEvaluation {
  const Z_3_97 = 1.88079; // norm.ppf(0.97)
  let z = 0;
  if (value <= p50) {
    const sdLow = Math.max((p50 - p3) / Z_3_97, 0.01);
    z = (value - p50) / sdLow;
  } else {
    const sdHigh = Math.max((p97 - p50) / Z_3_97, 0.01);
    z = (value - p50) / sdHigh;
  }

  const rawPct = Math.round(normalCDF(z) * 100);
  const percentile = Math.max(1, Math.min(99, rawPct));
  const below = value < p3;
  const above = value > p97;
  const withinCurves = !below && !above;

  const percentileLabel = below ? '< P3' : above ? '> P97' : `P${percentile}`;
  const status: 'below' | 'adequate' | 'above' = below ? 'below' : above ? 'above' : 'adequate';

  let diagnosis = '';
  if (metric === 'weight') {
    if (below) diagnosis = 'Peso abaixo do esperado para a idade (< P3)';
    else if (above) diagnosis = 'Peso acima do esperado para a idade (> P97)';
    else if (percentile < 10) diagnosis = 'Peso adequado, na faixa inferior (P3–P10)';
    else if (percentile > 90) diagnosis = 'Peso adequado, na faixa superior (P90–P97)';
    else diagnosis = 'Peso adequado para a idade (dentro das curvas OMS)';
  } else {
    if (below) diagnosis = 'Estatura abaixo do esperado para a idade (< P3)';
    else if (above) diagnosis = 'Estatura elevada para a idade (> P97)';
    else diagnosis = 'Estatura adequada para a idade (dentro das curvas OMS)';
  }

  return {
    percentile,
    percentileLabel,
    withinCurves,
    status,
    diagnosis,
    p3,
    p50,
    p97,
  };
}

export function evaluateChildGrowth(
  ageMonths: number,
  sex: 'F' | 'M' | 'O' | null,
  weightKg: number | null | undefined,
  heightCm: number | null | undefined
): ChildGrowthDiagnosis {
  const ref = getWhoReferenceAtMonths(ageMonths, sex);
  if (!ref) {
    return {
      ageMonths,
      supportedByWho: false,
      weight: null,
      height: null,
      overallWithinCurves: true,
      summaryLabel: 'Referência OMS P3–P97 disponível de 0 a 60 meses (5 anos)',
    };
  }

  const weight =
    typeof weightKg === 'number' && weightKg > 0
      ? evaluateWhoPercentile(weightKg, ref.w3, ref.w50, ref.w97, 'weight')
      : null;

  const height =
    typeof heightCm === 'number' && heightCm > 0
      ? evaluateWhoPercentile(heightCm, ref.h3, ref.h50, ref.h97, 'height')
      : null;

  const checks = [weight, height].filter(Boolean) as WhoPercentileEvaluation[];
  const overallWithinCurves = checks.length > 0 && checks.every((c) => c.withinCurves);
  const summaryLabel =
    checks.length === 0
      ? 'Registre peso ou altura para calcular o percentil OMS'
      : overallWithinCurves
      ? 'Dentro das curvas OMS (P3–P97)'
      : 'Ponto fora da faixa P3–P97 — acompanhar com pediatra';

  return {
    ageMonths,
    supportedByWho: true,
    weight,
    height,
    overallWithinCurves,
    summaryLabel,
  };
}

// ==============================================================================
// Adultos — IMC (OMS), Faixa de Peso Saudável, Metas de Peso & Atividade Física
// ==============================================================================

export interface HealthBodyGoal {
  id?: string;
  profile_id: string;
  height_cm: number | null;
  goal_type: 'lose' | 'gain' | 'maintain';
  start_weight_kg: number | null;
  target_weight_kg: number | null;
  target_date: string | null;
  weekly_workout_goal: number;
  weekly_minutes_goal: number;
  notes: string | null;
}

export interface HealthWorkout {
  id: string;
  profile_id: string;
  workout_date: string;
  activity_type: string;
  duration_minutes: number;
  intensity: 'light' | 'moderate' | 'vigorous';
  distance_km: number | null;
  calories_kcal: number | null;
  notes: string | null;
}

export interface BmiClassification {
  label: string;
  shortLabel: string;
  toneClass: string;
  dotColor: string;
  markerPct: number; // 0..100 na régua de IMC 15..40
}

export function calculateBmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const h = heightCm / 100;
  return Number((weightKg / (h * h)).toFixed(1));
}

export function classifyAdultBmi(bmi: number): BmiClassification {
  const clamped = Math.max(15, Math.min(40, bmi));
  const markerPct = Number((((clamped - 15) / 25) * 100).toFixed(1));

  if (bmi < 18.5) {
    return {
      label: 'Abaixo do peso',
      shortLabel: 'Abaixo',
      toneClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
      dotColor: '#0284c7',
      markerPct,
    };
  }
  if (bmi < 25) {
    return {
      label: 'Peso saudável',
      shortLabel: 'Saudável',
      toneClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      dotColor: '#10b981',
      markerPct,
    };
  }
  if (bmi < 30) {
    return {
      label: 'Sobrepeso',
      shortLabel: 'Sobrepeso',
      toneClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
      dotColor: '#f59e0b',
      markerPct,
    };
  }
  if (bmi < 35) {
    return {
      label: 'Obesidade grau I',
      shortLabel: 'Obesidade I',
      toneClass: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/35',
      dotColor: '#ea580c',
      markerPct,
    };
  }
  if (bmi < 40) {
    return {
      label: 'Obesidade grau II',
      shortLabel: 'Obesidade II',
      toneClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
      dotColor: '#e11d48',
      markerPct,
    };
  }
  return {
    label: 'Obesidade grau III',
    shortLabel: 'Obesidade III',
    toneClass: 'bg-red-600/15 text-red-700 dark:text-red-300 border-red-600/35',
    dotColor: '#dc2626',
    markerPct,
  };
}

export function getHealthyWeightRange(heightCm: number | null | undefined): { minKg: number; maxKg: number } | null {
  if (!heightCm || heightCm <= 0) return null;
  const h = heightCm / 100;
  return {
    minKg: Number((18.5 * h * h).toFixed(1)),
    maxKg: Number((24.9 * h * h).toFixed(1)),
  };
}

export function computeWeightGoalProgress(
  goalType: 'lose' | 'gain' | 'maintain',
  startWeight: number | null,
  currentWeight: number | null,
  targetWeight: number | null
): {
  progressPct: number;
  deltaFromStart: number | null;
  remainingKg: number | null;
  reached: boolean;
} {
  if (currentWeight === null || targetWeight === null) {
    return { progressPct: 0, deltaFromStart: null, remainingKg: null, reached: false };
  }
  const baseStart = startWeight ?? currentWeight;
  const deltaFromStart = Number((currentWeight - baseStart).toFixed(1));
  const diffToTarget = Number((targetWeight - currentWeight).toFixed(1));

  if (goalType === 'maintain') {
    const within = Math.abs(diffToTarget) <= 1.0;
    return {
      progressPct: within ? 100 : Math.max(10, Math.round(100 - Math.min(90, Math.abs(diffToTarget) * 15))),
      deltaFromStart,
      remainingKg: Math.abs(diffToTarget),
      reached: within,
    };
  }

  if (goalType === 'lose') {
    const reached = currentWeight <= targetWeight;
    const totalNeeded = baseStart - targetWeight;
    const done = baseStart - currentWeight;
    const pct = reached ? 100 : totalNeeded > 0 ? Math.max(0, Math.min(100, Math.round((done / totalNeeded) * 100))) : 0;
    return {
      progressPct: pct,
      deltaFromStart,
      remainingKg: reached ? 0 : Number((currentWeight - targetWeight).toFixed(1)),
      reached,
    };
  }

  // gain
  const reached = currentWeight >= targetWeight;
  const totalNeeded = targetWeight - baseStart;
  const done = currentWeight - baseStart;
  const pct = reached ? 100 : totalNeeded > 0 ? Math.max(0, Math.min(100, Math.round((done / totalNeeded) * 100))) : 0;
  return {
    progressPct: pct,
    deltaFromStart,
    remainingKg: reached ? 0 : Number((targetWeight - currentWeight).toFixed(1)),
    reached,
  };
}

export const ACTIVITY_TYPES = [
  { name: 'Caminhada', emoji: '🚶', met: 3.8, hasDistance: true },
  { name: 'Corrida', emoji: '🏃', met: 8.5, hasDistance: true },
  { name: 'Musculação', emoji: '🏋️', met: 5.0, hasDistance: false },
  { name: 'Ciclismo', emoji: '🚴', met: 7.0, hasDistance: true },
  { name: 'Natação', emoji: '🏊', met: 7.5, hasDistance: true },
  { name: 'Pilates / Yoga', emoji: '🧘', met: 3.2, hasDistance: false },
  { name: 'Funcional / Cross', emoji: '🔥', met: 7.5, hasDistance: false },
  { name: 'Futebol / Esporte', emoji: '⚽', met: 7.0, hasDistance: false },
  { name: 'Dança', emoji: '💃', met: 5.2, hasDistance: false },
  { name: 'Outro', emoji: '⚡', met: 4.5, hasDistance: false },
] as const;

export function estimateWorkoutCalories(
  activityType: string,
  durationMinutes: number,
  weightKg = 70,
  intensity: 'light' | 'moderate' | 'vigorous' = 'moderate'
): number {
  const found = ACTIVITY_TYPES.find((a) => a.name.toLowerCase() === activityType.toLowerCase());
  const baseMet = found?.met ?? 4.5;
  const factor = intensity === 'light' ? 0.8 : intensity === 'vigorous' ? 1.25 : 1.0;
  const safeWeight = weightKg > 25 ? weightKg : 70;
  // Fórmula padrão ACSM: kcal = MET * peso(kg) * duração(h)
  return Math.round(baseMet * factor * safeWeight * (Math.max(1, durationMinutes) / 60));
}
