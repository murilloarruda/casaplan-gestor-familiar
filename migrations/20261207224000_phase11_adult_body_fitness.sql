-- ==============================================================================
-- FASE 11.2: CORPO, IMC, METAS DE PESO & ATIVIDADE FÍSICA (ADULTOS / PERFIS)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS health_body_goals (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  height_cm DECIMAL(5,1) NULL,
  goal_type ENUM('lose', 'gain', 'maintain') NOT NULL DEFAULT 'maintain',
  start_weight_kg DECIMAL(5,2) NULL,
  target_weight_kg DECIMAL(5,2) NULL,
  target_date DATE NULL,
  weekly_workout_goal INT NOT NULL DEFAULT 3,
  weekly_minutes_goal INT NOT NULL DEFAULT 150,
  notes VARCHAR(255) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_body_goal_profile (profile_id),
  CONSTRAINT fk_body_goal_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS health_workouts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  profile_id CHAR(36) NOT NULL,
  workout_date DATE NOT NULL,
  activity_type VARCHAR(60) NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 30,
  intensity ENUM('light', 'moderate', 'vigorous') NOT NULL DEFAULT 'moderate',
  distance_km DECIMAL(6,2) NULL,
  calories_kcal INT NULL,
  notes VARCHAR(255) NULL,
  recorded_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workouts_profile_date (profile_id, workout_date),
  CONSTRAINT fk_workouts_profile FOREIGN KEY (profile_id) REFERENCES vaccine_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_workouts_recorder FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE child_growth_logs ADD COLUMN waist_cm DECIMAL(5,1) NULL AFTER head_cm;
ALTER TABLE child_growth_logs ADD COLUMN body_fat_pct DECIMAL(4,1) NULL AFTER waist_cm;
