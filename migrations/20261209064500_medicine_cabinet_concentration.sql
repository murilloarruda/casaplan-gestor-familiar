-- ==============================================================================
-- FARMACINHA DE CASA: CAMPOS ESTRUTURADOS DE CONCENTRAÇÃO (VALOR, UNIDADE, VOLUME)
-- ==============================================================================

ALTER TABLE medicine_cabinet ADD COLUMN concentration_value DECIMAL(10,2) NULL AFTER form_type;
ALTER TABLE medicine_cabinet ADD COLUMN concentration_unit VARCHAR(16) NULL AFTER concentration_value;
ALTER TABLE medicine_cabinet ADD COLUMN concentration_volume DECIMAL(10,2) NULL AFTER concentration_unit;
