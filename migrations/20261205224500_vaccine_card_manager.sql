-- ==============================================================================
-- Migração Fase 9: Gestor de Carteira de Vacinação Infantil (PNI / Ministério da Saúde)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS vaccine_profiles (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  birth_date DATE NOT NULL,
  sex ENUM('F', 'M', 'O') NULL DEFAULT NULL,
  cns_sus VARCHAR(40) NULL,
  blood_type VARCHAR(10) NULL,
  pediatrician_name VARCHAR(120) NULL,
  allergies VARCHAR(255) NULL,
  avatar_color VARCHAR(20) NOT NULL DEFAULT '#0d9488',
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vaccine_profiles_birth (birth_date),
  CONSTRAINT fk_vaccine_profiles_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vaccine_doses (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  schedule_code VARCHAR(64) NULL,
  vaccine_name VARCHAR(160) NOT NULL,
  dose_label VARCHAR(80) NOT NULL,
  applied_date DATE NOT NULL,
  next_due_date DATE NULL,
  lot_number VARCHAR(80) NULL,
  manufacturer VARCHAR(120) NULL,
  network_type ENUM('sus', 'private') NOT NULL DEFAULT 'sus',
  location_name VARCHAR(160) NULL,
  professional_name VARCHAR(120) NULL,
  application_site VARCHAR(80) NULL,
  reactions VARCHAR(255) NULL,
  attachment_url VARCHAR(500) NULL,
  notes TEXT NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vaccine_doses_profile_date (profile_id, applied_date),
  INDEX idx_vaccine_doses_profile_code (profile_id, schedule_code),
  CONSTRAINT fk_vaccine_doses_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_vaccine_doses_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
