-- ==============================================================================
-- Migração Fase 7: Diário de Febre & Remédios (Pediatria / Família)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS fever_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  patient_name VARCHAR(120) NOT NULL,
  measured_at DATETIME NOT NULL,
  temperature DECIMAL(4,1) NULL,
  medication_name VARCHAR(140) NULL,
  medication_dose VARCHAR(80) NULL,
  interval_hours INT NULL,
  next_dose_at DATETIME NULL,
  symptoms VARCHAR(255) NULL,
  notes TEXT NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fever_patient_time (patient_name, measured_at),
  CONSTRAINT fk_fever_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
