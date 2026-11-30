-- ==============================================================================
-- Migração Fase 4: CasaPlan PREMIUM OURO
-- Emergência | Aniversários & Wishlists | Viagens & Malas | Clima & Endereço
-- ==============================================================================

-- 1. Cartão de Emergência da Família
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

-- 2. Aniversários & Datas Especiais
CREATE TABLE IF NOT EXISTS special_dates (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  person_name VARCHAR(120) NULL,
  event_date DATE NOT NULL,
  category ENUM('birthday', 'anniversary', 'holiday', 'other') NOT NULL DEFAULT 'birthday',
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Lista de Desejos (Wishlists)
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

-- 4. Modo Viagem & Checklist de Malas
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

-- Configurações padrão de Clima e Endereço da Casa
INSERT IGNORE INTO family_settings (setting_key, setting_value) VALUES
  ('weather_city', 'São Paulo'),
  ('weather_lat', '-23.5505'),
  ('weather_lon', '-46.6333'),
  ('home_address', ''),
  ('home_reference', '');
