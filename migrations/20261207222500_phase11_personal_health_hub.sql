-- ==============================================================================
-- Migração Fase 11: Hub Pessoal de Saúde por Membro da Família
-- (Perfis unificados Criança/Adulto/Pet, Linha do Tempo Clínica, Central de
--  Exames & Laudos com Marcadores, Medicações/Doses/Tratamentos, Sinais Vitais
--  e Agenda de Check-ups Preventivos)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS health_timeline_events (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  event_type ENUM('illness', 'consultation', 'hospitalization', 'er_visit', 'surgery', 'exam', 'allergy_reaction', 'milestone', 'other') NOT NULL DEFAULT 'illness',
  title VARCHAR(180) NOT NULL,
  event_date DATE NOT NULL,
  end_date DATE NULL,
  specialty_or_place VARCHAR(140) NULL,
  doctor_name VARCHAR(120) NULL,
  symptoms TEXT NULL,
  diagnosis_or_outcome TEXT NULL,
  medications_used VARCHAR(255) NULL,
  follow_up_date DATE NULL,
  attachment_url VARCHAR(500) NULL,
  notes TEXT NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_timeline_profile_date (profile_id, event_date),
  CONSTRAINT fk_timeline_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_timeline_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_exams (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  exam_name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT 'Laboratorial',
  exam_date DATE NOT NULL,
  lab_or_clinic VARCHAR(140) NULL,
  doctor_name VARCHAR(120) NULL,
  result_summary TEXT NULL,
  status ENUM('normal', 'attention', 'altered', 'pending') NOT NULL DEFAULT 'normal',
  markers_json JSON NULL,
  attachment_url VARCHAR(500) NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_exams_profile_date (profile_id, exam_date),
  CONSTRAINT fk_exams_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_exams_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_medications (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  med_mode ENUM('pediatric_guide', 'continuous', 'course') NOT NULL DEFAULT 'pediatric_guide',
  name VARCHAR(160) NOT NULL,
  dose_instruction VARCHAR(160) NOT NULL,
  frequency_label VARCHAR(100) NULL,
  indication VARCHAR(160) NULL,
  prescribed_by VARCHAR(120) NULL,
  weight_ref_kg DECIMAL(5,2) NULL,
  total_doses INT NULL,
  taken_doses INT NOT NULL DEFAULT 0,
  stock_units INT NULL,
  daily_units DECIMAL(4,1) NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_hmeds_profile_mode (profile_id, med_mode, is_active),
  CONSTRAINT fk_hmeds_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_hmeds_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_vitals (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  measured_at DATETIME NOT NULL,
  systolic INT NULL,
  diastolic INT NULL,
  heart_rate INT NULL,
  glucose_mgdl INT NULL,
  weight_kg DECIMAL(5,2) NULL,
  pain_or_symptom VARCHAR(160) NULL,
  notes VARCHAR(255) NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vitals_profile_time (profile_id, measured_at),
  CONSTRAINT fk_vitals_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_vitals_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_checkups (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  title VARCHAR(140) NOT NULL,
  frequency_months INT NOT NULL DEFAULT 12,
  last_done_date DATE NULL,
  next_due_date DATE NULL,
  doctor_or_clinic VARCHAR(140) NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_checkups_profile_due (profile_id, next_due_date),
  CONSTRAINT fk_checkups_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE vaccine_profiles
  ADD COLUMN profile_type ENUM('child', 'adult', 'pet') NOT NULL DEFAULT 'child',
  ADD COLUMN health_plan VARCHAR(120) NULL,
  ADD COLUMN health_plan_card VARCHAR(80) NULL,
  ADD COLUMN emergency_contact VARCHAR(160) NULL;
