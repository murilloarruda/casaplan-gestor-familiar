-- ============================================================================
-- Migração: Agendas Externas Compartilhadas via .ics (Google Calendar, etc.)
-- ============================================================================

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

ALTER TABLE calendar_events
  ADD COLUMN external_calendar_id CHAR(36) NULL,
  ADD COLUMN external_uid VARCHAR(255) NULL,
  ADD INDEX idx_events_external (external_calendar_id, external_uid);
