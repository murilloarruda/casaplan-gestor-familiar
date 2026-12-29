-- Separação conceitual entre Rotina Diária (horário) e Hábitos & Metas (consistência)
ALTER TABLE member_routines
  ADD COLUMN IF NOT EXISTS kind ENUM('routine', 'habit') NOT NULL DEFAULT 'routine' AFTER title,
  ADD COLUMN IF NOT EXISTS weekly_goal INT NOT NULL DEFAULT 7 AFTER days_of_week;

-- Itens existentes sem horário fixo passam a ser Hábitos; itens com horário seguem como Rotina
UPDATE member_routines
SET kind = 'habit'
WHERE scheduled_time IS NULL OR scheduled_time = '';
