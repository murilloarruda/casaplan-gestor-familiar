-- ==============================================================================
-- Migração Fase 2: CasaPlan Family OS
-- Casa & Rotina | Inteligência Financeira | Cofre/Garagem/Saúde | Engajamento
-- ==============================================================================

-- 1. Lista de Compras Compartilhada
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

-- 2. Cardápio Semanal da Família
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

-- 3. Mural de Recados (Post-its no Tablet)
CREATE TABLE IF NOT EXISTS family_notes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  content TEXT NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#fef08a',
  is_pinned TINYINT(1) NOT NULL DEFAULT 1,
  author_id CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notes_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Contatos Úteis da Casa
CREATE TABLE IF NOT EXISTS useful_contacts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Casa',
  phone VARCHAR(60) NOT NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Metas & Cofrinhos Familiares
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

-- 6. Orçamento / Teto de Gastos Mensal por Categoria
CREATE TABLE IF NOT EXISTS category_budgets (
  id CHAR(36) NOT NULL PRIMARY KEY,
  category_id CHAR(36) NOT NULL UNIQUE,
  monthly_limit DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_budget_cat FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Cofre de Documentos, Notas Fiscais & Garantias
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

-- 8. Garagem (Veículos) & Manutenção Preventiva da Casa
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

-- 9. Saúde & Pets (Vacinas, Medicações, Exames, Consultas)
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

-- 10. Engajamento: Pontos, Recompensas & Mesada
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
