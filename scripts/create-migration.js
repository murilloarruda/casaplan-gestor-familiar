import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const migrationsDir = path.join(rootDir, 'migrations');

async function createMigration() {
  const rawArgs = process.argv.slice(2);
  const nameArg = rawArgs.join('_').trim();

  if (!nameArg) {
    console.error('❌ Erro: Por favor, informe um nome para a migração.');
    console.error('Exemplo de uso: npm run migrate:create adicionar_telefone_profiles');
    process.exit(1);
  }

  // Sanitiza para manter apenas caracteres alfanuméricos, underlines e hifens
  const sanitizedName = nameArg.toLowerCase().replace(/[^a-z0-9_-]/g, '_');

  // Gera o timestamp YYYYMMDDHHMMSS
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  const fileName = `${timestamp}_${sanitizedName}.sql`;
  const filePath = path.join(migrationsDir, fileName);

  await fs.mkdir(migrationsDir, { recursive: true });

  const template = `-- ==============================================================================
-- Migração: ${fileName}
-- Criado em: ${now.toISOString()}
-- Descrição: ${nameArg}
-- ==============================================================================
--
-- Dica de Ouro para Produção:
-- 1. Ao adicionar colunas, use valores padrão (DEFAULT) ou permita NULL:
--    ALTER TABLE profiles ADD COLUMN phone VARCHAR(20) DEFAULT NULL;
--
-- 2. Ao criar tabelas, use CREATE TABLE IF NOT EXISTS:
--    CREATE TABLE IF NOT EXISTS nova_tabela (
--      id VARCHAR(36) PRIMARY KEY,
--      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
--    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--
-- 3. Evite DROP COLUMN ou DROP TABLE sem planejamento prévio de backup!
-- ==============================================================================

`;

  await fs.writeFile(filePath, template, 'utf8');

  console.log(`\n======================================================`);
  console.log(`🎉 Nova migração criada com sucesso!`);
  console.log(`📁 Arquivo: migrations/${fileName}`);
  console.log(`======================================================\n`);
}

createMigration().catch((err) => {
  console.error('❌ Erro ao criar arquivo de migração:', err);
  process.exit(1);
});
