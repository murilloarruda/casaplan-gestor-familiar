-- ==============================================================================
-- FASE 19: ROTINAS & HÁBITOS POR MEMBRO DA FAMÍLIA (HORÁRIOS + CONSISTÊNCIA)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS member_routines (
  id CHAR(36) NOT NULL PRIMARY KEY,
  member_id CHAR(36) NULL,
  person_name VARCHAR(100) NOT NULL,
  title VARCHAR(160) NOT NULL,
  scheduled_time CHAR(5) NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'Rotina',
  days_of_week VARCHAR(30) NOT NULL DEFAULT '0,1,2,3,4,5,6',
  color VARCHAR(20) NOT NULL DEFAULT '#0d9488',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_routines_person (person_name, is_active),
  INDEX idx_routines_time (scheduled_time),
  CONSTRAINT fk_routines_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_routines_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS member_routine_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  routine_id CHAR(36) NOT NULL,
  log_date DATE NOT NULL,
  completed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_by CHAR(36) NULL,
  UNIQUE KEY uq_routine_log_day (routine_id, log_date),
  INDEX idx_routine_logs_date (log_date),
  CONSTRAINT fk_rlog_routine FOREIGN KEY (routine_id) REFERENCES member_routines(id) ON DELETE CASCADE,
  CONSTRAINT fk_rlog_user FOREIGN KEY (completed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
