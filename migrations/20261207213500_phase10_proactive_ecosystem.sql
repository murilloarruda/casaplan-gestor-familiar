-- ==============================================================================
-- Migração Fase 10: Ecossistema Proativo & Completo
-- (Curva de Crescimento, Farmacinha, Reembolsos, IRPF, Contas Anuais,
--  Itens Fixos da Casa, Agendador Proativo WhatsApp e Backup Automático)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS child_growth_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NULL,
  child_name VARCHAR(120) NOT NULL,
  measured_date DATE NOT NULL,
  weight_kg DECIMAL(5,2) NULL,
  height_cm DECIMAL(5,1) NULL,
  head_cm DECIMAL(4,1) NULL,
  notes TEXT NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_growth_child_date (child_name, measured_date),
  CONSTRAINT fk_growth_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_growth_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS medicine_cabinet (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  active_ingredient VARCHAR(150) NULL,
  form_type VARCHAR(60) NOT NULL DEFAULT 'Gotas / Líquido',
  quantity_label VARCHAR(80) NULL,
  expiry_date DATE NULL,
  location_hint VARCHAR(120) NULL,
  for_who VARCHAR(80) NOT NULL DEFAULT 'Família',
  is_low_stock TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cabinet_expiry (expiry_date),
  CONSTRAINT fk_cabinet_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_reimbursements (
  id CHAR(36) NOT NULL PRIMARY KEY,
  patient_name VARCHAR(120) NOT NULL,
  provider_name VARCHAR(150) NOT NULL,
  procedure_title VARCHAR(180) NOT NULL,
  service_date DATE NOT NULL,
  amount_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  expected_refund DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  received_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('submitted', 'in_review', 'approved', 'paid', 'denied') NOT NULL DEFAULT 'submitted',
  protocol_number VARCHAR(80) NULL,
  transaction_id CHAR(36) NULL,
  notes TEXT NULL,
  owner_id CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_reimb_status_date (status, service_date),
  CONSTRAINT fk_reimb_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS annual_provisions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Imposto / Taxa',
  estimated_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  due_month TINYINT NOT NULL DEFAULT 1,
  saved_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(255) NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_provision_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pantry_staples (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  quantity VARCHAR(50) NOT NULL DEFAULT '1 un',
  category VARCHAR(60) NOT NULL DEFAULT 'Mercado',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pantry_staple_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO pantry_staples (id, name, quantity, category) VALUES
  ('stp-leite', 'Leite', '2 L', 'Mercado'),
  ('stp-ovos', 'Ovos', '1 dúzia', 'Hortifruti'),
  ('stp-pao', 'Pão', '1 pct', 'Padaria'),
  ('stp-cafe', 'Café', '1 pct', 'Mercado'),
  ('stp-arroz', 'Arroz', '5 kg', 'Mercado'),
  ('stp-feijao', 'Feijão', '1 kg', 'Mercado'),
  ('stp-frutas', 'Frutas da semana', '1 kit', 'Hortifruti'),
  ('stp-detergente', 'Detergente', '2 un', 'Limpeza'),
  ('stp-papel', 'Papel Higiênico', '1 fardo', 'Limpeza'),
  ('stp-sabao', 'Sabão em pó / líquido', '1 un', 'Limpeza');

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('proactive_morning_enabled', '1'),
  ('proactive_morning_time', '07:30'),
  ('proactive_alerts_enabled', '1'),
  ('proactive_last_morning_date', ''),
  ('proactive_last_alerts_date', ''),
  ('auto_backup_enabled', '1'),
  ('auto_backup_last_date', '');

ALTER TABLE transactions
  ADD COLUMN is_irpf_deductible TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN irpf_category VARCHAR(60) NULL;

ALTER TABLE fever_logs
  ADD COLUMN whatsapp_notified TINYINT(1) NOT NULL DEFAULT 0;
