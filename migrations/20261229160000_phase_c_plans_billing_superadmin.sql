-- Fase C (Monetização SaaS): Planos, Trial, Limites, MercadoPago e Super-Admin
ALTER TABLE families
  ADD COLUMN IF NOT EXISTS plan_code ENUM('free', 'casa', 'casa_pro') NOT NULL DEFAULT 'casa_pro',
  ADD COLUMN IF NOT EXISTS subscription_status ENUM('trialing', 'active', 'past_due', 'canceled', 'lifetime') NOT NULL DEFAULT 'trialing',
  ADD COLUMN IF NOT EXISTS trial_ends_at DATETIME NULL,
  ADD COLUMN IF NOT EXISTS current_period_end DATETIME NULL,
  ADD COLUMN IF NOT EXISTS storage_limit_mb INT NOT NULL DEFAULT 2048,
  ADD COLUMN IF NOT EXISTS mp_preapproval_id VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS mp_payer_email VARCHAR(160) NULL;

-- Garante que a família principal do proprietário tenha plano vitalício sem expiração
UPDATE families
SET plan_code = 'casa_pro', subscription_status = 'lifetime', storage_limit_mb = 5120
WHERE id = 'fam-default';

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
