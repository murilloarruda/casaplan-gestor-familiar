-- Fase B (Produto SaaS): Termos LGPD e Convites por Link Único
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS terms_accepted_at DATETIME NULL;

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
