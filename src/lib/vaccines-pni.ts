// ==============================================================================
// Motor do Calendário de Vacinação da Criança — SUS (PNI / MS) + Rede Privada (SBIm / SBP)
// Referências oficiais:
// - https://www.gov.br/saude/pt-br/vacinacao/calendario
// - https://www.gov.br/saude/pt-br/vacinacao/arquivos/calendario-nacional-de-vacinacao-crianca
// - Calendários de Vacinação SBIm / SBP (Rede Privada)
// ==============================================================================

export const GOV_BR_CALENDARIO_URL = 'https://www.gov.br/saude/pt-br/vacinacao/calendario';
export const GOV_BR_CRIANCA_URL =
  'https://www.gov.br/saude/pt-br/vacinacao/arquivos/calendario-nacional-de-vacinacao-crianca';

export interface VaccineProfile {
  id: string;
  name: string;
  birth_date: string; // YYYY-MM-DD
  sex: 'F' | 'M' | 'O' | null;
  cns_sus: string | null;
  blood_type: string | null;
  pediatrician_name: string | null;
  allergies: string | null;
  avatar_color: string;
  notes: string | null;
  doses_count?: number;
  last_vaccine_date?: string | null;
}

export interface VaccineDoseRecord {
  id: string;
  profile_id: string;
  schedule_code: string | null;
  vaccine_name: string;
  dose_label: string;
  applied_date: string; // YYYY-MM-DD
  next_due_date: string | null; // YYYY-MM-DD
  lot_number: string | null;
  manufacturer: string | null;
  network_type: 'sus' | 'private';
  location_name: string | null;
  professional_name: string | null;
  application_site: string | null;
  reactions: string | null;
  attachment_url: string | null;
  notes: string | null;
  recorded_by_name?: string | null;
}

export interface PniScheduleItem {
  code: string;
  vaccineGroupId: string;
  vaccineGroupName: string;
  vaccineName: string;
  shortName: string;
  doseLabel: string;
  milestoneKey: string;
  milestoneLabel: string;
  milestoneOrder: number;
  targetMonths: number;
  stage: 'child' | 'preadolescent';
  networkScope?: 'pni' | 'sbim_extra';
  catalogId?: string;
  dependsOnCode?: string;
  recommendedIntervalDays?: number;
  minIntervalDays?: number;
  maxAgeMonths?: number;
  diseasesPrevented: string;
  route: 'Intradérmica' | 'Intramuscular' | 'Oral' | 'Subcutânea';
  defaultSite: string;
  clinicalNote: string;
  accent: string;
}

// ==============================================================================
// Catálogo Inteligente de Vacinas (Rede Pública SUS/PNI + Rede Privada SBIm/SBP)
// ==============================================================================
export interface VaccineCatalogDose {
  id: string;
  label: string;
  milestoneHint: string;
  scheduleCode: string | null; // código PNI direto (ou null para doses exclusivas da rede privada/extras)
  satisfiesPniCodes?: string[]; // códigos PNI que esta dose também cobre (ex: Hexavalente cobre Penta + VIP)
  targetMonths?: number;
  nextDoseLabel?: string;
  nextIntervalDays?: number;
  nextTargetMonths?: number;
  nextNote?: string;
}

export interface VaccineCatalogEntry {
  id: string;
  name: string;
  shortName: string;
  network: 'sus' | 'private' | 'both';
  schemeBadge: string;
  schemeSummary: string;
  diseasesPrevented: string;
  route: 'Intradérmica' | 'Intramuscular' | 'Oral' | 'Subcutânea';
  defaultSite: string;
  accent: string;
  doses: VaccineCatalogDose[];
}

