-- Proteção individual de documentos do Arquivo por PIN da família
ALTER TABLE vault_documents
  ADD COLUMN is_protected TINYINT(1) NOT NULL DEFAULT 0 AFTER visibility;
