-- ============================================================================
-- Migração: Prontuário Dinâmico de Sintomas & SSVV (Criança & Adulto)
-- ============================================================================

ALTER TABLE health_vitals
  ADD COLUMN symptom_category VARCHAR(40) NULL AFTER profile_id,
  ADD COLUMN spo2 INT NULL AFTER heart_rate,
  ADD COLUMN clinical_details JSON NULL AFTER pain_or_symptom;
