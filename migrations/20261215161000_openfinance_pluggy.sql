-- ==============================================================================
-- FASE 17: OPEN FINANCE BRASIL (MEU PLUGGY GRATUITO POR MEMBRO DA FAMÍLIA)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS openfinance_credentials (
  id CHAR(36) NOT NULL PRIMARY KEY,
  member_id CHAR(36) NOT NULL,
  provider VARCHAR(30) NOT NULL DEFAULT 'pluggy',
  label VARCHAR(120) NULL,
  client_id VARCHAR(255) NOT NULL,
  client_secret VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_openfinance_cred_member (member_id, provider),
  CONSTRAINT fk_of_cred_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS openfinance_connections (
  id CHAR(36) NOT NULL PRIMARY KEY,
  member_id CHAR(36) NOT NULL,
  credential_id CHAR(36) NOT NULL,
  item_id VARCHAR(120) NOT NULL,
  institution_name VARCHAR(120) NULL,
  institution_logo VARCHAR(500) NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'CONNECTED',
  last_sync_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_openfinance_item (member_id, item_id),
  CONSTRAINT fk_of_conn_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_of_conn_cred FOREIGN KEY (credential_id) REFERENCES openfinance_credentials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS openfinance_accounts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  connection_id CHAR(36) NOT NULL,
  member_id CHAR(36) NOT NULL,
  pluggy_account_id VARCHAR(120) NOT NULL,
  account_type VARCHAR(30) NOT NULL DEFAULT 'BANK',
  subtype VARCHAR(50) NULL,
  name VARCHAR(150) NOT NULL,
  number_mask VARCHAR(60) NULL,
  balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  credit_limit DECIMAL(12,2) NULL,
  available_credit_limit DECIMAL(12,2) NULL,
  currency_code VARCHAR(10) NOT NULL DEFAULT 'BRL',
  synced_at DATETIME NULL,
  UNIQUE KEY uq_pluggy_account (pluggy_account_id),
  INDEX idx_of_accounts_member (member_id),
  CONSTRAINT fk_of_acc_conn FOREIGN KEY (connection_id) REFERENCES openfinance_connections(id) ON DELETE CASCADE,
  CONSTRAINT fk_of_acc_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE transactions ADD COLUMN external_id VARCHAR(140) NULL AFTER irpf_category;
ALTER TABLE transactions ADD INDEX idx_transactions_external_id (external_id);
