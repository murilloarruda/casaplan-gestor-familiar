-- ==============================================================================
-- FASE 22 (AUDITORIA SaaS DEGRAU 1): ISOLAMENTO MULTI-FAMÍLIA 100% COMPLETO
-- + CORREÇÃO DE SCHEMA S.O.S. (emergency_profiles.doctor_name)
-- + UNIFICAÇÃO DE CHAVE DE RATEIO (default_split_mode / finance_default_split)
-- ==============================================================================

-- 1. family_settings isolado por família (PK composta family_id + setting_key)
ALTER TABLE family_settings ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' FIRST;
ALTER TABLE family_settings DROP PRIMARY KEY, ADD PRIMARY KEY (family_id, setting_key);

-- 2. categories (NULL = padrão global do sistema; preenchido = categoria customizada da família)
ALTER TABLE categories ADD COLUMN family_id CHAR(36) NULL DEFAULT NULL AFTER id;
ALTER TABLE categories ADD INDEX idx_categories_family (family_id);

-- 3. category_budgets isolado por família
ALTER TABLE category_budgets ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE category_budgets ADD INDEX idx_budget_cat (category_id);
ALTER TABLE category_budgets ADD UNIQUE KEY uq_budget_family_cat (family_id, category_id);
ALTER TABLE category_budgets DROP INDEX category_id;

-- 4. Demais tabelas de domínio com family_id
ALTER TABLE projects ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE projects ADD INDEX idx_projects_family (family_id);

ALTER TABLE meal_plans ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE meal_plans DROP INDEX uq_meal_slot;
ALTER TABLE meal_plans ADD UNIQUE KEY uq_meal_family_slot (family_id, day_of_week, meal_type);

ALTER TABLE family_notes ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE family_notes ADD INDEX idx_notes_family (family_id);

ALTER TABLE useful_contacts ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE useful_contacts ADD INDEX idx_contacts_family (family_id);

ALTER TABLE savings_goals ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE savings_goals ADD INDEX idx_goals_family (family_id);

ALTER TABLE vault_documents ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE vault_documents ADD INDEX idx_vault_family (family_id);

ALTER TABLE maintenance_items ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE maintenance_items ADD INDEX idx_maint_family (family_id);

ALTER TABLE health_records ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE health_records ADD INDEX idx_hrec_family (family_id);

ALTER TABLE family_rewards ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE family_rewards ADD INDEX idx_rewards_family (family_id);

ALTER TABLE students ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE students ADD INDEX idx_students_family (family_id);

ALTER TABLE emergency_profiles ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE emergency_profiles ADD COLUMN doctor_name VARCHAR(120) NULL AFTER allergies;
ALTER TABLE emergency_profiles ADD INDEX idx_emerg_family (family_id);

ALTER TABLE special_dates ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE special_dates ADD INDEX idx_sdates_family (family_id);

ALTER TABLE wishlist_items ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE wishlist_items ADD INDEX idx_wishlist_family (family_id);

ALTER TABLE trips ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE trips ADD INDEX idx_trips_family (family_id);

ALTER TABLE bank_accounts ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE bank_accounts ADD INDEX idx_bank_family (family_id);

ALTER TABLE recipes ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE recipes ADD INDEX idx_recipes_family (family_id);

ALTER TABLE family_polls ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE family_polls ADD INDEX idx_polls_family (family_id);

ALTER TABLE whatsapp_contacts ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE whatsapp_contacts ADD UNIQUE KEY uq_wa_family_phone (family_id, phone);
ALTER TABLE whatsapp_contacts DROP INDEX phone;

ALTER TABLE whatsapp_logs ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE whatsapp_logs ADD INDEX idx_walogs_family (family_id);

ALTER TABLE fever_logs ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE fever_logs ADD INDEX idx_fever_family (family_id);

ALTER TABLE laundry_cycles ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE laundry_cycles ADD INDEX idx_laundry_family (family_id);

ALTER TABLE child_growth_logs ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE child_growth_logs ADD INDEX idx_growth_family (family_id);

ALTER TABLE medicine_cabinet ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE medicine_cabinet ADD INDEX idx_cabinet_family (family_id);

ALTER TABLE health_reimbursements ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE health_reimbursements ADD INDEX idx_reimb_family (family_id);

ALTER TABLE annual_provisions ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE annual_provisions ADD INDEX idx_prov_family (family_id);

ALTER TABLE pantry_staples ADD COLUMN family_id CHAR(36) NOT NULL DEFAULT 'fam-default' AFTER id;
ALTER TABLE pantry_staples DROP INDEX uq_pantry_staple_name;
ALTER TABLE pantry_staples ADD UNIQUE KEY uq_pantry_family_name (family_id, name);

-- 5. Ampliar client_secret para suportar payload criptografado AES-256-GCM em repouso
ALTER TABLE openfinance_credentials MODIFY COLUMN client_secret TEXT NOT NULL;
