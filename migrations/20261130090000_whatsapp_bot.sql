-- ==============================================================================
-- Migração Fase 6: Bot de WhatsApp Inteligente (Contato da Casa)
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
