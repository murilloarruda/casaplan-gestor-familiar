-- ==============================================================================
-- ROTINAS & HÁBITOS PRIVADOS (VISIBILIDADE 'family' | 'private')
-- ==============================================================================

ALTER TABLE member_routines
  ADD COLUMN visibility ENUM('family', 'private') NOT NULL DEFAULT 'family' AFTER color;
