-- ==============================================================================
-- CasaPlan — Gestor Familiar
-- Schema Consolidado MySQL (Banco dedicado: gestao_familiar)
-- ==============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 0. Famílias (Multi-Família)
CREATE TABLE IF NOT EXISTS families (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL DEFAULT 'Nossa Família',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1. Usuários / Membros da Família
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'member', 'tablet') NOT NULL DEFAULT 'member',
  relationship VARCHAR(60) DEFAULT 'Membro',
  monthly_income DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  avatar_url VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  google_access_token TEXT NULL,
  google_refresh_token TEXT NULL,
  google_token_expiry DATETIME NULL,
  google_calendar_id VARCHAR(255) DEFAULT 'primary',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Categorias Financeiras
CREATE TABLE IF NOT EXISTS categories (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NULL DEFAULT NULL,
  name VARCHAR(80) NOT NULL,
  type ENUM('expense', 'income') NOT NULL,
  parent_id CHAR(36) NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#64748b',
  icon VARCHAR(40) NOT NULL DEFAULT 'tag',
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_categories_family (family_id),
  INDEX idx_categories_parent (parent_id),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Cartões de Crédito
CREATE TABLE IF NOT EXISTS credit_cards (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(100) NOT NULL,
  brand VARCHAR(40) NOT NULL DEFAULT 'Visa',
  last_four VARCHAR(4) NULL,
  credit_limit DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  closing_day TINYINT NOT NULL DEFAULT 10,
  due_day TINYINT NOT NULL DEFAULT 17,
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  color VARCHAR(20) NOT NULL DEFAULT '#1e293b',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cards_family (family_id),
  CONSTRAINT fk_cards_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Projetos Familiares
CREATE TABLE IF NOT EXISTS projects (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(160) NOT NULL,
  description TEXT NULL,
  status ENUM('planning', 'active', 'paused', 'completed', 'cancelled') NOT NULL DEFAULT 'planning',
  budget DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  start_date DATE NULL,
  target_date DATE NULL,
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'selected', 'private') NOT NULL DEFAULT 'family',
  shared_with JSON NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_projects_family (family_id),
  CONSTRAINT fk_projects_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Etapas / Checklist dos Projetos
CREATE TABLE IF NOT EXISTS project_milestones (
  id CHAR(36) NOT NULL PRIMARY KEY,
  project_id CHAR(36) NOT NULL,
  title VARCHAR(180) NOT NULL,
  is_completed TINYINT(1) NOT NULL DEFAULT 0,
  due_date DATE NULL,
  assigned_to CHAR(36) NULL,
  estimated_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_milestones_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_milestones_assignee FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Transações (Contas a Pagar, Salários/Recebimentos e Compras no Cartão)
CREATE TABLE IF NOT EXISTS transactions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  type ENUM('expense', 'income') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  category_id CHAR(36) NULL,
  due_date DATE NOT NULL,
  paid_date DATE NULL,
  status ENUM('pending', 'paid', 'overdue', 'cancelled') NOT NULL DEFAULT 'pending',
  payment_method ENUM('pix', 'boleto', 'debito', 'credito', 'dinheiro', 'transferencia', 'outro') NOT NULL DEFAULT 'pix',
  credit_card_id CHAR(36) NULL,
  invoice_month VARCHAR(7) NULL,
  is_recurring TINYINT(1) NOT NULL DEFAULT 0,
  recurrence_interval ENUM('weekly', 'monthly', 'yearly') NULL,
  recurrence_group_id CHAR(36) NULL,
  installment_number INT NULL,
  installment_total INT NULL,
  installment_group_id CHAR(36) NULL,
  project_id CHAR(36) NULL,
  owner_id CHAR(36) NOT NULL,
  paid_by_id CHAR(36) NULL,
  visibility ENUM('family', 'selected', 'private') NOT NULL DEFAULT 'family',
  shared_with JSON NULL,
  split_type ENUM('none', 'equal', 'proportional', 'custom') NOT NULL DEFAULT 'none',
  attachment_url VARCHAR(500) NULL,
  is_irpf_deductible TINYINT(1) NOT NULL DEFAULT 0,
  irpf_category VARCHAR(60) NULL,
  external_id VARCHAR(140) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_transactions_family (family_id),
  INDEX idx_transactions_external_id (external_id),
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tx_due_date (due_date),
  INDEX idx_tx_type_status (type, status),
  INDEX idx_tx_card_invoice (credit_card_id, invoice_month),
  INDEX idx_tx_project (project_id),
  CONSTRAINT fk_tx_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_tx_card FOREIGN KEY (credit_card_id) REFERENCES credit_cards(id) ON DELETE SET NULL,
  CONSTRAINT fk_tx_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  CONSTRAINT fk_tx_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_tx_paid_by FOREIGN KEY (paid_by_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Rateio / Divisão de Despesas entre Membros
CREATE TABLE IF NOT EXISTS transaction_splits (
  id CHAR(36) NOT NULL PRIMARY KEY,
  transaction_id CHAR(36) NOT NULL,
  member_id CHAR(36) NOT NULL,
  share_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  share_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_settled TINYINT(1) NOT NULL DEFAULT 0,
  settled_at DATETIME NULL,
  INDEX idx_splits_tx (transaction_id),
  INDEX idx_splits_member (member_id),
  CONSTRAINT fk_splits_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  CONSTRAINT fk_splits_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tarefas Familiares
CREATE TABLE IF NOT EXISTS tasks (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  status ENUM('todo', 'in_progress', 'done') NOT NULL DEFAULT 'todo',
  priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
  category VARCHAR(60) NOT NULL DEFAULT 'Casa',
  due_date DATE NULL,
  due_time VARCHAR(5) NULL,
  is_recurring TINYINT(1) NOT NULL DEFAULT 0,
  recurrence_interval ENUM('daily', 'weekly', 'monthly') NULL,
  assigned_to CHAR(36) NULL,
  created_by CHAR(36) NOT NULL,
  project_id CHAR(36) NULL,
  visibility ENUM('family', 'selected', 'private') NOT NULL DEFAULT 'family',
  shared_with JSON NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tasks_family (family_id),
  INDEX idx_tasks_status_due (status, due_date),
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Calendário de Compromissos (+ Integração Google Calendar)
CREATE TABLE IF NOT EXISTS calendar_events (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  location VARCHAR(200) NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME NOT NULL,
  all_day TINYINT(1) NOT NULL DEFAULT 0,
  category VARCHAR(60) NOT NULL DEFAULT 'Família',
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'selected', 'private') NOT NULL DEFAULT 'family',
  participants JSON NULL,
  google_event_id VARCHAR(255) NULL,
  google_html_link VARCHAR(500) NULL,
  external_calendar_id CHAR(36) NULL,
  external_uid VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cal_family (family_id),
  INDEX idx_events_range (start_at, end_at),
  INDEX idx_events_external (external_calendar_id, external_uid),
  CONSTRAINT fk_events_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Configurações da Família (Isoladas por family_id)
CREATE TABLE IF NOT EXISTS family_settings (
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  setting_key VARCHAR(100) NOT NULL,
  setting_value TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (family_id, setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ==============================================================================
-- SEEDS INICIAIS (Idempotentes)
-- ==============================================================================
INSERT IGNORE INTO categories (id, name, type, parent_id, color, icon, is_default) VALUES
  -- 10 Grupos Principais (Despesas)
  ('cat-grp-moradia',          'Moradia & Casa',                         'expense', NULL, '#0f766e', 'home', 1),
  ('cat-grp-alimentacao',      'Alimentação & Mercado',                  'expense', NULL, '#16a34a', 'shopping-cart', 1),
  ('cat-grp-transporte',       'Transporte & Carro',                     'expense', NULL, '#4f46e5', 'car', 1),
  ('cat-grp-filhos',           'Filhos / Criança',                       'expense', NULL, '#ec4899', 'baby', 1),
  ('cat-grp-saude',            'Saúde & Farmácia',                       'expense', NULL, '#dc2626', 'heart-pulse', 1),
  ('cat-grp-educacao',         'Educação',                               'expense', NULL, '#7c3aed', 'graduation-cap', 1),
  ('cat-grp-vestuario',        'Vestuário & Cuidados Pessoais',          'expense', NULL, '#db2777', 'shirt', 1),
  ('cat-grp-impostos',         'Impostos & Seguros',                     'expense', NULL, '#b45309', 'shield', 1),
  ('cat-grp-lazer',            'Lazer, Assinaturas & Viagens',           'expense', NULL, '#0891b2', 'sparkles', 1),
  ('cat-grp-outros',           'Presentes, Pet, Investimentos & Outros', 'expense', NULL, '#64748b', 'tag', 1),
  -- Subcategorias
  ('cat-exp-condominio',       'Condomínio',          'expense', 'cat-grp-moradia',     '#0f766e', 'building', 1),
  ('cat-exp-financiamento',    'Financiamento',       'expense', 'cat-grp-moradia',     '#0d9488', 'landmark', 1),
  ('cat-exp-agua',             'Água',                'expense', 'cat-grp-moradia',     '#0284c7', 'droplets', 1),
  ('cat-exp-luz',              'Luz',                 'expense', 'cat-grp-moradia',     '#eab308', 'zap', 1),
  ('cat-exp-internet',         'Internet',            'expense', 'cat-grp-moradia',     '#2563eb', 'wifi', 1),
  ('cat-exp-telefone',         'Telefone',            'expense', 'cat-grp-moradia',     '#0ea5e9', 'phone', 1),
  ('cat-exp-manutencao',       'Manutenção (casa)',   'expense', 'cat-grp-moradia',     '#ca8a04', 'wrench', 1),
  ('cat-exp-mercado',          'Mercado',             'expense', 'cat-grp-alimentacao', '#16a34a', 'shopping-cart', 1),
  ('cat-exp-alimentacao',      'Alimentação',         'expense', 'cat-grp-alimentacao', '#ea580c', 'utensils', 1),
  ('cat-exp-delivery',         'Delivery',            'expense', 'cat-grp-alimentacao', '#f97316', 'shopping-bag', 1),
  ('cat-exp-transporte',       'Transporte',          'expense', 'cat-grp-transporte',  '#4f46e5', 'car', 1),
  ('cat-exp-combustivel',      'Combustível',         'expense', 'cat-grp-transporte',  '#6366f1', 'fuel', 1),
  ('cat-exp-manutencao-carro', 'Manutenção (carro)',  'expense', 'cat-grp-transporte',  '#4338ca', 'wrench', 1),
  ('cat-exp-mensalidade',      'Mensalidade',         'expense', 'cat-grp-filhos',      '#ec4899', 'graduation-cap', 1),
  ('cat-exp-fraldas',          'Fraldas',             'expense', 'cat-grp-filhos',      '#f472b6', 'baby', 1),
  ('cat-exp-roupas-infantis',  'Roupas infantis',     'expense', 'cat-grp-filhos',      '#db2777', 'shirt', 1),
  ('cat-exp-calcados-infantis','Calçados infantis',   'expense', 'cat-grp-filhos',      '#be185d', 'footprints', 1),
  ('cat-exp-brinquedos',       'Brinquedos',          'expense', 'cat-grp-filhos',      '#e879f9', 'gift', 1),
  ('cat-exp-festinhas',        'Festinhas',           'expense', 'cat-grp-filhos',      '#d946ef', 'cake', 1),
  ('cat-exp-saude',            'Saúde',               'expense', 'cat-grp-saude',       '#dc2626', 'heart-pulse', 1),
  ('cat-exp-farmacia',         'Farmácia',            'expense', 'cat-grp-saude',       '#e11d48', 'pill', 1),
  ('cat-exp-educacao',         'Educação',            'expense', 'cat-grp-educacao',    '#7c3aed', 'graduation-cap', 1),
  ('cat-exp-roupas',           'Roupas',              'expense', 'cat-grp-vestuario',   '#db2777', 'shirt', 1),
  ('cat-exp-calcados',         'Calçados',            'expense', 'cat-grp-vestuario',   '#be185d', 'footprints', 1),
  ('cat-exp-salao',            'Salão',               'expense', 'cat-grp-vestuario',   '#a21caf', 'scissors', 1),
  ('cat-exp-cosmeticos',       'Cosméticos',          'expense', 'cat-grp-vestuario',   '#c026d3', 'sparkles', 1),
  ('cat-exp-iptu',             'IPTU',                'expense', 'cat-grp-impostos',    '#b45309', 'file-text', 1),
  ('cat-exp-ipva',             'IPVA',                'expense', 'cat-grp-impostos',    '#d97706', 'car', 1),
  ('cat-exp-licenciamento',    'Licenciamento',       'expense', 'cat-grp-impostos',    '#92400e', 'file-check', 1),
  ('cat-exp-seguro',           'Seguro',              'expense', 'cat-grp-impostos',    '#78350f', 'shield', 1),
  ('cat-exp-lazer',            'Lazer',               'expense', 'cat-grp-lazer',       '#0891b2', 'sparkles', 1),
  ('cat-exp-viagens',          'Viagens',             'expense', 'cat-grp-lazer',       '#0284c7', 'plane', 1),
  ('cat-exp-assinaturas',      'Assinaturas',         'expense', 'cat-grp-lazer',       '#0e7490', 'repeat', 1),
  ('cat-exp-presentes',        'Presentes',           'expense', 'cat-grp-outros',      '#ec4899', 'gift', 1),
  ('cat-exp-doacoes',          'Doações',             'expense', 'cat-grp-outros',      '#10b981', 'heart', 1),
  ('cat-exp-pet',              'Pet',                 'expense', 'cat-grp-outros',      '#f59e0b', 'paw-print', 1),
  ('cat-exp-investimentos',    'Investimentos',       'expense', 'cat-grp-outros',      '#15803d', 'trending-up', 1),
  ('cat-exp-reserva',          'Reserva',             'expense', 'cat-grp-outros',      '#0d9488', 'piggy-bank', 1),
  ('cat-exp-outros',           'Outras Despesas',     'expense', 'cat-grp-outros',      '#64748b', 'tag', 1),
  -- Proventos (Receitas)
  ('cat-inc-salario',          'Salário',             'income',  NULL, '#15803d', 'wallet', 1),
  ('cat-inc-freela',           'Renda Extra / Freela','income',  NULL, '#0d9488', 'briefcase', 1),
  ('cat-inc-beneficios',       'Benefícios & Vales',  'income',  NULL, '#2563eb', 'gift', 1),
  ('cat-inc-invest',           'Rendimentos',         'income',  NULL, '#7c3aed', 'trending-up', 1),
  ('cat-inc-outros',           'Outras Receitas',     'income',  NULL, '#64748b', 'plus-circle', 1);

INSERT IGNORE INTO families (id, name) VALUES ('fam-default', 'Nossa Família');

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('family_name', 'Nossa Família'),
  ('currency', 'BRL'),
  ('default_split_mode', 'proportional'),
  ('ics_feed_token', 'casaplan-feed-inicial-troque-em-configuracoes');

-- ==============================================================================
-- FASE 2: FAMILY OS (Casa & Rotina, Inteligência Financeira, Cofre/Saúde, Pontos)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS shopping_items (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(160) NOT NULL,
  quantity VARCHAR(60) DEFAULT '1 un',
  category VARCHAR(60) NOT NULL DEFAULT 'Mercado',
  estimated_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_checked TINYINT(1) NOT NULL DEFAULT 0,
  added_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_shop_family (family_id),
  CONSTRAINT fk_shop_user FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_plans (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  day_of_week TINYINT NOT NULL,
  meal_type ENUM('lunch', 'dinner') NOT NULL DEFAULT 'lunch',
  title VARCHAR(180) NOT NULL,
  ingredients TEXT NULL,
  updated_by CHAR(36) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_meal_family_slot (family_id, day_of_week, meal_type),
  CONSTRAINT fk_meal_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS family_notes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  content TEXT NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#fef08a',
  is_pinned TINYINT(1) NOT NULL DEFAULT 1,
  author_id CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notes_family (family_id),
  CONSTRAINT fk_notes_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS useful_contacts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(140) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Casa',
  phone VARCHAR(60) NOT NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_contacts_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS savings_goals (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(160) NOT NULL,
  target_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  current_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  target_date DATE NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_goals_family (family_id),
  CONSTRAINT fk_goals_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS goal_contributions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  goal_id CHAR(36) NOT NULL,
  member_id CHAR(36) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  note VARCHAR(200) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_contrib_goal FOREIGN KEY (goal_id) REFERENCES savings_goals(id) ON DELETE CASCADE,
  CONSTRAINT fk_contrib_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS category_budgets (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  category_id CHAR(36) NOT NULL,
  monthly_limit DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_budget_family_cat (family_id, category_id),
  INDEX idx_budget_cat (category_id),
  CONSTRAINT fk_budget_cat FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vault_documents (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(180) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Documento',
  file_url VARCHAR(500) NULL,
  notes TEXT NULL,
  warranty_expiry DATE NULL,
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  is_protected TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vault_family (family_id),
  CONSTRAINT fk_vault_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS maintenance_items (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  asset_name VARCHAR(140) NOT NULL,
  asset_type ENUM('vehicle', 'home', 'appliance') NOT NULL DEFAULT 'vehicle',
  service_title VARCHAR(180) NOT NULL,
  last_done_date DATE NULL,
  next_due_date DATE NULL,
  current_km INT NULL,
  next_due_km INT NULL,
  estimated_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_maint_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_records (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  subject_name VARCHAR(120) NOT NULL,
  subject_type ENUM('member', 'pet') NOT NULL DEFAULT 'member',
  record_type ENUM('vaccine', 'medication', 'exam', 'appointment') NOT NULL DEFAULT 'vaccine',
  title VARCHAR(180) NOT NULL,
  schedule_info VARCHAR(160) NULL,
  record_date DATE NULL,
  next_due_date DATE NULL,
  provider_name VARCHAR(140) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_hrec_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS family_rewards (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(160) NOT NULL,
  points_cost INT NOT NULL DEFAULT 50,
  allowance_value DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rewards_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reward_redemptions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  reward_id CHAR(36) NOT NULL,
  member_id CHAR(36) NOT NULL,
  points_spent INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_redemp_reward FOREIGN KEY (reward_id) REFERENCES family_rewards(id) ON DELETE CASCADE,
  CONSTRAINT fk_redemp_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS member_points_log (
  id CHAR(36) NOT NULL PRIMARY KEY,
  member_id CHAR(36) NOT NULL,
  points INT NOT NULL,
  reason VARCHAR(200) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pts_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- FASE 3: GESTÃO ESCOLAR COMPLETA PARA AS CRIANÇAS
-- ==============================================================================

CREATE TABLE IF NOT EXISTS students (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(120) NOT NULL,
  school_name VARCHAR(160) NULL,
  grade_level VARCHAR(80) NULL,
  shift ENUM('morning', 'afternoon', 'full_time') NOT NULL DEFAULT 'morning',
  teacher_name VARCHAR(120) NULL,
  school_phone VARCHAR(60) NULL,
  portal_url VARCHAR(300) NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#7c3aed',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_students_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS school_schedule (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  day_of_week TINYINT NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NULL,
  subject VARCHAR(120) NOT NULL,
  activity_type ENUM('class', 'extra') NOT NULL DEFAULT 'class',
  bring_items VARCHAR(200) NULL,
  location VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sched_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS school_assignments (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  title VARCHAR(180) NOT NULL,
  assignment_type ENUM('homework', 'exam', 'project', 'event') NOT NULL DEFAULT 'homework',
  due_date DATE NOT NULL,
  status ENUM('pending', 'studying', 'done') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_school_assign_due (due_date),
  CONSTRAINT fk_assign_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS school_grades (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  term VARCHAR(40) NOT NULL DEFAULT '1º Bimestre',
  score DECIMAL(5,2) NOT NULL,
  max_score DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  notes VARCHAR(200) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_grades_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS school_supplies (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  item_name VARCHAR(160) NOT NULL,
  quantity VARCHAR(40) DEFAULT '1 un',
  category VARCHAR(60) NOT NULL DEFAULT 'Material',
  is_acquired TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_supplies_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- FASE 4: PREMIUM OURO (Emergência, Aniversários, Wishlists, Viagens & Malas)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS emergency_profiles (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  member_name VARCHAR(120) NOT NULL,
  blood_type VARCHAR(10) NULL,
  allergies VARCHAR(255) NULL,
  doctor_name VARCHAR(120) NULL,
  health_plan_name VARCHAR(120) NULL,
  health_plan_number VARCHAR(100) NULL,
  emergency_medications VARCHAR(255) NULL,
  emergency_contact_name VARCHAR(120) NULL,
  emergency_contact_phone VARCHAR(60) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_emerg_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS special_dates (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(160) NOT NULL,
  person_name VARCHAR(120) NULL,
  event_date DATE NOT NULL,
  category ENUM('birthday', 'anniversary', 'holiday', 'other') NOT NULL DEFAULT 'birthday',
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sdates_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wishlist_items (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  member_name VARCHAR(120) NOT NULL,
  title VARCHAR(180) NOT NULL,
  estimated_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  link_url VARCHAR(500) NULL,
  priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  is_fulfilled TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wishlist_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trips (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(160) NOT NULL,
  destination VARCHAR(160) NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  template_type ENUM('beach', 'cold', 'weekend', 'custom') NOT NULL DEFAULT 'custom',
  hotel_info VARCHAR(255) NULL,
  transport_info VARCHAR(255) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_trips_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trip_packing_items (
  id CHAR(36) NOT NULL PRIMARY KEY,
  trip_id CHAR(36) NOT NULL,
  person_name VARCHAR(100) NOT NULL DEFAULT 'Família',
  item_name VARCHAR(160) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Roupas',
  is_packed TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pack_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO families (id, name) VALUES ('fam-default', 'Nossa Família');

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('weather_city', 'São Paulo'),
  ('weather_lat', '-23.5505'),
  ('weather_lon', '-46.6333'),
  ('home_address', ''),
  ('home_reference', '');

-- ==============================================================================
-- FASE 5: NÍVEL DIAMANTE (Patrimônio, Receitas, Enquetes, PIN Parental)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS bank_accounts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(140) NOT NULL,
  account_type ENUM('checking', 'savings', 'investment', 'cash', 'asset') NOT NULL DEFAULT 'checking',
  institution VARCHAR(120) NULL,
  balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bank_family (family_id),
  CONSTRAINT fk_bank_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recipes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(180) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Prato Principal',
  prep_time VARCHAR(40) NULL,
  servings VARCHAR(40) NULL,
  ingredients TEXT NOT NULL,
  instructions TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_recipes_family (family_id),
  CONSTRAINT fk_recipe_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS family_polls (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  question VARCHAR(220) NOT NULL,
  options JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_polls_family (family_id),
  CONSTRAINT fk_poll_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO families (id, name) VALUES ('fam-default', 'Nossa Família');

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('parental_pin', '');

-- ==============================================================================
-- FASE 6: BOT DE WHATSAPP INTELIGENTE (CONTATO DA CASA)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_contacts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  phone VARCHAR(40) NOT NULL,
  label VARCHAR(120) NOT NULL,
  member_id CHAR(36) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wa_family_phone (family_id, phone),
  CONSTRAINT fk_wa_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS whatsapp_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  phone VARCHAR(40) NOT NULL,
  sender_name VARCHAR(120) NULL,
  incoming_text TEXT NOT NULL,
  reply_text TEXT NOT NULL,
  action_taken VARCHAR(80) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_walogs_family (family_id),
  INDEX idx_wa_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO families (id, name) VALUES ('fam-default', 'Nossa Família');

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('whatsapp_bot_enabled', '0'),
  ('whatsapp_allow_self_chat', '1'),
  ('gemini_api_key', '');

-- ==============================================================================
-- FASE 7: DIÁRIO DE FEBRE & REMÉDIOS
-- ==============================================================================

CREATE TABLE IF NOT EXISTS fever_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  patient_name VARCHAR(120) NOT NULL,
  measured_at DATETIME NOT NULL,
  temperature DECIMAL(4,1) NULL,
  medication_name VARCHAR(140) NULL,
  medication_dose VARCHAR(80) NULL,
  interval_hours INT NULL,
  next_dose_at DATETIME NULL,
  symptoms VARCHAR(255) NULL,
  notes TEXT NULL,
  whatsapp_notified TINYINT(1) NOT NULL DEFAULT 0,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fever_family (family_id),
  INDEX idx_fever_patient_time (patient_name, measured_at),
  CONSTRAINT fk_fever_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- FASE 8: MODO ROTINA GUIADA & PAZ EM CASA
-- ==============================================================================

CREATE TABLE IF NOT EXISTS laundry_cycles (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  label VARCHAR(120) NOT NULL DEFAULT 'Roupas na Máquina',
  started_at DATETIME NOT NULL,
  ready_at DATETIME NOT NULL,
  status ENUM('washing', 'waiting_hang', 'done') NOT NULL DEFAULT 'washing',
  whatsapp_notified TINYINT(1) NOT NULL DEFAULT 0,
  started_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_laundry_family (family_id),
  CONSTRAINT fk_laundry_user FOREIGN KEY (started_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO families (id, name) VALUES ('fam-default', 'Nossa Família');

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('weekly_spending_limit', '600');

-- ==============================================================================
-- FASE 9: GESTOR DE CARTEIRA DE VACINAÇÃO (PNI / MINISTÉRIO DA SAÚDE)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS vaccine_profiles (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(120) NOT NULL,
  birth_date DATE NOT NULL,
  sex ENUM('F', 'M', 'O') NULL DEFAULT NULL,
  cns_sus VARCHAR(40) NULL,
  blood_type VARCHAR(10) NULL,
  pediatrician_name VARCHAR(120) NULL,
  allergies VARCHAR(255) NULL,
  chronic_conditions TEXT NULL,
  surgeries_history TEXT NULL,
  family_history TEXT NULL,
  avatar_color VARCHAR(20) NOT NULL DEFAULT '#0d9488',
  profile_type ENUM('child', 'adult', 'pet') NOT NULL DEFAULT 'child',
  species VARCHAR(40) NULL,
  breed VARCHAR(80) NULL,
  is_neutered TINYINT(1) NULL DEFAULT NULL,
  microchip VARCHAR(80) NULL,
  health_plan VARCHAR(120) NULL,
  health_plan_card VARCHAR(80) NULL,
  emergency_contact VARCHAR(160) NULL,
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vac_profiles_family (family_id),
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

-- ==============================================================================
-- FASE 10: ECOSSISTEMA PROATIVO (CRESCIMENTO, FARMACINHA, REEMBOLSOS, IRPF,
--          PROVISÃO ANUAL, ITENS FIXOS DA CASA & AGENDADOR PROATIVO)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS child_growth_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  profile_id CHAR(36) NULL,
  child_name VARCHAR(120) NOT NULL,
  measured_date DATE NOT NULL,
  weight_kg DECIMAL(5,2) NULL,
  height_cm DECIMAL(5,1) NULL,
  head_cm DECIMAL(4,1) NULL,
  waist_cm DECIMAL(5,1) NULL,
  body_fat_pct DECIMAL(4,1) NULL,
  notes TEXT NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_growth_family (family_id),
  INDEX idx_growth_child_date (child_name, measured_date),
  CONSTRAINT fk_growth_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_growth_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS medicine_cabinet (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(150) NOT NULL,
  active_ingredient VARCHAR(150) NULL,
  form_type VARCHAR(60) NOT NULL DEFAULT 'Xarope',
  concentration_value DECIMAL(10,2) NULL,
  concentration_unit VARCHAR(16) NULL,
  concentration_volume DECIMAL(10,2) NULL,
  quantity_label VARCHAR(80) NULL,
  expiry_date DATE NULL,
  location_hint VARCHAR(120) NULL,
  for_who VARCHAR(80) NOT NULL DEFAULT 'Família',
  is_low_stock TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cabinet_family (family_id),
  INDEX idx_cabinet_expiry (expiry_date),
  CONSTRAINT fk_cabinet_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_reimbursements (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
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
  INDEX idx_reimb_family (family_id),
  INDEX idx_reimb_status_date (status, service_date),
  CONSTRAINT fk_reimb_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS annual_provisions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(150) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Imposto / Taxa',
  estimated_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  due_month TINYINT NOT NULL DEFAULT 1,
  saved_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(255) NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_prov_family (family_id),
  CONSTRAINT fk_provision_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pantry_staples (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(120) NOT NULL,
  quantity VARCHAR(50) NOT NULL DEFAULT '1 un',
  category VARCHAR(60) NOT NULL DEFAULT 'Mercado',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pantry_family_name (family_id, name)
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

INSERT IGNORE INTO families (id, name) VALUES ('fam-default', 'Nossa Família');

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('proactive_morning_enabled', '1'),
  ('proactive_morning_time', '07:30'),
  ('proactive_alerts_enabled', '1'),
  ('proactive_last_morning_date', ''),
  ('proactive_last_alerts_date', ''),
  ('auto_backup_enabled', '1'),
  ('auto_backup_last_date', ''),
  ('finance_default_split', 'proportional');

-- ==============================================================================
-- FASE 11: HUB PESSOAL DE SAÚDE POR MEMBRO (LINHA DO TEMPO, EXAMES/LAUDOS,
--          MEDICAÇÕES/DOSES/TRATAMENTOS, SINAIS VITAIS & CHECK-UPS)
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
  symptom_category VARCHAR(40) NULL,
  measured_at DATETIME NOT NULL,
  systolic INT NULL,
  diastolic INT NULL,
  heart_rate INT NULL,
  spo2 INT NULL,
  glucose_mgdl INT NULL,
  weight_kg DECIMAL(5,2) NULL,
  pain_or_symptom VARCHAR(160) NULL,
  clinical_details JSON NULL,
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

CREATE TABLE IF NOT EXISTS health_body_goals (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  height_cm DECIMAL(5,1) NULL,
  goal_type ENUM('lose', 'gain', 'maintain') NOT NULL DEFAULT 'maintain',
  start_weight_kg DECIMAL(5,2) NULL,
  target_weight_kg DECIMAL(5,2) NULL,
  target_date DATE NULL,
  weekly_workout_goal INT NOT NULL DEFAULT 3,
  weekly_minutes_goal INT NOT NULL DEFAULT 150,
  notes VARCHAR(255) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_body_goal_profile (profile_id),
  CONSTRAINT fk_body_goal_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_workouts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  workout_date DATE NOT NULL,
  activity_type VARCHAR(60) NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 30,
  intensity ENUM('light', 'moderate', 'vigorous') NOT NULL DEFAULT 'moderate',
  distance_km DECIMAL(6,2) NULL,
  calories_kcal INT NULL,
  notes VARCHAR(255) NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workouts_profile_date (profile_id, workout_date),
  CONSTRAINT fk_workouts_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_workouts_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- FASE 17: OPEN FINANCE BRASIL (MEU PLUGGY GRATUITO POR MEMBRO DA FAMÍLIA)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS openfinance_credentials (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  member_id CHAR(36) NOT NULL,
  provider VARCHAR(30) NOT NULL DEFAULT 'pluggy',
  label VARCHAR(120) NULL,
  client_id VARCHAR(255) NOT NULL,
  client_secret TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_openfinance_cred_member (member_id, provider),
  CONSTRAINT fk_of_cred_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS openfinance_connections (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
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
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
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

-- ==============================================================================
-- FASE 18: USUÁRIO DEDICADO TABLET DA CASA + PAREAMENTO POR CÓDIGO DE 6 DÍGITOS
-- ==============================================================================

CREATE TABLE IF NOT EXISTS tablet_pairing_codes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  code VARCHAR(12) NOT NULL UNIQUE,
  tablet_user_id CHAR(36) NOT NULL,
  created_by CHAR(36) NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pair_family (family_id),
  INDEX idx_tablet_pair_expires (expires_at),
  CONSTRAINT fk_pair_tablet_user FOREIGN KEY (tablet_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pair_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- FASE 19: ROTINAS & HÁBITOS POR MEMBRO DA FAMÍLIA (HORÁRIOS + CONSISTÊNCIA)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS member_routines (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  member_id CHAR(36) NULL,
  person_name VARCHAR(100) NOT NULL,
  title VARCHAR(160) NOT NULL,
  kind ENUM('routine', 'habit') NOT NULL DEFAULT 'routine',
  scheduled_time CHAR(5) NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'Rotina',
  days_of_week VARCHAR(30) NOT NULL DEFAULT '0,1,2,3,4,5,6',
  weekly_goal INT NOT NULL DEFAULT 7,
  color VARCHAR(20) NOT NULL DEFAULT '#0d9488',
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_routines_family (family_id),
  INDEX idx_routines_person (person_name, is_active),
  INDEX idx_routines_time (scheduled_time),
  CONSTRAINT fk_routines_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_routines_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS member_routine_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  routine_id CHAR(36) NOT NULL,
  log_date DATE NOT NULL,
  completed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_by CHAR(36) NULL,
  UNIQUE KEY uq_routine_log_day (routine_id, log_date),
  INDEX idx_routine_logs_date (log_date),
  CONSTRAINT fk_rlog_routine FOREIGN KEY (routine_id) REFERENCES member_routines(id) ON DELETE CASCADE,
  CONSTRAINT fk_rlog_user FOREIGN KEY (completed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 62. Agendas Externas Compartilhadas (.ics — Google Calendar, Apple, Outlook)
CREATE TABLE IF NOT EXISTS external_calendars (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(120) NOT NULL,
  ics_url VARCHAR(1000) NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#2563eb',
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  owner_id CHAR(36) NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  last_sync_at DATETIME NULL,
  last_error VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ext_cal_family (family_id),
  CONSTRAINT fk_ext_cal_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 63. Manutenção: Orçamentos Comparativos
CREATE TABLE IF NOT EXISTS maintenance_quotes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  scope ENUM('home', 'vehicle') NOT NULL DEFAULT 'home',
  service_group VARCHAR(140) NOT NULL,
  provider_name VARCHAR(120) NOT NULL,
  provider_phone VARCHAR(40) NULL,
  description VARCHAR(255) NULL,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  delivery_deadline VARCHAR(80) NULL,
  payment_terms VARCHAR(100) NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  attachment_url VARCHAR(500) NULL,
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_mquotes_family (family_id, service_group)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 64. Manutenção: Lista de Pequenos Reparos da Casa
CREATE TABLE IF NOT EXISTS home_repairs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  title VARCHAR(180) NOT NULL,
  location_area VARCHAR(80) NOT NULL DEFAULT 'Casa',
  priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  status ENUM('open', 'waiting_parts', 'done') NOT NULL DEFAULT 'open',
  assigned_provider VARCHAR(120) NULL,
  estimated_cost DECIMAL(12,2) NULL,
  notes TEXT NULL,
  completed_at DATETIME NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_repairs_family (family_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 65. Manutenção: Inventário de Bens & Eletrodomésticos
CREATE TABLE IF NOT EXISTS home_assets (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
  name VARCHAR(140) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Eletrodoméstico',
  brand_model VARCHAR(140) NULL,
  voltage ENUM('110V', '220V', 'Bivolt', 'N/A') NOT NULL DEFAULT 'Bivolt',
  serial_number VARCHAR(100) NULL,
  location_room VARCHAR(80) NULL,
  purchase_date DATE NULL,
  purchase_price DECIMAL(12,2) NULL,
  warranty_until DATE NULL,
  notes TEXT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_assets_family (family_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 66. Segurança SaaS: Tokens de Recuperação de Senha
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  family_id CHAR(36) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pwd_reset_hash (token_hash),
  INDEX idx_pwd_reset_user (user_id, expires_at),
  CONSTRAINT fk_pwd_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 67. Produto SaaS (Fase B): Convites por Link Único & Aceite LGPD
CREATE TABLE IF NOT EXISTS family_invites (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NULL,
  role ENUM('admin', 'member') NOT NULL DEFAULT 'member',
  relationship VARCHAR(60) NULL,
  created_by CHAR(36) NULL,
  expires_at DATETIME NOT NULL,
  accepted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_family_invites_hash (token_hash),
  INDEX idx_family_invites_family (family_id, expires_at),
  CONSTRAINT fk_family_invites_family FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 68. Monetização SaaS (Fase C): Histórico de Assinaturas & Eventos MercadoPago
CREATE TABLE IF NOT EXISTS subscription_events (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL,
  source ENUM('system', 'mercadopago', 'super_admin') NOT NULL DEFAULT 'system',
  event_type VARCHAR(80) NOT NULL,
  plan_code VARCHAR(32) NULL,
  status VARCHAR(32) NULL,
  payload JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sub_events_family (family_id, created_at),
  CONSTRAINT fk_sub_events_family FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 69. Notificações Web Push nativas no PWA
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  endpoint VARCHAR(512) NOT NULL,
  p256dh VARCHAR(255) NOT NULL,
  auth VARCHAR(255) NOT NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_push_endpoint (endpoint(255)),
  INDEX idx_push_family (family_id, user_id),
  CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 70. Cadastro Dedicado de Veículos da Família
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
