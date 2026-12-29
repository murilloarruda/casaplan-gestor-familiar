-- ============================================================================
-- Migração: Hub Manutenção (Orçamentos Comparativos, Pequenos Reparos e Inventário)
-- ============================================================================

CREATE TABLE IF NOT EXISTS maintenance_quotes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  family_id CHAR(36) NOT NULL DEFAULT 'fam-default',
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
