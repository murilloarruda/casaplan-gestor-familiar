-- ==============================================================================
-- FASE 21: ARQUITETURA MULTI-FAMÍLIA (TABELA families + family_id ISOLADO)
-- 100% retrocompatível: todos os registros existentes recebem 'fam-default'.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS families (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL DEFAULT 'Nossa Família',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO families (id, name)
VALUES (
  'fam-default',
  COALESCE(
    (SELECT setting_value FROM family_settings WHERE setting_key = 'family_name' LIMIT 1),
    'Nossa Família'
  )
);

ALTER TABLE users ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE users ADD INDEX idx_users_family (family_id);

ALTER TABLE tablet_pairing_codes ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE tablet_pairing_codes ADD INDEX idx_pair_family (family_id);

ALTER TABLE transactions ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE transactions ADD INDEX idx_transactions_family (family_id);

ALTER TABLE credit_cards ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE credit_cards ADD INDEX idx_cards_family (family_id);

ALTER TABLE tasks ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE tasks ADD INDEX idx_tasks_family (family_id);

ALTER TABLE calendar_events ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE calendar_events ADD INDEX idx_cal_family (family_id);

ALTER TABLE shopping_items ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE shopping_items ADD INDEX idx_shop_family (family_id);

ALTER TABLE member_routines ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE member_routines ADD INDEX idx_routines_family (family_id);

ALTER TABLE vaccine_profiles ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE vaccine_profiles ADD INDEX idx_vac_profiles_family (family_id);

ALTER TABLE openfinance_credentials ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE openfinance_connections ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE openfinance_accounts ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
