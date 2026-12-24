import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const migrationsDir = path.join(rootDir, 'migrations');

/**
 * Executa todas as migrações SQL pendentes na pasta /migrations.
 * Pode ser chamado programaticamente pelo server.js ou via CLI (npm run migrate).
 * 
 * @param {import('mysql2/promise').Connection} [customConnection] - Conexão ativa opcional
 * @returns {Promise<{ applied: string[], total: number }>}
 */
export async function runMigrations(customConnection = null) {
  let connection = customConnection;
  let shouldClose = false;

  const dbName = process.env.MYSQL_DATABASE || 'gestao_familiar';

  if (!connection) {
    const dbHost = process.env.MYSQL_HOST || 'localhost';
    const dbPort = parseInt(process.env.MYSQL_PORT || '3306');
    const dbUser = process.env.MYSQL_USER ?? 'root';
    const dbPassword = process.env.MYSQL_PASSWORD ?? '';

    let tempConn;
    try {
      tempConn = await mysql.createConnection({
        host: dbHost,
        port: dbPort,
        user: dbUser,
        password: dbPassword,
        database: dbName,
        multipleStatements: true
      });
    } catch (e) {
      if (e.errno === 1049 || e.code === 'ER_BAD_DB_ERROR') {
        tempConn = await mysql.createConnection({
          host: dbHost,
          port: dbPort,
          user: dbUser,
          password: dbPassword,
          multipleStatements: true
        });
        await tempConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
        await tempConn.query(`USE \`${dbName}\``);
      } else {
        throw e;
      }
    }
    connection = tempConn;
    shouldClose = true;
  }

  try {
    // 0. Se o banco estiver vazio (primeiro deploy na VPS), aplica o schema base consolidado primeiro
    const [baseTables] = await connection.query(`SHOW TABLES LIKE 'users'`);
    if (baseTables.length === 0) {
      const schemaPath = path.join(rootDir, 'supabase', 'schema.sql');
      console.log(`[MIGRATIONS] 📦 Banco '${dbName}' vazio. Aplicando supabase/schema.sql inicial...`);
      const schemaSql = await fs.readFile(schemaPath, 'utf8');
      await connection.query(schemaSql);
      console.log(`[MIGRATIONS] ✅ Schema inicial aplicado com sucesso!`);
    }

    // 1. Garante que a tabela de controle _schema_migrations existe
    await connection.query(`
      CREATE TABLE IF NOT EXISTS _schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        version VARCHAR(255) NOT NULL UNIQUE,
        applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 2. Garante que a pasta de migrações existe
    await fs.mkdir(migrationsDir, { recursive: true });

    // 3. Lê todos os arquivos .sql ordenados alfabeticamente
    const allFiles = await fs.readdir(migrationsDir);
    const sqlFiles = allFiles.filter(f => f.endsWith('.sql')).sort();

    // 4. Busca migrações já aplicadas
    const [rows] = await connection.query(`SELECT version FROM _schema_migrations`);
    const appliedVersions = new Set(rows.map(r => r.version));

    // 5. Filtra quais migrações ainda estão pendentes
    const pending = sqlFiles.filter(file => !appliedVersions.has(file));

    if (pending.length === 0) {
      console.log(`[MIGRATIONS] ✅ Nenhuma migração pendente. Banco de dados [${dbName}] está 100% atualizado.`);
      return { applied: [], total: sqlFiles.length };
    }

    console.log(`[MIGRATIONS] 🚀 Encontrada(s) ${pending.length} migração(ões) pendente(s) para aplicar em [${dbName}]:`);
    const appliedNow = [];

    for (const file of pending) {
      console.log(`[MIGRATIONS] ⏳ Executando: ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sqlContent = await fs.readFile(filePath, 'utf8');

      // Executa instrução por instrução para garantir idempotência total mesmo após schema.sql consolidado
      if (sqlContent.trim().length > 0) {
        const statements = sqlContent
          .split(/;\s*(?:\r?\n|$)/)
          .map((s) => s.trim())
          .filter((s) => {
            if (!s) return false;
            const withoutComments = s
              .split(/\r?\n/)
              .filter((line) => !line.trim().startsWith('--'))
              .join('\n')
              .trim();
            return withoutComments.length > 0;
          });

        for (const stmt of statements) {
          try {
            await connection.query(stmt);
          } catch (queryErr) {
            // Tratamento idempotente: tabela (1050), coluna (1060), índice (1061), PK múltipla (1068), drop inexistente (1091)
            if ([1050, 1060, 1061, 1068, 1091].includes(queryErr.errno)) {
              console.warn(`[MIGRATIONS] ⚠️ Aviso idempotente em ${file} (${queryErr.code}): elemento já atualizado.`);
            } else {
              throw queryErr;
            }
          }
        }
      }

      // Registra a migração como aplicada
      await connection.query(
        `INSERT IGNORE INTO _schema_migrations (version) VALUES (?)`,
        [file]
      );

      console.log(`[MIGRATIONS] ✅ Sucesso: ${file}`);
      appliedNow.push(file);
    }

    console.log(`[MIGRATIONS] 🏁 Todas as ${appliedNow.length} migrações foram concluídas com sucesso!`);
    return { applied: appliedNow, total: sqlFiles.length };
  } catch (err) {
    console.error(`[MIGRATIONS-ERRO] ❌ Falha crítica ao executar migrações:`, err.message);
    throw err;
  } finally {
    if (shouldClose && connection) {
      await connection.end();
    }
  }
}

// Execução direta via terminal: `node scripts/migrate.js`
if (process.argv[1] === __filename) {
  console.log('[MIGRATIONS] Iniciando processo manual de migração...');
  runMigrations()
    .then((result) => {
      console.log(`[MIGRATIONS] Finalizado. (${result.applied.length} aplicadas)`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('[MIGRATIONS] Abortado com erro:', err.message || err);
      process.exit(1);
    });
}
