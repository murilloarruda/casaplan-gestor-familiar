-- Separação Manutenção: Cadastro de Veículos e Orçamentos por Escopo (Veículos vs Casa)
ALTER TABLE maintenance_quotes
  ADD COLUMN scope ENUM('home', 'vehicle') NOT NULL DEFAULT 'home' AFTER family_id;

CREATE TABLE IF NOT EXISTS vehicles (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(120) NOT NULL,
  brand_model VARCHAR(140) NULL,
  plate VARCHAR(20) NULL,
  year_model VARCHAR(20) NULL,
  color VARCHAR(40) NULL,
  fuel_type VARCHAR(40) NULL,
  current_km INT NULL,
  renavam VARCHAR(40) NULL,
  chassi VARCHAR(40) NULL,
  insurance_company VARCHAR(100) NULL,
  insurance_policy VARCHAR(80) NULL,
  insurance_expires_at DATE NULL,
  licensing_month VARCHAR(30) NULL,
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vehicles_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
