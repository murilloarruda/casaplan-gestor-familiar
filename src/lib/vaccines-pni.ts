// ==============================================================================
// Motor do Calendário Nacional de Vacinação da Criança (PNI — Ministério da Saúde)
// Referências oficiais:
// - https://www.gov.br/saude/pt-br/vacinacao/calendario
// - https://www.gov.br/saude/pt-br/vacinacao/arquivos/calendario-nacional-de-vacinacao-crianca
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
  dependsOnCode?: string;
  recommendedIntervalDays?: number;
  minIntervalDays?: number;
  maxAgeMonths?: number;
  diseasesPrevented: string;
  route: 'Intradérmica' | 'Intramuscular' | 'Oral' | 'Subcutânea';
  defaultSite: string;
  clinicalNote: string;
  accent: string; // hex color
}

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
  { key: '48m', label: '4 anos', subtitle: 'Reforços pré-escolares', targetMonths: 48, order: 11 },
  { key: '108m', label: '9 a 14 anos', subtitle: 'Transição pré-adolescência (PNI)', targetMonths: 108, order: 12 },
] as const;

export const PNI_CHILD_SCHEDULE: PniScheduleItem[] = [
  // ==================== AO NASCER ====================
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
    clinicalNote: 'Ideal nas primeiras 12h a 24h de vida. Continuidade feita através da vacina Penta (2, 4 e 6 meses).',
    accent: '#0284c7',
  },

  // ==================== 2 MESES ====================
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
    clinicalNote: 'Esquema básico de 3 doses (2, 4 e 6 meses), com intervalos de 60 dias (mínimo 30 dias).',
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
    clinicalNote: 'Vacina inativada injetável (3 doses básicas aos 2, 4 e 6 meses + reforço aos 15 meses).',
    accent: '#2563eb',
  },
  {
    code: 'pneumo10_d1',
    vaccineGroupId: 'pneumo10',
    vaccineGroupName: 'Pneumocócica 10-valente',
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
    clinicalNote: 'Esquema de 2 doses (2 e 4 meses) e 1 reforço aos 12 meses no SUS.',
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
    clinicalNote: 'Possui janela etária rigorosa (ideal aos 2 meses; prazo máximo ampliado no PNI para até 7m 29d).',
    accent: '#ea580c',
  },

  // ==================== 3 MESES ====================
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
    diseasesPrevented: 'Doença meningocócica invasiva (meningite e meningococcemia sorogrupo C)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'Esquema de 2 doses (3 e 5 meses) + reforço aos 12 meses.',
    accent: '#9333ea',
  },

  // ==================== 4 MESES ====================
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
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose da Penta (mínimo 30 dias).',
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
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose da VIP (mínimo 30 dias).',
    accent: '#2563eb',
  },
  {
    code: 'pneumo10_d2',
    vaccineGroupId: 'pneumo10',
    vaccineGroupName: 'Pneumocócica 10-valente',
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
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose (mínimo 30 dias). Prazo máximo ampliado no PNI para 23m 29d.',
    accent: '#ea580c',
  },

  // ==================== 5 MESES ====================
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
    diseasesPrevented: 'Doença meningocócica invasiva (meningite e meningococcemia sorogrupo C)',
    route: 'Intramuscular',
    defaultSite: 'Coxa direita (vasto lateral)',
    clinicalNote: 'Intervalo recomendado de 60 dias após a 1ª dose (mínimo 30 dias).',
    accent: '#9333ea',
  },

  // ==================== 6 MESES ====================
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
    clinicalNote: 'Conclui o esquema primário da Penta. Próximo passo: 1º reforço DTP aos 15 meses.',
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
    clinicalNote: 'Integrada ao Calendário Nacional da Criança (esquema de 2 ou 3 doses conforme imunizante disponível na UBS).',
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
    clinicalNote: 'A partir dos 6 meses. Na primeira vez que a criança toma gripe (até 8 anos), faz 2 doses com 30 dias de intervalo; depois 1 dose anual.',
    accent: '#0284c7',
  },

  // ==================== 7 MESES ====================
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
    clinicalNote: 'Segunda dose da primovacinação infantil (30 dias após a 1ª). Nos anos seguintes, basta 1 dose anual (registre em Vacinas Extras).',
    accent: '#0284c7',
  },

  // ==================== 9 MESES ====================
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
    clinicalNote: 'Indicada 8 semanas (60 dias) após a 2ª dose no esquema de 3 doses (Pfizer Baby). Confirme com a UBS conforme fabricante aplicado.',
    accent: '#059669',
  },

  // ==================== 12 MESES (1 ANO) ====================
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
    clinicalNote: 'Primeira dose aos 12 meses. Aos 15 meses, a proteção é completada com a Tetra Viral (SCR + Varicela).',
    accent: '#db2777',
  },
  {
    code: 'pneumo10_ref',
    vaccineGroupId: 'pneumo10',
    vaccineGroupName: 'Pneumocócica 10-valente',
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
    clinicalNote: 'Reforço recomendado aos 12 meses (intervalo mínimo de 60 dias após a 2ª dose).',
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
    diseasesPrevented: 'Doença meningocócica invasiva (sorogrupo C ou A, C, W e Y)',
    route: 'Intramuscular',
    defaultSite: 'Coxa ou braço direito',
    clinicalNote: 'Reforço aos 12 meses (intervalo mínimo de 60 dias após D2). O PNI incorporou a Meningo ACWY para este reforço.',
    accent: '#9333ea',
  },

  // ==================== 15 MESES ====================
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
    clinicalNote: '1º reforço aos 15 meses, respeitando intervalo mínimo de 6 meses após a 3ª dose da Penta.',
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
    clinicalNote: 'Atualização PNI: a antiga gotinha (VOP) foi substituída por reforço único injetável com VIP aos 15 meses (mínimo 6 meses após D3).',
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
    clinicalNote: 'Dose única aos 15 meses no SUS (pode ser recuperada até 4 anos, 11m e 29d).',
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
    clinicalNote: 'Corresponde à 2ª dose da Tríplice Viral + 1ª dose da Varicela. Exige 1ª dose prévia da Tríplice Viral (intervalo mínimo 30 dias).',
    accent: '#db2777',
  },

  // ==================== 4 ANOS ====================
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
    clinicalNote: '2º reforço aos 4 anos (pode ser aplicado até 6 anos, 11m e 29d; intervalo mínimo de 6 meses após o 1º reforço).',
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
    clinicalNote: 'Dose de reforço aos 4 anos para quem recebeu a 1ª dose antes dos 5 anos (proteção para toda a vida).',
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
    clinicalNote: 'Segunda dose contra catapora aos 4 anos (intervalo mínimo de 3 meses após a Tetra Viral / 1ª dose).',
    accent: '#db2777',
  },

  // ==================== 9 A 14 ANOS (PRÉ-ADOLESCÊNCIA PNI) ====================
  {
    code: 'hpv_du',
    vaccineGroupId: 'hpv',
    vaccineGroupName: 'HPV Quadrivalente',
    vaccineName: 'HPV Quadrivalente',
    shortName: 'HPV',
    doseLabel: 'Dose única',
    milestoneKey: '108m',
    milestoneLabel: '9 a 14 anos',
    milestoneOrder: 12,
    targetMonths: 108,
    stage: 'preadolescent',
    diseasesPrevented: 'Cânceres e verrugas genitais causados pelo Papilomavírus Humano (tipos 6, 11, 16 e 18)',
    route: 'Intramuscular',
    defaultSite: 'Braço esquerdo (deltoide)',
    clinicalNote: 'Atualização PNI: esquema de dose única para meninas e meninos dos 9 aos 14 anos no SUS.',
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
    clinicalNote: 'Disponível no SUS para crianças e adolescentes de 10 a 14 anos (e na rede privada a partir de 4 anos). Esquema de 2 doses.',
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
    clinicalNote: 'Dose única/reforço no SUS para pré-adolescentes e adolescentes de 11 a 14 anos.',
    accent: '#9333ea',
  },
];