export const VACCINE_CATALOG: VaccineCatalogEntry[] = [
  // ---------- AO NASCER (AMBAS AS REDES) ----------
  {
    id: 'bcg',
    name: 'BCG (Bacilo Calmette-Guérin)',
    shortName: 'BCG',
    network: 'both',
    schemeBadge: 'SUS / Privada',
    schemeSummary: 'Dose única ao nascer (até 4a 11m 29d).',
    diseasesPrevented: 'Formas graves de tuberculose (miliar e meníngea)',
    route: 'Intradérmica',
    defaultSite: 'Braço direito (deltoide)',
    accent: '#0d9488',
    doses: [
      { id: 'bcg_du', label: 'Dose única', milestoneHint: 'Ao nascer', scheduleCode: 'bcg_du', targetMonths: 0 },
    ],
  },
  {
    id: 'hepb',
    name: 'Hepatite B (Recombinante)',
    shortName: 'Hepatite B',
    network: 'both',
    schemeBadge: 'SUS / Privada',
    schemeSummary: 'Dose ao nascer nas primeiras 12h–24h (demais doses via Penta ou Hexavalente).',
    diseasesPrevented: 'Infecção pelo vírus da Hepatite B',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    accent: '#0284c7',
    doses: [
      {
        id: 'hepb_d0',
        label: 'Dose ao nascer',
        milestoneHint: 'Ao nascer',
        scheduleCode: 'hepb_d0',
        targetMonths: 0,
        nextDoseLabel: 'Continuidade via Penta / Hexa (2m)',
        nextIntervalDays: 60,
        nextTargetMonths: 2,
        nextNote: 'Continuidade do esquema de Hepatite B ocorre aos 2 meses na vacina Penta (SUS) ou Hexavalente (Privada).',
      },
      { id: 'hepb_2', label: '2ª dose (isolada)', milestoneHint: '1–2 meses', scheduleCode: null, targetMonths: 2, nextDoseLabel: '3ª dose', nextIntervalDays: 150, nextTargetMonths: 6, nextNote: 'Esquema isolado: 3ª dose aos 6 meses.' },
      { id: 'hepb_3', label: '3ª dose (isolada)', milestoneHint: '6 meses', scheduleCode: null, targetMonths: 6 },
    ],
  },

  // ---------- PENTA / VIP (SUS) vs HEXAVALENTE / PENTAVALENTE ACELULAR (PRIVADA) ----------
  {
    id: 'penta_sus',
    name: 'Penta (DTP + Hib + Hepatite B)',
    shortName: 'Penta',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: 3 doses (2, 4 e 6 meses) de células inteiras + reforços DTP aos 15m e 4 anos.',
    diseasesPrevented: 'Difteria, tétano, coqueluche, Haemophilus influenzae b e Hepatite B',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    accent: '#4f46e5',
    doses: [
      { id: 'penta_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: 'penta_d1', targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose da Penta prevista para +60 dias (aos 4 meses).' },
      { id: 'penta_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: 'penta_d2', targetMonths: 4, nextDoseLabel: '3ª dose', nextIntervalDays: 60, nextTargetMonths: 6, nextNote: '3ª dose da Penta prevista para +60 dias (aos 6 meses).' },
      { id: 'penta_d3', label: '3ª dose', milestoneHint: '6 meses', scheduleCode: 'penta_d3', targetMonths: 6, nextDoseLabel: '1º reforço DTP (15m)', nextIntervalDays: 180, nextTargetMonths: 15, nextNote: '1º reforço com DTP previsto aos 15 meses (mínimo 6 meses após D3).' },
    ],
  },
  {
    id: 'vip_sus',
    name: 'VIP (Poliomielite Inativada)',
    shortName: 'VIP (Pólio)',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: 3 doses (2, 4 e 6 meses) + reforço injetável VIP aos 15 meses (substituiu a gotinha).',
    diseasesPrevented: 'Poliomielite (paralisia infantil)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    accent: '#2563eb',
    doses: [
      { id: 'vip_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: 'vip_d1', targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose da VIP prevista para +60 dias (aos 4 meses).' },
      { id: 'vip_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: 'vip_d2', targetMonths: 4, nextDoseLabel: '3ª dose', nextIntervalDays: 60, nextTargetMonths: 6, nextNote: '3ª dose da VIP prevista para +60 dias (aos 6 meses).' },
      { id: 'vip_d3', label: '3ª dose', milestoneHint: '6 meses', scheduleCode: 'vip_d3', targetMonths: 6, nextDoseLabel: 'Reforço VIP (15m)', nextIntervalDays: 180, nextTargetMonths: 15, nextNote: 'Reforço injetável VIP previsto aos 15 meses (mínimo 6 meses após D3).' },
      { id: 'vip_ref', label: 'Reforço', milestoneHint: '15 meses', scheduleCode: 'vip_ref', targetMonths: 15 },
    ],
  },
  {
    id: 'hexavalente_priv',
    name: 'Hexavalente Acelular (DTPa + VIP + Hib + HB)',
    shortName: 'Hexavalente',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: 3 doses (2, 4 e 6m) — protege simultaneamente como Penta + VIP com menos reações.',
    diseasesPrevented: 'Difteria, tétano, coqueluche acelular, Poliomielite (VIP), Hib e Hepatite B',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    accent: '#4f46e5',
    doses: [
      { id: 'hexa_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: null, satisfiesPniCodes: ['penta_d1', 'vip_d1'], targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose (Hexavalente ou Pentavalente Acelular) prevista para +60 dias (4 meses).' },
      { id: 'hexa_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: null, satisfiesPniCodes: ['penta_d2', 'vip_d2'], targetMonths: 4, nextDoseLabel: '3ª dose', nextIntervalDays: 60, nextTargetMonths: 6, nextNote: '3ª dose da Hexavalente prevista para +60 dias (6 meses).' },
      { id: 'hexa_d3', label: '3ª dose', milestoneHint: '6 meses', scheduleCode: null, satisfiesPniCodes: ['penta_d3', 'vip_d3'], targetMonths: 6, nextDoseLabel: '1º reforço (Pentavalente Acelular / DTPa-VIP — 15m)', nextIntervalDays: 180, nextTargetMonths: 15, nextNote: '1º reforço previsto aos 15 meses (mínimo 6 meses após a 3ª dose).' },
    ],
  },
  {
    id: 'penta_acelular_priv',
    name: 'Pentavalente Acelular (DTPa + VIP + Hib)',
    shortName: 'Penta Acelular',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: usada aos 4 meses (alternando com Hexa) e no 1º reforço aos 15 meses.',
    diseasesPrevented: 'Difteria, tétano, coqueluche acelular, Poliomielite (VIP) e Hib',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    accent: '#6366f1',
    doses: [
      { id: 'pacel_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: null, satisfiesPniCodes: ['penta_d1', 'vip_d1'], targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose prevista para +60 dias (4 meses).' },
      { id: 'pacel_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: null, satisfiesPniCodes: ['penta_d2', 'vip_d2'], targetMonths: 4, nextDoseLabel: '3ª dose', nextIntervalDays: 60, nextTargetMonths: 6, nextNote: '3ª dose prevista para +60 dias (6 meses).' },
      { id: 'pacel_d3', label: '3ª dose', milestoneHint: '6 meses', scheduleCode: null, satisfiesPniCodes: ['penta_d3', 'vip_d3'], targetMonths: 6, nextDoseLabel: '1º reforço (15 meses)', nextIntervalDays: 180, nextTargetMonths: 15, nextNote: '1º reforço previsto aos 15 meses (mínimo 6 meses após D3).' },
      { id: 'pacel_ref1', label: '1º reforço', milestoneHint: '15 meses', scheduleCode: null, satisfiesPniCodes: ['dtp_ref1', 'vip_ref'], targetMonths: 15, nextDoseLabel: '2º reforço (DTPa-VIP aos 4 anos)', nextIntervalDays: 180, nextTargetMonths: 48, nextNote: '2º reforço previsto aos 4 anos (DTPa-VIP na rede privada ou DTP no SUS).' },
    ],
  },
  {
    id: 'dtp_sus',
    name: 'DTP (Tríplice Bacteriana)',
    shortName: 'DTP',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: 1º reforço aos 15 meses e 2º reforço aos 4 anos.',
    diseasesPrevented: 'Difteria, tétano e coqueluche',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço direito',
    accent: '#4f46e5',
    doses: [
      { id: 'dtp_ref1', label: '1º reforço', milestoneHint: '15 meses', scheduleCode: 'dtp_ref1', targetMonths: 15, nextDoseLabel: '2º reforço (4 anos)', nextIntervalDays: 180, nextTargetMonths: 48, nextNote: '2º reforço da DTP previsto aos 4 anos de idade.' },
      { id: 'dtp_ref2', label: '2º reforço', milestoneHint: '4 anos', scheduleCode: 'dtp_ref2', targetMonths: 48 },
    ],
  },
  {
    id: 'dtpa_vip_priv',
    name: 'DTPa-VIP / dTpa-VIP (Tríplice Acelular + Pólio)',
    shortName: 'DTPa-VIP',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: 1º reforço (15m) e 2º reforço pré-escolar (4 a 6 anos) combinando tríplice acelular + VIP.',
    diseasesPrevented: 'Difteria, tétano, coqueluche acelular e Poliomielite (VIP)',
    route: 'Intramuscular',
    defaultSite: 'Braço direito (deltoide)',
    accent: '#4338ca',
    doses: [
      { id: 'dtpavip_ref1', label: '1º reforço', milestoneHint: '15 meses', scheduleCode: null, satisfiesPniCodes: ['dtp_ref1', 'vip_ref'], targetMonths: 15, nextDoseLabel: '2º reforço (4 anos)', nextIntervalDays: 180, nextTargetMonths: 48, nextNote: '2º reforço previsto entre 4 e 6 anos (esquema SBIm).' },
      { id: 'dtpavip_ref2', label: '2º reforço', milestoneHint: '4 a 6 anos', scheduleCode: null, satisfiesPniCodes: ['dtp_ref2'], targetMonths: 48, nextDoseLabel: 'Reforço dTpa (9–10 anos)', nextIntervalDays: 1825, nextTargetMonths: 108, nextNote: 'SBIm recomenda reforço dTpa aos 9–10 anos (5 anos após o 2º reforço).' },
      { id: 'dtpavip_adol', label: 'Reforço (9–10 anos)', milestoneHint: '9 a 10 anos', scheduleCode: null, targetMonths: 108 },
    ],
  },

  // ---------- PNEUMOCÓCICA: VPC10 (SUS 2+1) vs VPC13/15/20 (PRIVADA 3+1) ----------
  {
    id: 'pneumo10_sus',
    name: 'Pneumocócica 10-valente (VPC10)',
    shortName: 'Pneumo 10',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: 2 doses (2 e 4 meses) + reforço aos 12 meses (transição gradual para VPC20 conforme município; VPC13 nos CRIEs).',
    diseasesPrevented: 'Pneumonias, meningites, otites e sinusites por pneumococos (10 sorotipos)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    accent: '#0891b2',
    doses: [
      { id: 'pneumo10_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: 'pneumo10_d1', targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose da Pneumo 10 prevista para +60 dias (aos 4 meses).' },
      { id: 'pneumo10_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: 'pneumo10_d2', targetMonths: 4, nextDoseLabel: 'Reforço (12 meses)', nextIntervalDays: 60, nextTargetMonths: 12, nextNote: 'Reforço da Pneumo 10 previsto aos 12 meses (mínimo 60 dias após D2).' },
      { id: 'pneumo10_ref', label: 'Reforço', milestoneHint: '12 meses', scheduleCode: 'pneumo10_ref', targetMonths: 12 },
    ],
  },
  {
    id: 'pneumo15_20_priv',
    name: 'Pneumocócica 15 ou 20-valente (VPC15 / VPC20)',
    shortName: 'Pneumo 15/20',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada (3+1): 3 doses (2, 4 e 6 meses) + reforço entre 12 e 15 meses.',
    diseasesPrevented: 'Pneumonias, meningites e otites por 15 ou 20 sorotipos de pneumococos',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    accent: '#0e7490',
    doses: [
      { id: 'ppriv_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: null, satisfiesPniCodes: ['pneumo10_d1'], targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose prevista para +60 dias (4 meses — esquema 3+1 SBIm).' },
      { id: 'ppriv_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: null, satisfiesPniCodes: ['pneumo10_d2'], targetMonths: 4, nextDoseLabel: '3ª dose (6 meses)', nextIntervalDays: 60, nextTargetMonths: 6, nextNote: '3ª dose da Pneumo 15/20 prevista para +60 dias (6 meses — rede privada).' },
      { id: 'ppriv_d3', label: '3ª dose', milestoneHint: '6 meses', scheduleCode: null, targetMonths: 6, nextDoseLabel: 'Reforço (12–15 meses)', nextIntervalDays: 180, nextTargetMonths: 12, nextNote: 'Reforço da Pneumo 15/20 previsto entre 12 e 15 meses.' },
      { id: 'ppriv_ref', label: 'Reforço', milestoneHint: '12–15 meses', scheduleCode: null, satisfiesPniCodes: ['pneumo10_ref'], targetMonths: 12 },
    ],
  },

  // ---------- ROTAVÍRUS: MONOVALENTE (SUS 2 DOSES) vs PENTAVALENTE (PRIVADA 3 DOSES) ----------
  {
    id: 'rotavirus_sus',
    name: 'Rotavírus Humano Monovalente (VRH)',
    shortName: 'Rotavírus (SUS)',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: 2 doses orais (2 e 4 meses) com janela etária rigorosa.',
    diseasesPrevented: 'Diarreia grave e gastroenterite causadas por rotavírus',
    route: 'Oral',
    defaultSite: 'Via oral (gotinhas)',
    accent: '#ea580c',
    doses: [
      { id: 'rotavirus_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: 'rotavirus_d1', targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose do Rotavírus prevista para +60 dias (aos 4 meses; mínimo 30 dias).' },
      { id: 'rotavirus_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: 'rotavirus_d2', targetMonths: 4 },
    ],
  },
  {
    id: 'rotavirus_priv',
    name: 'Rotavírus Pentavalente (RV5)',
    shortName: 'Rotavírus Penta',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: 3 doses orais (2, 4 e 6 meses) com cobertura ampliada para 5 cepas.',
    diseasesPrevented: 'Diarreia grave e gastroenterite por 5 sorotipos de rotavírus',
    route: 'Oral',
    defaultSite: 'Via oral (gotinhas)',
    accent: '#c2410c',
    doses: [
      { id: 'rv5_d1', label: '1ª dose', milestoneHint: '2 meses', scheduleCode: null, satisfiesPniCodes: ['rotavirus_d1'], targetMonths: 2, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 4, nextNote: '2ª dose da Rotavírus Pentavalente prevista para +60 dias (4 meses).' },
      { id: 'rv5_d2', label: '2ª dose', milestoneHint: '4 meses', scheduleCode: null, satisfiesPniCodes: ['rotavirus_d2'], targetMonths: 4, nextDoseLabel: '3ª dose (6 meses)', nextIntervalDays: 60, nextTargetMonths: 6, nextNote: '3ª dose exclusiva da Rotavírus Pentavalente (RV5) prevista para +60 dias (6 meses).' },
      { id: 'rv5_d3', label: '3ª dose', milestoneHint: '6 meses', scheduleCode: null, targetMonths: 6 },
    ],
  },

  // ---------- MENINGOCÓCICAS: MENINGO C (SUS) vs ACWY & MENINGO B (PRIVADA) ----------
  {
    id: 'meningo_c_sus',
    name: 'Meningocócica C (Conjugada)',
    shortName: 'Meningo C',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: 2 doses (3 e 5 meses) + reforço aos 12 meses (com ACWY/C conforme PNI).',
    diseasesPrevented: 'Doença meningocócica invasiva (sorogrupo C)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    accent: '#9333ea',
    doses: [
      { id: 'meningo_d1', label: '1ª dose', milestoneHint: '3 meses', scheduleCode: 'meningo_d1', targetMonths: 3, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 5, nextNote: '2ª dose da Meningocócica prevista para +60 dias (aos 5 meses).' },
      { id: 'meningo_d2', label: '2ª dose', milestoneHint: '5 meses', scheduleCode: 'meningo_d2', targetMonths: 5, nextDoseLabel: 'Reforço (12 meses)', nextIntervalDays: 60, nextTargetMonths: 12, nextNote: 'Reforço previsto aos 12 meses (mínimo 60 dias após D2).' },
      { id: 'meningo_ref', label: 'Reforço', milestoneHint: '12 meses', scheduleCode: 'meningo_ref', targetMonths: 12, nextDoseLabel: 'Reforço ACWY (11 anos)', nextIntervalDays: 365 * 9, nextTargetMonths: 132, nextNote: 'Próximo reforço no SUS aos 11–14 anos (Meningo ACWY).' },
    ],
  },
  {
    id: 'meningo_acwy_priv',
    name: 'Meningocócica ACWY (Conjugada)',
    shortName: 'Meningo ACWY',
    network: 'both',
    schemeBadge: 'Privada (3m+) / SUS (12m e 11a)',
    schemeSummary: 'Privada (SBIm): 3m, 5m, reforço 12–15m, 2º reforço 5–6 anos e reforço aos 11 anos. SUS: reforço 12m e 11–14a.',
    diseasesPrevented: 'Meningite e meningococcemia pelos sorogrupos A, C, W e Y',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço direito',
    accent: '#7e22ce',
    doses: [
      { id: 'acwy_d1', label: '1ª dose', milestoneHint: '3 meses (Privada)', scheduleCode: null, satisfiesPniCodes: ['meningo_d1'], targetMonths: 3, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 5, nextNote: '2ª dose da Meningo ACWY prevista para +60 dias (5 meses).' },
      { id: 'acwy_d2', label: '2ª dose', milestoneHint: '5 meses (Privada)', scheduleCode: null, satisfiesPniCodes: ['meningo_d2'], targetMonths: 5, nextDoseLabel: '1º reforço (12–15m)', nextIntervalDays: 60, nextTargetMonths: 12, nextNote: '1º reforço da Meningo ACWY previsto entre 12 e 15 meses.' },
      { id: 'acwy_ref1', label: 'Reforço (12 meses)', milestoneHint: '12 meses', scheduleCode: 'meningo_ref', satisfiesPniCodes: ['meningo_ref'], targetMonths: 12, nextDoseLabel: '2º reforço (5–6 anos — SBIm)', nextIntervalDays: 365 * 4, nextTargetMonths: 60, nextNote: 'Na rede privada (SBIm), recomenda-se reforço aos 5–6 anos; no SUS, reforço aos 11 anos.' },
      { id: 'acwy_ref5', label: '2º reforço (5–6 anos)', milestoneHint: '5 a 6 anos (Privada)', scheduleCode: null, targetMonths: 60, nextDoseLabel: 'Reforço (11 anos)', nextIntervalDays: 365 * 5, nextTargetMonths: 132, nextNote: 'Reforço pré-adolescente previsto aos 11 anos (5 anos após a dose anterior).' },
      { id: 'acwy_adol', label: 'Reforço (11–14 anos)', milestoneHint: '11 a 14 anos', scheduleCode: 'meningo_acwy_ref', satisfiesPniCodes: ['meningo_acwy_ref'], targetMonths: 132 },
    ],
  },
  {
    id: 'meningo_b_priv',
    name: 'Meningocócica B (Bexsero)',
    shortName: 'Meningo B',
    network: 'private',
    schemeBadge: 'Exclusiva Rede Privada',
    schemeSummary: 'Privada (SBIm): 2 doses (3 e 5 meses) + reforço entre 12 e 15 meses (não ofertada na rotina SUS).',
    diseasesPrevented: 'Doença meningocócica invasiva causada pelo sorogrupo B',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    accent: '#a21caf',
    doses: [
      { id: 'menb_d1', label: '1ª dose', milestoneHint: '3 meses', scheduleCode: null, targetMonths: 3, nextDoseLabel: '2ª dose', nextIntervalDays: 60, nextTargetMonths: 5, nextNote: '2ª dose da Meningocócica B prevista para +60 dias (aos 5 meses).' },
      { id: 'menb_d2', label: '2ª dose', milestoneHint: '5 meses', scheduleCode: null, targetMonths: 5, nextDoseLabel: 'Reforço (12–15 meses)', nextIntervalDays: 180, nextTargetMonths: 12, nextNote: 'Reforço da Meningocócica B previsto entre 12 e 15 meses (mínimo 6 meses após D2).' },
      { id: 'menb_ref', label: 'Reforço', milestoneHint: '12–15 meses', scheduleCode: null, targetMonths: 12 },
    ],
  },

  // ---------- FEBRE AMARELA ----------
  {
    id: 'febre_amarela',
    name: 'Febre Amarela (Atenuada)',
    shortName: 'Febre Amarela',
    network: 'both',
    schemeBadge: 'SUS / Privada',
    schemeSummary: '1ª dose aos 9 meses + reforço aos 4 anos (proteção vitalícia).',
    diseasesPrevented: 'Febre amarela silvestre e urbana',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo ou coxa',
    accent: '#ca8a04',
    doses: [
      { id: 'febre_amarela_d1', label: '1ª dose', milestoneHint: '9 meses', scheduleCode: 'febre_amarela_d1', targetMonths: 9, nextDoseLabel: 'Reforço (4 anos)', nextIntervalDays: 30, nextTargetMonths: 48, nextNote: 'Reforço da Febre Amarela previsto aos 4 anos de idade.' },
      { id: 'febre_amarela_ref', label: 'Reforço', milestoneHint: '4 anos', scheduleCode: 'febre_amarela_ref', targetMonths: 48 },
    ],
  },

  // ---------- TRÍPLICE VIRAL, TETRA VIRAL & VARICELA ----------
  {
    id: 'triplice_viral',
    name: 'Tríplice Viral (SCR)',
    shortName: 'Tríplice Viral',
    network: 'both',
    schemeBadge: 'SUS / Privada',
    schemeSummary: '1ª dose aos 12 meses; 2ª dose aos 15 meses (preferencialmente via Tetra Viral).',
    diseasesPrevented: 'Sarampo, caxumba e rubéola',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo (deltoide)',
    accent: '#db2777',
    doses: [
      { id: 'triplice_viral_d1', label: '1ª dose', milestoneHint: '12 meses', scheduleCode: 'triplice_viral_d1', targetMonths: 12, nextDoseLabel: '2ª dose / Tetra Viral (15m)', nextIntervalDays: 90, nextTargetMonths: 15, nextNote: 'Próxima dose aos 15 meses (Tetra Viral ou 2ª dose SCR + Varicela).' },
      { id: 'triplice_viral_d2', label: '2ª dose (isolada)', milestoneHint: '15 meses', scheduleCode: null, targetMonths: 15 },
    ],
  },
  {
    id: 'tetra_viral',
    name: 'Tetra Viral (SCRV)',
    shortName: 'Tetra Viral',
    network: 'both',
    schemeBadge: 'SUS / Privada',
    schemeSummary: 'Dose aos 15 meses (equivale à 2ª dose SCR + 1ª dose Varicela).',
    diseasesPrevented: 'Sarampo, caxumba, rubéola e varicela (catapora)',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo (deltoide)',
    accent: '#db2777',
    doses: [
      { id: 'tetra_viral_du', label: 'Dose única', milestoneHint: '15 meses', scheduleCode: 'tetra_viral_du', targetMonths: 15, nextDoseLabel: '2ª dose Varicela (4 anos)', nextIntervalDays: 90, nextTargetMonths: 48, nextNote: '2ª dose de Varicela (catapora) prevista aos 4 anos.' },
    ],
  },
  {
    id: 'varicela',
    name: 'Varicela (Catapora — Monovalente)',
    shortName: 'Varicela',
    network: 'both',
    schemeBadge: 'SUS (4a) / Privada (12m e 15m)',
    schemeSummary: 'SUS: 1ª via Tetra Viral (15m) + 2ª aos 4 anos. Privada: 1ª aos 12m + 2ª entre 15m e 24m (ou 4 anos).',
    diseasesPrevented: 'Varicela (catapora)',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo (deltoide)',
    accent: '#ec4899',
    doses: [
      { id: 'varicela_d1_priv', label: '1ª dose (isolada)', milestoneHint: '12 meses (Privada)', scheduleCode: null, targetMonths: 12, nextDoseLabel: '2ª dose (15m–4 anos)', nextIntervalDays: 90, nextTargetMonths: 15, nextNote: '2ª dose de Varicela prevista a partir de 3 meses após a 1ª (aos 15m na privada ou 4 anos no SUS).' },
      { id: 'varicela_d2', label: '2ª dose', milestoneHint: '4 anos (SUS) / 15m+ (Priv.)', scheduleCode: 'varicela_d2', targetMonths: 48 },
    ],
  },

  // ---------- HEPATITE A: SUS (DOSE ÚNICA 15m) vs PRIVADA (2 DOSES: 12m E 18m) ----------
  {
    id: 'hepa_sus',
    name: 'Hepatite A (Inativada — SUS)',
    shortName: 'Hepatite A',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: Dose única aos 15 meses (resgate até 4a 11m 29d).',
    diseasesPrevented: 'Infecção pelo vírus da Hepatite A',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço',
    accent: '#0d9488',
    doses: [
      { id: 'hepa_du', label: 'Dose única', milestoneHint: '15 meses', scheduleCode: 'hepa_du', targetMonths: 15 },
    ],
  },
  {
    id: 'hepa_priv',
    name: 'Hepatite A (Inativada — Esquema 2 Doses)',
    shortName: 'Hepatite A (2d)',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada (SBIm): 2 doses — 1ª aos 12 meses e 2ª dose 6 meses depois (18 meses).',
    diseasesPrevented: 'Infecção pelo vírus da Hepatite A',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço',
    accent: '#0f766e',
    doses: [
      { id: 'hepa_priv_d1', label: '1ª dose', milestoneHint: '12 meses', scheduleCode: null, satisfiesPniCodes: ['hepa_du'], targetMonths: 12, nextDoseLabel: '2ª dose (18 meses)', nextIntervalDays: 180, nextTargetMonths: 18, nextNote: '2ª dose da Hepatite A (SBIm) prevista para +6 meses após a 1ª dose.' },
      { id: 'hepa_priv_d2', label: '2ª dose', milestoneHint: '18 meses', scheduleCode: null, targetMonths: 18 },
    ],
  },
  {
    id: 'hepa_hepb_priv',
    name: 'Hepatite A + B Combinada (Twinrix)',
    shortName: 'Hepatite A+B',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: vacina combinada contra Hepatites A e B em 2 ou 3 doses conforme idade.',
    diseasesPrevented: 'Infecções pelos vírus das Hepatites A e B',
    route: 'Intramuscular',
    defaultSite: 'Braço ou coxa',
    accent: '#0f766e',
    doses: [
      { id: 'hab_d1', label: '1ª dose', milestoneHint: '12 meses+', scheduleCode: null, satisfiesPniCodes: ['hepa_du'], nextDoseLabel: '2ª dose (A+B)', nextIntervalDays: 30, nextNote: '2ª dose prevista para +30 dias (ou +6 meses no esquema de 2 doses).' },
      { id: 'hab_d2', label: '2ª dose', milestoneHint: '1 a 6 meses após D1', scheduleCode: null },
      { id: 'hab_d3', label: '3ª dose', milestoneHint: '6 meses após D1 (se 3d)', scheduleCode: null },
    ],
  },

  // ---------- COVID-19 & INFLUENZA ----------
  {
    id: 'covid19',
    name: 'Covid-19 (Infantil)',
    shortName: 'Covid-19',
    network: 'both',
    schemeBadge: 'SUS / Privada',
    schemeSummary: 'A partir dos 6 meses: esquema primário (6m, 7m e 9m conforme fabricante) + reforço anual.',
    diseasesPrevented: 'Formas graves, hospitalizações e óbitos por Covid-19',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda ou braço',
    accent: '#059669',
    doses: [
      { id: 'covid_d1', label: '1ª dose', milestoneHint: '6 meses', scheduleCode: 'covid_d1', targetMonths: 6, nextDoseLabel: '2ª dose', nextIntervalDays: 30, nextTargetMonths: 7, nextNote: '2ª dose da Covid-19 prevista para +4 semanas (30 dias).' },
      { id: 'covid_d2', label: '2ª dose', milestoneHint: '7 meses', scheduleCode: 'covid_d2', targetMonths: 7, nextDoseLabel: '3ª dose (Pfizer Baby)', nextIntervalDays: 60, nextTargetMonths: 9, nextNote: '3ª dose prevista para +8 semanas (60 dias) no esquema de 3 doses.' },
      { id: 'covid_d3', label: '3ª dose', milestoneHint: '9 meses', scheduleCode: 'covid_d3', targetMonths: 9, nextDoseLabel: 'Reforço anual', nextIntervalDays: 365, nextNote: 'Reforço anual conforme campanhas vigentes.' },
      { id: 'covid_anual', label: 'Reforço anual', milestoneHint: 'Campanha anual', scheduleCode: null, nextDoseLabel: 'Próximo reforço anual', nextIntervalDays: 365, nextNote: 'Próximo reforço anual previsto em +12 meses.' },
    ],
  },
  {
    id: 'influenza_sus',
    name: 'Influenza Trivalente (Gripe — SUS)',
    shortName: 'Gripe (3V)',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: 2 doses na 1ª vez (6m e 7m, intervalo 30d) + 1 dose anual nas campanhas seguintes.',
    diseasesPrevented: 'Gripe e complicações respiratórias pelo vírus Influenza (3 cepas)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita ou braço',
    accent: '#0284c7',
    doses: [
      { id: 'influenza_d1', label: '1ª dose', milestoneHint: '6 meses (primovacinação)', scheduleCode: 'influenza_d1', targetMonths: 6, nextDoseLabel: '2ª dose (primovacinação)', nextIntervalDays: 30, nextTargetMonths: 7, nextNote: 'Na 1ª vez que a criança toma gripe (até 8 anos), faz 2ª dose após 30 dias.' },
      { id: 'influenza_d2', label: '2ª dose', milestoneHint: '7 meses (primovacinação)', scheduleCode: 'influenza_d2', targetMonths: 7, nextDoseLabel: 'Dose anual', nextIntervalDays: 365, nextNote: 'Próxima dose anual prevista para a campanha do ano seguinte (+12 meses).' },
      { id: 'influenza_anual', label: 'Dose anual', milestoneHint: 'Anual', scheduleCode: null, nextDoseLabel: 'Próxima dose anual', nextIntervalDays: 365, nextNote: 'Reforço anual da Gripe previsto para +12 meses.' },
    ],
  },
  {
    id: 'influenza_priv',
    name: 'Influenza Tetravalente (Gripe 4V — Privada)',
    shortName: 'Gripe (4V)',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: cobertura ampliada para 4 cepas (2 doses com 30d na 1ª vez; depois 1 dose anual).',
    diseasesPrevented: 'Gripe e complicações respiratórias pelo vírus Influenza (4 cepas — 2A + 2B)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita ou braço',
    accent: '#0369a1',
    doses: [
      { id: 'inf4v_d1', label: '1ª dose', milestoneHint: '6 meses (primovacinação)', scheduleCode: null, satisfiesPniCodes: ['influenza_d1'], targetMonths: 6, nextDoseLabel: '2ª dose (primovacinação)', nextIntervalDays: 30, nextTargetMonths: 7, nextNote: '2ª dose da primovacinação prevista para +30 dias.' },
      { id: 'inf4v_d2', label: '2ª dose', milestoneHint: '7 meses (primovacinação)', scheduleCode: null, satisfiesPniCodes: ['influenza_d2'], targetMonths: 7, nextDoseLabel: 'Dose anual', nextIntervalDays: 365, nextNote: 'Próxima dose anual prevista em +12 meses.' },
      { id: 'inf4v_anual', label: 'Dose anual', milestoneHint: 'Anual', scheduleCode: null, nextDoseLabel: 'Próxima dose anual', nextIntervalDays: 365, nextNote: 'Próxima dose anual da Gripe 4V prevista em +12 meses.' },
    ],
  },

  // ---------- HPV: QUADRIVALENTE DOSE ÚNICA (SUS) vs NONAVALENTE 2 DOSES (PRIVADA) ----------
  {
    id: 'hpv4_sus',
    name: 'HPV Quadrivalente (HPV4 — SUS)',
    shortName: 'HPV4',
    network: 'sus',
    schemeBadge: 'SUS (PNI)',
    schemeSummary: 'SUS: Dose única dos 9 aos 14 anos para meninos e meninas.',
    diseasesPrevented: 'Cânceres e verrugas genitais pelos tipos 6, 11, 16 e 18 do HPV',
    route: 'Intramuscular',
    defaultSite: 'Braço esquerdo (deltoide)',
    accent: '#7c3aed',
    doses: [
      { id: 'hpv_du', label: 'Dose única', milestoneHint: '9 a 14 anos', scheduleCode: 'hpv_du', targetMonths: 108 },
    ],
  },
  {
    id: 'hpv9_priv',
    name: 'HPV Nonavalente (HPV9 — Gardasil 9)',
    shortName: 'HPV9',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada (SBIm): 9 tipos de HPV — 2 doses (0 e 6 meses) dos 9 aos 14 anos.',
    diseasesPrevented: 'Cânceres e lesões por 9 tipos de HPV (6, 11, 16, 18, 31, 33, 45, 52 e 58)',
    route: 'Intramuscular',
    defaultSite: 'Braço esquerdo (deltoide)',
    accent: '#6d28d9',
    doses: [
      { id: 'hpv9_d1', label: '1ª dose', milestoneHint: '9 a 14 anos', scheduleCode: null, satisfiesPniCodes: ['hpv_du'], targetMonths: 108, nextDoseLabel: '2ª dose (HPV9)', nextIntervalDays: 180, nextNote: '2ª dose da HPV9 prevista para +6 meses (180 dias) após a 1ª dose.' },
      { id: 'hpv9_d2', label: '2ª dose', milestoneHint: '6 meses após D1', scheduleCode: null, targetMonths: 114 },
    ],
  },

  // ---------- DENGUE (QDENGA) ----------
  {
    id: 'dengue',
    name: 'Dengue (Atenuada — Qdenga)',
    shortName: 'Dengue',
    network: 'both',
    schemeBadge: 'SUS (10–14a) / Privada (4a+)',
    schemeSummary: '2 doses com intervalo de 3 meses (90 dias). SUS: 10 a 14 anos; Privada: a partir de 4 anos.',
    diseasesPrevented: 'Formas sintomáticas e graves da dengue (sorotipos 1, 2, 3 e 4)',
    route: 'Subcutânea',
    defaultSite: 'Braço direito (deltoide)',
    accent: '#e11d48',
    doses: [
      { id: 'dengue_d1', label: '1ª dose', milestoneHint: '10–14a (SUS) / 4a+ (Priv.)', scheduleCode: 'dengue_d1', satisfiesPniCodes: ['dengue_d1'], targetMonths: 120, nextDoseLabel: '2ª dose (Qdenga)', nextIntervalDays: 90, nextNote: '2ª dose da Dengue (Qdenga) prevista para +90 dias (3 meses).' },
      { id: 'dengue_d2', label: '2ª dose', milestoneHint: '3 meses após D1', scheduleCode: 'dengue_d2', satisfiesPniCodes: ['dengue_d2'], targetMonths: 123 },
    ],
  },

  // ---------- VSR / NIRSEVIMABE (PRIVADA) ----------
  {
    id: 'vsr_priv',
    name: 'Anticorpo VSR (Nirsevimabe — Beyfortus)',
    shortName: 'VSR (Beyfortus)',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: dose única sazonal para recém-nascidos e lactentes contra bronquiolite por VSR.',
    diseasesPrevented: 'Bronquiolite e infecções graves do trato respiratório por Vírus Sincicial Respiratório (VSR)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    accent: '#0ea5e9',
    doses: [
      { id: 'vsr_du', label: 'Dose única sazonal', milestoneHint: '0 a 12 meses', scheduleCode: null, targetMonths: 0 },
    ],
  },
  {
    id: 'vsr_adulto_priv',
    name: 'VSR Adulto / Gestante (Abrysvo / Arexvy)',
    shortName: 'VSR (Gestante/60+)',
    network: 'private',
    schemeBadge: 'Rede Privada (SBIm)',
    schemeSummary: 'Privada: dose única para gestantes (proteção do recém-nascido) e idosos 60+.',
    diseasesPrevented: 'Bronquiolite e infecções respiratórias graves por VSR em bebês (via gestante) e idosos 60+',
    route: 'Intramuscular',
    defaultSite: 'Braço direito (deltoide)',
    accent: '#0284c7',
    doses: [
      { id: 'vsr_ad_du', label: 'Dose única', milestoneHint: 'Gestante / 60+ anos', scheduleCode: null },
    ],
  },
  {
    id: 'herpes_zoster_priv',
    name: 'Herpes Zóster Recombinante (Shingrix)',
    shortName: 'Herpes Zóster',
    network: 'private',
    schemeBadge: 'Exclusiva Rede Privada',
    schemeSummary: 'Privada (SBIm): 2 doses (0 e 2 meses) para adultos 50+ anos ou imunossuprimidos 18+.',
    diseasesPrevented: 'Herpes Zóster (cobreiro) e neuralgia pós-herpética',
    route: 'Intramuscular',
    defaultSite: 'Braço direito (deltoide)',
    accent: '#b45309',
    doses: [
      { id: 'hz_d1', label: '1ª dose', milestoneHint: '50+ anos / 18+ imunossuprimidos', scheduleCode: null, nextDoseLabel: '2ª dose (Shingrix)', nextIntervalDays: 60, nextNote: '2ª dose recomendada 2 meses (60 dias) após a 1ª dose.' },
      { id: 'hz_d2', label: '2ª dose', milestoneHint: '2 meses após D1', scheduleCode: null },
    ],
  },
];

// ==============================================================================
// Calendário PNI Base (Marcos de Idade Oficiais — Ministério da Saúde)
// ==============================================================================
export const PNI_MILESTONES = [
  { key: '0m', label: 'Ao nascer', subtitle: 'Maternidade / Primeiros dias', targetMonths: 0, order: 1 },
  { key: '2m', label: '2 meses', subtitle: 'Início do esquema básico', targetMonths: 2, order: 2 },
  { key: '3m', label: '3 meses', subtitle: 'Proteção meningocócica', targetMonths: 3, order: 3 },
  { key: '4m', label: '4 meses', subtitle: '2ª etapa do esquema básico', targetMonths: 4, order: 4 },
  { key: '5m', label: '5 meses', subtitle: '2ª dose meningocócica', targetMonths: 5, order: 5 },
  { key: '6m', label: '6 meses', subtitle: 'Conclusão do esquema primário + Gripe/Covid', targetMonths: 6, order: 6 },
  { key: '7m', label: '7 meses', subtitle: 'Continuidade Covid-19 e Gripe', targetMonths: 7, order: 7 },
  { key: '9m', label: '9 meses', subtitle: 'Febre Amarela e 3ª dose Covid-19', targetMonths: 9, order: 8 },
  { key: '12m', label: '12 meses (1 ano)', subtitle: 'Tríplice Viral e reforços de 1 ano', targetMonths: 12, order: 9 },
  { key: '15m', label: '15 meses', subtitle: 'Reforços DTP/VIP, Hepatite A e Tetra Viral', targetMonths: 15, order: 10 },
  { key: '18m', label: '18 meses', subtitle: '2ª dose Hepatite A (Rede Privada / SBIm)', targetMonths: 18, order: 10.5 },
  { key: '48m', label: '4 anos', subtitle: 'Reforços pré-escolares', targetMonths: 48, order: 11 },
  { key: '60m', label: '5 a 6 anos', subtitle: 'Reforço Meningocócica ACWY (Rede Privada / SBIm)', targetMonths: 60, order: 11.5 },
  { key: '108m', label: '9 a 14 anos', subtitle: 'Transição pré-adolescência', targetMonths: 108, order: 12 },
] as const;

export const PNI_CHILD_SCHEDULE: PniScheduleItem[] = [
  // AO NASCER
  {
    code: 'bcg_du',
    vaccineGroupId: 'bcg',
    vaccineGroupName: 'BCG',
    vaccineName: 'BCG (Bacilo Calmette-Guérin)',
    shortName: 'BCG',
    doseLabel: 'Dose única',
    milestoneKey: '0m',
    milestoneLabel: 'Ao nascer',
    milestoneOrder: 1,
    targetMonths: 0,
    stage: 'child',
    diseasesPrevented: 'Formas graves de tuberculose (miliar e meníngea)',
    route: 'Intradérmica',
    defaultSite: 'Braço direito (deltoide)',
    clinicalNote: 'Aplicada preferencialmente nas primeiras 12h ainda na maternidade (ou até 4 anos, 11m e 29d).',
    accent: '#0d9488',
  },
  {
    code: 'hepb_d0',
    vaccineGroupId: 'hepb',
    vaccineGroupName: 'Hepatite B',
    vaccineName: 'Hepatite B (Recombinante)',
    shortName: 'Hepatite B',
    doseLabel: 'Dose ao nascer',
    milestoneKey: '0m',
    milestoneLabel: 'Ao nascer',
    milestoneOrder: 1,
    targetMonths: 0,
    stage: 'child',
    diseasesPrevented: 'Infecção pelo vírus da Hepatite B',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'Ideal nas primeiras 12h a 24h de vida. Continuidade feita através da vacina Penta/Hexavalente (2, 4 e 6 meses).',
    accent: '#0284c7',
  },
  // 2 MESES
  {
    code: 'penta_d1',
    vaccineGroupId: 'penta_dtp',
    vaccineGroupName: 'Penta / DTP (Tríplice Bacteriana)',
    vaccineName: 'Penta (DTP + Hib + Hepatite B)',
    shortName: 'Penta',
    doseLabel: '1ª dose',
    milestoneKey: '2m',
    milestoneLabel: '2 meses',
    milestoneOrder: 2,
    targetMonths: 2,
    stage: 'child',
    diseasesPrevented: 'Difteria, tétano, coqueluche, Haemophilus influenzae b e Hepatite B',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'SUS: Penta (células inteiras) + VIP. Privada: Hexavalente Acelular já combina ambas.',
    accent: '#4f46e5',
  },
  {
    code: 'vip_d1',
    vaccineGroupId: 'vip',
    vaccineGroupName: 'Poliomielite (VIP)',
    vaccineName: 'VIP (Poliomielite Inativada)',
    shortName: 'VIP (Pólio)',
    doseLabel: '1ª dose',
    milestoneKey: '2m',
    milestoneLabel: '2 meses',
    milestoneOrder: 2,
    targetMonths: 2,
    stage: 'child',
    diseasesPrevented: 'Poliomielite (paralisia infantil)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: '3 doses básicas (2, 4 e 6m) + reforço VIP aos 15m (na privada, incluída na Hexavalente).',
    accent: '#2563eb',
  },
  {
    code: 'pneumo10_d1',
    vaccineGroupId: 'pneumo10',
    vaccineGroupName: 'Pneumocócica (10/15/20)',
    vaccineName: 'Pneumocócica 10-valente (VPC10)',
    shortName: 'Pneumo 10',
    doseLabel: '1ª dose',
    milestoneKey: '2m',
    milestoneLabel: '2 meses',
    milestoneOrder: 2,
    targetMonths: 2,
    stage: 'child',
    diseasesPrevented: 'Pneumonias, meningites, otites e sinusites por pneumococos',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'SUS: VPC10 (2, 4 e 12m; transição gradual para VPC20 conforme estoque municipal e VPC13 nos CRIEs). Privada: VPC15 ou VPC20 em esquema 3+1 (2, 4, 6 e 12–15m).',
    accent: '#0891b2',
  },
  {
    code: 'rotavirus_d1',
    vaccineGroupId: 'rotavirus',
    vaccineGroupName: 'Rotavírus Humano',
    vaccineName: 'Rotavírus Humano (VRH)',
    shortName: 'Rotavírus',
    doseLabel: '1ª dose',
    milestoneKey: '2m',
    milestoneLabel: '2 meses',
    milestoneOrder: 2,
    targetMonths: 2,
    stage: 'child',
    maxAgeMonths: 8,
    diseasesPrevented: 'Diarreia grave e gastroenterite causadas por rotavírus',
    route: 'Oral',
    defaultSite: 'Via oral (gotinhas)',
    clinicalNote: 'SUS: Monovalente (2 e 4m). Privada: Pentavalente RV5 (2, 4 e 6m). Janela etária rigorosa.',
    accent: '#ea580c',
  },
  // 3 MESES
  {
    code: 'meningo_d1',
    vaccineGroupId: 'meningo',
    vaccineGroupName: 'Meningocócica C / ACWY',
    vaccineName: 'Meningocócica C (Conjugada)',
    shortName: 'Meningo C',
    doseLabel: '1ª dose',
    milestoneKey: '3m',
    milestoneLabel: '3 meses',
    milestoneOrder: 3,
    targetMonths: 3,
    stage: 'child',
    diseasesPrevented: 'Doença meningocócica invasiva (meningite e meningococcemia)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'SUS: Meningo C (3 e 5m) + reforço ACWY aos 12m. Privada: Meningo ACWY desde 3m + Meningo B.',
    accent: '#9333ea',
  },
  // 4 MESES
  {
    code: 'penta_d2',
    vaccineGroupId: 'penta_dtp',
    vaccineGroupName: 'Penta / DTP (Tríplice Bacteriana)',
    vaccineName: 'Penta (DTP + Hib + Hepatite B)',
    shortName: 'Penta',
    doseLabel: '2ª dose',
    milestoneKey: '4m',
    milestoneLabel: '4 meses',
    milestoneOrder: 4,
    targetMonths: 4,
    stage: 'child',
    dependsOnCode: 'penta_d1',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    diseasesPrevented: 'Difteria, tétano, coqueluche, Haemophilus influenzae b e Hepatite B',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose (mínimo 30 dias).',
    accent: '#4f46e5',
  },
  {
    code: 'vip_d2',
    vaccineGroupId: 'vip',
    vaccineGroupName: 'Poliomielite (VIP)',
    vaccineName: 'VIP (Poliomielite Inativada)',
    shortName: 'VIP (Pólio)',
    doseLabel: '2ª dose',
    milestoneKey: '4m',
    milestoneLabel: '4 meses',
    milestoneOrder: 4,
    targetMonths: 4,
    stage: 'child',
    dependsOnCode: 'vip_d1',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    diseasesPrevented: 'Poliomielite (paralisia infantil)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose (mínimo 30 dias).',
    accent: '#2563eb',
  },
  {
    code: 'pneumo10_d2',
    vaccineGroupId: 'pneumo10',
    vaccineGroupName: 'Pneumocócica (10/15/20)',
    vaccineName: 'Pneumocócica 10-valente (VPC10)',
    shortName: 'Pneumo 10',
    doseLabel: '2ª dose',
    milestoneKey: '4m',
    milestoneLabel: '4 meses',
    milestoneOrder: 4,
    targetMonths: 4,
    stage: 'child',
    dependsOnCode: 'pneumo10_d1',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    diseasesPrevented: 'Pneumonias, meningites, otites e sinusites por pneumococos',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose (mínimo 30 dias).',
    accent: '#0891b2',
  },
  {
    code: 'rotavirus_d2',
    vaccineGroupId: 'rotavirus',
    vaccineGroupName: 'Rotavírus Humano',
    vaccineName: 'Rotavírus Humano (VRH)',
    shortName: 'Rotavírus',
    doseLabel: '2ª dose',
    milestoneKey: '4m',
    milestoneLabel: '4 meses',
    milestoneOrder: 4,
    targetMonths: 4,
    stage: 'child',
    dependsOnCode: 'rotavirus_d1',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    maxAgeMonths: 24,
    diseasesPrevented: 'Diarreia grave e gastroenterite causadas por rotavírus',
    route: 'Oral',
    defaultSite: 'Via oral (gotinhas)',
    clinicalNote: 'Intervalo recomendado de 60 dias após D1 (mínimo 30d). Na rede privada (RV5), há 3ª dose aos 6 meses.',
    accent: '#ea580c',
  },
  // 5 MESES
  {
    code: 'meningo_d2',
    vaccineGroupId: 'meningo',
    vaccineGroupName: 'Meningocócica C / ACWY',
    vaccineName: 'Meningocócica C (Conjugada)',
    shortName: 'Meningo C',
    doseLabel: '2ª dose',
    milestoneKey: '5m',
    milestoneLabel: '5 meses',
    milestoneOrder: 5,
    targetMonths: 5,
    stage: 'child',
    dependsOnCode: 'meningo_d1',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    diseasesPrevented: 'Doença meningocócica invasiva (meningite e meningococcemia)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose (mínimo 30 dias).',
    accent: '#9333ea',
  },
  // 6 MESES
  {
    code: 'penta_d3',
    vaccineGroupId: 'penta_dtp',
    vaccineGroupName: 'Penta / DTP (Tríplice Bacteriana)',
    vaccineName: 'Penta (DTP + Hib + Hepatite B)',
    shortName: 'Penta',
    doseLabel: '3ª dose',
    milestoneKey: '6m',
    milestoneLabel: '6 meses',
    milestoneOrder: 6,
    targetMonths: 6,
    stage: 'child',
    dependsOnCode: 'penta_d2',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    diseasesPrevented: 'Difteria, tétano, coqueluche, Haemophilus influenzae b e Hepatite B',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'Conclui o esquema primário. Próximo passo: 1º reforço DTP / DTPa-VIP aos 15 meses.',
    accent: '#4f46e5',
  },
  {
    code: 'vip_d3',
    vaccineGroupId: 'vip',
    vaccineGroupName: 'Poliomielite (VIP)',
    vaccineName: 'VIP (Poliomielite Inativada)',
    shortName: 'VIP (Pólio)',
    doseLabel: '3ª dose',
    milestoneKey: '6m',
    milestoneLabel: '6 meses',
    milestoneOrder: 6,
    targetMonths: 6,
    stage: 'child',
    dependsOnCode: 'vip_d2',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    diseasesPrevented: 'Poliomielite (paralisia infantil)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'Conclui o esquema primário da Poliomielite. Próximo passo: Reforço VIP aos 15 meses.',
    accent: '#2563eb',
  },
  {
    code: 'covid_d1',
    vaccineGroupId: 'covid19',
    vaccineGroupName: 'Covid-19 Infantil',
    vaccineName: 'Covid-19 (Infantil — PNI)',
    shortName: 'Covid-19',
    doseLabel: '1ª dose',
    milestoneKey: '6m',
    milestoneLabel: '6 meses',
    milestoneOrder: 6,
    targetMonths: 6,
    stage: 'child',
    diseasesPrevented: 'Formas graves, hospitalizações e óbitos por Covid-19 (SARS-CoV-2)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'Integrada ao Calendário Nacional da Criança (esquema de 2 ou 3 doses conforme imunizante na UBS).',
    accent: '#059669',
  },
  {
    code: 'influenza_d1',
    vaccineGroupId: 'influenza',
    vaccineGroupName: 'Influenza (Gripe)',
    vaccineName: 'Influenza (Gripe — Primovacinação)',
    shortName: 'Gripe',
    doseLabel: '1ª dose',
    milestoneKey: '6m',
    milestoneLabel: '6 meses',
    milestoneOrder: 6,
    targetMonths: 6,
    stage: 'child',
    diseasesPrevented: 'Infecções e complicações respiratórias pelo vírus Influenza (Gripe)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'SUS: Trivalente (3V). Privada: Tetravalente (4V). Na 1ª vez (até 8 anos), 2 doses com 30 dias; depois anual.',
    accent: '#0284c7',
  },
  // 7 MESES
  {
    code: 'covid_d2',
    vaccineGroupId: 'covid19',
    vaccineGroupName: 'Covid-19 Infantil',
    vaccineName: 'Covid-19 (Infantil — PNI)',
    shortName: 'Covid-19',
    doseLabel: '2ª dose',
    milestoneKey: '7m',
    milestoneLabel: '7 meses',
    milestoneOrder: 7,
    targetMonths: 7,
    stage: 'child',
    dependsOnCode: 'covid_d1',
    recommendedIntervalDays: 30,
    minIntervalDays: 28,
    diseasesPrevented: 'Formas graves, hospitalizações e óbitos por Covid-19 (SARS-CoV-2)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'Intervalo recomendado de 4 semanas (30 dias) após a 1ª dose.',
    accent: '#059669',
  },
  {
    code: 'influenza_d2',
    vaccineGroupId: 'influenza',
    vaccineGroupName: 'Influenza (Gripe)',
    vaccineName: 'Influenza (Gripe — Primovacinação)',
    shortName: 'Gripe',
    doseLabel: '2ª dose',
    milestoneKey: '7m',
    milestoneLabel: '7 meses',
    milestoneOrder: 7,
    targetMonths: 7,
    stage: 'child',
    dependsOnCode: 'influenza_d1',
    recommendedIntervalDays: 30,
    minIntervalDays: 30,
    diseasesPrevented: 'Infecções e complicações respiratórias pelo vírus Influenza (Gripe)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'Segunda dose da primovacinação (30 dias após D1). Nos anos seguintes, basta 1 dose anual.',
    accent: '#0284c7',
  },
  // 9 MESES
  {
    code: 'febre_amarela_d1',
    vaccineGroupId: 'febre_amarela',
    vaccineGroupName: 'Febre Amarela',
    vaccineName: 'Febre Amarela (Atenuada)',
    shortName: 'Febre Amarela',
    doseLabel: '1ª dose',
    milestoneKey: '9m',
    milestoneLabel: '9 meses',
    milestoneOrder: 8,
    targetMonths: 9,
    stage: 'child',
    diseasesPrevented: 'Febre amarela silvestre e urbana',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo ou coxa',
    clinicalNote: '1ª dose aos 9 meses e dose de reforço aos 4 anos de idade.',
    accent: '#ca8a04',
  },
  {
    code: 'covid_d3',
    vaccineGroupId: 'covid19',
    vaccineGroupName: 'Covid-19 Infantil',
    vaccineName: 'Covid-19 (Infantil — PNI)',
    shortName: 'Covid-19',
    doseLabel: '3ª dose',
    milestoneKey: '9m',
    milestoneLabel: '9 meses',
    milestoneOrder: 8,
    targetMonths: 9,
    stage: 'child',
    dependsOnCode: 'covid_d2',
    recommendedIntervalDays: 60,
    minIntervalDays: 56,
    diseasesPrevented: 'Formas graves, hospitalizações e óbitos por Covid-19 (SARS-CoV-2)',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'Indicada 8 semanas (60 dias) após a 2ª dose no esquema de 3 doses (Pfizer Baby).',
    accent: '#059669',
  },
  // 12 MESES
  {
    code: 'triplice_viral_d1',
    vaccineGroupId: 'scr_varicela',
    vaccineGroupName: 'Tríplice / Tetra Viral & Varicela',
    vaccineName: 'Tríplice Viral (SCR)',
    shortName: 'Tríplice Viral',
    doseLabel: '1ª dose',
    milestoneKey: '12m',
    milestoneLabel: '12 meses (1 ano)',
    milestoneOrder: 9,
    targetMonths: 12,
    stage: 'child',
    diseasesPrevented: 'Sarampo, caxumba e rubéola',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'Primeira dose aos 12 meses. Aos 15 meses, complementada com a Tetra Viral (SCR + Varicela).',
    accent: '#db2777',
  },
  {
    code: 'pneumo10_ref',
    vaccineGroupId: 'pneumo10',
    vaccineGroupName: 'Pneumocócica (10/15/20)',
    vaccineName: 'Pneumocócica 10-valente (VPC10)',
    shortName: 'Pneumo 10',
    doseLabel: 'Reforço',
    milestoneKey: '12m',
    milestoneLabel: '12 meses (1 ano)',
    milestoneOrder: 9,
    targetMonths: 12,
    stage: 'child',
    dependsOnCode: 'pneumo10_d2',
    recommendedIntervalDays: 60,
    minIntervalDays: 60,
    diseasesPrevented: 'Pneumonias, meningites, otites e sinusites por pneumococos',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço direito',
    clinicalNote: 'Reforço recomendado aos 12 meses (mínimo 60 dias após a 2ª dose).',
    accent: '#0891b2',
  },
  {
    code: 'meningo_ref',
    vaccineGroupId: 'meningo',
    vaccineGroupName: 'Meningocócica C / ACWY',
    vaccineName: 'Meningocócica C / ACWY (Reforço)',
    shortName: 'Meningo C/ACWY',
    doseLabel: 'Reforço',
    milestoneKey: '12m',
    milestoneLabel: '12 meses (1 ano)',
    milestoneOrder: 9,
    targetMonths: 12,
    stage: 'child',
    dependsOnCode: 'meningo_d2',
    recommendedIntervalDays: 60,
    minIntervalDays: 60,
    diseasesPrevented: 'Doença meningocócica invasiva (sorogrupos C ou A, C, W e Y)',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço direito',
    clinicalNote: 'Reforço aos 12 meses (PNI incorporou ACWY neste reforço). Privada também indica reforço aos 5–6 anos.',
    accent: '#9333ea',
  },
  // 15 MESES
  {
    code: 'dtp_ref1',
    vaccineGroupId: 'penta_dtp',
    vaccineGroupName: 'Penta / DTP (Tríplice Bacteriana)',
    vaccineName: 'DTP (Tríplice Bacteriana)',
    shortName: 'DTP',
    doseLabel: '1º reforço',
    milestoneKey: '15m',
    milestoneLabel: '15 meses',
    milestoneOrder: 10,
    targetMonths: 15,
    stage: 'child',
    dependsOnCode: 'penta_d3',
    recommendedIntervalDays: 180,
    minIntervalDays: 180,
    diseasesPrevented: 'Difteria, tétano e coqueluche',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço direito',
    clinicalNote: '1º reforço aos 15 meses (mínimo 6 meses após Penta D3). Privada: Pentavalente Acelular ou DTPa-VIP.',
    accent: '#4f46e5',
  },
  {
    code: 'vip_ref',
    vaccineGroupId: 'vip',
    vaccineGroupName: 'Poliomielite (VIP)',
    vaccineName: 'VIP (Poliomielite Inativada — Reforço)',
    shortName: 'VIP Reforço',
    doseLabel: 'Reforço',
    milestoneKey: '15m',
    milestoneLabel: '15 meses',
    milestoneOrder: 10,
    targetMonths: 15,
    stage: 'child',
    dependsOnCode: 'vip_d3',
    recommendedIntervalDays: 180,
    minIntervalDays: 180,
    diseasesPrevented: 'Poliomielite (paralisia infantil)',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço esquerdo',
    clinicalNote: 'Atualização PNI: a gotinha (VOP) foi substituída por reforço injetável VIP aos 15 meses.',
    accent: '#2563eb',
  },
  {
    code: 'hepa_du',
    vaccineGroupId: 'hepa',
    vaccineGroupName: 'Hepatite A',
    vaccineName: 'Hepatite A (Inativada)',
    shortName: 'Hepatite A',
    doseLabel: 'Dose única',
    milestoneKey: '15m',
    milestoneLabel: '15 meses',
    milestoneOrder: 10,
    targetMonths: 15,
    stage: 'child',
    diseasesPrevented: 'Infecção pelo vírus da Hepatite A',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço',
    clinicalNote: 'SUS: dose única aos 15m. Privada (SBIm): 2 doses (12m e 18m).',
    accent: '#0d9488',
  },
  {
    code: 'tetra_viral_du',
    vaccineGroupId: 'scr_varicela',
    vaccineGroupName: 'Tríplice / Tetra Viral & Varicela',
    vaccineName: 'Tetra Viral (SCRV)',
    shortName: 'Tetra Viral',
    doseLabel: 'Dose única',
    milestoneKey: '15m',
    milestoneLabel: '15 meses',
    milestoneOrder: 10,
    targetMonths: 15,
    stage: 'child',
    dependsOnCode: 'triplice_viral_d1',
    recommendedIntervalDays: 90,
    minIntervalDays: 30,
    diseasesPrevented: 'Sarampo, caxumba, rubéola e varicela (catapora)',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'Corresponde à 2ª dose da Tríplice Viral + 1ª dose da Varicela (mínimo 30 dias após Tríplice Viral).',
    accent: '#db2777',
  },
  // 4 ANOS
  {
    code: 'dtp_ref2',
    vaccineGroupId: 'penta_dtp',
    vaccineGroupName: 'Penta / DTP (Tríplice Bacteriana)',
    vaccineName: 'DTP (Tríplice Bacteriana)',
    shortName: 'DTP',
    doseLabel: '2º reforço',
    milestoneKey: '48m',
    milestoneLabel: '4 anos',
    milestoneOrder: 11,
    targetMonths: 48,
    stage: 'child',
    dependsOnCode: 'dtp_ref1',
    recommendedIntervalDays: 180,
    minIntervalDays: 180,
    diseasesPrevented: 'Difteria, tétano e coqueluche',
    route: 'Intramuscular',
    defaultSite: 'Braço direito (deltoide)',
    clinicalNote: 'SUS: DTP aos 4 anos. Privada (SBIm): DTPa-VIP ou dTpa-VIP entre 4 e 6 anos.',
    accent: '#4f46e5',
  },
  {
    code: 'febre_amarela_ref',
    vaccineGroupId: 'febre_amarela',
    vaccineGroupName: 'Febre Amarela',
    vaccineName: 'Febre Amarela (Atenuada)',
    shortName: 'Febre Amarela',
    doseLabel: 'Reforço',
    milestoneKey: '48m',
    milestoneLabel: '4 anos',
    milestoneOrder: 11,
    targetMonths: 48,
    stage: 'child',
    dependsOnCode: 'febre_amarela_d1',
    recommendedIntervalDays: 30,
    minIntervalDays: 30,
    diseasesPrevented: 'Febre amarela silvestre e urbana',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'Dose de reforço aos 4 anos para proteção por toda a vida.',
    accent: '#ca8a04',
  },
  {
    code: 'varicela_d2',
    vaccineGroupId: 'scr_varicela',
    vaccineGroupName: 'Tríplice / Tetra Viral & Varicela',
    vaccineName: 'Varicela (Catapora — Monovalente)',
    shortName: 'Varicela',
    doseLabel: '2ª dose',
    milestoneKey: '48m',
    milestoneLabel: '4 anos',
    milestoneOrder: 11,
    targetMonths: 48,
    stage: 'child',
    dependsOnCode: 'tetra_viral_du',
    recommendedIntervalDays: 90,
    minIntervalDays: 90,
    diseasesPrevented: 'Varicela (catapora)',
    route: 'Subcutânea',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'Segunda dose contra catapora aos 4 anos (mínimo 3 meses após a 1ª dose / Tetra Viral).',
    accent: '#db2777',
  },
  // 9 A 14 ANOS
  {
    code: 'hpv_du',
    vaccineGroupId: 'hpv',
    vaccineGroupName: 'HPV (HPV4 / HPV9)',
    vaccineName: 'HPV Quadrivalente',
    shortName: 'HPV',
    doseLabel: 'Dose única',
    milestoneKey: '108m',
    milestoneLabel: '9 a 14 anos',
    milestoneOrder: 12,
    targetMonths: 108,
    stage: 'preadolescent',
    diseasesPrevented: 'Cânceres e verrugas genitais causados pelo Papilomavírus Humano',
    route: 'Intramuscular',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'SUS: HPV4 dose única (9 a 14 anos). Privada: HPV9 em 2 doses (0 e 6 meses).',
    accent: '#7c3aed',
  },
  {
    code: 'dengue_d1',
    vaccineGroupId: 'dengue',
    vaccineGroupName: 'Dengue (Qdenga)',
    vaccineName: 'Dengue (Atenuada — Qdenga)',
    shortName: 'Dengue',
    doseLabel: '1ª dose',
    milestoneKey: '108m',
    milestoneLabel: '9 a 14 anos',
    milestoneOrder: 12,
    targetMonths: 120,
    stage: 'preadolescent',
    diseasesPrevented: 'Formas sintomáticas e graves da dengue (sorotipos 1, 2, 3 e 4)',
    route: 'Subcutânea',
    defaultSite: 'Braço direito (deltoide)',
    clinicalNote: 'SUS: 10 a 14 anos. Privada: a partir de 4 anos. Esquema de 2 doses com 3 meses de intervalo.',
    accent: '#e11d48',
  },
  {
    code: 'dengue_d2',
    vaccineGroupId: 'dengue',
    vaccineGroupName: 'Dengue (Qdenga)',
    vaccineName: 'Dengue (Atenuada — Qdenga)',
    shortName: 'Dengue',
    doseLabel: '2ª dose',
    milestoneKey: '108m',
    milestoneLabel: '9 a 14 anos',
    milestoneOrder: 12,
    targetMonths: 123,
    stage: 'preadolescent',
    dependsOnCode: 'dengue_d1',
    recommendedIntervalDays: 90,
    minIntervalDays: 90,
    diseasesPrevented: 'Formas sintomáticas e graves da dengue (sorotipos 1, 2, 3 e 4)',
    route: 'Subcutânea',
    defaultSite: 'Braço direito (deltoide)',
    clinicalNote: '2ª dose obrigatória 3 meses (90 dias) após a 1ª dose da vacina da Dengue.',
    accent: '#e11d48',
  },
  {
    code: 'meningo_acwy_ref',
    vaccineGroupId: 'meningo',
    vaccineGroupName: 'Meningocócica C / ACWY',
    vaccineName: 'Meningocócica ACWY (Adolescente)',
    shortName: 'Meningo ACWY',
    doseLabel: 'Reforço (11-14a)',
    milestoneKey: '108m',
    milestoneLabel: '9 a 14 anos',
    milestoneOrder: 12,
    targetMonths: 132,
    stage: 'preadolescent',
    diseasesPrevented: 'Doença meningocócica invasiva (sorogrupos A, C, W e Y)',
    route: 'Intramuscular',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'Reforço no SUS para pré-adolescentes e adolescentes de 11 a 14 anos.',
    accent: '#9333ea',
  },
];

// Doses exclusivas recomendadas pela Rede Privada (SBIm / SBP) quando o modo "+ SBIm Privada" está ativo
export const SBIM_PRIVATE_EXTRA_SCHEDULE: PniScheduleItem[] = [
  {
    code: 'menb_d1',
    vaccineGroupId: 'meningo_b',
    vaccineGroupName: 'Meningocócica B (Rede Privada)',
    vaccineName: 'Meningocócica B (Bexsero)',
    shortName: 'Meningo B',
    doseLabel: '1ª dose',
    milestoneKey: '3m',
    milestoneLabel: '3 meses',
    milestoneOrder: 3,
    targetMonths: 3,
    stage: 'child',
    networkScope: 'sbim_extra',
    catalogId: 'meningo_b_priv',
    diseasesPrevented: 'Doença meningocócica invasiva pelo sorogrupo B',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'Recomendada pela SBIm/SBP aos 3 e 5 meses + reforço entre 12 e 15 meses (exclusiva rede privada).',
    accent: '#a21caf',
  },
  {
    code: 'menb_d2',
    vaccineGroupId: 'meningo_b',
    vaccineGroupName: 'Meningocócica B (Rede Privada)',
    vaccineName: 'Meningocócica B (Bexsero)',
    shortName: 'Meningo B',
    doseLabel: '2ª dose',
    milestoneKey: '5m',
    milestoneLabel: '5 meses',
    milestoneOrder: 5,
    targetMonths: 5,
    stage: 'child',
    networkScope: 'sbim_extra',
    catalogId: 'meningo_b_priv',
    dependsOnCode: 'menb_d1',
    recommendedIntervalDays: 60,
    minIntervalDays: 60,
    diseasesPrevented: 'Doença meningocócica invasiva pelo sorogrupo B',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: '2ª dose recomendada 60 dias após a 1ª dose.',
    accent: '#a21caf',
  },
  {
    code: 'ppriv_d3',
    vaccineGroupId: 'pneumo10',
    vaccineGroupName: 'Pneumocócica (10/15/20)',
    vaccineName: 'Pneumocócica 15 ou 20-valente (VPC15/20)',
    shortName: 'Pneumo 15/20',
    doseLabel: '3ª dose',
    milestoneKey: '6m',
    milestoneLabel: '6 meses',
    milestoneOrder: 6,
    targetMonths: 6,
    stage: 'child',
    networkScope: 'sbim_extra',
    catalogId: 'pneumo15_20_priv',
    dependsOnCode: 'pneumo10_d2',
    recommendedIntervalDays: 60,
    minIntervalDays: 60,
    diseasesPrevented: 'Pneumonias, meningites e otites por 15 ou 20 sorotipos de pneumococos',
    route: 'Intramuscular',
    defaultSite: 'Coxa esquerda (vasto lateral)',
    clinicalNote: 'No esquema 3+1 da rede privada (VPC15/VPC20), aplica-se a 3ª dose aos 6 meses antes do reforço de 12m.',
    accent: '#0e7490',
  },
  {
    code: 'rv5_d3',
    vaccineGroupId: 'rotavirus',
    vaccineGroupName: 'Rotavírus Humano',
    vaccineName: 'Rotavírus Pentavalente (RV5)',
    shortName: 'Rotavírus Penta',
    doseLabel: '3ª dose',
    milestoneKey: '6m',
    milestoneLabel: '6 meses',
    milestoneOrder: 6,
    targetMonths: 6,
    stage: 'child',
    networkScope: 'sbim_extra',
    catalogId: 'rotavirus_priv',
    dependsOnCode: 'rotavirus_d2',
    recommendedIntervalDays: 60,
    minIntervalDays: 30,
    maxAgeMonths: 8,
    diseasesPrevented: 'Diarreia grave e gastroenterite por 5 sorotipos de rotavírus',
    route: 'Oral',
    defaultSite: 'Via oral (gotinhas)',
    clinicalNote: 'A vacina pentavalente da rede privada (RV5) possui 3ª dose aos 6 meses (idade máxima 7m 29d).',
    accent: '#c2410c',
  },
  {
    code: 'menb_ref',
    vaccineGroupId: 'meningo_b',
    vaccineGroupName: 'Meningocócica B (Rede Privada)',
    vaccineName: 'Meningocócica B (Bexsero)',
    shortName: 'Meningo B',
    doseLabel: 'Reforço',
    milestoneKey: '12m',
    milestoneLabel: '12 meses (1 ano)',
    milestoneOrder: 9,
    targetMonths: 12,
    stage: 'child',
    networkScope: 'sbim_extra',
    catalogId: 'meningo_b_priv',
    dependsOnCode: 'menb_d2',
    recommendedIntervalDays: 180,
    minIntervalDays: 60,
    diseasesPrevented: 'Doença meningocócica invasiva pelo sorogrupo B',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço esquerdo',
    clinicalNote: 'Reforço da Meningocócica B entre 12 e 15 meses.',
    accent: '#a21caf',
  },
  {
    code: 'hepa_priv_d2',
    vaccineGroupId: 'hepa',
    vaccineGroupName: 'Hepatite A',
    vaccineName: 'Hepatite A (Inativada — 2ª dose SBIm)',
    shortName: 'Hepatite A (2ª)',
    doseLabel: '2ª dose',
    milestoneKey: '18m',
    milestoneLabel: '18 meses',
    milestoneOrder: 10.5,
    targetMonths: 18,
    stage: 'child',
    networkScope: 'sbim_extra',
    catalogId: 'hepa_priv',
    dependsOnCode: 'hepa_du',
    recommendedIntervalDays: 180,
    minIntervalDays: 180,
    diseasesPrevented: 'Infecção pelo vírus da Hepatite A',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço',
    clinicalNote: 'Na rede privada (SBIm), o esquema de Hepatite A contempla 2 doses com intervalo de 6 meses.',
    accent: '#0f766e',
  },
  {
    code: 'acwy_ref5',
    vaccineGroupId: 'meningo',
    vaccineGroupName: 'Meningocócica C / ACWY',
    vaccineName: 'Meningocócica ACWY (Conjugada)',
    shortName: 'Meningo ACWY',
    doseLabel: '2º reforço (5–6 anos)',
    milestoneKey: '60m',
    milestoneLabel: '5 a 6 anos',
    milestoneOrder: 11.5,
    targetMonths: 60,
    stage: 'child',
    networkScope: 'sbim_extra',
    catalogId: 'meningo_acwy_priv',
    dependsOnCode: 'meningo_ref',
    recommendedIntervalDays: 1460,
    minIntervalDays: 365,
    diseasesPrevented: 'Meningite e meningococcemia pelos sorogrupos A, C, W e Y',
    route: 'Intramuscular',
    defaultSite: 'Braço direito (deltoide)',
    clinicalNote: 'SBIm recomenda reforço adicional de Meningo ACWY entre 5 e 6 anos de idade.',
    accent: '#7e22ce',
  },
  {
    code: 'hpv9_d2',
    vaccineGroupId: 'hpv',
    vaccineGroupName: 'HPV (HPV4 / HPV9)',
    vaccineName: 'HPV Nonavalente (HPV9 — Gardasil 9)',
    shortName: 'HPV9',
    doseLabel: '2ª dose',
    milestoneKey: '108m',
    milestoneLabel: '9 a 14 anos',
    milestoneOrder: 12,
    targetMonths: 114,
    stage: 'preadolescent',
    networkScope: 'sbim_extra',
    catalogId: 'hpv9_priv',
    dependsOnCode: 'hpv_du',
    recommendedIntervalDays: 180,
    minIntervalDays: 180,
    diseasesPrevented: 'Cânceres e lesões por 9 tipos de HPV',
    route: 'Intramuscular',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'Na rede privada (SBIm), a HPV9 é aplicada em 2 doses (0 e 6 meses) dos 9 aos 14 anos.',
    accent: '#6d28d9',
  },
];

export const QUICK_MANUFACTURERS = [
  'Fiocruz / Bio-Manguinhos',
  'Instituto Butantan',
  'GSK',
  'Sanofi Pasteur',
  'Pfizer',
  'MSD',
  'Takeda',
];

export const QUICK_SITES = [
  'Coxa direita (vasto lateral)',
  'Coxa esquerda (vasto lateral)',
  'Braço direito (deltoide)',
  'Braço esquerdo (deltoide)',
  'Via oral (gotinhas)',
];

export const QUICK_REACTIONS = [
  'Sem reações',
  'Dor/vermelhidão local',
  'Febre leve (<38°C)',
  'Febre moderada',
  'Irritabilidade / sonolência',
];

// ==============================================================================
// Helpers de Data Local (sem bugs de fuso horário UTC)
// ==============================================================================
export function getTodayDateOnly(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateOnlyLocal(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysDateOnly(dateStr: string, days: number): string {
  const dt = parseDateOnly(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatDateOnlyLocal(dt);
}

export function addMonthsDateOnly(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const targetMonthIndex = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfMonth = new Date(targetYear, normMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, lastDayOfMonth);
  return formatDateOnlyLocal(new Date(targetYear, normMonth, clampedDay));
}

export function diffDaysDateOnly(fromDateStr: string, toDateStr: string): number {
  const a = parseDateOnly(fromDateStr);
  const b = parseDateOnly(toDateStr);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function getAgeInMonths(birthDateStr: string, refDateStr: string = getTodayDateOnly()): number {
  const b = parseDateOnly(birthDateStr);
  const r = parseDateOnly(refDateStr);
  let months = (r.getFullYear() - b.getFullYear()) * 12 + (r.getMonth() - b.getMonth());
  if (r.getDate() < b.getDate()) months -= 1;
  return Math.max(0, months);
}

export function formatChildAge(birthDateStr: string, refDateStr: string = getTodayDateOnly()): string {
  const b = parseDateOnly(birthDateStr);
  const r = parseDateOnly(refDateStr);
  if (r < b) return 'Recém-nascido';

  let years = r.getFullYear() - b.getFullYear();
  let months = r.getMonth() - b.getMonth();
  let days = r.getDate() - b.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(r.getFullYear(), r.getMonth(), 0).getDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years === 0 && months === 0) {
    return days === 1 ? '1 dia' : `${days} dias`;
  }
  if (years === 0) {
    const mStr = months === 1 ? '1 mês' : `${months} meses`;
    return days > 0 ? `${mStr} e ${days} ${days === 1 ? 'dia' : 'dias'}` : mStr;
  }
  const yStr = years === 1 ? '1 ano' : `${years} anos`;
  if (months === 0) return yStr;
  return `${yStr} e ${months === 1 ? '1 mês' : `${months} meses`}`;
}

export function formatRelativeDaysBR(daysFromToday: number): string {
  if (daysFromToday === 0) return 'Hoje';
  if (daysFromToday === 1) return 'Amanhã';
  if (daysFromToday === -1) return 'Ontem (1 dia de atraso)';
  if (daysFromToday < 0) {
    const abs = Math.abs(daysFromToday);
    if (abs >= 365) {
      const yrs = Math.floor(abs / 365);
      return `Atrasada há ${yrs} ${yrs === 1 ? 'ano' : 'anos'}`;
    }
    if (abs >= 30) {
      const mos = Math.floor(abs / 30);
      return `Atrasada há ${mos} ${mos === 1 ? 'mês' : 'meses'}`;
    }
    return `Atrasada há ${abs} dias`;
  }
  if (daysFromToday >= 365) {
    const yrs = Math.floor(daysFromToday / 365);
    const remMos = Math.floor((daysFromToday % 365) / 30);
    return remMos > 0 ? `Em ${yrs}a ${remMos}m` : `Em ${yrs} ${yrs === 1 ? 'ano' : 'anos'}`;
  }
  if (daysFromToday >= 45) {
    const mos = Math.round(daysFromToday / 30);
    return `Em ~${mos} ${mos === 1 ? 'mês' : 'meses'}`;
  }
  return `Em ${daysFromToday} dias`;
}

// ==============================================================================
// Inteligência do Modal Registrar Vacina (Catálogo + Próxima Dose Automática)
// ==============================================================================
export function findCatalogEntryByScheduleCode(scheduleCode: string | null): {
  entry: VaccineCatalogEntry;
  dose: VaccineCatalogDose;
} | null {
  if (!scheduleCode) return null;
  for (const entry of VACCINE_CATALOG) {
    const found = entry.doses.find((d) => d.scheduleCode === scheduleCode || d.id === scheduleCode);
    if (found) return { entry, dose: found };
  }
  return null;
}

export function findCatalogEntryByNameAndDose(
  vaccineName: string,
  doseLabel: string,
  networkType?: 'sus' | 'private'
): { entry: VaccineCatalogEntry; dose: VaccineCatalogDose | null } | null {
  const norm = vaccineName.trim().toLowerCase();
  const exactMatches = VACCINE_CATALOG.filter(
    (e) => e.name.toLowerCase() === norm || e.shortName.toLowerCase() === norm
  );
  const candidates =
    exactMatches.length > 0
      ? exactMatches
      : VACCINE_CATALOG.filter((e) => norm.includes(e.shortName.toLowerCase()));
  if (candidates.length === 0) return null;
  const entry =
    (networkType && candidates.find((c) => c.network === networkType)) ||
    candidates[0];
  const normDose = doseLabel.trim().toLowerCase();
  const dose =
    entry.doses.find((d) => d.label.toLowerCase() === normDose) ||
    entry.doses.find((d) => normDose.includes(d.label.toLowerCase())) ||
    null;
  return { entry, dose };
}

export interface NextDoseSuggestion {
  hasNext: boolean;
  nextDoseLabel: string | null;
  suggestedDate: string | null;
  reason: string;
}

export function computeNextDoseSuggestion(
  doseOption: VaccineCatalogDose | null,
  appliedDate: string,
  birthDate?: string | null
): NextDoseSuggestion {
  if (!doseOption || !appliedDate || !/^\d{4}-\d{2}-\d{2}$/.test(appliedDate)) {
    return {
      hasNext: false,
      nextDoseLabel: null,
      suggestedDate: null,
      reason: 'Selecione a vacina, a dose e a data de aplicação para calcular automaticamente a próxima dose.',
    };
  }

  if (!doseOption.nextDoseLabel || !doseOption.nextIntervalDays) {
    return {
      hasNext: false,
      nextDoseLabel: null,
      suggestedDate: null,
      reason: 'Última dose prevista neste esquema (sem reforço obrigatório). Você ainda pode informar uma data manual se desejar.',
    };
  }

  const byInterval = addDaysDateOnly(appliedDate, doseOption.nextIntervalDays);
  let suggestedDate = byInterval;

  if (birthDate && doseOption.nextTargetMonths !== undefined) {
    const byAge = addMonthsDateOnly(birthDate, doseOption.nextTargetMonths);
    if (byAge > byInterval) {
      suggestedDate = byAge;
    }
  }

  return {
    hasNext: true,
    nextDoseLabel: doseOption.nextDoseLabel,
    suggestedDate,
    reason: doseOption.nextNote || `Próxima dose (${doseOption.nextDoseLabel}) calculada automaticamente.`,
  };
}

// ==============================================================================
// Motor de Cálculo Automático de Datas & Status
// ==============================================================================
export type ComputedDoseStatus = 'applied' | 'overdue' | 'due_soon' | 'upcoming' | 'window_closed';

export interface ComputedDoseItem {
  schedule: PniScheduleItem;
  record: VaccineDoseRecord | null;
  coveredByEquivalent?: boolean;
  status: ComputedDoseStatus;
  ageTargetDate: string;
  scheduledDate: string;
  wasRecalculatedByInterval: boolean;
  dateReason: string;
  daysUntilDue: number;
}

export interface PlannedVisitDose {
  id: string;
  isExtra: boolean;
  scheduleCode: string | null;
  vaccineName: string;
  shortName: string;
  doseLabel: string;
  milestoneLabel: string;
  scheduledDate: string;
  daysUntilDue: number;
  status: 'overdue' | 'due_soon' | 'upcoming';
  dateReason: string;
  diseasesPrevented: string;
  accent: string;
  scheduleItem?: PniScheduleItem;
  sourceRecord?: VaccineDoseRecord;
  catalogId?: string;
}

export interface PlannedVisit {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  daysUntil: number;
  urgency: 'overdue' | 'due_soon' | 'upcoming';
  doses: PlannedVisitDose[];
}

export interface VaccineSeriesSummary {
  groupId: string;
  groupName: string;
  accent: string;
  diseasesPrevented: string;
  doses: ComputedDoseItem[];
  appliedCount: number;
  totalCount: number;
  nextPending: ComputedDoseItem | null;
}

export interface VaccinationPlanResult {
  today: string;
  ageMonths: number;
  ageFormatted: string;
  items: ComputedDoseItem[];
  milestones: Array<{
    key: string;
    label: string;
    subtitle: string;
    targetMonths: number;
    targetDate: string;
    items: ComputedDoseItem[];
    appliedCount: number;
    totalCount: number;
    overdueCount: number;
  }>;
  series: VaccineSeriesSummary[];
  plannedVisits: PlannedVisit[];
  extraDoses: VaccineDoseRecord[];
  stats: {
    totalPni: number;
    appliedPni: number;
    appliedTotal: number;
    overdueCount: number;
    dueSoonCount: number;
    upcomingCount: number;
    expectedUpToNow: number;
    appliedUpToNow: number;
    upToAgeCoveragePct: number;
    overallPct: number;
    nextVisit: PlannedVisit | null;
  };
}

function formatDateBRShort(dateStr: string): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function computeVaccinationPlan(
  birthDate: string,
  doses: VaccineDoseRecord[],
  options?: { today?: string; includePreadolescent?: boolean; includePrivateSbim?: boolean }
): VaccinationPlanResult {
  const today = options?.today || getTodayDateOnly();
  const includePreadolescent = options?.includePreadolescent ?? true;
  const includePrivateSbim = options?.includePrivateSbim ?? false;
  const ageMonths = getAgeInMonths(birthDate, today);
  const ageFormatted = formatChildAge(birthDate, today);

  const mergedBase = includePrivateSbim
    ? [...PNI_CHILD_SCHEDULE, ...SBIM_PRIVATE_EXTRA_SCHEDULE].sort(
        (a, b) => a.milestoneOrder - b.milestoneOrder || a.targetMonths - b.targetMonths
      )
    : PNI_CHILD_SCHEDULE;

  const scheduleList = includePreadolescent
    ? mergedBase
    : mergedBase.filter((s) => s.stage === 'child');

  const activeScheduleCodes = new Set(scheduleList.map((s) => s.code));

  // Indexar doses aplicadas por schedule_code + equivalências da Rede Privada (ex: Hexavalente -> Penta + VIP, Meningo B -> menb_d1)
  const recordByCode = new Map<string, { record: VaccineDoseRecord; equivalent: boolean }>();
  const extraDoses: VaccineDoseRecord[] = [];

  for (const d of doses) {
    let boundToActiveSchedule = false;
    if (d.schedule_code && activeScheduleCodes.has(d.schedule_code)) {
      boundToActiveSchedule = true;
      if (!recordByCode.has(d.schedule_code)) {
        recordByCode.set(d.schedule_code, { record: d, equivalent: false });
      }
    }

    // Verificar equivalências e IDs do catálogo (ex: Hexavalente Acelular 1ª dose cobre penta_d1 e vip_d1; Meningo B D1 cobre menb_d1)
    const match = findCatalogEntryByNameAndDose(d.vaccine_name, d.dose_label, d.network_type);
    if (match?.dose?.id && activeScheduleCodes.has(match.dose.id)) {
      boundToActiveSchedule = true;
      if (!recordByCode.has(match.dose.id)) {
        recordByCode.set(match.dose.id, { record: d, equivalent: false });
      }
    }
    if (match?.dose?.satisfiesPniCodes) {
      for (const pniCode of match.dose.satisfiesPniCodes) {
        if (activeScheduleCodes.has(pniCode) && !recordByCode.has(pniCode)) {
          recordByCode.set(pniCode, { record: d, equivalent: d.schedule_code !== pniCode });
        }
      }
    }

    if (!boundToActiveSchedule && !d.schedule_code) {
      extraDoses.push(d);
    }
  }

  // Resolver em ordem cronológica
  const resolvedByCode = new Map<string, ComputedDoseItem>();
  const computedItems: ComputedDoseItem[] = [];

  for (const item of scheduleList) {
    const hit = recordByCode.get(item.code) || null;
    const record = hit?.record || null;
    const ageTargetDate = addMonthsDateOnly(birthDate, item.targetMonths);

    let scheduledDate = ageTargetDate;
    let wasRecalculatedByInterval = false;
    let dateReason = `Idade recomendada pelo PNI (${item.milestoneLabel})`;

    if (item.dependsOnCode && resolvedByCode.has(item.dependsOnCode)) {
      const prev = resolvedByCode.get(item.dependsOnCode)!;
      const intervalDays = item.recommendedIntervalDays ?? item.minIntervalDays ?? 30;

      if (prev.record) {
        // Se o registro anterior tem next_due_date explícito salvo pelo usuário, priorizamos se >= idade/intervalo ou customizado
        const minByPrev = addDaysDateOnly(prev.record.applied_date, intervalDays);
        if (prev.record.next_due_date && !prev.coveredByEquivalent) {
          scheduledDate = prev.record.next_due_date;
          wasRecalculatedByInterval = scheduledDate !== ageTargetDate;
          dateReason = `Definida no registro da ${prev.schedule.doseLabel} (tomada em ${formatDateBRShort(prev.record.applied_date)})`;
        } else if (minByPrev > ageTargetDate) {
          scheduledDate = minByPrev;
          wasRecalculatedByInterval = true;
          dateReason = `Recalculada automaticamente (+${intervalDays} dias após ${prev.schedule.doseLabel} em ${formatDateBRShort(prev.record.applied_date)})`;
        } else {
          dateReason = `Idade recomendada (${item.milestoneLabel}) — intervalo após ${prev.schedule.doseLabel} já cumprido`;
        }
      } else {
        const baseForCascade = prev.scheduledDate < today ? today : prev.scheduledDate;
        const cascaded = addDaysDateOnly(baseForCascade, intervalDays);
        if (cascaded > ageTargetDate) {
          scheduledDate = cascaded;
          wasRecalculatedByInterval = true;
          dateReason = `Prevista para +${intervalDays} dias após aplicar ${prev.schedule.doseLabel}`;
        }
      }
    }

    const daysUntilDue = diffDaysDateOnly(today, scheduledDate);
    let status: ComputedDoseStatus;
    if (record) {
      status = 'applied';
    } else if (item.maxAgeMonths !== undefined && ageMonths >= item.maxAgeMonths) {
      status = 'window_closed';
      dateReason = `Janela etária do PNI encerrada (até ${item.maxAgeMonths} meses) — confirme com a UBS`;
    } else if (daysUntilDue < 0) {
      status = 'overdue';
    } else if (daysUntilDue <= 30) {
      status = 'due_soon';
    } else {
      status = 'upcoming';
    }

    const computed: ComputedDoseItem = {
      schedule: item,
      record,
      coveredByEquivalent: hit?.equivalent || false,
      status,
      ageTargetDate,
      scheduledDate,
      wasRecalculatedByInterval,
      dateReason,
      daysUntilDue,
    };

    resolvedByCode.set(item.code, computed);
    computedItems.push(computed);
  }

  // Agrupar por Marco de Idade
  const milestones = PNI_MILESTONES.map((m) => {
    const items = computedItems.filter((it) => it.schedule.milestoneKey === m.key);
    return {
      key: m.key,
      label: m.label,
      subtitle: m.subtitle,
      targetMonths: m.targetMonths,
      targetDate: addMonthsDateOnly(birthDate, m.targetMonths),
      items,
      appliedCount: items.filter((i) => i.status === 'applied').length,
      totalCount: items.length,
      overdueCount: items.filter((i) => i.status === 'overdue').length,
    };
  }).filter((m) => m.items.length > 0);

  // Agrupar por Série / Vacina
  const seriesMap = new Map<string, VaccineSeriesSummary>();
  for (const it of computedItems) {
    const gid = it.schedule.vaccineGroupId;
    if (!seriesMap.has(gid)) {
      seriesMap.set(gid, {
        groupId: gid,
        groupName: it.schedule.vaccineGroupName,
        accent: it.schedule.accent,
        diseasesPrevented: it.schedule.diseasesPrevented,
        doses: [],
        appliedCount: 0,
        totalCount: 0,
        nextPending: null,
      });
    }
    const entry = seriesMap.get(gid)!;
    entry.doses.push(it);
    entry.totalCount += 1;
    if (it.status === 'applied') entry.appliedCount += 1;
    if (!entry.nextPending && (it.status === 'overdue' || it.status === 'due_soon' || it.status === 'upcoming')) {
      entry.nextPending = it;
    }
  }
  const series = Array.from(seriesMap.values());

  // Construir Próximas Visitas Organizadas (PNI pendentes + Próximas doses da Rede Privada / Extras)
  const pendingDoses: PlannedVisitDose[] = [];
  const pniPendingCodes = new Set<string>();

  for (const it of computedItems) {
    if (it.status === 'overdue' || it.status === 'due_soon' || it.status === 'upcoming') {
      pniPendingCodes.add(it.schedule.code);
      pendingDoses.push({
        id: it.schedule.code,
        isExtra: false,
        scheduleCode: it.schedule.code,
        vaccineName: it.schedule.vaccineName,
        shortName: it.schedule.shortName,
        doseLabel: it.schedule.doseLabel,
        milestoneLabel: it.schedule.milestoneLabel,
        scheduledDate: it.scheduledDate,
        daysUntilDue: it.daysUntilDue,
        status: it.status,
        dateReason: it.dateReason,
        diseasesPrevented: it.schedule.diseasesPrevented,
        accent: it.schedule.accent,
        scheduleItem: it.schedule,
      });
    }
  }

  // Adicionar próximas doses de vacinas extras / rede privada (ou doses PNI finais com reforço anual, ex: Influenza D2 -> Dose anual)
  const sortedDosesAsc = [...doses].sort((a, b) => a.applied_date.localeCompare(b.applied_date));
  for (const rec of sortedDosesAsc) {
    if (!rec.next_due_date) continue;

    // Se já existe uma dose posterior da mesma vacina aplicada depois desta, a próxima dose já foi cumprida!
    const hasLaterSameVaccine = doses.some(
      (other) =>
        other.id !== rec.id &&
        other.vaccine_name.trim().toLowerCase() === rec.vaccine_name.trim().toLowerCase() &&
        other.applied_date > rec.applied_date
    );
    if (hasLaterSameVaccine) continue;

    // Se esta dose já tem um dependente direto pendente no PNI, não duplicar na lista de visitas
    if (rec.schedule_code) {
      const hasPniDependentPending = computedItems.some(
        (ci) => ci.schedule.dependsOnCode === rec.schedule_code && pniPendingCodes.has(ci.schedule.code)
      );
      if (hasPniDependentPending) continue;
    }

    // Verificar catálogo para nome da próxima dose e evitar duplicar se a próxima dose equivalente já está pendente no plano ativo
    const match = findCatalogEntryByNameAndDose(rec.vaccine_name, rec.dose_label, rec.network_type);
    const nextLabel = match?.dose?.nextDoseLabel || 'Próxima dose / Reforço';

    if (match?.dose?.id && activeScheduleCodes.has(match.dose.id)) {
      const hasActiveDepPending = computedItems.some(
        (ci) => ci.schedule.dependsOnCode === match.dose!.id && pniPendingCodes.has(ci.schedule.code)
      );
      if (hasActiveDepPending) continue;
    }

    if (match?.entry && match?.dose?.nextDoseLabel) {
      const nextDoseDef = match.entry.doses.find((d) =>
        match.dose!.nextDoseLabel!.toLowerCase().includes(d.label.toLowerCase())
      );
      if (nextDoseDef?.id && pniPendingCodes.has(nextDoseDef.id)) {
        continue;
      }
      if (
        nextDoseDef?.satisfiesPniCodes?.length &&
        nextDoseDef.satisfiesPniCodes.every((c) => pniPendingCodes.has(c))
      ) {
        continue;
      }
    }

    const daysUntil = diffDaysDateOnly(today, rec.next_due_date);
    const st: 'overdue' | 'due_soon' | 'upcoming' =
      daysUntil < 0 ? 'overdue' : daysUntil <= 30 ? 'due_soon' : 'upcoming';

    pendingDoses.push({
      id: `next-${rec.id}`,
      isExtra: true,
      scheduleCode: null,
      vaccineName: rec.vaccine_name,
      shortName: match?.entry?.shortName || rec.vaccine_name,
      doseLabel: nextLabel,
      milestoneLabel: rec.network_type === 'private' ? 'Rede Privada (SBIm)' : 'Reforço / Campanha',
      scheduledDate: rec.next_due_date,
      daysUntilDue: daysUntil,
      status: st,
      dateReason: `Agendada após ${rec.dose_label} aplicada em ${formatDateBRShort(rec.applied_date)}`,
      diseasesPrevented: match?.entry?.diseasesPrevented || rec.notes || 'Imunização programada',
      accent: match?.entry?.accent || '#7c3aed',
      sourceRecord: rec,
      catalogId: match?.entry?.id,
    });
  }

  const plannedVisits: PlannedVisit[] = [];

  // 1) Bloco especial para vacinas em atraso (título exato solicitado pelo usuário)
  const overdueDoses = pendingDoses
    .filter((d) => d.status === 'overdue')
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  if (overdueDoses.length > 0) {
    plannedVisits.push({
      id: 'visit-overdue',
      title: 'Regularizar as seguintes vacinas:',
      subtitle: `${overdueDoses.length} ${overdueDoses.length === 1 ? 'dose em atraso' : 'doses em atraso'} — leve a caderneta para atualização`,
      date: today,
      daysUntil: Math.min(...overdueDoses.map((d) => d.daysUntilDue)),
      urgency: 'overdue',
      doses: overdueDoses,
    });
  }

  // 2) Agrupar doses futuras próximas (até 10 dias) em uma mesma visita
  const futureDoses = pendingDoses
    .filter((d) => d.status !== 'overdue')
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  const clusters: PlannedVisitDose[][] = [];
  for (const dose of futureDoses) {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster && diffDaysDateOnly(lastCluster[0].scheduledDate, dose.scheduledDate) <= 10) {
      lastCluster.push(dose);
    } else {
      clusters.push([dose]);
    }
  }

  clusters.forEach((cluster, idx) => {
    const visitDate = cluster[0].scheduledDate;
    const daysUntil = diffDaysDateOnly(today, visitDate);
    const uniqueMilestones = Array.from(new Set(cluster.map((d) => d.milestoneLabel)));
    const title =
      uniqueMilestones.length === 1
        ? `Visita — ${uniqueMilestones[0]}`
        : `Visita Combinada (${uniqueMilestones.slice(0, 2).join(' + ')})`;
    const urgency: 'due_soon' | 'upcoming' = daysUntil <= 30 ? 'due_soon' : 'upcoming';

    plannedVisits.push({
      id: `visit-${visitDate}-${idx}`,
      title,
      subtitle: `${cluster.length} ${cluster.length === 1 ? 'vacina prevista' : 'vacinas previstas'} • ${formatRelativeDaysBR(daysUntil)}`,
      date: visitDate,
      daysUntil,
      urgency,
      doses: cluster,
    });
  });

  // Estatísticas (incluindo doses extras agendadas nos contadores de atraso/próximas!)
  const appliedPni = computedItems.filter((i) => i.status === 'applied').length;
  const extraOverdue = pendingDoses.filter((d) => d.isExtra && d.status === 'overdue').length;
  const extraDueSoon = pendingDoses.filter((d) => d.isExtra && d.status === 'due_soon').length;
  const extraUpcoming = pendingDoses.filter((d) => d.isExtra && d.status === 'upcoming').length;

  const overdueCount = computedItems.filter((i) => i.status === 'overdue').length + extraOverdue;
  const dueSoonCount = computedItems.filter((i) => i.status === 'due_soon').length + extraDueSoon;
  const upcomingCount = computedItems.filter((i) => i.status === 'upcoming').length + extraUpcoming;

  const expectedItemsUpToNow = computedItems.filter(
    (i) => i.status !== 'window_closed' && (i.status === 'applied' || i.ageTargetDate <= today)
  );
  const appliedUpToNow = expectedItemsUpToNow.filter((i) => i.status === 'applied').length;
  const upToAgeCoveragePct =
    expectedItemsUpToNow.length > 0
      ? Math.round((appliedUpToNow / expectedItemsUpToNow.length) * 100)
      : 100;

  const activeTotalPni = computedItems.filter((i) => i.status !== 'window_closed').length;
  const overallPct = activeTotalPni > 0 ? Math.round((appliedPni / activeTotalPni) * 100) : 0;

  return {
    today,
    ageMonths,
    ageFormatted,
    items: computedItems,
    milestones,
    series,
    plannedVisits,
    extraDoses,
    stats: {
      totalPni: activeTotalPni,
      appliedPni,
      appliedTotal: doses.length,
      overdueCount,
      dueSoonCount,
      upcomingCount,
      expectedUpToNow: expectedItemsUpToNow.length,
      appliedUpToNow,
      upToAgeCoveragePct,
      overallPct,
      nextVisit: plannedVisits[0] || null,
    },
  };
}

// ==============================================================================
// Montagem da Tabela Inteligente de Impressão (1 Folha A4 — Modelo Caderneta Posto)
// ==============================================================================
export interface PrintableCellData {
  status: ComputedDoseStatus | 'na';
  date?: string;
  lot?: string | null;
  network?: 'sus' | 'private';
  manufacturer?: string | null;
  subLabel?: string;
}

export interface PrintableMatrixRow {
  vaccineLabel: string;
  ageHint: string;
  d1: PrintableCellData;
  d2: PrintableCellData;
  d3: PrintableCellData;
  ref1: PrintableCellData;
  ref2: PrintableCellData;
}

const NA_CELL: PrintableCellData = { status: 'na' };

function itemToPrintCell(item?: ComputedDoseItem, subLabel?: string): PrintableCellData {
  if (!item) return NA_CELL;
  if (item.record) {
    return {
      status: 'applied',
      date: item.record.applied_date,
      lot: item.record.lot_number,
      network: item.record.network_type,
      manufacturer: item.record.manufacturer,
      subLabel,
    };
  }
  return {
    status: item.status,
    date: item.scheduledDate,
    subLabel,
  };
}

export function buildPrintableBookletRows(
  plan: VaccinationPlanResult,
  allDoses: VaccineDoseRecord[]
): {
  matrixRows: PrintableMatrixRow[];
  additionalDoses: VaccineDoseRecord[];
} {
  const byCode = new Map(plan.items.map((i) => [i.schedule.code, i]));

  // Detectar doses extras que se encaixam em slots específicos da tabela (ex: Pneumo 15/20 3ª dose, RV5 3ª dose, HepA 2ª dose, HPV9 2ª dose)
  const usedExtraIds = new Set<string>();
  const findExtra = (nameMatch: RegExp, doseMatch: RegExp): VaccineDoseRecord | undefined => {
    const found = allDoses.find(
      (d) => !d.schedule_code && nameMatch.test(d.vaccine_name) && doseMatch.test(d.dose_label)
    );
    if (found) usedExtraIds.add(found.id);
    return found;
  };

  const extraToCell = (rec?: VaccineDoseRecord, subLabel?: string): PrintableCellData => {
    if (!rec) return NA_CELL;
    return {
      status: 'applied',
      date: rec.applied_date,
      lot: rec.lot_number,
      network: rec.network_type,
      manufacturer: rec.manufacturer,
      subLabel,
    };
  };

  const pneumoD3Extra = findExtra(/pneumo/i, /3ª|3a|terceira/i);
  const rotaD3Extra = findExtra(/rotav/i, /3ª|3a|terceira/i);
  const hepaD2Extra = findExtra(/hepatite\s*a/i, /2ª|2a|segunda/i);
  const hpvD2Extra = findExtra(/hpv/i, /2ª|2a|segunda/i);
  const acwy5yExtra = findExtra(/acwy/i, /5|6|2º/i);
  const menbD1Extra = findExtra(/meningo.*b|bexsero/i, /1ª|1a|primeira/i);
  const menbD2Extra = findExtra(/meningo.*b|bexsero/i, /2ª|2a|segunda/i);
  const menbRefExtra = findExtra(/meningo.*b|bexsero/i, /refor/i);

  const matrixRows: PrintableMatrixRow[] = [
    {
      vaccineLabel: 'BCG',
      ageHint: 'Ao nascer',
      d1: itemToPrintCell(byCode.get('bcg_du'), 'Única'),
      d2: NA_CELL,
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Hepatite B',
      ageHint: 'Ao nascer',
      d1: itemToPrintCell(byCode.get('hepb_d0'), 'Nasc.'),
      d2: NA_CELL,
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Penta / Hexa / DTP',
      ageHint: '2, 4, 6m • 15m • 4a',
      d1: itemToPrintCell(byCode.get('penta_d1')),
      d2: itemToPrintCell(byCode.get('penta_d2')),
      d3: itemToPrintCell(byCode.get('penta_d3')),
      ref1: itemToPrintCell(byCode.get('dtp_ref1'), '15m'),
      ref2: itemToPrintCell(byCode.get('dtp_ref2'), '4a'),
    },
    {
      vaccineLabel: 'Poliomielite (VIP)',
      ageHint: '2, 4, 6m • 15m',
      d1: itemToPrintCell(byCode.get('vip_d1')),
      d2: itemToPrintCell(byCode.get('vip_d2')),
      d3: itemToPrintCell(byCode.get('vip_d3')),
      ref1: itemToPrintCell(byCode.get('vip_ref'), '15m'),
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Pneumocócica (10/15/20)',
      ageHint: '2, 4m (6m Priv.) • 12m',
      d1: itemToPrintCell(byCode.get('pneumo10_d1')),
      d2: itemToPrintCell(byCode.get('pneumo10_d2')),
      d3: byCode.has('ppriv_d3') ? itemToPrintCell(byCode.get('ppriv_d3'), 'Priv.') : extraToCell(pneumoD3Extra, 'Priv.'),
      ref1: itemToPrintCell(byCode.get('pneumo10_ref'), '12m'),
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Rotavírus (VRH / RV5)',
      ageHint: '2, 4m (6m Priv.)',
      d1: itemToPrintCell(byCode.get('rotavirus_d1')),
      d2: itemToPrintCell(byCode.get('rotavirus_d2')),
      d3: byCode.has('rv5_d3') ? itemToPrintCell(byCode.get('rv5_d3'), 'RV5') : extraToCell(rotaD3Extra, 'RV5'),
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Meningocócica C / ACWY',
      ageHint: '3, 5m • 12m • 11a',
      d1: itemToPrintCell(byCode.get('meningo_d1')),
      d2: itemToPrintCell(byCode.get('meningo_d2')),
      d3: NA_CELL,
      ref1: itemToPrintCell(byCode.get('meningo_ref'), '12m'),
      ref2: acwy5yExtra
        ? extraToCell(acwy5yExtra, '5-6a')
        : itemToPrintCell(byCode.get('meningo_acwy_ref'), '11a'),
    },
    {
      vaccineLabel: 'Febre Amarela',
      ageHint: '9m • 4a',
      d1: itemToPrintCell(byCode.get('febre_amarela_d1'), '9m'),
      d2: NA_CELL,
      d3: NA_CELL,
      ref1: itemToPrintCell(byCode.get('febre_amarela_ref'), '4a'),
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Tríplice / Tetra Viral',
      ageHint: '12m (SCR) • 15m (SCRV)',
      d1: itemToPrintCell(byCode.get('triplice_viral_d1'), 'SCR'),
      d2: itemToPrintCell(byCode.get('tetra_viral_du'), 'SCRV'),
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Varicela (Catapora)',
      ageHint: '15m (SCRV) • 4a',
      d1: itemToPrintCell(byCode.get('tetra_viral_du'), 'via SCRV'),
      d2: itemToPrintCell(byCode.get('varicela_d2'), '4a'),
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Hepatite A',
      ageHint: '15m (12/18m Priv.)',
      d1: itemToPrintCell(byCode.get('hepa_du'), '1ª/Ún.'),
      d2: byCode.has('hepa_priv_d2') ? itemToPrintCell(byCode.get('hepa_priv_d2'), 'Priv.') : extraToCell(hepaD2Extra, 'Priv.'),
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Covid-19 Infantil',
      ageHint: '6, 7, 9m',
      d1: itemToPrintCell(byCode.get('covid_d1')),
      d2: itemToPrintCell(byCode.get('covid_d2')),
      d3: itemToPrintCell(byCode.get('covid_d3')),
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
    {
      vaccineLabel: 'Influenza (Gripe)',
      ageHint: '6, 7m • Anual',
      d1: itemToPrintCell(byCode.get('influenza_d1')),
      d2: itemToPrintCell(byCode.get('influenza_d2')),
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    },
  ];

  if (byCode.has('menb_d1') || menbD1Extra || menbD2Extra || menbRefExtra) {
    matrixRows.splice(7, 0, {
      vaccineLabel: 'Meningocócica B (Priv.)',
      ageHint: '3, 5m • 12–15m',
      d1: byCode.has('menb_d1') ? itemToPrintCell(byCode.get('menb_d1')) : extraToCell(menbD1Extra),
      d2: byCode.has('menb_d2') ? itemToPrintCell(byCode.get('menb_d2')) : extraToCell(menbD2Extra),
      d3: NA_CELL,
      ref1: byCode.has('menb_ref') ? itemToPrintCell(byCode.get('menb_ref'), '12m') : extraToCell(menbRefExtra, '12m'),
      ref2: NA_CELL,
    });
  }

  // Incluir HPV e Dengue se presentes no plano (faixa 9-14a) ou se já aplicadas
  if (byCode.has('hpv_du')) {
    matrixRows.push({
      vaccineLabel: 'HPV (HPV4 / HPV9)',
      ageHint: '9 a 14 anos',
      d1: itemToPrintCell(byCode.get('hpv_du'), '1ª/Ún.'),
      d2: byCode.has('hpv9_d2') ? itemToPrintCell(byCode.get('hpv9_d2'), 'HPV9') : extraToCell(hpvD2Extra, 'HPV9'),
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    });
  }

  if (byCode.has('dengue_d1')) {
    matrixRows.push({
      vaccineLabel: 'Dengue (Qdenga)',
      ageHint: '10–14a (4a+ Priv.)',
      d1: itemToPrintCell(byCode.get('dengue_d1')),
      d2: itemToPrintCell(byCode.get('dengue_d2')),
      d3: NA_CELL,
      ref1: NA_CELL,
      ref2: NA_CELL,
    });
  }

  // Vacinas extras / privadas que não entraram nos slots acima (ex: Meningo B, Gripe Anual, VSR, etc.)
  // (Ignora equivalentes já representados nas linhas acima como Hexavalente D1/D2/D3 se o usuário quiser ver tudo limpo —
  // mas mostramos Meningo B, campanhas anuais e quaisquer outras fora do PNI)
  const pniUsedRecordIds = new Set(plan.items.filter((i) => i.record).map((i) => i.record!.id));
  const additionalDoses = allDoses.filter(
    (d) => !usedExtraIds.has(d.id) && !pniUsedRecordIds.has(d.id)
  );

  return { matrixRows, additionalDoses };
}
