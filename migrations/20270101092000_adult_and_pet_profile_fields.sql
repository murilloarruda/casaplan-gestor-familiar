-- Campos clínicos estruturados para Adulto (comorbidades, cirurgias, histórico familiar) e Pet (espécie, raça, castração, microchip)
ALTER TABLE vaccine_profiles
  ADD COLUMN chronic_conditions TEXT NULL AFTER allergies,
  ADD COLUMN surgeries_history TEXT NULL AFTER chronic_conditions,
  ADD COLUMN family_history TEXT NULL AFTER surgeries_history,
  ADD COLUMN species VARCHAR(40) NULL AFTER profile_type,
  ADD COLUMN breed VARCHAR(80) NULL AFTER species,
  ADD COLUMN is_neutered TINYINT(1) NULL DEFAULT NULL AFTER breed,
  ADD COLUMN microchip VARCHAR(80) NULL AFTER is_neutered;