export const EXTRA_VACCINE_PRESETS = [
  { name: 'Meningocócica B (Bexsero)', dose: '1ª dose', defaultIntervalDays: 60, network: 'private' as const },
  { name: 'Meningocócica ACWY (Bebê / Clínica)', dose: '1ª dose', defaultIntervalDays: 60, network: 'private' as const },
  { name: 'Hexavalente Acelular (DTPa+Hib+HB+VIP)', dose: '1ª dose', defaultIntervalDays: 60, network: 'private' as const },
  { name: 'Pneumocócica 15 / 20-valente', dose: '1ª dose', defaultIntervalDays: 60, network: 'private' as const },
  { name: 'Influenza (Gripe — Campanha Anual)', dose: 'Dose anual', defaultIntervalDays: 365, network: 'sus' as const },
  { name: 'Dengue (Qdenga — Rede Privada)', dose: '1ª dose', defaultIntervalDays: 90, network: 'private' as const },
  { name: 'Covid-19 (Reforço Anual)', dose: 'Reforço anual', defaultIntervalDays: 365, network: 'sus' as const },
  { name: 'Hepatite A (2ª dose — Rede Privada)', dose: '2ª dose', defaultIntervalDays: 180, network: 'private' as const },
];

export const QUICK_MANUFACTURERS = ['Fiocruz / Bio-Manguinhos', 'Instituto Butantan', 'GSK', 'Sanofi Pasteur', 'Pfizer', 'MSD', 'Takeda'];
export const QUICK_SITES = [
  'Coxa direita (vasto lateral)',
  'Coxa esquerda (vasto lateral)',
  'Braço direito (deltoide)',
  'Braço esquerdo (deltoide)',
  'Via oral (gotinhas)',
];
export const QUICK_REACTIONS = ['Sem reações', 'Dor/vermelhidão local', 'Febre leve (<38°C)', 'Febre moderada', 'Irritabilidade / sonolência'];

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
  const targetMonthIndex = (m - 1) + months;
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
    return remMos > 0
      ? `Em ${yrs}a ${remMos}m`
      : `Em ${yrs} ${yrs === 1 ? 'ano' : 'anos'}`;
  }
  if (daysFromToday >= 45) {
    const mos = Math.round(daysFromToday / 30);
    return `Em ~${mos} ${mos === 1 ? 'mês' : 'meses'}`;
  }
  return `Em ${daysFromToday} dias`;
}

