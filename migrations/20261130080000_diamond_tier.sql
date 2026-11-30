-- ==============================================================================
-- Migração Fase 5: CasaPlan NÍVEL DIAMANTE
-- Contas & Patrimônio | Livro de Receitas | Enquetes da Família | PIN Parental
-- ==============================================================================

CREATE TABLE IF NOT EXISTS bank_accounts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  account_type ENUM('checking', 'savings', 'investment', 'cash', 'asset') NOT NULL DEFAULT 'checking',
  institution VARCHAR(120) NULL,
  balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bank_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recipes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Prato Principal',
  prep_time VARCHAR(40) NULL,
  servings VARCHAR(40) NULL,
  ingredients TEXT NOT NULL,
  instructions TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_recipe_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS family_polls (
  id CHAR(36) NOT NULL PRIMARY KEY,
  question VARCHAR(220) NOT NULL,
  options JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_poll_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('parental_pin', '');
