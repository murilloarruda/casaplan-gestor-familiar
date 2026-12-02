-- ==============================================================================
-- Migração Fase 8: Modo Rotina Guiada & Paz em Casa
-- Ciclo da Roupa | Semáforo Semanal | Captura Rápida de Documentos Médicos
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