// ==============================================================================
// Motor de Cálculo Automático de Datas & Status
// ==============================================================================
export type ComputedDoseStatus = 'applied' | 'overdue' | 'due_soon' | 'upcoming' | 'window_closed';

export interface ComputedDoseItem {
  schedule: PniScheduleItem;
  record: VaccineDoseRecord | null;
  status: ComputedDoseStatus;
  ageTargetDate: string; // data pela idade pura
  scheduledDate: string; // data final calculada (idade + intervalo da dose anterior)
  wasRecalculatedByInterval: boolean;
  dateReason: string;
  daysUntilDue: number; // negativo se em atraso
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
  options?: { today?: string; includePreadolescent?: boolean }
): VaccinationPlanResult {
  const today = options?.today || getTodayDateOnly();
  const includePreadolescent = options?.includePreadolescent ?? true;
  const ageMonths = getAgeInMonths(birthDate, today);
  const ageFormatted = formatChildAge(birthDate, today);

  const scheduleList = includePreadolescent
    ? PNI_CHILD_SCHEDULE
    : PNI_CHILD_SCHEDULE.filter((s) => s.stage === 'child');

  // Indexar doses aplicadas por schedule_code
  const recordByCode = new Map<string, VaccineDoseRecord>();
  const extraDoses: VaccineDoseRecord[] = [];
  for (const d of doses) {
    if (d.schedule_code) {
      if (!recordByCode.has(d.schedule_code)) {
        recordByCode.set(d.schedule_code, d);
      }
    } else {
      extraDoses.push(d);
    }
  }

  // Resolver em ordem cronológica (dependências sempre vêm antes na tabela)
  const resolvedByCode = new Map<string, ComputedDoseItem>();
  const computedItems: ComputedDoseItem[] = [];

  for (const item of scheduleList) {
    const record = recordByCode.get(item.code) || null;
    const ageTargetDate = addMonthsDateOnly(birthDate, item.targetMonths);

    let scheduledDate = ageTargetDate;
    let wasRecalculatedByInterval = false;
    let dateReason = `Idade recomendada pelo PNI (${item.milestoneLabel})`;

    if (item.dependsOnCode && resolvedByCode.has(item.dependsOnCode)) {
      const prev = resolvedByCode.get(item.dependsOnCode)!;
      const intervalDays = item.recommendedIntervalDays ?? item.minIntervalDays ?? 30;

      if (prev.record) {
        const minByPrev = addDaysDateOnly(prev.record.applied_date, intervalDays);
        if (minByPrev > ageTargetDate) {
          scheduledDate = minByPrev;
          wasRecalculatedByInterval = true;
          dateReason = `Recalculada automaticamente (+${intervalDays} dias após ${prev.schedule.doseLabel} em ${formatDateBRShort(prev.record.applied_date)})`;
        } else {
          dateReason = `Idade recomendada (${item.milestoneLabel}) — intervalo após ${prev.schedule.doseLabel} já cumprido`;
        }
      } else {
        // Se a dose anterior ainda não foi tomada, projeta em cascata a partir de hoje ou da data prevista anterior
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

  // Agrupar por Série / Vacina (Matriz)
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

  // Construir Próximas Visitas Organizadas (PNI pendentes + Extras com próxima dose)
  const pendingDoses: PlannedVisitDose[] = [];
  for (const it of computedItems) {
    if (it.status === 'overdue' || it.status === 'due_soon' || it.status === 'upcoming') {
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

  // Adicionar lembretes de próximas doses de vacinas extras / rede privada
  for (const ex of extraDoses) {
    if (ex.next_due_date) {
      const daysUntil = diffDaysDateOnly(today, ex.next_due_date);
      const st: 'overdue' | 'due_soon' | 'upcoming' =
        daysUntil < 0 ? 'overdue' : daysUntil <= 30 ? 'due_soon' : 'upcoming';
      pendingDoses.push({
        id: `extra-${ex.id}`,
        isExtra: true,
        scheduleCode: null,
        vaccineName: ex.vaccine_name,
        shortName: ex.vaccine_name,
        doseLabel: `Reforço / Próx. dose`,
        milestoneLabel: ex.network_type === 'private' ? 'Rede Privada' : 'Campanha / Extra',
        scheduledDate: ex.next_due_date,
        daysUntilDue: daysUntil,
        status: st,
        dateReason: `Agendada após ${ex.dose_label} tomada em ${formatDateBRShort(ex.applied_date)}`,
        diseasesPrevented: ex.notes || 'Imunização complementar / campanha',
        accent: '#7c3aed',
      });
    }
  }

  const plannedVisits: PlannedVisit[] = [];

  // 1) Bloco especial para vacinas em atraso (Multivacinação na próxima ida à UBS)
  const overdueDoses = pendingDoses
    .filter((d) => d.status === 'overdue')
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  if (overdueDoses.length > 0) {
    plannedVisits.push({
      id: 'visit-overdue',
      title: 'Regularizar na próxima ida à UBS',
      subtitle: `${overdueDoses.length} ${overdueDoses.length === 1 ? 'dose em atraso' : 'doses em atraso'} — leve a caderneta para multivacinação`,
      date: today,
      daysUntil: Math.min(...overdueDoses.map((d) => d.daysUntilDue)),
      urgency: 'overdue',
      doses: overdueDoses,
    });
  }

  // 2) Agrupar doses futuras que caem dentro de uma janela de 10 dias em uma única visita ao posto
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

  // Estatísticas
  const appliedPni = computedItems.filter((i) => i.status === 'applied').length;
  const overdueCount = computedItems.filter((i) => i.status === 'overdue').length;
  const dueSoonCount = computedItems.filter((i) => i.status === 'due_soon').length;
  const upcomingCount = computedItems.filter((i) => i.status === 'upcoming').length;

  // Cobertura esperada até a idade atual da criança (ignora janelas encerradas)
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
