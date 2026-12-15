-- ==============================================================================
-- FASE 18: USUÁRIO DEDICADO TABLET DA CASA + PAREAMENTO POR CÓDIGO DE 6 DÍGITOS
-- ==============================================================================

ALTER TABLE users
  MODIFY COLUMN role ENUM('admin', 'member', 'tablet') NOT NULL DEFAULT 'member';

CREATE TABLE IF NOT EXISTS tablet_pairing_codes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  code VARCHAR(12) NOT NULL UNIQUE,
  tablet_user_id CHAR(36) NOT NULL,
  created_by CHAR(36) NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tablet_pair_expires (expires_at),
  CONSTRAINT fk_pair_tablet_user FOREIGN KEY (tablet_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pair_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
