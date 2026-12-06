-- ==============================================================================
-- CasaPlan — Gestor Familiar
-- Schema Consolidado MySQL (Banco dedicado: gestao_familiar)
-- ==============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 1. Usuários / Membros da Família
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'member') NOT NULL DEFAULT 'member',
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
  name VARCHAR(80) NOT NULL,
  type ENUM('expense', 'income') NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#64748b',
  icon VARCHAR(40) NOT NULL DEFAULT 'tag',
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Cartões de Crédito
CREATE TABLE IF NOT EXISTS credit_cards (
  id CHAR(36) NOT NULL PRIMARY KEY,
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
  CONSTRAINT fk_cards_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Projetos Familiares
CREATE TABLE IF NOT EXISTS projects (
  id CHAR(36) NOT NULL PRIMARY KEY,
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
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  INDEX idx_tasks_status_due (status, due_date),
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Calendário de Compromissos (+ Integração Google Calendar)
CREATE TABLE IF NOT EXISTS calendar_events (
  id CHAR(36) NOT NULL PRIMARY KEY,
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
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_events_range (start_at, end_at),
  CONSTRAINT fk_events_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Configurações da Família
CREATE TABLE IF NOT EXISTS family_settings (
  setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
  setting_value TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ==============================================================================
-- SEEDS INICIAIS (Idempotentes)
-- ==============================================================================
INSERT IGNORE INTO categories (id, name, type, color, icon, is_default) VALUES
  ('cat-exp-moradia',     'Moradia & Aluguel',     'expense', '#0f766e', 'home', 1),
  ('cat-exp-contas',      'Água, Luz & Internet',  'expense', '#0284c7', 'zap', 1),
  ('cat-exp-mercado',     'Supermercado',          'expense', '#16a34a', 'shopping-cart', 1),
  ('cat-exp-alimentacao', 'Alimentação & Lanches', 'expense', '#ea580c', 'utensils', 1),
  ('cat-exp-transporte',  'Transporte & Carro',    'expense', '#4f46e5', 'car', 1),
  ('cat-exp-saude',       'Saúde & Farmácia',      'expense', '#dc2626', 'heart-pulse', 1),
  ('cat-exp-educacao',    'Educação & Cursos',     'expense', '#7c3aed', 'graduation-cap', 1),
  ('cat-exp-lazer',       'Lazer & Viagens',       'expense', '#db2777', 'sparkles', 1),
  ('cat-exp-assinaturas', 'Assinaturas & Apps',    'expense', '#0891b2', 'repeat', 1),
  ('cat-exp-manutencao',  'Manutenção da Casa',    'expense', '#ca8a04', 'wrench', 1),
  ('cat-exp-outros',      'Outras Despesas',       'expense', '#64748b', 'tag', 1),
  ('cat-inc-salario',     'Salário',               'income',  '#15803d', 'wallet', 1),
  ('cat-inc-freela',      'Renda Extra / Freela',  'income',  '#0d9488', 'briefcase', 1),
  ('cat-inc-beneficios',  'Benefícios & Vales',    'income',  '#2563eb', 'gift', 1),
  ('cat-inc-invest',      'Rendimentos',           'income',  '#7c3aed', 'trending-up', 1),
  ('cat-inc-outros',      'Outras Receitas',       'income',  '#64748b', 'plus-circle', 1);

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
  name VARCHAR(160) NOT NULL,
  quantity VARCHAR(60) DEFAULT '1 un',
  category VARCHAR(60) NOT NULL DEFAULT 'Mercado',
  estimated_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_checked TINYINT(1) NOT NULL DEFAULT 0,
  added_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_shop_user FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_plans (
  id CHAR(36) NOT NULL PRIMARY KEY,
  day_of_week TINYINT NOT NULL,
  meal_type ENUM('lunch', 'dinner') NOT NULL DEFAULT 'lunch',
  title VARCHAR(180) NOT NULL,
  ingredients TEXT NULL,
  updated_by CHAR(36) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_meal_slot (day_of_week, meal_type),
  CONSTRAINT fk_meal_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS family_notes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  content TEXT NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#fef08a',
  is_pinned TINYINT(1) NOT NULL DEFAULT 1,
  author_id CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notes_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS useful_contacts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Casa',
  phone VARCHAR(60) NOT NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS savings_goals (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  target_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  current_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  target_date DATE NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#0f766e',
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  category_id CHAR(36) NOT NULL UNIQUE,
  monthly_limit DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_budget_cat FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vault_documents (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Documento',
  file_url VARCHAR(500) NULL,
  notes TEXT NULL,
  warranty_expiry DATE NULL,
  owner_id CHAR(36) NOT NULL,
  visibility ENUM('family', 'private') NOT NULL DEFAULT 'family',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_vault_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS maintenance_items (
  id CHAR(36) NOT NULL PRIMARY KEY,
  asset_name VARCHAR(140) NOT NULL,
  asset_type ENUM('vehicle', 'home', 'appliance') NOT NULL DEFAULT 'vehicle',
  service_title VARCHAR(180) NOT NULL,
  last_done_date DATE NULL,
  next_due_date DATE NULL,
  current_km INT NULL,
  next_due_km INT NULL,
  estimated_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_records (
  id CHAR(36) NOT NULL PRIMARY KEY,
  subject_name VARCHAR(120) NOT NULL,
  subject_type ENUM('member', 'pet') NOT NULL DEFAULT 'member',
  record_type ENUM('vaccine', 'medication', 'exam', 'appointment') NOT NULL DEFAULT 'vaccine',
  title VARCHAR(180) NOT NULL,
  schedule_info VARCHAR(160) NULL,
  record_date DATE NULL,
  next_due_date DATE NULL,
  provider_name VARCHAR(140) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS family_rewards (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  points_cost INT NOT NULL DEFAULT 50,
  allowance_value DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
  name VARCHAR(120) NOT NULL,
  school_name VARCHAR(160) NULL,
  grade_level VARCHAR(80) NULL,
  shift ENUM('morning', 'afternoon', 'full_time') NOT NULL DEFAULT 'morning',
  teacher_name VARCHAR(120) NULL,
  school_phone VARCHAR(60) NULL,
  portal_url VARCHAR(300) NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#7c3aed',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
  member_name VARCHAR(120) NOT NULL,
  blood_type VARCHAR(10) NULL,
  allergies VARCHAR(255) NULL,
  health_plan_name VARCHAR(120) NULL,
  health_plan_number VARCHAR(100) NULL,
  emergency_medications VARCHAR(255) NULL,
  emergency_contact_name VARCHAR(120) NULL,
  emergency_contact_phone VARCHAR(60) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS special_dates (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  person_name VARCHAR(120) NULL,
  event_date DATE NOT NULL,
  category ENUM('birthday', 'anniversary', 'holiday', 'other') NOT NULL DEFAULT 'birthday',
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wishlist_items (
  id CHAR(36) NOT NULL PRIMARY KEY,
  member_name VARCHAR(120) NOT NULL,
  title VARCHAR(180) NOT NULL,
  estimated_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  link_url VARCHAR(500) NULL,
  priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  is_fulfilled TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trips (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  destination VARCHAR(160) NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  template_type ENUM('beach', 'cold', 'weekend', 'custom') NOT NULL DEFAULT 'custom',
  hotel_info VARCHAR(255) NULL,
  transport_info VARCHAR(255) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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

-- ==============================================================================
-- FASE 6: BOT DE WHATSAPP INTELIGENTE (CONTATO DA CASA)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_contacts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  phone VARCHAR(40) NOT NULL UNIQUE,
  label VARCHAR(120) NOT NULL,
  member_id CHAR(36) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wa_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS whatsapp_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  phone VARCHAR(40) NOT NULL,
  sender_name VARCHAR(120) NULL,
  incoming_text TEXT NOT NULL,
  reply_text TEXT NOT NULL,
  action_taken VARCHAR(80) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wa_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('whatsapp_bot_enabled', '0'),
  ('whatsapp_allow_self_chat', '1'),
  ('gemini_api_key', '');

-- ==============================================================================
-- FASE 7: DIÁRIO DE FEBRE & REMÉDIOS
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

-- ==============================================================================
-- FASE 8: MODO ROTINA GUIADA & PAZ EM CASA
-- ==============================================================================

CREATE TABLE IF NOT EXISTS laundry_cycles (
  id CHAR(36) NOT NULL PRIMARY KEY,
  label VARCHAR(120) NOT NULL DEFAULT 'Roupas na Máquina',
  started_at DATETIME NOT NULL,
  ready_at DATETIME NOT NULL,
  status ENUM('washing', 'waiting_hang', 'done') NOT NULL DEFAULT 'washing',
  whatsapp_notified TINYINT(1) NOT NULL DEFAULT 0,
  started_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_laundry_user FOREIGN KEY (started_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('weekly_spending_limit', '600');

-- ==============================================================================
-- FASE 9: GESTOR DE CARTEIRA DE VACINAÇÃO (PNI / MINISTÉRIO DA SAÚDE)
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
