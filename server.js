import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import multer from 'multer';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import nodemailer from 'nodemailer';
import { createRequire } from 'module';
import { runMigrations } from './scripts/migrate.js';
import { registerWeatherRoutes, clearWeatherCache } from './server/routes/weather.js';
import { registerAlexaRoutes } from './server/routes/alexa.js';
import { registerJarvisRoutes } from './server/routes/jarvis.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Confia no proxy reverso (Nginx) para rate-limit e cookies Secure em produção
app.set('trust proxy', 1);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const PORT = parseInt(process.env.PORT || '8086', 10);
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:8085';

function getPublicBaseUrl(req) {
  const configured = (process.env.FRONTEND_URL || '').trim().replace(/\/$/, '');
  const isPlaceholder = !configured || configured.includes('seudominio.com.br') || configured.includes('localhost');
  if (!isPlaceholder) return configured;

  const host = req?.headers?.['x-forwarded-host'] || req?.get?.('host');
  if (host && !String(host).includes('localhost') && !String(host).includes('127.0.0.1')) {
    const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
    return `${String(proto).split(',')[0].trim()}://${String(host).split(',')[0].trim()}`;
  }
  return configured || 'http://localhost:8085';
}

if (IS_PRODUCTION && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24)) {
  console.error('❌ ERRO FATAL DE SEGURANÇA: Defina JWT_SECRET (mínimo 24 caracteres) no .env de produção.');
  process.exit(1);
}
if (IS_PRODUCTION && (!process.env.ENCRYPTION_SECRET || process.env.ENCRYPTION_SECRET.length < 24)) {
  console.error('❌ ERRO FATAL DE SEGURANÇA: Defina ENCRYPTION_SECRET (mínimo 24 caracteres) no .env de produção.');
  process.exit(1);
}

const JWT_SECRET = process.env.JWT_SECRET || 'casaplan_gestor_familiar_jwt_secret_2026';

const ALLOWED_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : (IS_PRODUCTION ? [FRONTEND_URL] : null);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  })
);
app.use(
  cors({
    origin: ALLOWED_ORIGINS || true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));

// Rate limit global para proteger toda a API contra abuso e scraping
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições em sequência. Aguarde alguns instantes e tente novamente.' },
});
app.use('/api', apiLimiter);

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

const uploadsDir = path.join(__dirname, 'public', 'uploads');

function sanitizeFamilySegment(familyId) {
  return String(familyId || 'fam-default').replace(/[^a-zA-Z0-9_-]/g, '') || 'fam-default';
}

function parseCookies(req) {
  const raw = req.headers?.cookie;
  if (!raw) return {};
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(req, res, token, maxAgeSeconds = 30 * 24 * 60 * 60) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || FRONTEND_URL.startsWith('https://');
  const parts = [
    `casaplan_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (IS_PRODUCTION && isHttps) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'casaplan_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

// Servir uploads de forma isolada por família (somente usuário autenticado da própria família)
app.get('/uploads/:familyId/:filename', async (req, res) => {
  try {
    const header = req.headers.authorization;
    const cookies = parseCookies(req);
    const token =
      (header && header.startsWith('Bearer ') ? header.slice(7).trim() : null) ||
      cookies.casaplan_session ||
      (typeof req.query.token === 'string' ? req.query.token.trim() : null);

    if (!token) {
      return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
    }

    const reqFamily = sanitizeFamilySegment(req.params.familyId);
    const userFamily = sanitizeFamilySegment(decoded.family_id || 'fam-default');
    if (reqFamily !== userFamily) {
      return res.status(403).json({ error: 'Acesso negado: arquivo pertence a outra família.' });
    }

    const safeName = path.basename(req.params.filename || '');
    if (!safeName || safeName === '.' || safeName === '..') {
      return res.status(400).json({ error: 'Nome de arquivo inválido.' });
    }

    const filePath = path.join(uploadsDir, reqFamily, safeName);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
    return res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'Arquivo não encontrado.' });
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Rate limit leve para rotas de autenticação
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { error: 'Muitas tentativas de acesso. Tente novamente em alguns minutos.' },
});

const ALLOWED_UPLOAD_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt']);
const BLOCKED_MIME_PREFIXES = ['text/html', 'image/svg+xml', 'application/javascript', 'text/javascript', 'application/x-msdownload'];

// Configuração do Multer para uploads locais seguros e isolados por família
const storage = multer.diskStorage({
  destination: async (req, _file, cb) => {
    const familyDir = path.join(uploadsDir, sanitizeFamilySegment(req.familyId));
    await fs.mkdir(familyDir, { recursive: true });
    cb(null, familyDir);
  },
  filename: (_req, file, cb) => {
    const rawExt = (path.extname(file.originalname) || '').toLowerCase();
    const safeExt = ALLOWED_UPLOAD_EXTS.has(rawExt) ? rawExt : '.bin';
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = (path.extname(file.originalname) || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (BLOCKED_MIME_PREFIXES.some((b) => mime.startsWith(b)) || ['.html', '.htm', '.svg', '.js', '.mjs', '.php', '.exe', '.bat', '.sh'].includes(ext)) {
      return cb(new Error('Tipo de arquivo não permitido por segurança. Envie imagens (JPG/PNG/WebP) ou PDF.'));
    }
    if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
      return cb(new Error('Formato inválido. Formatos aceitos: JPG, PNG, WebP, PDF, Office ou TXT.'));
    }
    cb(null, true);
  },
});

// Criptografia simétrica AES-256-GCM para segredos sensíveis em repouso (ex: Pluggy client_secret)
const SECRET_ENC_KEY = crypto
  .createHash('sha256')
  .update(process.env.ENCRYPTION_SECRET || `${JWT_SECRET}::casaplan_vault_aes256`)
  .digest();

function encryptSecret(plainText) {
  if (!plainText) return '';
  const str = String(plainText);
  if (str.startsWith('enc:v1:')) return str;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SECRET_ENC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(storedText) {
  if (!storedText) return '';
  const str = String(storedText);
  if (!str.startsWith('enc:v1:')) return str; // retrocompatível com registros anteriores
  try {
    const [, , ivHex, tagHex, dataHex] = str.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', SECRET_ENC_KEY, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

// ==============================================================================
// 1. POOL MYSQL & INICIALIZAÇÃO
// ==============================================================================
let pool;

async function initDb() {
  const dbName = process.env.MYSQL_DATABASE || 'gestao_familiar';
  const dbHost = process.env.MYSQL_HOST || 'localhost';
  const dbPort = parseInt(process.env.MYSQL_PORT || '3306', 10);
  const dbUser = process.env.MYSQL_USER ?? 'root';
  const dbPassword = process.env.MYSQL_PASSWORD ?? '';

  let connection;
  try {
    connection = await mysql.createConnection({
      host: dbHost,
      port: dbPort,
      user: dbUser,
      password: dbPassword,
      database: dbName,
      multipleStatements: true,
    });
    console.log(`[DB] Conectado ao banco '${dbName}'.`);
  } catch (err) {
    if (err.errno === 1049 || err.code === 'ER_BAD_DB_ERROR') {
      console.log(`[DB] Banco '${dbName}' não existe. Criando automaticamente...`);
      const rootConn = await mysql.createConnection({
        host: dbHost,
        port: dbPort,
        user: dbUser,
        password: dbPassword,
        multipleStatements: true,
      });
      await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      await rootConn.query(`USE \`${dbName}\``);
      connection = rootConn;
    } else {
      console.error(`[DB] Erro ao conectar no MySQL (${dbHost}:${dbPort}):`, err.message);
      throw err;
    }
  }

  const [tables] = await connection.query(`SHOW TABLES LIKE 'users'`);
  if (tables.length === 0) {
    console.log('[DB] Inicializando schema consolidado (supabase/schema.sql)...');
    const schemaPath = path.join(__dirname, 'supabase', 'schema.sql');
    const schemaSql = await fs.readFile(schemaPath, 'utf8');
    await connection.query(schemaSql);
    console.log('[DB] Schema inicializado com sucesso!');
  }

  try {
    await runMigrations(connection);
  } catch (migErr) {
    console.warn('[MIGRATIONS] Aviso:', migErr.message || migErr);
  }

  // Garante token seguro para o feed ICS e para o Webhook WhatsApp na família padrão
  const [tokenRows] = await connection.query(
    `SELECT setting_value FROM family_settings WHERE family_id = 'fam-default' AND setting_key = 'ics_feed_token'`
  ).catch(() => [[]]);
  if (!tokenRows.length || tokenRows[0].setting_value === 'casaplan-feed-inicial-troque-em-configuracoes') {
    const newToken = crypto.randomBytes(24).toString('hex');
    await connection.query(
      `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES ('fam-default', 'ics_feed_token', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [newToken]
    ).catch(() => {});
  }
  const [waSecRows] = await connection.query(
    `SELECT setting_value FROM family_settings WHERE family_id = 'fam-default' AND setting_key = 'whatsapp_webhook_token'`
  ).catch(() => [[]]);
  if (!waSecRows.length || !waSecRows[0].setting_value) {
    await connection.query(
      `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES ('fam-default', 'whatsapp_webhook_token', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [crypto.randomBytes(20).toString('hex')]
    ).catch(() => {});
  }

  await connection.end();

  pool = mysql.createPool({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: dbName,
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true,
  });
}

// ==============================================================================
// 2. HELPERS & MIDDLEWARE DE AUTENTICAÇÃO
// ==============================================================================
function uuid() {
  return crypto.randomUUID();
}

function parseJsonSafe(val, fallback = []) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function formatDateOnly(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMonths(dateStr, months) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1 + months, d);
  // Evita pular mês quando dia > último dia do mês destino (ex: 31 jan -> 28 fev)
  const expectedMonth = (m - 1 + months) % 12;
  const normalizedExpected = expectedMonth < 0 ? expectedMonth + 12 : expectedMonth;
  if (target.getMonth() !== normalizedExpected) {
    target.setDate(0);
  }
  return formatDateOnly(target);
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return formatDateOnly(dt);
}

function computeInvoiceMonth(purchaseDateStr, closingDay) {
  const [y, m, d] = purchaseDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  if (d > closingDay) {
    dt.setMonth(dt.getMonth() + 1);
  }
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function canUserSee(record, userId, ownerField = 'owner_id') {
  if (!record) return false;
  if (record.visibility === 'family') return true;
  if (record[ownerField] === userId) return true;
  if (record.assigned_to && record.assigned_to === userId) return true;
  if (record.paid_by_id && record.paid_by_id === userId) return true;
  if (record.visibility === 'selected') {
    const shared = parseJsonSafe(record.shared_with || record.participants, []);
    if (Array.isArray(shared) && shared.includes(userId)) return true;
  }
  return false;
}

function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token de autenticação ausente.' });
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.familyId = decoded.family_id || 'fam-default';
    req.isAdmin = decoded.role === 'admin';
    next();
  } catch {
    return res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.isAdmin) {
    return res.status(403).json({ error: 'Apenas administradores da família podem realizar esta ação.' });
  }
  next();
}

// Protege dados financeiros, patrimoniais e do Cofre contra acesso direto pelo token do Tablet sem PIN validado
function requireSensitiveAccess(req, res, next) {
  if (req.userRole !== 'tablet') return next();
  const pinToken = req.headers['x-pin-token'];
  if (!pinToken || typeof pinToken !== 'string') {
    return res.status(403).json({ error: 'Área protegida por PIN Parental no Tablet.', code: 'PIN_REQUIRED' });
  }
  try {
    const decoded = jwt.verify(pinToken, JWT_SECRET);
    if (decoded?.pinVerified && (decoded.family_id || 'fam-default') === req.familyId) {
      return next();
    }
  } catch {
    // token inválido ou expirado
  }
  return res.status(403).json({ error: 'Sessão de PIN expirada ou inválida. Digite o PIN de 4 dígitos.', code: 'PIN_REQUIRED' });
}

function signPinToken(req) {
  return jwt.sign(
    { userId: req.userId, family_id: req.familyId, pinVerified: true },
    JWT_SECRET,
    { expiresIn: '10m' }
  );
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, family_id: user.family_id || 'fam-default' },
    JWT_SECRET,
    { expiresIn: user.role === 'tablet' ? '365d' : '30d' }
  );
}

const PLAN_CATALOG = {
  free: {
    code: 'free',
    name: 'Grátis',
    priceBrl: 0,
    maxAdults: 2,
    storageLimitMb: 50,
    allowTablet: false,
    allowOpenFinance: false,
    features: [
      'Até 2 adultos na casa',
      'Tarefas, Lista de Compras e Calendário',
      '50 MB para anexos e comprovantes',
    ],
  },
  casa: {
    code: 'casa',
    name: 'Plano Casa',
    priceBrl: 19.9,
    maxAdults: 6,
    storageLimitMb: 512,
    allowTablet: true,
    allowOpenFinance: false,
    features: [
      'Até 6 adultos + crianças e pets ilimitados',
      'Modo Tablet da Casa + PIN de proteção',
      'Finanças, Rateio Justo, Saúde, Vacinas e Cofre',
      '512 MB para exames, laudos e documentos',
    ],
  },
  casa_pro: {
    code: 'casa_pro',
    name: 'Casa Pro',
    priceBrl: 34.9,
    maxAdults: 50,
    storageLimitMb: 2048,
    allowTablet: true,
    allowOpenFinance: true,
    features: [
      'Tudo do Plano Casa sem limite prático de membros',
      'Open Finance Brasil (Meu Pluggy) integrado',
      '2 GB para documentos, exames e anexos',
      'Prioridade em novos recursos',
    ],
  },
};

function isSuperAdminEmail(email) {
  if (!email) return false;
  const raw = (process.env.SUPER_ADMIN_EMAILS || '').trim();
  if (!raw) return false;
  const list = raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(String(email).trim().toLowerCase());
}

async function requireSuperAdmin(req, res, next) {
  try {
    const [[me]] = await pool.query(`SELECT email FROM users WHERE id = ? LIMIT 1`, [req.userId]);
    if (!me || !isSuperAdminEmail(me.email)) {
      return res.status(403).json({ error: 'Acesso restrito ao operador Super-Admin do SaaS.' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function getFamilyStorageBytes(familyId) {
  const dir = path.join(uploadsDir, sanitizeFamilySegment(familyId));
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    let total = 0;
    for (const ent of entries) {
      if (ent.isFile()) {
        const st = await fs.stat(path.join(dir, ent.name)).catch(() => null);
        if (st) total += st.size;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

async function getFamilyPlanContext(familyId) {
  const [[fam]] = await pool.query(
    `SELECT id, name, plan_code, subscription_status, trial_ends_at, current_period_end, storage_limit_mb
     FROM families WHERE id = ? LIMIT 1`,
    [familyId]
  ).catch(() => [[]]);

  const rawPlan = fam?.plan_code || 'casa_pro';
  const status = fam?.subscription_status || (familyId === 'fam-default' ? 'lifetime' : 'trialing');
  const trialExpired =
    status === 'trialing' && fam?.trial_ends_at && new Date(fam.trial_ends_at).getTime() < Date.now();
  const isBlocked = status === 'canceled' || status === 'past_due' || trialExpired;
  const effectiveCode = isBlocked ? 'free' : (PLAN_CATALOG[rawPlan] ? rawPlan : 'casa_pro');
  const plan = PLAN_CATALOG[effectiveCode];
  const storageLimitMb = Number(fam?.storage_limit_mb || plan.storageLimitMb);

  return {
    family: fam || { id: familyId, name: 'CasaPlan' },
    rawPlan,
    status,
    trialExpired: Boolean(trialExpired),
    trialEndsAt: fam?.trial_ends_at || null,
    currentPeriodEnd: fam?.current_period_end || null,
    effectiveCode,
    plan,
    storageLimitMb,
    storageLimitBytes: storageLimitMb * 1024 * 1024,
  };
}

function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    family_id: u.family_id || 'fam-default',
    name: u.name,
    email: u.email,
    role: u.role,
    relationship: u.relationship,
    monthly_income: Number(u.monthly_income || 0),
    color: u.color || '#0f766e',
    avatar_url: u.avatar_url || null,
    is_active: Boolean(u.is_active),
    is_super_admin: isSuperAdminEmail(u.email),
    google_connected: Boolean(u.google_access_token || u.google_refresh_token),
    created_at: u.created_at,
  };
}

// ==============================================================================
// 3. ROTAS DE SAÚDE E AUTENTICAÇÃO
// ==============================================================================
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      ok: true,
      app: 'CasaPlan — Gestor Familiar',
      port: PORT,
      db: 'connected',
      uptime_seconds: Math.round(process.uptime()),
    });
  } catch (err) {
    res.status(503).json({
      ok: false,
      app: 'CasaPlan — Gestor Familiar',
      port: PORT,
      db: 'disconnected',
      error: err.message,
    });
  }
});

app.get('/api/auth/status', async (_req, res) => {
  try {
    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM users`);
    res.json({
      hasUsers: Number(countRow.total) > 0,
      familyName: 'CasaPlan',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Criar Nova Família (Multi-Família: cria nova família 100% isolada e conta do Administrador)
app.post('/api/auth/setup', authLimiter, async (req, res) => {
  try {
    const { name, email, password, familyName, relationship, monthly_income, parental_pin, acceptTerms } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Informe nome, e-mail e uma senha com pelo menos 6 caracteres.' });
    }
    if (acceptTerms === false) {
      return res.status(400).json({ error: 'É necessário aceitar os Termos de Uso e a Política de Privacidade.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [[existingEmail]] = await pool.query(`SELECT id FROM users WHERE email = ?`, [normalizedEmail]);
    if (existingEmail) {
      return res.status(409).json({ error: 'Este e-mail já está cadastrado. Faça login ou use outro e-mail.' });
    }

    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM users`);
    const isFirstFamily = Number(countRow.total) === 0;
    const cleanFamilyName = (familyName || 'Nossa Família').trim();
    const newFamilyId = isFirstFamily ? 'fam-default' : uuid();

    const trialEndsAt = isFirstFamily
      ? null
      : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const subStatus = isFirstFamily ? 'lifetime' : 'trialing';
    const limitMb = isFirstFamily ? 5120 : PLAN_CATALOG.casa_pro.storageLimitMb;

    await pool.query(
      `INSERT INTO families (id, name, plan_code, subscription_status, trial_ends_at, storage_limit_mb)
       VALUES (?, ?, 'casa_pro', ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name)`,
      [newFamilyId, cleanFamilyName, subStatus, trialEndsAt, limitMb]
    );

    const id = uuid();
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (id, family_id, name, email, password_hash, role, relationship, monthly_income, color, terms_accepted_at)
       VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, '#0f766e', NOW())`,
      [id, newFamilyId, name.trim(), normalizedEmail, hash, relationship || 'Administrador', Math.max(0, Number(monthly_income || 0))]
    );

    const cleanPin = String(parental_pin || '').replace(/\D/g, '').slice(0, 4);
    const initialSettings = [
      ['family_name', cleanFamilyName],
      ['default_split_mode', 'proportional'],
      ['finance_default_split', 'proportional'],
      ['ics_feed_token', crypto.randomBytes(24).toString('hex')],
      ['whatsapp_webhook_token', crypto.randomBytes(20).toString('hex')],
      ['weekly_spending_limit', '600'],
      ['weather_city', 'São Paulo'],
      ['weather_lat', '-23.5505'],
      ['weather_lon', '-46.6333'],
    ];
    if (cleanPin.length === 4) {
      initialSettings.push(['parental_pin', cleanPin]);
    }
    for (const [sKey, sVal] of initialSettings) {
      await pool.query(
        `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [newFamilyId, sKey, sVal]
      );
    }

    if (!isFirstFamily) {
      const defaultStaples = [
        ['Leite', '2 L', 'Mercado'],
        ['Ovos', '1 dúzia', 'Hortifruti'],
        ['Pão', '1 pct', 'Padaria'],
        ['Café', '1 pct', 'Mercado'],
        ['Arroz', '5 kg', 'Mercado'],
        ['Feijão', '1 kg', 'Mercado'],
        ['Frutas da semana', '1 kit', 'Hortifruti'],
        ['Detergente', '2 un', 'Limpeza'],
      ];
      for (const [stName, stQty, stCat] of defaultStaples) {
        await pool.query(
          `INSERT IGNORE INTO pantry_staples (id, family_id, name, quantity, category) VALUES (?, ?, ?, ?, ?)`,
          [uuid(), newFamilyId, stName, stQty, stCat]
        );
      }
    }

    const [[user]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [id]);
    const token = signToken(user);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: sanitizeUser(user), familyName: cleanFamilyName });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Informe e-mail e senha.' });
    }
    const [[user]] = await pool.query(
      `SELECT * FROM users WHERE email = ? AND is_active = 1`,
      [email.trim().toLowerCase()]
    );
    if (!user) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }
    const token = signToken(user);
    setSessionCookie(req, res, token, user.role === 'tablet' ? 365 * 24 * 60 * 60 : 30 * 24 * 60 * 60);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Gerar código de pareamento de 6 dígitos para conectar o Tablet da Casa (Admin)
app.post('/api/auth/tablet/pair-code', authenticate, requireAdmin, async (req, res) => {
  try {
    const planCtx = await getFamilyPlanContext(req.familyId);
    if (!planCtx.plan.allowTablet) {
      return res.status(403).json({
        error: 'O Modo Tablet da Casa está disponível a partir do Plano Casa. Faça upgrade em Configurações → Plano.',
        code: 'PLAN_UPGRADE_REQUIRED',
      });
    }
    const { tablet_user_id, tablet_name, parental_pin } = req.body || {};

    // Se o adulto informou um PIN de 4 dígitos, já salva/atualiza a proteção do Tablet desta família
    const cleanPin = String(parental_pin || '').replace(/\D/g, '').slice(0, 4);
    if (cleanPin.length === 4) {
      await pool.query(
        `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'parental_pin', ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [req.familyId, cleanPin]
      );
    }

    let tabletUser = null;
    if (tablet_user_id) {
      const [[found]] = await pool.query(
        `SELECT * FROM users WHERE id = ? AND family_id = ? AND role = 'tablet' AND is_active = 1`,
        [tablet_user_id, req.familyId]
      );
      tabletUser = found || null;
    }

    if (!tabletUser) {
      const [[existingTablet]] = await pool.query(
        `SELECT * FROM users WHERE family_id = ? AND role = 'tablet' AND is_active = 1 ORDER BY created_at ASC LIMIT 1`,
        [req.familyId]
      );
      tabletUser = existingTablet || null;
    }

    if (!tabletUser) {
      const newId = uuid();
      const randomPass = crypto.randomBytes(16).toString('hex');
      const hash = await bcrypt.hash(randomPass, 10);
      const email = `tablet.${newId.slice(0, 6)}@casaplan.local`;
      await pool.query(
        `INSERT INTO users (id, family_id, name, email, password_hash, role, relationship, monthly_income, color)
         VALUES (?, ?, ?, ?, ?, 'tablet', 'Tablet da Casa', 0, '#0d9488')`,
        [newId, req.familyId, (tablet_name || 'Tablet da Casa').trim(), email, hash]
      );
      const [[created]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [newId]);
      tabletUser = created;
    }

    // Limpa códigos expirados antigos
    await pool.query(`DELETE FROM tablet_pairing_codes WHERE expires_at < NOW() OR used_at IS NOT NULL`);

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutos
    const expiresMysql = expiresAt.toISOString().slice(0, 19).replace('T', ' ');

    await pool.query(
      `INSERT INTO tablet_pairing_codes (id, family_id, code, tablet_user_id, created_by, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [uuid(), req.familyId, code, tabletUser.id, req.userId, expiresMysql]
    );

    res.status(201).json({
      code,
      formatted_code: `${code.slice(0, 3)}-${code.slice(3)}`,
      expires_at: expiresAt.toISOString(),
      tablet_user: sanitizeUser(tabletUser),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Conectar o Tablet usando código de 6 dígitos (público — tela de login do Tablet)
app.post('/api/auth/tablet/pair', authLimiter, async (req, res) => {
  try {
    const cleanCode = String(req.body?.code || '').replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      return res.status(400).json({ error: 'Digite o código de 6 dígitos gerado pelo Administrador.' });
    }

    const [[row]] = await pool.query(
      `SELECT p.*, u.is_active
       FROM tablet_pairing_codes p
       JOIN users u ON u.id = p.tablet_user_id
       WHERE p.code = ? AND p.used_at IS NULL AND p.expires_at >= NOW() AND u.is_active = 1
       LIMIT 1`,
      [cleanCode]
    );

    if (!row) {
      return res.status(401).json({ error: 'Código inválido ou expirado. Gere um novo código no celular ou computador.' });
    }

    await pool.query(`UPDATE tablet_pairing_codes SET used_at = NOW() WHERE id = ?`, [row.id]);
    const [[tabletUser]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [row.tablet_user_id]);
    const token = signToken(tabletUser);
    setSessionCookie(req, res, token, 365 * 24 * 60 * 60);
    res.json({ token, user: sanitizeUser(tabletUser) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

function createMailTransporter() {
  const host = (process.env.SMTP_HOST || '').trim();
  if (!host) return null;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user ? { user, pass } : undefined,
  });
}

// Solicitar redefinição de senha (SMTP configurável via .env)
app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Informe um e-mail válido.' });
    }

    const genericMsg = 'Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir sua senha.';
    const [[user]] = await pool.query(
      `SELECT id, family_id, name, email, role FROM users WHERE email = ? AND is_active = 1 LIMIT 1`,
      [email]
    );
    if (!user) {
      return res.json({ ok: true, message: genericMsg });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

    await pool.query(`DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL`, [user.id]);
    await pool.query(
      `INSERT INTO password_reset_tokens (id, user_id, family_id, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)`,
      [uuid(), user.id, user.family_id || 'fam-default', tokenHash, expiresAt]
    );

    const resetUrl = `${getPublicBaseUrl(req)}/login?reset=${rawToken}`;
    const transporter = createMailTransporter();
    if (transporter) {
      const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@casaplan.local';
      await transporter.sendMail({
        from,
        to: user.email,
        subject: 'CasaPlan — Redefinição de senha',
        text: `Olá, ${user.name}!\n\nRecebemos uma solicitação para redefinir sua senha no CasaPlan.\nAcesse o link abaixo (válido por 30 minutos):\n\n${resetUrl}\n\nSe você não solicitou, ignore este e-mail.`,
        html: `<p>Olá, <strong>${user.name}</strong>!</p><p>Recebemos uma solicitação para redefinir sua senha no <strong>CasaPlan</strong>.</p><p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#0d9488;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;">Redefinir minha senha</a></p><p style="font-size:12px;color:#64748b;">O link expira em 30 minutos. Se você não fez esta solicitação, ignore este e-mail.</p>`,
      });
    } else {
      console.warn(`[AUTH] SMTP_HOST não configurado. Link de redefinição para ${user.email}: ${resetUrl}`);
    }

    res.json({ ok: true, message: genericMsg });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Concluir redefinição de senha com token
app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');
    if (!token || password.length < 6) {
      return res.status(400).json({ error: 'Token inválido ou senha menor que 6 caracteres.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const [[row]] = await pool.query(
      `SELECT * FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at >= NOW() LIMIT 1`,
      [tokenHash]
    );
    if (!row) {
      return res.status(400).json({ error: 'Link de recuperação inválido ou expirado. Solicite um novo.' });
    }

    const hash = await bcrypt.hash(password, 10);
    await pool.query(`UPDATE users SET password_hash = ? WHERE id = ?`, [hash, row.user_id]);
    await pool.query(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?`, [row.id]);
    res.json({ ok: true, message: 'Senha redefinida com sucesso! Você já pode entrar.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// CONVITES DE FAMÍLIA POR LINK ÚNICO (FASE B)
// ==============================================================================
app.get('/api/invites', authenticate, requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, email, role, relationship, expires_at, accepted_at, created_at
       FROM family_invites
       WHERE family_id = ?
       ORDER BY created_at DESC
       LIMIT 30`,
      [req.familyId]
    );
    res.json({ invites: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/invites', authenticate, requireAdmin, async (req, res) => {
  try {
    const { name, email, role, relationship } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Informe o nome da pessoa convidada.' });
    }
    const cleanRole = role === 'admin' ? 'admin' : 'member';
    const planCtx = await getFamilyPlanContext(req.familyId);
    const [[adultCount]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users WHERE family_id = ? AND role != 'tablet' AND is_active = 1`,
      [req.familyId]
    );
    if (Number(adultCount.total) >= planCtx.plan.maxAdults) {
      return res.status(403).json({
        error: `Seu plano atual (${planCtx.plan.name}) permite até ${planCtx.plan.maxAdults} adultos. Faça upgrade em Configurações → Plano.`,
        code: 'PLAN_UPGRADE_REQUIRED',
      });
    }
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;
    if (cleanEmail) {
      const [[existing]] = await pool.query(`SELECT id FROM users WHERE email = ? LIMIT 1`, [cleanEmail]);
      if (existing) {
        return res.status(409).json({ error: 'Este e-mail já está cadastrado no CasaPlan.' });
      }
    }

    const id = uuid();
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

    await pool.query(
      `INSERT INTO family_invites (id, family_id, token_hash, name, email, role, relationship, created_by, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, tokenHash, String(name).trim(), cleanEmail, cleanRole, (relationship || 'Familiar').trim(), req.userId, expiresAt]
    );

    const inviteUrl = `${getPublicBaseUrl(req)}/login?invite=${rawToken}`;

    if (cleanEmail) {
      const transporter = createMailTransporter();
      if (transporter) {
        const [[fam]] = await pool.query(`SELECT name FROM families WHERE id = ? LIMIT 1`, [req.familyId]).catch(() => [[]]);
        const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@casaplan.local';
        transporter.sendMail({
          from,
          to: cleanEmail,
          subject: `CasaPlan — Convite para entrar na família ${fam?.name || ''}`.trim(),
          text: `Olá, ${String(name).trim()}!\n\nVocê foi convidado para participar da casa "${fam?.name || 'CasaPlan'}".\nAcesse o link abaixo para criar sua senha:\n\n${inviteUrl}\n\nO convite expira em 7 dias.`,
        }).catch(() => {});
      }
    }

    res.status(201).json({ id, inviteUrl, expires_at: expiresAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/invites/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await pool.query(`DELETE FROM family_invites WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/invite/:token', authLimiter, async (req, res) => {
  try {
    const rawToken = String(req.params.token || '').trim();
    if (!rawToken) return res.status(400).json({ error: 'Token de convite inválido.' });
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const [[invite]] = await pool.query(
      `SELECT i.id, i.name, i.email, i.role, i.relationship, i.expires_at, f.name AS family_name
       FROM family_invites i
       JOIN families f ON f.id = i.family_id
       WHERE i.token_hash = ? AND i.accepted_at IS NULL AND i.expires_at >= NOW()
       LIMIT 1`,
      [tokenHash]
    );
    if (!invite) {
      return res.status(404).json({ error: 'Convite inválido, já utilizado ou expirado.' });
    }
    res.json({
      invite: {
        name: invite.name,
        email: invite.email,
        role: invite.role,
        relationship: invite.relationship,
        familyName: invite.family_name,
        expires_at: invite.expires_at,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/accept-invite', authLimiter, async (req, res) => {
  try {
    const { token, name, email, password, monthly_income, acceptTerms } = req.body || {};
    if (!token || !name || !email || !password || String(password).length < 6) {
      return res.status(400).json({ error: 'Preencha nome, e-mail e senha (mínimo 6 caracteres).' });
    }
    if (!acceptTerms) {
      return res.status(400).json({ error: 'É necessário aceitar os Termos de Uso e a Política de Privacidade.' });
    }

    const tokenHash = crypto.createHash('sha256').update(String(token).trim()).digest('hex');
    const [[invite]] = await pool.query(
      `SELECT * FROM family_invites WHERE token_hash = ? AND accepted_at IS NULL AND expires_at >= NOW() LIMIT 1`,
      [tokenHash]
    );
    if (!invite) {
      return res.status(400).json({ error: 'Convite inválido, já utilizado ou expirado.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const [[existingEmail]] = await pool.query(`SELECT id FROM users WHERE email = ? LIMIT 1`, [normalizedEmail]);
    if (existingEmail) {
      return res.status(409).json({ error: 'Este e-mail já está cadastrado. Faça login normalmente.' });
    }

    const userId = uuid();
    const hash = await bcrypt.hash(String(password), 10);
    await pool.query(
      `INSERT INTO users (id, family_id, name, email, password_hash, role, relationship, monthly_income, color, terms_accepted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '#2563eb', NOW())`,
      [
        userId,
        invite.family_id,
        String(name).trim(),
        normalizedEmail,
        hash,
        invite.role === 'admin' ? 'admin' : 'member',
        invite.relationship || 'Familiar',
        Math.max(0, Number(monthly_income || 0)),
      ]
    );
    await pool.query(`UPDATE family_invites SET accepted_at = NOW() WHERE id = ?`, [invite.id]);

    const [[user]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [userId]);
    const [[fam]] = await pool.query(`SELECT name FROM families WHERE id = ?`, [invite.family_id]).catch(() => [[]]);
    const jwtToken = signToken(user);
    setSessionCookie(req, res, jwtToken);
    res.status(201).json({
      token: jwtToken,
      user: sanitizeUser(user),
      familyName: fam?.name || 'Nossa Família',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', authenticate, async (req, res) => {
  try {
    const [[user]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [req.userId]);
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      setSessionCookie(req, res, header.slice(7).trim(), user.role === 'tablet' ? 365 * 24 * 60 * 60 : 30 * 24 * 60 * 60);
    }
    const [[fam]] = await pool.query(`SELECT name FROM families WHERE id = ?`, [user.family_id || 'fam-default']).catch(() => [[]]);
    res.json({ user: sanitizeUser(user), familyName: fam?.name || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/auth/me', authenticate, async (req, res) => {
  try {
    const { name, relationship, monthly_income, color, avatar_url, password } = req.body;
    const fields = [];
    const params = [];

    if (name !== undefined) { fields.push('name = ?'); params.push(name.trim()); }
    if (relationship !== undefined) { fields.push('relationship = ?'); params.push(relationship.trim()); }
    if (monthly_income !== undefined) { fields.push('monthly_income = ?'); params.push(Number(monthly_income || 0)); }
    if (color !== undefined) { fields.push('color = ?'); params.push(color); }
    if (avatar_url !== undefined) { fields.push('avatar_url = ?'); params.push(avatar_url); }
    if (password && password.length >= 6) {
      const hash = await bcrypt.hash(password, 10);
      fields.push('password_hash = ?');
      params.push(hash);
    }

    if (fields.length > 0) {
      params.push(req.userId);
      await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
    }

    const [[user]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [req.userId]);
    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/uploads', authenticate, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Falha ao enviar arquivo.' });
    }
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    try {
      const planCtx = await getFamilyPlanContext(req.familyId);
      const usedBytes = await getFamilyStorageBytes(req.familyId);
      if (usedBytes > planCtx.storageLimitBytes) {
        await fs.unlink(req.file.path).catch(() => {});
        return res.status(403).json({
          error: `Limite de armazenamento do plano (${planCtx.storageLimitMb} MB) atingido. Faça upgrade em Configurações → Plano.`,
          code: 'PLAN_UPGRADE_REQUIRED',
        });
      }
      res.json({ url: `/uploads/${sanitizeFamilySegment(req.familyId)}/${req.file.filename}`, filename: req.file.originalname });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
});

// ==============================================================================
// 4. MEMBROS DA FAMÍLIA
// ==============================================================================
app.get('/api/members', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT * FROM users WHERE family_id = ? ORDER BY role ASC, name ASC`, [req.familyId]);
    res.json({ members: rows.map(sanitizeUser) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/members', authenticate, requireAdmin, async (req, res) => {
  try {
    const { name, email, password, role, relationship, monthly_income, color } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Nome, e-mail e senha (mín. 6 caracteres) são obrigatórios.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const [[existing]] = await pool.query(`SELECT id FROM users WHERE email = ?`, [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'Já existe um membro cadastrado com este e-mail.' });
    }

    const id = uuid();
    const safeRole = role === 'admin' ? 'admin' : role === 'tablet' ? 'tablet' : 'member';
    const planCtx = await getFamilyPlanContext(req.familyId);
    if (safeRole === 'tablet' && !planCtx.plan.allowTablet) {
      return res.status(403).json({
        error: 'O Usuário Tablet está disponível a partir do Plano Casa.',
        code: 'PLAN_UPGRADE_REQUIRED',
      });
    }
    if (safeRole !== 'tablet') {
      const [[adultCount]] = await pool.query(
        `SELECT COUNT(*) AS total FROM users WHERE family_id = ? AND role != 'tablet' AND is_active = 1`,
        [req.familyId]
      );
      if (Number(adultCount.total) >= planCtx.plan.maxAdults) {
        return res.status(403).json({
          error: `Limite de ${planCtx.plan.maxAdults} adultos do plano ${planCtx.plan.name} atingido.`,
          code: 'PLAN_UPGRADE_REQUIRED',
        });
      }
    }
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (id, family_id, name, email, password_hash, role, relationship, monthly_income, color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        name.trim(),
        normalizedEmail,
        hash,
        safeRole,
        relationship || (safeRole === 'tablet' ? 'Tablet da Casa' : 'Membro'),
        safeRole === 'tablet' ? 0 : Number(monthly_income || 0),
        color || '#2563eb',
      ]
    );

    const [[member]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [id]);
    res.status(201).json({ member: sanitizeUser(member) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/members/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { name, role, relationship, monthly_income, color, is_active, password } = req.body;
    const fields = [];
    const params = [];

    if (name !== undefined) { fields.push('name = ?'); params.push(name.trim()); }
    if (role !== undefined) {
      const safeRole = role === 'admin' ? 'admin' : role === 'tablet' ? 'tablet' : 'member';
      fields.push('role = ?');
      params.push(safeRole);
      if (safeRole === 'tablet') {
        fields.push('monthly_income = 0');
      }
    }
    if (relationship !== undefined) { fields.push('relationship = ?'); params.push(relationship); }
    if (monthly_income !== undefined && role !== 'tablet') { fields.push('monthly_income = ?'); params.push(Number(monthly_income || 0)); }
    if (color !== undefined) { fields.push('color = ?'); params.push(color); }
    if (is_active !== undefined) { fields.push('is_active = ?'); params.push(is_active ? 1 : 0); }
    if (password && password.length >= 6) {
      fields.push('password_hash = ?');
      params.push(await bcrypt.hash(password, 10));
    }

    if (fields.length > 0) {
      params.push(req.params.id, req.familyId);
      await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ? AND family_id = ?`, params);
    }

    const [[member]] = await pool.query(`SELECT * FROM users WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!member) return res.status(404).json({ error: 'Membro não encontrado.' });
    res.json({ member: sanitizeUser(member) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/members/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    if (req.params.id === req.userId) {
      return res.status(400).json({ error: 'Você não pode remover o seu próprio acesso.' });
    }
    await pool.query(`DELETE FROM users WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Gerar link de acesso/redefinição de senha para um membro já cadastrado (Admin)
app.post('/api/members/:id/access-link', authenticate, requireAdmin, async (req, res) => {
  try {
    const [[member]] = await pool.query(
      `SELECT id, name, email, role FROM users WHERE id = ? AND family_id = ? AND is_active = 1 LIMIT 1`,
      [req.params.id, req.familyId]
    );
    if (!member) {
      return res.status(404).json({ error: 'Membro não encontrado nesta família.' });
    }
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

    await pool.query(`DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL`, [member.id]);
    await pool.query(
      `INSERT INTO password_reset_tokens (id, user_id, family_id, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)`,
      [uuid(), member.id, req.familyId, tokenHash, expiresAt]
    );

    const accessUrl = `${getPublicBaseUrl(req)}/login?reset=${rawToken}`;
    res.status(201).json({ accessUrl, expires_at: expiresAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 5. CATEGORIAS
// ==============================================================================
app.get('/api/categories', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM categories WHERE family_id IS NULL OR family_id = ? ORDER BY type ASC, (parent_id IS NOT NULL) ASC, name ASC`,
      [req.familyId]
    );
    res.json({ categories: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/categories', authenticate, async (req, res) => {
  try {
    const { name, type, parent_id = null, color, icon } = req.body;
    if (!name || !['expense', 'income'].includes(type)) {
      return res.status(400).json({ error: 'Nome e tipo (expense/income) são obrigatórios.' });
    }
    const id = uuid();
    await pool.query(
      `INSERT INTO categories (id, family_id, name, type, parent_id, color, icon, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      [id, req.familyId, name.trim(), type, parent_id || null, color || '#64748b', icon || 'tag']
    );
    const [[category]] = await pool.query(`SELECT * FROM categories WHERE id = ?`, [id]);
    res.status(201).json({ category });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/categories/:id', authenticate, async (req, res) => {
  try {
    const { name, color, icon, parent_id } = req.body;
    const fields = [];
    const params = [];
    if (name !== undefined && String(name).trim()) {
      fields.push('name = ?');
      params.push(String(name).trim().slice(0, 80));
    }
    if (parent_id !== undefined) {
      fields.push('parent_id = ?');
      params.push(parent_id || null);
    }
    if (color !== undefined) {
      fields.push('color = ?');
      params.push(String(color).trim().slice(0, 20));
    }
    if (icon !== undefined) {
      fields.push('icon = ?');
      params.push(String(icon).trim().slice(0, 40));
    }
    if (fields.length > 0) {
      params.push(req.params.id, req.familyId);
      await pool.query(
        `UPDATE categories SET ${fields.join(', ')} WHERE id = ? AND (family_id = ? OR (is_default = 1 AND ? = 'fam-default'))`,
        [...params, req.familyId]
      );
    }
    const [[category]] = await pool.query(
      `SELECT * FROM categories WHERE id = ? AND (family_id IS NULL OR family_id = ?)`,
      [req.params.id, req.familyId]
    );
    res.json({ category });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/categories/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM categories WHERE id = ? AND family_id = ? AND is_default = 0`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 6. TRANSAÇÕES (CONTAS A PAGAR, SALÁRIOS, PARCELAS, RECORRÊNCIA & RATEIO)
// ==============================================================================
async function computeSplits(amount, splitType, splitMemberIds, customSplits, familyId = 'fam-default') {
  if (!splitType || splitType === 'none') return [];
  const cleanAmount = Number(amount || 0);

  if (splitType === 'custom' && Array.isArray(customSplits) && customSplits.length > 0) {
    const valid = customSplits.filter(
      (s) => s && s.member_id && (Number(s.share_percentage || 0) > 0 || Number(s.share_amount || 0) > 0)
    );
    if (valid.length === 0) return [];

    const sumCustomAmounts = valid.reduce((acc, s) => acc + Number(s.share_amount || 0), 0);
    const sumCustomPcts = valid.reduce((acc, s) => acc + Number(s.share_percentage || 0), 0);

    let remaining = cleanAmount;
    return valid.map((s, idx) => {
      let ratio = 0;
      if (sumCustomPcts > 0 && s.share_percentage !== undefined && s.share_percentage !== null && s.share_percentage !== '') {
        ratio = Number(s.share_percentage) / sumCustomPcts;
      } else if (sumCustomAmounts > 0) {
        ratio = Number(s.share_amount || 0) / sumCustomAmounts;
      } else {
        ratio = 1 / valid.length;
      }
      const pct = Number((ratio * 100).toFixed(2));
      const val = idx === valid.length - 1
        ? Number(Math.max(0, remaining).toFixed(2))
        : Number((cleanAmount * ratio).toFixed(2));
      remaining -= val;
      return {
        member_id: s.member_id,
        share_percentage: pct,
        share_amount: val,
      };
    });
  }

  let members = [];
  if (Array.isArray(splitMemberIds) && splitMemberIds.length > 0) {
    const placeholders = splitMemberIds.map(() => '?').join(',');
    const [rows] = await pool.query(
      `SELECT id, monthly_income FROM users WHERE family_id = ? AND id IN (${placeholders}) AND is_active = 1 AND role != 'tablet'`,
      [familyId, ...splitMemberIds]
    );
    members = rows;
  } else {
    const [rows] = await pool.query(
      `SELECT id, monthly_income FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet'`,
      [familyId]
    );
    members = rows;
  }

  if (members.length === 0) return [];

  if (splitType === 'proportional') {
    const totalIncome = members.reduce((sum, m) => sum + Number(m.monthly_income || 0), 0);
    if (totalIncome > 0) {
      let remaining = Number(amount);
      return members.map((m, idx) => {
        const ratio = Number(m.monthly_income || 0) / totalIncome;
        const pct = Number((ratio * 100).toFixed(2));
        const val = idx === members.length - 1
          ? Number(remaining.toFixed(2))
          : Number((amount * ratio).toFixed(2));
        remaining -= val;
        return { member_id: m.id, share_percentage: pct, share_amount: val };
      });
    }
  }

  // Fallback / equal
  const pct = Number((100 / members.length).toFixed(2));
  let remaining = Number(amount);
  return members.map((m, idx) => {
    const val = idx === members.length - 1
      ? Number(remaining.toFixed(2))
      : Number((amount / members.length).toFixed(2));
    remaining -= val;
    return { member_id: m.id, share_percentage: pct, share_amount: val };
  });
}

async function fetchTransactionsWithSplits(whereSql, params, userId) {
  const [rows] = await pool.query(
    `SELECT t.*,
            c.name AS category_name, c.color AS category_color, c.icon AS category_icon,
            u.name AS owner_name, u.color AS owner_color,
            pb.name AS paid_by_name, pb.color AS paid_by_color,
            cc.name AS card_name, cc.color AS card_color, cc.owner_id AS card_owner_id,
            p.title AS project_title
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN users u ON u.id = t.owner_id
     LEFT JOIN users pb ON pb.id = t.paid_by_id
     LEFT JOIN credit_cards cc ON cc.id = t.credit_card_id
     LEFT JOIN projects p ON p.id = t.project_id
     ${whereSql}
     ORDER BY t.due_date ASC, t.created_at DESC`,
    params
  );

  const visible = rows.filter((r) => canUserSee(r, userId));
  if (visible.length === 0) return [];

  const ids = visible.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const [splitRows] = await pool.query(
    `SELECT s.*, u.name AS member_name, u.color AS member_color
     FROM transaction_splits s
     JOIN users u ON u.id = s.member_id
     WHERE s.transaction_id IN (${placeholders})`,
    ids
  );

  const splitsByTx = new Map();
  for (const s of splitRows) {
    const list = splitsByTx.get(s.transaction_id) || [];
    list.push({
      ...s,
      share_percentage: Number(s.share_percentage),
      share_amount: Number(s.share_amount),
      is_settled: Boolean(s.is_settled),
    });
    splitsByTx.set(s.transaction_id, list);
  }

  const today = formatDateOnly(new Date());
  return visible.map((r) => {
    const computedStatus =
      r.status === 'pending' && r.due_date < today ? 'overdue' : r.status;
    return {
      ...r,
      amount: Number(r.amount),
      is_recurring: Boolean(r.is_recurring),
      shared_with: parseJsonSafe(r.shared_with, []),
      computed_status: computedStatus,
      splits: splitsByTx.get(r.id) || [],
    };
  });
}

app.get('/api/transactions', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { month, type, status, category_id, credit_card_id, project_id, owner_id } = req.query;
    const where = ['t.family_id = ?'];
    const params = [req.familyId];

    if (month) {
      where.push(`((t.credit_card_id IS NULL AND DATE_FORMAT(t.due_date, '%Y-%m') = ?) OR (t.credit_card_id IS NOT NULL AND COALESCE(t.invoice_month, DATE_FORMAT(t.due_date, '%Y-%m')) = ?))`);
      params.push(month, month);
    }
    if (type) { where.push(`t.type = ?`); params.push(type); }
    if (status && status !== 'all') {
      if (status === 'overdue') {
        where.push(`t.status = 'pending' AND t.due_date < CURDATE()`);
      } else {
        where.push(`t.status = ?`);
        params.push(status);
      }
    }
    if (category_id) { where.push(`t.category_id = ?`); params.push(category_id); }
    if (credit_card_id) { where.push(`t.credit_card_id = ?`); params.push(credit_card_id); }
    if (project_id) { where.push(`t.project_id = ?`); params.push(project_id); }
    if (owner_id) { where.push(`t.owner_id = ?`); params.push(owner_id); }

    const transactions = await fetchTransactionsWithSplits(`WHERE ${where.join(' AND ')}`, params, req.userId);
    res.json({ transactions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/transactions', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const {
      title, description, type, amount, category_id, due_date, paid_date,
      status = 'pending', payment_method = 'pix', credit_card_id = null,
      invoice_month = null, is_recurring = false, recurrence_interval = null,
      recurrence_count = 1, installment_total = 1, project_id = null,
      owner_id, paid_by_id = null, visibility = 'family', shared_with = [],
      split_type = 'none', split_member_ids = [], custom_splits = [],
      attachment_url = null, is_irpf_deductible = false, irpf_category = null,
    } = req.body;

    const numericAmount = Number(amount);
    if (!title?.trim() || !['expense', 'income'].includes(type) || !Number.isFinite(numericAmount) || numericAmount <= 0 || !due_date) {
      return res.status(400).json({ error: 'Título, tipo, valor positivo válido e data de vencimento são obrigatórios.' });
    }

    const totalInstallments = Math.max(1, Math.min(60, parseInt(installment_total || 1, 10)));
    const totalRecurrences = is_recurring
      ? Math.max(1, Math.min(24, parseInt(recurrence_count || 6, 10)))
      : 1;

    // Se tiver cartão de crédito, descobre o closing_day para calcular invoice_month
    let cardClosingDay = 10;
    if (credit_card_id) {
      const [[card]] = await pool.query(`SELECT closing_day FROM credit_cards WHERE id = ? AND family_id = ?`, [credit_card_id, req.familyId]);
      if (card) cardClosingDay = card.closing_day;
    }

    const groupId = (totalInstallments > 1 || totalRecurrences > 1) ? uuid() : null;
    const effectiveOwnerId = owner_id || req.userId;
    const createdIds = [];

    const count = totalInstallments > 1 ? totalInstallments : totalRecurrences;
    const perItemAmount = totalInstallments > 1
      ? Number((numericAmount / totalInstallments).toFixed(2))
      : Number(numericAmount.toFixed(2));

    for (let i = 0; i < count; i++) {
      const id = uuid();
      let itemDueDate = due_date;
      if (i > 0) {
        if (totalInstallments > 1 || recurrence_interval === 'monthly' || !recurrence_interval) {
          itemDueDate = addMonths(due_date, i);
        } else if (recurrence_interval === 'weekly') {
          itemDueDate = addDays(due_date, i * 7);
        } else if (recurrence_interval === 'yearly') {
          itemDueDate = addMonths(due_date, i * 12);
        }
      }

      const itemInvoiceMonth = credit_card_id
        ? (invoice_month ? addMonths(`${invoice_month}-01`, i).slice(0, 7) : computeInvoiceMonth(itemDueDate, cardClosingDay))
        : null;

      const itemStatus = i === 0 ? status : 'pending';
      const itemPaidDate = itemStatus === 'paid' ? (paid_date || itemDueDate) : null;
      const itemPaidBy = itemStatus === 'paid' ? (paid_by_id || effectiveOwnerId) : paid_by_id;

      await pool.query(
        `INSERT INTO transactions (
          id, family_id, title, description, type, amount, category_id, due_date, paid_date, status,
          payment_method, credit_card_id, invoice_month, is_recurring, recurrence_interval,
          recurrence_group_id, installment_number, installment_total, installment_group_id,
          project_id, owner_id, paid_by_id, visibility, shared_with, split_type, attachment_url,
          is_irpf_deductible, irpf_category
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          req.familyId,
          totalInstallments > 1 ? `${title.trim()} (${i + 1}/${totalInstallments})` : title.trim(),
          description || null,
          type,
          perItemAmount,
          category_id || null,
          itemDueDate,
          itemPaidDate,
          itemStatus,
          credit_card_id ? 'credito' : payment_method,
          credit_card_id || null,
          itemInvoiceMonth,
          is_recurring ? 1 : 0,
          is_recurring ? (recurrence_interval || 'monthly') : null,
          is_recurring ? groupId : null,
          totalInstallments > 1 ? i + 1 : null,
          totalInstallments > 1 ? totalInstallments : null,
          totalInstallments > 1 ? groupId : null,
          project_id || null,
          effectiveOwnerId,
          itemPaidBy || null,
          visibility,
          JSON.stringify(Array.isArray(shared_with) ? shared_with : []),
          type === 'expense' ? split_type : 'none',
          attachment_url || null,
          is_irpf_deductible ? 1 : 0,
          is_irpf_deductible ? (irpf_category?.trim() || 'Saúde') : null,
        ]
      );

      if (type === 'expense' && split_type && split_type !== 'none') {
        const splits = await computeSplits(perItemAmount, split_type, split_member_ids, custom_splits, req.familyId);
        for (const s of splits) {
          await pool.query(
            `INSERT INTO transaction_splits (id, transaction_id, member_id, share_percentage, share_amount, is_settled)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [uuid(), id, s.member_id, s.share_percentage, s.share_amount, itemPaidBy === s.member_id && itemStatus === 'paid' ? 1 : 0]
          );
        }
      }

      createdIds.push(id);
    }

    res.status(201).json({ ids: createdIds, count: createdIds.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/transactions/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const {
      title, description, type, amount, category_id, due_date, paid_date,
      status, payment_method, credit_card_id, invoice_month, project_id,
      owner_id, paid_by_id, visibility, shared_with, split_type,
      split_member_ids, custom_splits, attachment_url,
      is_irpf_deductible, irpf_category,
    } = req.body;

    if (amount !== undefined && (!Number.isFinite(Number(amount)) || Number(amount) <= 0)) {
      return res.status(400).json({ error: 'Informe um valor positivo válido.' });
    }

    const [upd] = await pool.query(
      `UPDATE transactions SET
        title = COALESCE(?, title),
        description = ?,
        type = COALESCE(?, type),
        amount = COALESCE(?, amount),
        category_id = ?,
        due_date = COALESCE(?, due_date),
        paid_date = ?,
        status = COALESCE(?, status),
        payment_method = COALESCE(?, payment_method),
        credit_card_id = ?,
        invoice_month = ?,
        project_id = ?,
        owner_id = COALESCE(?, owner_id),
        paid_by_id = ?,
        visibility = COALESCE(?, visibility),
        shared_with = COALESCE(?, shared_with),
        split_type = COALESCE(?, split_type),
        attachment_url = COALESCE(?, attachment_url),
        is_irpf_deductible = COALESCE(?, is_irpf_deductible),
        irpf_category = ?
       WHERE id = ? AND family_id = ?`,
      [
        title?.trim() || null,
        description ?? null,
        type || null,
        amount !== undefined ? Number(amount) : null,
        category_id || null,
        due_date || null,
        paid_date || null,
        status || null,
        payment_method || null,
        credit_card_id || null,
        invoice_month || null,
        project_id || null,
        owner_id || null,
        paid_by_id || null,
        visibility || null,
        shared_with !== undefined ? JSON.stringify(shared_with) : null,
        split_type || null,
        attachment_url || null,
        is_irpf_deductible !== undefined ? (is_irpf_deductible ? 1 : 0) : null,
        is_irpf_deductible ? (irpf_category?.trim() || 'Saúde') : null,
        req.params.id,
        req.familyId,
      ]
    );
    if (upd.affectedRows === 0) return res.status(404).json({ error: 'Transação não encontrada.' });

    if (split_type !== undefined) {
      await pool.query(`DELETE FROM transaction_splits WHERE transaction_id = ?`, [req.params.id]);
      if (split_type !== 'none') {
        const [[tx]] = await pool.query(`SELECT amount, paid_by_id, status FROM transactions WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
        if (tx) {
          const splits = await computeSplits(Number(tx.amount), split_type, split_member_ids, custom_splits, req.familyId);
          for (const s of splits) {
            await pool.query(
              `INSERT INTO transaction_splits (id, transaction_id, member_id, share_percentage, share_amount, is_settled)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [uuid(), req.params.id, s.member_id, s.share_percentage, s.share_amount, tx.paid_by_id === s.member_id && tx.status === 'paid' ? 1 : 0]
            );
          }
        }
      }
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/transactions/:id/pay', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { status, paid_by_id, paid_date, payment_method } = req.body;
    const nextStatus = status || 'paid';
    const nextPaidDate = nextStatus === 'paid' ? (paid_date || formatDateOnly(new Date())) : null;
    const nextPaidBy = nextStatus === 'paid' ? (paid_by_id || req.userId) : null;
    const cleanMethod = payment_method ? String(payment_method).trim() : null;

    const [upd] = await pool.query(
      `UPDATE transactions
       SET status = ?, paid_date = ?, paid_by_id = ?, payment_method = COALESCE(?, payment_method)
       WHERE id = ? AND family_id = ?`,
      [nextStatus, nextPaidDate, nextPaidBy, cleanMethod, req.params.id, req.familyId]
    );
    if (upd.affectedRows === 0) return res.status(404).json({ error: 'Transação não encontrada.' });

    if (nextStatus === 'paid' && nextPaidBy) {
      await pool.query(
        `UPDATE transaction_splits SET is_settled = 1, settled_at = NOW()
         WHERE transaction_id = ? AND member_id = ?`,
        [req.params.id, nextPaidBy]
      );
    } else if (nextStatus !== 'paid') {
      await pool.query(
        `UPDATE transaction_splits SET is_settled = 0, settled_at = NULL
         WHERE transaction_id = ?`,
        [req.params.id]
      );
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/splits/:splitId/settle', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { is_settled } = req.body;
    await pool.query(
      `UPDATE transaction_splits s
       JOIN transactions t ON t.id = s.transaction_id
       SET s.is_settled = ?, s.settled_at = ?
       WHERE s.id = ? AND t.family_id = ?`,
      [is_settled ? 1 : 0, is_settled ? new Date() : null, req.params.splitId, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Quitar acertos abertos do mês (todos ou entre um par específico de membros)
app.post('/api/splits/settle-month', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { month, from_member_id = null, to_member_id = null } = req.body;
    const targetMonth = month || formatDateOnly(new Date()).slice(0, 7);

    if (from_member_id && to_member_id) {
      const [result] = await pool.query(
        `UPDATE transaction_splits s
         JOIN transactions t ON t.id = s.transaction_id
         SET s.is_settled = 1, s.settled_at = NOW()
         WHERE t.family_id = ?
           AND s.is_settled = 0
           AND t.type = 'expense' AND t.status = 'paid'
           AND ((t.credit_card_id IS NULL AND DATE_FORMAT(t.due_date, '%Y-%m') = ?) OR (t.credit_card_id IS NOT NULL AND COALESCE(t.invoice_month, DATE_FORMAT(t.due_date, '%Y-%m')) = ?))
           AND (
             (s.member_id = ? AND COALESCE(t.paid_by_id, t.owner_id) = ?)
             OR
             (s.member_id = ? AND COALESCE(t.paid_by_id, t.owner_id) = ?)
           )`,
        [req.familyId, targetMonth, targetMonth, from_member_id, to_member_id, to_member_id, from_member_id]
      );
      return res.json({ ok: true, settledCount: result.affectedRows || 0 });
    }

    const [result] = await pool.query(
      `UPDATE transaction_splits s
       JOIN transactions t ON t.id = s.transaction_id
       SET s.is_settled = 1, s.settled_at = NOW()
       WHERE t.family_id = ?
         AND s.is_settled = 0
         AND t.type = 'expense' AND t.status = 'paid'
         AND ((t.credit_card_id IS NULL AND DATE_FORMAT(t.due_date, '%Y-%m') = ?) OR (t.credit_card_id IS NOT NULL AND COALESCE(t.invoice_month, DATE_FORMAT(t.due_date, '%Y-%m')) = ?))`,
      [req.familyId, targetMonth, targetMonth]
    );
    res.json({ ok: true, settledCount: result.affectedRows || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Regra padrão de divisão das contas compartilhadas da família (sincronizada com default_split_mode)
app.get('/api/finance/family-rule', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [[row]] = await pool.query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key IN ('default_split_mode', 'finance_default_split') ORDER BY FIELD(setting_key, 'default_split_mode', 'finance_default_split') LIMIT 1`,
      [req.familyId]
    );
    const val = row?.setting_value;
    res.json({ default_split_mode: val === 'equal' ? 'equal' : val === 'none' ? 'none' : 'proportional' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/finance/family-rule', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const raw = req.body?.default_split_mode;
    const mode = raw === 'equal' ? 'equal' : raw === 'none' ? 'none' : 'proportional';
    for (const k of ['default_split_mode', 'finance_default_split']) {
      await pool.query(
        `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [req.familyId, k, mode]
      );
    }
    res.json({ ok: true, default_split_mode: mode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/transactions/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const deleteGroup = req.query.deleteGroup === 'true';
    if (deleteGroup) {
      const [[tx]] = await pool.query(
        `SELECT installment_group_id, recurrence_group_id, due_date FROM transactions WHERE id = ? AND family_id = ?`,
        [req.params.id, req.familyId]
      );
      if (tx?.installment_group_id) {
        await pool.query(
          `DELETE FROM transactions WHERE family_id = ? AND installment_group_id = ? AND due_date >= ?`,
          [req.familyId, tx.installment_group_id, tx.due_date]
        );
        return res.json({ ok: true });
      }
      if (tx?.recurrence_group_id) {
        await pool.query(
          `DELETE FROM transactions WHERE family_id = ? AND recurrence_group_id = ? AND due_date >= ?`,
          [req.familyId, tx.recurrence_group_id, tx.due_date]
        );
        return res.json({ ok: true });
      }
    }
    await pool.query(`DELETE FROM transactions WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Resumo Financeiro Consolidado + Rateio entre Membros
app.get('/api/finance/summary', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const month = req.query.month || formatDateOnly(new Date()).slice(0, 7);
    const transactions = await fetchTransactionsWithSplits(
      `WHERE t.family_id = ? AND ((t.credit_card_id IS NULL AND DATE_FORMAT(t.due_date, '%Y-%m') = ?) OR (t.credit_card_id IS NOT NULL AND COALESCE(t.invoice_month, DATE_FORMAT(t.due_date, '%Y-%m')) = ?))`,
      [req.familyId, month, month],
      req.userId
    );

    const [members] = await pool.query(
      `SELECT id, name, color, monthly_income, relationship FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet'`,
      [req.familyId]
    );
    const [[ruleRow]] = await pool.query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key IN ('default_split_mode', 'finance_default_split') ORDER BY FIELD(setting_key, 'default_split_mode', 'finance_default_split') LIMIT 1`,
      [req.familyId]
    ).catch(() => [[null]]);
    const defaultSplitMode = ruleRow?.setting_value === 'equal' ? 'equal' : ruleRow?.setting_value === 'none' ? 'none' : 'proportional';

    let totalIncome = 0;
    let receivedIncome = 0;
    let totalExpenses = 0;
    let paidExpenses = 0;
    let overdueExpenses = 0;
    let sharedExpenses = 0;
    let sharedPaidExpenses = 0;
    let personalExpenses = 0;
    const byCategoryMap = new Map();
    const memberStatsMap = new Map();

    for (const m of members) {
      memberStatsMap.set(m.id, {
        member_id: m.id,
        name: m.name,
        color: m.color,
        relationship: m.relationship,
        monthly_income: Number(m.monthly_income || 0),
        income_launched: 0,
        income_received: 0,
        paid_out_of_pocket: 0,
        paid_shared_out_of_pocket: 0,
        bill_expenses: 0,
        card_expenses: 0,
        shared_fair_share: 0,
        shared_paid_share: 0,
        shared_pending_share: 0,
        personal_expenses: 0,
        personal_pending: 0,
        fair_share: 0,
        unsettled_share: 0,
        reimbursement_to_receive: 0,
        reimbursement_to_pay: 0,
      });
    }

    const today = formatDateOnly(new Date());
    const inSevenDays = addDays(today, 7);
    const upcomingBills = [];

    for (const tx of transactions) {
      if (tx.status === 'cancelled') continue;

      if (tx.type === 'income') {
        totalIncome += tx.amount;
        if (tx.status === 'paid') receivedIncome += tx.amount;
        const ms = memberStatsMap.get(tx.owner_id);
        if (ms) {
          ms.income_launched += tx.amount;
          if (tx.status === 'paid') ms.income_received += tx.amount;
        }
      } else {
        totalExpenses += tx.amount;
        const isShared = Boolean(tx.split_type && tx.split_type !== 'none' && tx.splits && tx.splits.length > 0);
        const payerId = tx.paid_by_id || tx.owner_id;

        if (isShared) {
          sharedExpenses += tx.amount;
          if (tx.status === 'paid') sharedPaidExpenses += tx.amount;
        } else {
          personalExpenses += tx.amount;
        }

        if (tx.credit_card_id) {
          const cardOwnerId = (tx.status === 'paid' && tx.paid_by_id) ? tx.paid_by_id : (tx.card_owner_id || tx.owner_id);
          const cardMember = memberStatsMap.get(cardOwnerId);
          if (cardMember) cardMember.card_expenses += tx.amount;
        } else if (tx.status === 'paid') {
          const billPayer = memberStatsMap.get(payerId);
          if (billPayer) billPayer.bill_expenses += tx.amount;
        }

        if (tx.status === 'paid') {
          paidExpenses += tx.amount;
          const payer = memberStatsMap.get(payerId);
          if (payer) {
            payer.paid_out_of_pocket += tx.amount;
            if (isShared) payer.paid_shared_out_of_pocket += tx.amount;
          }
        } else if (tx.computed_status === 'overdue') {
          overdueExpenses += tx.amount;
        }

        if (tx.status === 'pending' && tx.due_date >= today && tx.due_date <= inSevenDays) {
          upcomingBills.push(tx);
        }

        const catKey = tx.category_name || 'Sem categoria';
        const prev = byCategoryMap.get(catKey) || { name: catKey, color: tx.category_color || '#64748b', total: 0, shared_total: 0, personal_total: 0 };
        prev.total += tx.amount;
        if (isShared) prev.shared_total += tx.amount;
        else prev.personal_total += tx.amount;
        byCategoryMap.set(catKey, prev);

        if (isShared) {
          for (const s of tx.splits) {
            const ms = memberStatsMap.get(s.member_id);
            if (ms) {
              ms.shared_fair_share += s.share_amount;
              ms.fair_share += s.share_amount;
              if (tx.credit_card_id) {
          const cardOwnerId = (tx.status === 'paid' && tx.paid_by_id) ? tx.paid_by_id : (tx.card_owner_id || tx.owner_id);
          const cardMember = memberStatsMap.get(cardOwnerId);
          if (cardMember) cardMember.card_expenses += tx.amount;
        } else if (tx.status === 'paid') {
          const billPayer = memberStatsMap.get(payerId);
          if (billPayer) billPayer.bill_expenses += tx.amount;
        }

        if (tx.status === 'paid') {
                ms.shared_paid_share += s.share_amount;
                if (s.member_id !== payerId && !s.is_settled) {
                  ms.reimbursement_to_pay += s.share_amount;
                  ms.unsettled_share += s.share_amount;
                  const payerStats = memberStatsMap.get(payerId);
                  if (payerStats) {
                    payerStats.reimbursement_to_receive += s.share_amount;
                  }
                }
              } else {
                ms.shared_pending_share += s.share_amount;
              }
            }
          }
        } else {
          const ms = memberStatsMap.get(tx.owner_id);
          if (ms) {
            ms.personal_expenses += tx.amount;
            if (tx.status !== 'paid') ms.personal_pending += tx.amount;
          }
        }
      }
    }

    // Histórico dos últimos 6 meses em 1 única query agregada (sem N+1)
    const targetMonths = [];
    for (let i = 5; i >= 0; i--) {
      targetMonths.push(addMonths(`${month}-01`, -i).slice(0, 7));
    }
    const monthPlaceholders = targetMonths.map(() => '?').join(',');
    const [hAllRows] = await pool.query(
      `SELECT COALESCE(invoice_month, DATE_FORMAT(due_date, '%Y-%m')) AS eff_month, type, SUM(amount) AS total
       FROM transactions
       WHERE family_id = ? AND status != 'cancelled'
         AND COALESCE(invoice_month, DATE_FORMAT(due_date, '%Y-%m')) IN (${monthPlaceholders})
         AND (visibility = 'family' OR owner_id = ?)
       GROUP BY eff_month, type`,
      [req.familyId, ...targetMonths, req.userId]
    );
    const history = targetMonths.map((tm) => {
      const inc = Number(hAllRows.find((r) => r.eff_month === tm && r.type === 'income')?.total || 0);
      const exp = Number(hAllRows.find((r) => r.eff_month === tm && r.type === 'expense')?.total || 0);
      return { month: tm, income: inc, expense: exp, balance: Number((inc - exp).toFixed(2)) };
    });

    const rawMembers = Array.from(memberStatsMap.values());
    const effectiveFamilyIncome = rawMembers.reduce(
      (s, m) => s + (m.income_launched > 0 ? m.income_launched : m.monthly_income),
      0
    );

    const memberBalances = rawMembers.map((m) => {
      const effectiveIncome = m.income_launched > 0 ? m.income_launched : m.monthly_income;
      const totalResponsibility = Number((m.shared_fair_share + m.personal_expenses).toFixed(2));
      const freeBalance = Number((effectiveIncome - totalResponsibility).toFixed(2));
      const netSettlement = Number((m.reimbursement_to_receive - m.reimbursement_to_pay).toFixed(2));
      const incomeSharePct = effectiveFamilyIncome > 0
        ? Number(((effectiveIncome / effectiveFamilyIncome) * 100).toFixed(1))
        : Number((100 / Math.max(1, rawMembers.length)).toFixed(1));

      return {
        ...m,
        income_launched: Number(m.income_launched.toFixed(2)),
        income_received: Number(m.income_received.toFixed(2)),
        effective_income: Number(effectiveIncome.toFixed(2)),
        using_base_income: m.income_launched === 0 && m.monthly_income > 0,
        income_share_pct: incomeSharePct,
        paid_out_of_pocket: Number(m.paid_out_of_pocket.toFixed(2)),
        paid_shared_out_of_pocket: Number(m.paid_shared_out_of_pocket.toFixed(2)),
        bill_expenses: Number(m.bill_expenses.toFixed(2)),
        card_expenses: Number(m.card_expenses.toFixed(2)),
        member_surplus: Number((effectiveIncome - (m.bill_expenses + m.card_expenses)).toFixed(2)),
        shared_fair_share: Number(m.shared_fair_share.toFixed(2)),
        shared_paid_share: Number(m.shared_paid_share.toFixed(2)),
        shared_pending_share: Number(m.shared_pending_share.toFixed(2)),
        personal_expenses: Number(m.personal_expenses.toFixed(2)),
        personal_pending: Number(m.personal_pending.toFixed(2)),
        total_responsibility: totalResponsibility,
        free_balance: freeBalance,
        fair_share: Number(m.shared_fair_share.toFixed(2)),
        unsettled_share: Number(m.unsettled_share.toFixed(2)),
        reimbursement_to_receive: Number(m.reimbursement_to_receive.toFixed(2)),
        reimbursement_to_pay: Number(m.reimbursement_to_pay.toFixed(2)),
        net_settlement: netSettlement,
        balance: netSettlement,
      };
    });

    const debtors = memberBalances
      .filter((m) => m.net_settlement < -0.01)
      .map((m) => ({ id: m.member_id, name: m.name, color: m.color, amount: Math.abs(m.net_settlement) }))
      .sort((a, b) => b.amount - a.amount);
    const creditors = memberBalances
      .filter((m) => m.net_settlement > 0.01)
      .map((m) => ({ id: m.member_id, name: m.name, color: m.color, amount: m.net_settlement }))
      .sort((a, b) => b.amount - a.amount);

    const settlementTransfers = [];
    let di = 0;
    let ci = 0;
    while (di < debtors.length && ci < creditors.length) {
      const transferAmt = Number(Math.min(debtors[di].amount, creditors[ci].amount).toFixed(2));
      if (transferAmt >= 0.01) {
        settlementTransfers.push({
          from_member_id: debtors[di].id,
          from_member_name: debtors[di].name,
          from_member_color: debtors[di].color,
          to_member_id: creditors[ci].id,
          to_member_name: creditors[ci].name,
          to_member_color: creditors[ci].color,
          amount: transferAmt,
        });
      }
      debtors[di].amount = Number((debtors[di].amount - transferAmt).toFixed(2));
      creditors[ci].amount = Number((creditors[ci].amount - transferAmt).toFixed(2));
      if (debtors[di].amount < 0.01) di++;
      if (creditors[ci].amount < 0.01) ci++;
    }

    const effectiveTotalIncome = totalIncome > 0 ? totalIncome : effectiveFamilyIncome;

    res.json({
      month,
      defaultSplitMode,
      totals: {
        totalIncome: Number(totalIncome.toFixed(2)),
        effectiveFamilyIncome: Number(effectiveFamilyIncome.toFixed(2)),
        usingBaseIncomeFallback: totalIncome === 0 && effectiveFamilyIncome > 0,
        receivedIncome: Number(receivedIncome.toFixed(2)),
        totalExpenses: Number(totalExpenses.toFixed(2)),
        paidExpenses: Number(paidExpenses.toFixed(2)),
        pendingExpenses: Number((totalExpenses - paidExpenses).toFixed(2)),
        overdueExpenses: Number(overdueExpenses.toFixed(2)),
        sharedExpenses: Number(sharedExpenses.toFixed(2)),
        sharedPaidExpenses: Number(sharedPaidExpenses.toFixed(2)),
        sharedPendingExpenses: Number((sharedExpenses - sharedPaidExpenses).toFixed(2)),
        personalExpenses: Number(personalExpenses.toFixed(2)),
        projectedBalance: Number((effectiveTotalIncome - totalExpenses).toFixed(2)),
        realizedBalance: Number((receivedIncome - paidExpenses).toFixed(2)),
      },
      byCategory: Array.from(byCategoryMap.values()).sort((a, b) => b.total - a.total),
      memberBalances,
      settlementTransfers,
      upcomingBills,
      history,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 7. CARTÕES DE CRÉDITO & FATURAS
// ==============================================================================
app.get('/api/credit-cards', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const month = req.query.month || formatDateOnly(new Date()).slice(0, 7);
    const [cards] = await pool.query(
      `SELECT cc.*, u.name AS owner_name, u.color AS owner_color
       FROM credit_cards cc
       JOIN users u ON u.id = cc.owner_id
       WHERE cc.family_id = ? AND cc.is_active = 1
       ORDER BY cc.name ASC`,
      [req.familyId]
    );

    const visibleCards = cards.filter((c) => c.visibility === 'family' || c.owner_id === req.userId);
    if (visibleCards.length === 0) return res.json({ cards: [] });

    const cardIds = visibleCards.map((c) => c.id);
    const ph = cardIds.map(() => '?').join(',');
    const allItems = await fetchTransactionsWithSplits(
      `WHERE t.family_id = ? AND t.credit_card_id IN (${ph}) AND t.invoice_month = ? AND t.status != 'cancelled'`,
      [req.familyId, ...cardIds, month],
      req.userId
    );
    const [openRows] = await pool.query(
      `SELECT credit_card_id, COALESCE(SUM(amount), 0) AS total_open
       FROM transactions
       WHERE family_id = ? AND credit_card_id IN (${ph}) AND status = 'pending'
       GROUP BY credit_card_id`,
      [req.familyId, ...cardIds]
    );
    const openByCard = new Map(openRows.map((r) => [r.credit_card_id, Number(r.total_open || 0)]));

    const result = visibleCards.map((card) => {
      const items = allItems.filter((i) => i.credit_card_id === card.id);
      const invoiceTotal = items.reduce((sum, i) => sum + i.amount, 0);
      const invoicePaid = items.length > 0 && items.every((i) => i.status === 'paid');
      const totalOpen = openByCard.get(card.id) || 0;
      return {
        ...card,
        credit_limit: Number(card.credit_limit),
        invoice_month: month,
        invoice_total: Number(invoiceTotal.toFixed(2)),
        invoice_paid: invoicePaid,
        used_limit: Number(totalOpen.toFixed(2)),
        available_limit: Number(Math.max(0, Number(card.credit_limit) - totalOpen).toFixed(2)),
        items,
      };
    });

    res.json({ cards: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/credit-cards', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { name, brand, last_four, credit_limit, closing_day, due_day, owner_id, visibility, color } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Nome do cartão é obrigatório.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO credit_cards (id, family_id, name, brand, last_four, credit_limit, closing_day, due_day, owner_id, visibility, color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        name.trim(),
        brand || 'Mastercard',
        last_four ? String(last_four).replace(/\D/g, '').slice(-4) : null,
        Math.max(0, Number(credit_limit || 0)),
        Math.max(1, Math.min(31, parseInt(closing_day || 10, 10))),
        Math.max(1, Math.min(31, parseInt(due_day || 17, 10))),
        owner_id || req.userId,
        visibility || 'family',
        color || '#1e293b',
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/credit-cards/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { name, brand, last_four, credit_limit, closing_day, due_day, owner_id, visibility, color } = req.body;
    await pool.query(
      `UPDATE credit_cards SET
        name = COALESCE(?, name),
        brand = COALESCE(?, brand),
        last_four = ?,
        credit_limit = COALESCE(?, credit_limit),
        closing_day = COALESCE(?, closing_day),
        due_day = COALESCE(?, due_day),
        owner_id = COALESCE(?, owner_id),
        visibility = COALESCE(?, visibility),
        color = COALESCE(?, color)
       WHERE id = ? AND family_id = ?`,
      [
        name?.trim() || null,
        brand || null,
        last_four ? String(last_four).replace(/\D/g, '').slice(-4) : null,
        credit_limit !== undefined ? Math.max(0, Number(credit_limit)) : null,
        closing_day !== undefined ? Math.max(1, Math.min(31, parseInt(closing_day, 10))) : null,
        due_day !== undefined ? Math.max(1, Math.min(31, parseInt(due_day, 10))) : null,
        owner_id || null,
        visibility || null,
        color || null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/credit-cards/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(`UPDATE credit_cards SET is_active = 0 WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/credit-cards/:id/pay-invoice', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { month, paid_by_id } = req.body;
    if (!month) return res.status(400).json({ error: 'Informe o mês da fatura (YYYY-MM).' });
    const today = formatDateOnly(new Date());
    const payerId = paid_by_id || req.userId;
    await pool.query(
      `UPDATE transactions
       SET status = 'paid', paid_date = ?, paid_by_id = ?
       WHERE family_id = ? AND credit_card_id = ? AND invoice_month = ? AND status = 'pending'`,
      [today, payerId, req.familyId, req.params.id, month]
    );
    await pool.query(
      `UPDATE transaction_splits s
       JOIN transactions t ON t.id = s.transaction_id
       SET s.is_settled = 1, s.settled_at = NOW()
       WHERE t.family_id = ? AND t.credit_card_id = ? AND t.invoice_month = ? AND s.member_id = ?`,
      [req.familyId, req.params.id, month, payerId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/credit-cards/:id/unpay-invoice', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { month } = req.body;
    if (!month) return res.status(400).json({ error: 'Informe o mês da fatura (YYYY-MM).' });
    await pool.query(
      `UPDATE transactions
       SET status = 'pending', paid_date = NULL, paid_by_id = NULL
       WHERE family_id = ? AND credit_card_id = ? AND invoice_month = ? AND status = 'paid'`,
      [req.familyId, req.params.id, month]
    );
    await pool.query(
      `UPDATE transaction_splits s
       JOIN transactions t ON t.id = s.transaction_id
       SET s.is_settled = 0, s.settled_at = NULL
       WHERE t.family_id = ? AND t.credit_card_id = ? AND t.invoice_month = ?`,
      [req.familyId, req.params.id, month]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 8. TAREFAS FAMILIARES
// ==============================================================================
app.get('/api/tasks', authenticate, async (req, res) => {
  try {
    const { status, assigned_to, project_id, limit } = req.query;
    const where = ['t.family_id = ?'];
    const params = [req.familyId];
    if (status === 'open') {
      where.push(`t.status != 'done'`);
    } else if (status && status !== 'all') {
      where.push(`t.status = ?`);
      params.push(status);
    }
    if (assigned_to && assigned_to !== 'all') { where.push(`t.assigned_to = ?`); params.push(assigned_to); }
    if (project_id) { where.push(`t.project_id = ?`); params.push(project_id); }

    const parsedLimit = limit ? Math.max(1, Math.min(500, parseInt(String(limit), 10))) : null;
    const limitSql = parsedLimit ? ` LIMIT ${parsedLimit}` : '';

    const [rows] = await pool.query(
      `SELECT t.*,
              a.name AS assignee_name, a.color AS assignee_color,
              c.name AS creator_name,
              p.title AS project_title
       FROM tasks t
       LEFT JOIN users a ON a.id = t.assigned_to
       LEFT JOIN users c ON c.id = t.created_by
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE ${where.join(' AND ')}
       ORDER BY FIELD(t.status, 'in_progress', 'todo', 'done'), t.due_date IS NULL, t.due_date ASC, FIELD(t.priority, 'urgent', 'high', 'medium', 'low')${limitSql}`,
      params
    );

    const visible = rows
      .filter((r) => canUserSee(r, req.userId, 'created_by'))
      .map((r) => ({
        ...r,
        is_recurring: Boolean(r.is_recurring),
        shared_with: parseJsonSafe(r.shared_with, []),
      }));

    res.json({ tasks: visible });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tasks', authenticate, async (req, res) => {
  try {
    const {
      title, description, status = 'todo', priority = 'medium', category = 'Casa',
      due_date = null, due_time = null, is_recurring = false, recurrence_interval = null,
      assigned_to = null, project_id = null, visibility = 'family', shared_with = [],
    } = req.body;
    if (!title) return res.status(400).json({ error: 'Título da tarefa é obrigatório.' });

    const id = uuid();
    await pool.query(
      `INSERT INTO tasks (
        id, family_id, title, description, status, priority, category, due_date, due_time,
        is_recurring, recurrence_interval, assigned_to, created_by, project_id, visibility, shared_with
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, req.familyId, title.trim(), description || null, status, priority, category,
        due_date || null, due_time || null, is_recurring ? 1 : 0,
        is_recurring ? (recurrence_interval || 'weekly') : null,
        assigned_to || null, req.userId, project_id || null,
        visibility, JSON.stringify(Array.isArray(shared_with) ? shared_with : []),
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/tasks/:id', authenticate, async (req, res) => {
  try {
    const {
      title, description, status, priority, category, due_date, due_time,
      is_recurring, recurrence_interval, assigned_to, project_id, visibility, shared_with,
    } = req.body;

    const [[prev]] = await pool.query(`SELECT * FROM tasks WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!prev) return res.status(404).json({ error: 'Tarefa não encontrada.' });

    const nextStatus = status || prev.status;
    const completedAt = nextStatus === 'done' && prev.status !== 'done' ? new Date() : prev.completed_at;

    await pool.query(
      `UPDATE tasks SET
        title = COALESCE(?, title),
        description = ?,
        status = ?,
        priority = COALESCE(?, priority),
        category = COALESCE(?, category),
        due_date = ?,
        due_time = ?,
        is_recurring = COALESCE(?, is_recurring),
        recurrence_interval = ?,
        assigned_to = ?,
        project_id = ?,
        visibility = COALESCE(?, visibility),
        shared_with = COALESCE(?, shared_with),
        completed_at = ?
       WHERE id = ? AND family_id = ?`,
      [
        title?.trim() || null,
        description !== undefined ? description : prev.description,
        nextStatus,
        priority || null,
        category || null,
        due_date !== undefined ? (due_date || null) : prev.due_date,
        due_time !== undefined ? (due_time || null) : prev.due_time,
        is_recurring !== undefined ? (is_recurring ? 1 : 0) : null,
        recurrence_interval !== undefined ? recurrence_interval : prev.recurrence_interval,
        assigned_to !== undefined ? (assigned_to || null) : prev.assigned_to,
        project_id !== undefined ? (project_id || null) : prev.project_id,
        visibility || null,
        shared_with !== undefined ? JSON.stringify(shared_with) : null,
        completedAt,
        req.params.id,
        req.familyId,
      ]
    );

    // Premia automaticamente pontos ao concluir a tarefa
    if (nextStatus === 'done' && prev.status !== 'done') {
      const ptsMap = { urgent: 25, high: 20, medium: 15, low: 10 };
      const pts = ptsMap[prev.priority] || 15;
      const beneficiary = prev.assigned_to || req.userId;
      await pool.query(
        `INSERT INTO member_points_log (id, member_id, points, reason) VALUES (?, ?, ?, ?)`,
        [uuid(), beneficiary, pts, `Tarefa concluída: ${prev.title}`]
      ).catch(() => {});
    }

    // Se tarefa recorrente foi concluída, gera automaticamente a próxima ocorrência
    if (nextStatus === 'done' && prev.status !== 'done' && prev.is_recurring && prev.recurrence_interval) {
      const todayIso = formatDateOnly(new Date());
      const prevDueIso = prev.due_date ? String(prev.due_date).slice(0, 10) : '';
      const baseDate = prevDueIso && prevDueIso >= todayIso ? prevDueIso : todayIso;
      let nextDue = addDays(baseDate, 7);
      if (prev.recurrence_interval === 'daily') nextDue = addDays(baseDate, 1);
      if (prev.recurrence_interval === 'monthly') nextDue = addMonths(baseDate, 1);
      if (prev.recurrence_interval === 'quarterly') nextDue = addDays(baseDate, 90);

      await pool.query(
        `INSERT INTO tasks (
          id, family_id, title, description, status, priority, category, due_date, due_time,
          is_recurring, recurrence_interval, assigned_to, created_by, project_id, visibility, shared_with
        ) VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
        [
          uuid(), req.familyId, prev.title, prev.description, prev.priority, prev.category, nextDue, prev.due_time,
          prev.recurrence_interval, prev.assigned_to, prev.created_by, prev.project_id,
          prev.visibility, typeof prev.shared_with === 'string' ? prev.shared_with : JSON.stringify(prev.shared_with || []),
        ]
      );
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM tasks WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 9. PROJETOS FAMILIARES (+ ETAPAS + ORÇAMENTO INTEGRADO — SEM N+1)
// ==============================================================================
app.get('/api/projects', authenticate, async (req, res) => {
  try {
    const [projects] = await pool.query(
      `SELECT p.*, u.name AS owner_name, u.color AS owner_color
       FROM projects p
       JOIN users u ON u.id = p.owner_id
       WHERE p.family_id = ?
       ORDER BY FIELD(p.status, 'active', 'planning', 'paused', 'completed', 'cancelled'), p.created_at DESC`,
      [req.familyId]
    );

    const visible = projects.filter((p) => canUserSee(p, req.userId));
    if (visible.length === 0) return res.json({ projects: [] });

    const projIds = visible.map((p) => p.id);
    const ph = projIds.map(() => '?').join(',');

    const [allMilestones] = await pool.query(
      `SELECT m.*, u.name AS assignee_name, u.color AS assignee_color
       FROM project_milestones m
       LEFT JOIN users u ON u.id = m.assigned_to
       WHERE m.project_id IN (${ph})
       ORDER BY m.sort_order ASC, m.created_at ASC`,
      projIds
    );
    const [txStatsRows] = await pool.query(
      `SELECT project_id,
              COALESCE(SUM(CASE WHEN type = 'expense' AND status != 'cancelled' THEN amount ELSE 0 END), 0) AS total_spent,
              COALESCE(SUM(CASE WHEN type = 'expense' AND status = 'paid' THEN amount ELSE 0 END), 0) AS paid_spent,
              COUNT(*) AS tx_count
       FROM transactions
       WHERE family_id = ? AND project_id IN (${ph})
       GROUP BY project_id`,
      [req.familyId, ...projIds]
    );
    const [taskStatsRows] = await pool.query(
      `SELECT project_id,
              COUNT(*) AS total_tasks,
              SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done_tasks
       FROM tasks
       WHERE family_id = ? AND project_id IN (${ph})
       GROUP BY project_id`,
      [req.familyId, ...projIds]
    );

    const txByProj = new Map(txStatsRows.map((r) => [r.project_id, r]));
    const taskByProj = new Map(taskStatsRows.map((r) => [r.project_id, r]));

    const enriched = visible.map((proj) => {
      const milestones = allMilestones.filter((m) => m.project_id === proj.id);
      const txStats = txByProj.get(proj.id) || {};
      const taskStats = taskByProj.get(proj.id) || {};
      const totalSteps = milestones.length;
      const doneSteps = milestones.filter((m) => m.is_completed).length;
      const progress = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;

      return {
        ...proj,
        budget: Number(proj.budget || 0),
        total_spent: Number(txStats.total_spent || 0),
        paid_spent: Number(txStats.paid_spent || 0),
        tx_count: Number(txStats.tx_count || 0),
        total_tasks: Number(taskStats.total_tasks || 0),
        done_tasks: Number(taskStats.done_tasks || 0),
        progress,
        shared_with: parseJsonSafe(proj.shared_with, []),
        milestones: milestones.map((m) => ({
          ...m,
          is_completed: Boolean(m.is_completed),
          estimated_cost: Number(m.estimated_cost || 0),
        })),
      };
    });

    res.json({ projects: enriched });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects', authenticate, async (req, res) => {
  try {
    const {
      title, description, status = 'planning', budget = 0,
      start_date = null, target_date = null, visibility = 'family',
      shared_with = [], color = '#0f766e',
    } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Título do projeto é obrigatório.' });

    const id = uuid();
    await pool.query(
      `INSERT INTO projects (id, family_id, title, description, status, budget, start_date, target_date, owner_id, visibility, shared_with, color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, req.familyId, title.trim(), description || null, status, Math.max(0, Number(budget || 0)),
        start_date || null, target_date || null, req.userId, visibility,
        JSON.stringify(Array.isArray(shared_with) ? shared_with : []), color,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/projects/:id', authenticate, async (req, res) => {
  try {
    const { title, description, status, budget, start_date, target_date, visibility, shared_with, color } = req.body;
    await pool.query(
      `UPDATE projects SET
        title = COALESCE(?, title),
        description = ?,
        status = COALESCE(?, status),
        budget = COALESCE(?, budget),
        start_date = ?,
        target_date = ?,
        visibility = COALESCE(?, visibility),
        shared_with = COALESCE(?, shared_with),
        color = COALESCE(?, color)
       WHERE id = ? AND family_id = ?`,
      [
        title?.trim() || null, description ?? null, status || null,
        budget !== undefined ? Math.max(0, Number(budget)) : null,
        start_date || null, target_date || null, visibility || null,
        shared_with !== undefined ? JSON.stringify(shared_with) : null,
        color || null, req.params.id, req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/projects/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM projects WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/milestones', authenticate, async (req, res) => {
  try {
    const { title, due_date, assigned_to, estimated_cost } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Título da etapa é obrigatório.' });
    const [[proj]] = await pool.query(`SELECT id FROM projects WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!proj) return res.status(404).json({ error: 'Projeto não encontrado.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO project_milestones (id, project_id, title, due_date, assigned_to, estimated_cost)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, req.params.id, title.trim(), due_date || null, assigned_to || null, Math.max(0, Number(estimated_cost || 0))]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/milestones/:id', authenticate, async (req, res) => {
  try {
    const { is_completed, title, due_date, assigned_to, estimated_cost } = req.body;
    const fields = [];
    const params = [];
    if (is_completed !== undefined) { fields.push('m.is_completed = ?'); params.push(is_completed ? 1 : 0); }
    if (title !== undefined) { fields.push('m.title = ?'); params.push(title.trim()); }
    if (due_date !== undefined) { fields.push('m.due_date = ?'); params.push(due_date || null); }
    if (assigned_to !== undefined) { fields.push('m.assigned_to = ?'); params.push(assigned_to || null); }
    if (estimated_cost !== undefined) { fields.push('m.estimated_cost = ?'); params.push(Math.max(0, Number(estimated_cost || 0))); }

    if (fields.length > 0) {
      params.push(req.params.id, req.familyId);
      await pool.query(
        `UPDATE project_milestones m JOIN projects p ON p.id = m.project_id SET ${fields.join(', ')} WHERE m.id = ? AND p.family_id = ?`,
        params
      );
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/milestones/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE m FROM project_milestones m JOIN projects p ON p.id = m.project_id WHERE m.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 10. CALENDÁRIO UNIFICADO + GOOGLE CALENDAR (ICS + OAuth2)
// ==============================================================================
function isGoogleOAuthConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

async function getValidGoogleAccessToken(userId) {
  const [[user]] = await pool.query(
    `SELECT google_access_token, google_refresh_token, google_token_expiry, google_calendar_id FROM users WHERE id = ?`,
    [userId]
  );
  if (!user || (!user.google_access_token && !user.google_refresh_token)) return null;

  const isExpired = !user.google_token_expiry || new Date(user.google_token_expiry).getTime() <= Date.now() + 60000;
  if (!isExpired && user.google_access_token) {
    return { token: user.google_access_token, calendarId: user.google_calendar_id || 'primary' };
  }

  if (!user.google_refresh_token || !isGoogleOAuthConfigured()) return null;

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: user.google_refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  const expiry = new Date(Date.now() + (data.expires_in || 3600) * 1000);
  await pool.query(
    `UPDATE users SET google_access_token = ?, google_token_expiry = ? WHERE id = ?`,
    [data.access_token, expiry, userId]
  );
  return { token: data.access_token, calendarId: user.google_calendar_id || 'primary' };
}

async function pushEventToGoogle(userId, event) {
  try {
    const auth = await getValidGoogleAccessToken(userId);
    if (!auth) return null;

    const body = {
      summary: event.title,
      description: event.description || '',
      location: event.location || '',
      start: event.all_day
        ? { date: String(event.start_at).slice(0, 10) }
        : { dateTime: new Date(String(event.start_at).replace(' ', 'T')).toISOString() },
      end: event.all_day
        ? { date: String(event.end_at).slice(0, 10) }
        : { dateTime: new Date(String(event.end_at).replace(' ', 'T')).toISOString() },
    };

    const url = event.google_event_id
      ? `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(event.google_event_id)}`
      : `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events`;

    const resp = await fetch(url, {
      method: event.google_event_id ? 'PUT' : 'POST',
      headers: {
        Authorization: `Bearer ${auth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) return null;
    const gEvent = await resp.json();
    await pool.query(
      `UPDATE calendar_events SET google_event_id = ?, google_html_link = ? WHERE id = ?`,
      [gEvent.id, gEvent.htmlLink || null, event.id]
    );
    return gEvent;
  } catch (err) {
    console.warn('[GOOGLE-CAL] Falha ao sincronizar evento:', err.message);
    return null;
  }
}

app.get('/api/calendar/unified', authenticate, async (req, res) => {
  try {
    const now = new Date();
    const start = req.query.start || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const end = req.query.end || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-31`;

    // 1. Compromissos próprios + agendas externas compartilhadas (.ics) ativas
    const [eventRows] = await pool.query(
      `SELECT e.*, u.name AS owner_name, u.color AS owner_color,
              ec.name AS external_calendar_name, ec.is_enabled AS external_calendar_enabled
       FROM calendar_events e
       JOIN users u ON u.id = e.owner_id
       LEFT JOIN external_calendars ec ON ec.id = e.external_calendar_id
       WHERE e.family_id = ? AND DATE(e.start_at) <= ? AND DATE(e.end_at) >= ?
         AND (e.external_calendar_id IS NULL OR ec.is_enabled = 1)
       ORDER BY e.start_at ASC`,
      [req.familyId, end, start]
    );
    const events = eventRows
      .filter((e) => canUserSee(e, req.userId))
      .map((e) => ({
        ...e,
        all_day: Boolean(e.all_day),
        participants: parseJsonSafe(e.participants, []),
        source: e.external_calendar_id ? 'external' : 'event',
      }));

    // 2. Vencimentos financeiros (ocultos no usuário Tablet para não expor salários/boletos na Agenda)
    let billEvents = [];
    if (req.userRole !== 'tablet') {
      const txs = await fetchTransactionsWithSplits(
        `WHERE t.family_id = ? AND t.due_date BETWEEN ? AND ? AND t.status != 'cancelled'`,
        [req.familyId, start, end],
        req.userId
      );
      billEvents = txs.map((t) => ({
        id: `tx-${t.id}`,
        ref_id: t.id,
        title: `${t.type === 'income' ? '💰' : '🧾'} ${t.title} (R$ ${t.amount.toFixed(2)})`,
        description: t.description || '',
        start_at: `${t.due_date} 09:00:00`,
        end_at: `${t.due_date} 10:00:00`,
        all_day: true,
        category: t.type === 'income' ? 'Recebimento' : 'Conta a Pagar',
        color: t.type === 'income' ? '#15803d' : (t.computed_status === 'overdue' ? '#dc2626' : '#ea580c'),
        status: t.computed_status,
        amount: t.amount,
        source: 'transaction',
      }));
    }

    // 3. Tarefas com prazo
    const [taskRows] = await pool.query(
      `SELECT t.*, a.name AS assignee_name
       FROM tasks t
       LEFT JOIN users a ON a.id = t.assigned_to
       WHERE t.family_id = ? AND t.due_date BETWEEN ? AND ?`,
      [req.familyId, start, end]
    );
    const taskEvents = taskRows
      .filter((t) => canUserSee(t, req.userId, 'created_by'))
      .map((t) => ({
        id: `task-${t.id}`,
        ref_id: t.id,
        title: `✓ ${t.title}`,
        description: t.description || '',
        start_at: `${t.due_date} ${t.due_time || '09:00'}:00`,
        end_at: `${t.due_date} ${t.due_time || '10:00'}:00`,
        all_day: !t.due_time,
        category: 'Tarefa',
        color: t.status === 'done' ? '#64748b' : '#2563eb',
        status: t.status,
        assignee_name: t.assignee_name,
        source: 'task',
      }));

    // 4. Provas, trabalhos e eventos escolares
    const [schoolRows] = await pool.query(
      `SELECT a.*, s.name AS student_name, s.color AS student_color
       FROM school_assignments a
       JOIN students s ON s.id = a.student_id
       WHERE s.family_id = ? AND a.due_date BETWEEN ? AND ? AND a.status != 'done'`,
      [req.familyId, start, end]
    ).catch(() => [[]]);

    for (const a of schoolRows || []) {
      const icon = a.assignment_type === 'exam' ? '📝' : a.assignment_type === 'project' ? '📚' : a.assignment_type === 'event' ? '🏫' : '✏️';
      events.push({
        id: `school-${a.id}`,
        ref_id: a.id,
        title: `${icon} [${a.student_name}] ${a.title} (${a.subject})`,
        description: a.notes || '',
        start_at: `${a.due_date} 08:00:00`,
        end_at: `${a.due_date} 09:00:00`,
        all_day: true,
        category: 'Escola',
        color: a.student_color || '#7c3aed',
        source: 'school',
      });
    }

    // 5. Retornos Médicos (Linha do Tempo) e Check-ups Preventivos do Hub /saude
    const [followRows] = await pool.query(
      `SELECT t.id, t.title, t.follow_up_date, t.doctor_name, t.specialty_or_place, p.name AS profile_name, p.avatar_color
       FROM health_timeline_events t
       JOIN vaccine_profiles p ON p.id = t.profile_id
       WHERE p.family_id = ? AND t.follow_up_date BETWEEN ? AND ?`,
      [req.familyId, start, end]
    ).catch(() => [[]]);

    for (const f of followRows || []) {
      const dStr = String(f.follow_up_date).slice(0, 10);
      events.push({
        id: `health-followup-${f.id}`,
        ref_id: f.id,
        title: `🩺 Retorno [${f.profile_name}]: ${f.title}`,
        description: [f.doctor_name, f.specialty_or_place].filter(Boolean).join(' • '),
        start_at: `${dStr} 09:00:00`,
        end_at: `${dStr} 10:00:00`,
        all_day: true,
        category: 'Saúde',
        color: f.avatar_color || '#0d9488',
        source: 'health',
      });
    }

    const [ckRows] = await pool.query(
      `SELECT c.id, c.title, c.next_due_date, c.doctor_or_clinic, p.name AS profile_name, p.avatar_color
       FROM health_checkups c
       JOIN vaccine_profiles p ON p.id = c.profile_id
       WHERE p.family_id = ? AND c.next_due_date BETWEEN ? AND ?`,
      [req.familyId, start, end]
    ).catch(() => [[]]);

    for (const c of ckRows || []) {
      const dStr = String(c.next_due_date).slice(0, 10);
      events.push({
        id: `health-checkup-${c.id}`,
        ref_id: c.id,
        title: `📅 Check-up [${c.profile_name}]: ${c.title}`,
        description: c.doctor_or_clinic || 'Check-up preventivo agendado no Hub de Saúde',
        start_at: `${dStr} 09:00:00`,
        end_at: `${dStr} 10:00:00`,
        all_day: true,
        category: 'Saúde',
        color: c.avatar_color || '#0891b2',
        source: 'health',
      });
    }

    res.json({ events, billEvents, taskEvents });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/calendar/events', authenticate, async (req, res) => {
  try {
    const {
      title, description, location, start_at, end_at, all_day = false,
      category = 'Família', color = '#0f766e', visibility = 'family',
      participants = [], sync_google = true,
    } = req.body;
    if (!title?.trim() || !start_at || !end_at) {
      return res.status(400).json({ error: 'Título, início e término são obrigatórios.' });
    }

    const id = uuid();
    const normStart = String(start_at).replace('T', ' ').slice(0, 19);
    const normEnd = String(end_at).replace('T', ' ').slice(0, 19);
    if (normEnd < normStart) {
      return res.status(400).json({ error: 'O horário de término não pode ser anterior ao horário de início.' });
    }

    await pool.query(
      `INSERT INTO calendar_events (id, family_id, title, description, location, start_at, end_at, all_day, category, color, owner_id, visibility, participants)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, req.familyId, title.trim(), description || null, location || null,
        normStart, normEnd, all_day ? 1 : 0, category, color,
        req.userId, visibility, JSON.stringify(Array.isArray(participants) ? participants : []),
      ]
    );

    let googleSynced = false;
    if (sync_google) {
      const gEv = await pushEventToGoogle(req.userId, {
        id, title: title.trim(), description, location, start_at: normStart, end_at: normEnd, all_day,
      });
      googleSynced = Boolean(gEv);
    }

    res.status(201).json({ id, googleSynced });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/calendar/events/:id', authenticate, async (req, res) => {
  try {
    const { title, description, location, start_at, end_at, all_day, category, color, visibility, participants } = req.body;
    const normStart = start_at ? String(start_at).replace('T', ' ').slice(0, 19) : null;
    const normEnd = end_at ? String(end_at).replace('T', ' ').slice(0, 19) : null;
    if (normStart && normEnd && normEnd < normStart) {
      return res.status(400).json({ error: 'O horário de término não pode ser anterior ao horário de início.' });
    }

    const [upd] = await pool.query(
      `UPDATE calendar_events SET
        title = COALESCE(?, title),
        description = ?,
        location = ?,
        start_at = COALESCE(?, start_at),
        end_at = COALESCE(?, end_at),
        all_day = COALESCE(?, all_day),
        category = COALESCE(?, category),
        color = COALESCE(?, color),
        visibility = COALESCE(?, visibility),
        participants = COALESCE(?, participants)
       WHERE id = ? AND family_id = ?`,
      [
        title?.trim() || null, description ?? null, location ?? null,
        normStart, normEnd, all_day !== undefined ? (all_day ? 1 : 0) : null,
        category || null, color || null, visibility || null,
        participants !== undefined ? JSON.stringify(participants) : null,
        req.params.id, req.familyId,
      ]
    );
    if (upd.affectedRows === 0) return res.status(404).json({ error: 'Compromisso não encontrado.' });

    const [[ev]] = await pool.query(`SELECT * FROM calendar_events WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (ev?.google_event_id) {
      await pushEventToGoogle(req.userId, ev);
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/calendar/events/:id', authenticate, async (req, res) => {
  try {
    const [[ev]] = await pool.query(`SELECT * FROM calendar_events WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!ev) return res.status(404).json({ error: 'Compromisso não encontrado.' });
    if (ev.google_event_id) {
      const auth = await getValidGoogleAccessToken(req.userId);
      if (auth) {
        await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(ev.google_event_id)}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${auth.token}` } }
        ).catch(() => {});
      }
    }
    await pool.query(`DELETE FROM calendar_events WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Feed iCalendar (.ics) assinável diretamente no Google Calendar
function escapeIcs(str = '') {
  return String(str).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function toIcsDate(dateStr, allDay = false) {
  if (allDay) return String(dateStr).slice(0, 10).replace(/-/g, '');
  const d = new Date(String(dateStr).replace(' ', 'T'));
  return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

app.get('/api/calendar/feed.ics', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(401).send('Token do feed de calendário inválido.');
    const [[tokenRow]] = await pool.query(
      `SELECT family_id, setting_value FROM family_settings WHERE setting_key = 'ics_feed_token' AND setting_value = ? LIMIT 1`,
      [String(token)]
    );
    if (!tokenRow) {
      return res.status(401).send('Token do feed de calendário inválido.');
    }
    const feedFamilyId = tokenRow.family_id || 'fam-default';

    const [[nameRow]] = await pool.query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'family_name'`,
      [feedFamilyId]
    );
    const calName = nameRow?.setting_value ? `${nameRow.setting_value} — CasaPlan` : 'CasaPlan — Agenda Familiar';

    const [events] = await pool.query(
      `SELECT * FROM calendar_events WHERE family_id = ? AND visibility = 'family' ORDER BY start_at ASC`,
      [feedFamilyId]
    );
    const [bills] = await pool.query(
      `SELECT * FROM transactions WHERE family_id = ? AND visibility = 'family' AND status = 'pending' AND due_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
      [feedFamilyId]
    );

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CasaPlan//Gestor Familiar//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${escapeIcs(calName)}`,
    ];

    for (const ev of events) {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:event-${ev.id}@casaplan.local`);
      lines.push(`SUMMARY:${escapeIcs(ev.title)}`);
      if (ev.description) lines.push(`DESCRIPTION:${escapeIcs(ev.description)}`);
      if (ev.location) lines.push(`LOCATION:${escapeIcs(ev.location)}`);
      if (ev.all_day) {
        lines.push(`DTSTART;VALUE=DATE:${toIcsDate(ev.start_at, true)}`);
        lines.push(`DTEND;VALUE=DATE:${toIcsDate(ev.end_at, true)}`);
      } else {
        lines.push(`DTSTART:${toIcsDate(ev.start_at, false)}`);
        lines.push(`DTEND:${toIcsDate(ev.end_at, false)}`);
      }
      lines.push('END:VEVENT');
    }

    for (const b of bills) {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:bill-${b.id}@casaplan.local`);
      lines.push(`SUMMARY:${escapeIcs(`${b.type === 'income' ? 'Recebimento' : 'Vencimento'}: ${b.title} (R$ ${Number(b.amount).toFixed(2)})`)}`);
      lines.push(`DTSTART;VALUE=DATE:${toIcsDate(b.due_date, true)}`);
      lines.push(`DTEND;VALUE=DATE:${toIcsDate(addDays(b.due_date, 1), true)}`);
      lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="casaplan-familia.ics"');
    res.send(lines.join('\r\n'));
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// Google Calendar OAuth2
app.get('/api/google-calendar/status', authenticate, async (req, res) => {
  try {
    const [[user]] = await pool.query(
      `SELECT google_access_token, google_refresh_token, google_calendar_id FROM users WHERE id = ?`,
      [req.userId]
    );
    let [[tokenRow]] = await pool.query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'ics_feed_token'`,
      [req.familyId]
    );
    if (!tokenRow?.setting_value) {
      const freshToken = crypto.randomBytes(24).toString('hex');
      await pool.query(
        `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'ics_feed_token', ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [req.familyId, freshToken]
      );
      tokenRow = { setting_value: freshToken };
    }
    const baseHost = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
    res.json({
      oauthConfigured: isGoogleOAuthConfigured(),
      connected: Boolean(user?.google_access_token || user?.google_refresh_token),
      calendarId: user?.google_calendar_id || 'primary',
      icsFeedUrl: `${baseHost}/api/calendar/feed.ics?token=${tokenRow.setting_value}`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/google-calendar/auth-url', authenticate, (req, res) => {
  if (!isGoogleOAuthConfigured()) {
    return res.status(400).json({
      error: 'Credenciais OAuth do Google (GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET) ainda não configuradas no .env.',
    });
  }
  const state = jwt.sign({ userId: req.userId }, JWT_SECRET, { expiresIn: '15m' });
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI || `http://localhost:${PORT}/api/google-calendar/callback`,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/calendar.events',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

app.get('/api/google-calendar/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    if (!code || !state) return res.status(400).send('Parâmetros OAuth inválidos.');
    const decoded = jwt.verify(String(state), JWT_SECRET);

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI || `http://localhost:${PORT}/api/google-calendar/callback`,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResp.ok) {
      return res.redirect(`${FRONTEND_URL}/calendario?google=error`);
    }

    const tokens = await tokenResp.json();
    const expiry = new Date(Date.now() + (tokens.expires_in || 3600) * 1000);
    await pool.query(
      `UPDATE users SET google_access_token = ?, google_refresh_token = COALESCE(?, google_refresh_token), google_token_expiry = ? WHERE id = ?`,
      [tokens.access_token, tokens.refresh_token || null, expiry, decoded.userId]
    );

    res.redirect(`${FRONTEND_URL}/calendario?google=connected`);
  } catch {
    res.redirect(`${FRONTEND_URL}/calendario?google=error`);
  }
});

app.post('/api/google-calendar/sync', authenticate, async (req, res) => {
  try {
    const auth = await getValidGoogleAccessToken(req.userId);
    if (!auth) {
      return res.status(400).json({ error: 'Conta Google não conectada.' });
    }

    // 1. Puxa próximos 60 dias do Google Calendar
    const timeMin = new Date(Date.now() - 7 * 86400000).toISOString();
    const timeMax = new Date(Date.now() + 60 * 86400000).toISOString();
    const resp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime`,
      { headers: { Authorization: `Bearer ${auth.token}` } }
    );
    if (!resp.ok) return res.status(502).json({ error: 'Falha ao consultar Google Calendar.' });

    const data = await resp.json();
    let imported = 0;
    for (const item of data.items || []) {
      if (!item.id || item.status === 'cancelled') continue;
      const [[exists]] = await pool.query(`SELECT id FROM calendar_events WHERE family_id = ? AND google_event_id = ?`, [req.familyId, item.id]);
      if (exists) continue;

      const isAllDay = Boolean(item.start?.date && !item.start?.dateTime);
      const startAt = isAllDay
        ? `${item.start.date} 00:00:00`
        : new Date(item.start.dateTime).toISOString().replace('T', ' ').slice(0, 19);
      const endAt = isAllDay
        ? `${item.end?.date || item.start.date} 23:59:00`
        : new Date(item.end?.dateTime || item.start.dateTime).toISOString().replace('T', ' ').slice(0, 19);

      await pool.query(
        `INSERT INTO calendar_events (id, family_id, title, description, location, start_at, end_at, all_day, category, color, owner_id, visibility, google_event_id, google_html_link)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Google Calendar', '#4285F4', ?, 'family', ?, ?)`,
        [uuid(), req.familyId, item.summary || 'Evento Google', item.description || null, item.location || null, startAt, endAt, isAllDay ? 1 : 0, req.userId, item.id, item.htmlLink || null]
      );
      imported++;
    }

    // 2. Envia eventos locais ainda não sincronizados
    const [unsynced] = await pool.query(
      `SELECT * FROM calendar_events WHERE family_id = ? AND owner_id = ? AND google_event_id IS NULL AND start_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
      [req.familyId, req.userId]
    );
    let pushed = 0;
    for (const ev of unsynced) {
      const resPush = await pushEventToGoogle(req.userId, ev);
      if (resPush) pushed++;
    }

    res.json({ ok: true, imported, pushed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/google-calendar/disconnect', authenticate, async (req, res) => {
  try {
    await pool.query(
      `UPDATE users SET google_access_token = NULL, google_refresh_token = NULL, google_token_expiry = NULL WHERE id = ?`,
      [req.userId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 11. CONFIGURAÇÕES DA FAMÍLIA & DASHBOARD CONSOLIDADO
// ==============================================================================
async function geocodeCityOpenMeteo(cityName) {
  if (!cityName || !String(cityName).trim()) return null;
  const clean = String(cityName).trim();
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&language=pt&format=json`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (resp.ok) {
      const data = await resp.json();
      const hit = data?.results?.[0];
      if (hit && typeof hit.latitude === 'number' && typeof hit.longitude === 'number') {
        return { name: hit.name || clean, lat: String(hit.latitude), lon: String(hit.longitude) };
      }
    }
  } catch {
    // fallback para Nominatim
  }
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=json&limit=1`;
    const nomResp = await fetch(nomUrl, {
      headers: { 'User-Agent': 'CasaPlan/1.0 (https://casa.enfplus.com.br)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!nomResp.ok) return null;
    const nomData = await nomResp.json();
    const first = nomData?.[0];
    if (!first?.lat || !first?.lon) return null;
    return {
      name: clean,
      lat: String(first.lat),
      lon: String(first.lon),
    };
  } catch {
    return null;
  }
}

app.get('/api/settings', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT setting_key, setting_value FROM family_settings WHERE family_id = ?`,
      [req.familyId]
    );
    const settings = {};
    for (const r of rows) settings[r.setting_key] = r.setting_value;
    // Garante unificação entre default_split_mode e finance_default_split
    const unifiedSplit = settings.default_split_mode || settings.finance_default_split || 'proportional';
    settings.default_split_mode = unifiedSplit;
    settings.finance_default_split = unifiedSplit;

    const hasPin = Boolean((settings.parental_pin || '').trim());
    settings.has_parental_pin = hasPin ? '1' : '0';
    if (req.isAdmin && req.userRole !== 'tablet' && !settings.alexa_skill_token) {
      const freshToken = crypto.randomBytes(24).toString('hex');
      await pool.query(
        `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'alexa_skill_token', ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [req.familyId, freshToken]
      );
      settings.alexa_skill_token = freshToken;
    }
    // Nunca expõe o PIN em texto claro nem tokens privados para o usuário Tablet ou não-admin
    if (!req.isAdmin || req.userRole === 'tablet') {
      delete settings.parental_pin;
      delete settings.ics_feed_token;
      delete settings.gemini_api_key;
      delete settings.whatsapp_webhook_token;
      delete settings.alexa_skill_token;
    }
    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/verify-pin', authenticate, authLimiter, async (req, res) => {
  try {
    const candidate = String(req.body?.pin || '').replace(/\D/g, '').trim();
    const [[row]] = await pool.query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'parental_pin'`,
      [req.familyId]
    );
    const configured = String(row?.setting_value || '').trim();
    if (!configured) {
      if (req.userRole === 'tablet') {
        return res.status(403).json({ valid: false, hasPin: false, error: 'Defina um PIN Parental no Administrador antes de desbloquear no Tablet.' });
      }
      return res.json({ valid: true, hasPin: false, pin_token: signPinToken(req) });
    }
    if (candidate && candidate === configured) {
      return res.json({ valid: true, hasPin: true, pin_token: signPinToken(req) });
    }
    return res.status(401).json({ valid: false, hasPin: true, error: 'PIN incorreto.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings', authenticate, requireAdmin, async (req, res) => {
  try {
    const {
      family_name, default_split_mode, regenerate_ics_token, regenerate_webhook_token, regenerate_alexa_token,
      weather_city, weather_lat, weather_lon, home_address, home_reference, parental_pin, weekly_spending_limit,
      proactive_morning_enabled, proactive_morning_time, proactive_alerts_enabled, auto_backup_enabled,
    } = req.body;
    const upsertSetting = async (key, val) => {
      if (val === undefined) return;
      await pool.query(
        `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [req.familyId, key, String(val).trim()]
      );
    };

    if (family_name !== undefined && String(family_name).trim()) {
      await upsertSetting('family_name', family_name);
      await pool.query(`UPDATE families SET name = ? WHERE id = ?`, [String(family_name).trim(), req.familyId]).catch(() => {});
    }
    if (default_split_mode !== undefined) {
      const cleanMode = ['proportional', 'equal', 'none'].includes(default_split_mode) ? default_split_mode : 'proportional';
      await upsertSetting('default_split_mode', cleanMode);
      await upsertSetting('finance_default_split', cleanMode);
    }
    if (weather_city !== undefined) {
      await upsertSetting('weather_city', weather_city);
      if (weather_lat !== undefined && weather_lon !== undefined) {
        await upsertSetting('weather_lat', weather_lat);
        await upsertSetting('weather_lon', weather_lon);
      } else {
        const geo = await geocodeCityOpenMeteo(weather_city);
        if (geo) {
          await upsertSetting('weather_lat', geo.lat);
          await upsertSetting('weather_lon', geo.lon);
        }
      }
      clearWeatherCache(req.familyId);
    } else {
      await upsertSetting('weather_lat', weather_lat);
      await upsertSetting('weather_lon', weather_lon);
    }

    await upsertSetting('home_address', home_address);
    await upsertSetting('home_reference', home_reference);
    await upsertSetting('parental_pin', parental_pin);
    await upsertSetting('weekly_spending_limit', weekly_spending_limit);
    await upsertSetting('proactive_morning_enabled', proactive_morning_enabled);
    await upsertSetting('proactive_morning_time', proactive_morning_time);
    await upsertSetting('proactive_alerts_enabled', proactive_alerts_enabled);
    await upsertSetting('auto_backup_enabled', auto_backup_enabled);
    if (regenerate_ics_token) {
      await upsertSetting('ics_feed_token', crypto.randomBytes(24).toString('hex'));
    }
    if (regenerate_webhook_token) {
      await upsertSetting('whatsapp_webhook_token', crypto.randomBytes(20).toString('hex'));
    }
    if (regenerate_alexa_token) {
      await upsertSetting('alexa_skill_token', crypto.randomBytes(24).toString('hex'));
    }
    const [rows] = await pool.query(`SELECT setting_key, setting_value FROM family_settings WHERE family_id = ?`, [req.familyId]);
    const settings = {};
    for (const r of rows) settings[r.setting_key] = r.setting_value;
    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 12. FASE 2 — CASA & ROTINA (COMPRAS, CARDÁPIO, MURAL DE RECADOS, CONTATOS)
// ==============================================================================
function hasSensitivePinAccess(req) {
  if (req.userRole !== 'tablet') return true;
  const pinToken = req.headers['x-pin-token'];
  if (!pinToken || typeof pinToken !== 'string') return false;
  try {
    const decoded = jwt.verify(pinToken, JWT_SECRET);
    return Boolean(decoded?.pinVerified && (decoded.family_id || 'fam-default') === req.familyId);
  } catch {
    return false;
  }
}

app.get('/api/shopping', authenticate, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT s.*, u.name AS added_by_name
       FROM shopping_items s
       LEFT JOIN users u ON u.id = s.added_by
       WHERE s.family_id = ?
       ORDER BY s.is_checked ASC, s.category ASC, s.created_at DESC`,
      [req.familyId]
    );
    res.json({
      items: items.map((i) => ({
        ...i,
        estimated_price: Number(i.estimated_price || 0),
        is_checked: Boolean(i.is_checked),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/shopping', authenticate, async (req, res) => {
  try {
    const { name, quantity = '1 un', category = 'Mercado', estimated_price = 0 } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Nome do item é obrigatório.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO shopping_items (id, family_id, name, quantity, category, estimated_price, added_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, String(name).trim(), quantity, category, Number(estimated_price || 0), req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/shopping/:id', authenticate, async (req, res) => {
  try {
    const { is_checked, name, quantity, category, estimated_price } = req.body;
    const fields = [];
    const params = [];
    if (is_checked !== undefined) { fields.push('is_checked = ?'); params.push(is_checked ? 1 : 0); }
    if (name !== undefined) { fields.push('name = ?'); params.push(String(name).trim()); }
    if (quantity !== undefined) { fields.push('quantity = ?'); params.push(quantity); }
    if (category !== undefined) { fields.push('category = ?'); params.push(category); }
    if (estimated_price !== undefined) { fields.push('estimated_price = ?'); params.push(Number(estimated_price || 0)); }
    if (fields.length > 0) {
      params.push(req.params.id, req.familyId);
      await pool.query(`UPDATE shopping_items SET ${fields.join(', ')} WHERE id = ? AND family_id = ?`, params);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/shopping/checked', authenticate, async (req, res) => {
  try {
    const [result] = await pool.query(`DELETE FROM shopping_items WHERE family_id = ? AND is_checked = 1`, [req.familyId]);
    res.json({ ok: true, deleted: result.affectedRows || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/shopping/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM shopping_items WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Finalizar compras no mercado -> lança despesa no Financeiro automaticamente!
app.post('/api/shopping/checkout', authenticate, async (req, res) => {
  try {
    const { total_amount, title = 'Compras de Supermercado', payment_method = 'debito', split_type = 'proportional', clear_checked = true } = req.body;
    const amount = Number(total_amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Informe o valor total da compra.' });

    const txId = uuid();
    const today = formatDateOnly(new Date());
    const [[marketCat]] = await pool.query(
      `SELECT id FROM categories WHERE (id = 'cat-exp-mercado' OR LOWER(name) = 'mercado') AND (family_id IS NULL OR family_id = ?) LIMIT 1`,
      [req.familyId]
    );

    await pool.query(
      `INSERT INTO transactions (
        id, family_id, title, type, amount, category_id, due_date, paid_date, status,
        payment_method, owner_id, paid_by_id, visibility, split_type
      ) VALUES (?, ?, ?, 'expense', ?, ?, ?, ?, 'paid', ?, ?, ?, 'family', ?)`,
      [txId, req.familyId, String(title).trim(), amount, marketCat?.id || null, today, today, payment_method, req.userId, req.userId, split_type]
    );

    if (split_type && split_type !== 'none') {
      const splits = await computeSplits(amount, split_type, [], [], req.familyId);
      for (const s of splits) {
        await pool.query(
          `INSERT INTO transaction_splits (id, transaction_id, member_id, share_percentage, share_amount, is_settled)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [uuid(), txId, s.member_id, s.share_percentage, s.share_amount, s.member_id === req.userId ? 1 : 0]
        );
      }
    }

    if (clear_checked) {
      await pool.query(`DELETE FROM shopping_items WHERE family_id = ? AND is_checked = 1`, [req.familyId]);
    }

    res.status(201).json({ transaction_id: txId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cardápio Semanal
app.get('/api/meals', authenticate, async (req, res) => {
  try {
    const [meals] = await pool.query(
      `SELECT * FROM meal_plans WHERE family_id = ? ORDER BY day_of_week ASC, meal_type ASC`,
      [req.familyId]
    );
    res.json({ meals });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/meals', authenticate, async (req, res) => {
  try {
    const { day_of_week, meal_type, title, ingredients } = req.body;
    if (day_of_week === undefined || !['lunch', 'dinner'].includes(meal_type)) {
      return res.status(400).json({ error: 'Dia da semana e refeição são obrigatórios.' });
    }
    if (!title || !title.trim()) {
      await pool.query(
        `DELETE FROM meal_plans WHERE family_id = ? AND day_of_week = ? AND meal_type = ?`,
        [req.familyId, day_of_week, meal_type]
      );
      return res.json({ ok: true });
    }
    await pool.query(
      `INSERT INTO meal_plans (id, family_id, day_of_week, meal_type, title, ingredients, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), ingredients = VALUES(ingredients), updated_by = VALUES(updated_by)`,
      [uuid(), req.familyId, day_of_week, meal_type, title.trim(), ingredients || null, req.userId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/meals/to-shopping', authenticate, async (req, res) => {
  try {
    const { ingredients } = req.body;
    const list = String(ingredients || '')
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const item of list) {
      await pool.query(
        `INSERT INTO shopping_items (id, family_id, name, quantity, category, added_by) VALUES (?, ?, ?, '1 un', 'Mercado', ?)`,
        [uuid(), req.familyId, item, req.userId]
      );
    }
    res.json({ added: list.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mural de Recados (Post-its)
app.get('/api/notes', authenticate, async (req, res) => {
  try {
    const [notes] = await pool.query(
      `SELECT n.*, u.name AS author_name, u.color AS author_color
       FROM family_notes n
       JOIN users u ON u.id = n.author_id
       WHERE n.family_id = ?
       ORDER BY n.is_pinned DESC, n.created_at DESC`,
      [req.familyId]
    );
    res.json({ notes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/notes', authenticate, async (req, res) => {
  try {
    const { content, color = '#fef08a' } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Escreva um recado.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO family_notes (id, family_id, content, color, author_id) VALUES (?, ?, ?, ?, ?)`,
      [id, req.familyId, content.trim(), color, req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/notes/:id', authenticate, async (req, res) => {
  try {
    const { content, color, is_pinned } = req.body;
    await pool.query(
      `UPDATE family_notes
       SET content = COALESCE(?, content),
           color = COALESCE(?, color),
           is_pinned = COALESCE(?, is_pinned)
       WHERE id = ? AND family_id = ?`,
      [
        content?.trim() || null,
        color || null,
        is_pinned !== undefined ? (is_pinned ? 1 : 0) : null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/notes/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM family_notes WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Contatos Úteis
app.get('/api/contacts', authenticate, async (req, res) => {
  try {
    const [contacts] = await pool.query(
      `SELECT * FROM useful_contacts WHERE family_id = ? ORDER BY category ASC, name ASC`,
      [req.familyId]
    );
    res.json({ contacts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/contacts', authenticate, async (req, res) => {
  try {
    const { name, category = 'Casa', phone, notes } = req.body;
    if (!name?.trim() || !phone?.trim()) return res.status(400).json({ error: 'Nome e telefone são obrigatórios.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO useful_contacts (id, family_id, name, category, phone, notes) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, name.trim(), category, phone.trim(), notes || null]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/contacts/:id', authenticate, async (req, res) => {
  try {
    const { name, category = 'Casa', phone, notes = null } = req.body;
    if (!name?.trim() || !phone?.trim()) return res.status(400).json({ error: 'Nome e telefone são obrigatórios.' });
    await pool.query(
      `UPDATE useful_contacts SET name = ?, category = ?, phone = ?, notes = ? WHERE id = ? AND family_id = ?`,
      [name.trim(), category, phone.trim(), notes?.trim() || null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/contacts/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM useful_contacts WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 13. FASE 2 — INTELIGÊNCIA FINANCEIRA (COFRINHOS, TETO DE GASTOS, RADAR & CSV)
// ==============================================================================
app.get('/api/goals', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [goals] = await pool.query(
      `SELECT g.*, u.name AS owner_name
       FROM savings_goals g
       JOIN users u ON u.id = g.owner_id
       WHERE g.family_id = ?
       ORDER BY g.created_at DESC`,
      [req.familyId]
    );
    const visible = goals.filter((g) => g.visibility === 'family' || g.owner_id === req.userId);
    const contribsByGoal = new Map();
    if (visible.length > 0) {
      const goalIds = visible.map((g) => g.id);
      const placeholders = goalIds.map(() => '?').join(',');
      const [allContribs] = await pool.query(
        `SELECT c.*, u.name AS member_name, u.color AS member_color
         FROM goal_contributions c JOIN users u ON u.id = c.member_id
         WHERE c.goal_id IN (${placeholders})
         ORDER BY c.created_at DESC`,
        goalIds
      );
      for (const c of allContribs) {
        const list = contribsByGoal.get(c.goal_id) || [];
        if (list.length < 10) {
          list.push({ ...c, amount: Number(c.amount) });
          contribsByGoal.set(c.goal_id, list);
        }
      }
    }
    const result = visible.map((g) => ({
      ...g,
      target_amount: Number(g.target_amount),
      current_amount: Number(g.current_amount),
      contributions: contribsByGoal.get(g.id) || [],
    }));
    res.json({ goals: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/goals', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { title, target_amount, current_amount = 0, target_date = null, color = '#0f766e', visibility = 'family' } = req.body;
    const targetVal = Number(target_amount);
    if (!title?.trim() || !Number.isFinite(targetVal) || targetVal <= 0) {
      return res.status(400).json({ error: 'Título e valor positivo da meta são obrigatórios.' });
    }
    const id = uuid();
    await pool.query(
      `INSERT INTO savings_goals (id, family_id, title, target_amount, current_amount, target_date, color, owner_id, visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, title.trim(), targetVal, Math.max(0, Number(current_amount || 0)), target_date || null, color, req.userId, visibility]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/goals/:id/contribute', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { amount, note } = req.body;
    const val = Number(amount || 0);
    if (!Number.isFinite(val) || val === 0) return res.status(400).json({ error: 'Informe o valor do aporte.' });
    const [[goal]] = await pool.query(`SELECT id FROM savings_goals WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!goal) return res.status(404).json({ error: 'Cofrinho não encontrado.' });

    await pool.query(
      `INSERT INTO goal_contributions (id, goal_id, member_id, amount, note) VALUES (?, ?, ?, ?, ?)`,
      [uuid(), req.params.id, req.userId, val, note || null]
    );
    await pool.query(
      `UPDATE savings_goals SET current_amount = GREATEST(0, current_amount + ?) WHERE id = ? AND family_id = ?`,
      [val, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/goals/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(`DELETE FROM savings_goals WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Teto de Gastos por Categoria (soma subcategorias automaticamente nos Grupos Principais)
app.get('/api/budgets', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const month = req.query.month || formatDateOnly(new Date()).slice(0, 7);
    const [rows] = await pool.query(
      `SELECT c.id AS category_id, c.name AS category_name, c.parent_id, c.color,
              COALESCE(b.monthly_limit, 0) AS monthly_limit,
              COALESCE(SUM(CASE WHEN t.type = 'expense' AND t.status != 'cancelled' AND (DATE_FORMAT(t.due_date, '%Y-%m') = ? OR t.invoice_month = ?) THEN t.amount ELSE 0 END), 0) AS direct_spent
       FROM categories c
       LEFT JOIN category_budgets b ON b.category_id = c.id AND b.family_id = ?
       LEFT JOIN transactions t ON t.category_id = c.id AND t.family_id = ? AND (t.visibility = 'family' OR t.owner_id = ?)
       WHERE c.type = 'expense' AND (c.family_id IS NULL OR c.family_id = ?)
       GROUP BY c.id, c.name, c.parent_id, c.color, b.monthly_limit
       ORDER BY (c.parent_id IS NOT NULL) ASC, c.name ASC`,
      [month, month, req.familyId, req.familyId, req.userId, req.familyId]
    );

    const childrenSpentByParent = new Map();
    for (const r of rows) {
      if (r.parent_id) {
        childrenSpentByParent.set(
          r.parent_id,
          Number(((childrenSpentByParent.get(r.parent_id) || 0) + Number(r.direct_spent || 0)).toFixed(2))
        );
      }
    }

    res.json({
      month,
      budgets: rows.map((r) => {
        const spent = r.parent_id
          ? Number(r.direct_spent || 0)
          : Number((Number(r.direct_spent || 0) + (childrenSpentByParent.get(r.category_id) || 0)).toFixed(2));
        const limit = Number(r.monthly_limit || 0);
        return {
          category_id: r.category_id,
          category_name: r.category_name,
          parent_id: r.parent_id || null,
          color: r.color,
          monthly_limit: limit,
          spent,
          percentage: limit > 0 ? Math.round((spent / limit) * 100) : 0,
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/budgets/:categoryId', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { monthly_limit } = req.body;
    const limitVal = Math.max(0, Number(monthly_limit || 0));
    await pool.query(
      `INSERT INTO category_budgets (id, family_id, category_id, monthly_limit) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE monthly_limit = VALUES(monthly_limit)`,
      [uuid(), req.familyId, req.params.categoryId, limitVal]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Radar de Assinaturas & Custo Fixo Mensal
app.get('/api/finance/subscriptions-radar', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.title, t.amount, t.recurrence_interval, t.due_date, c.name AS category_name, c.color AS category_color,
              COALESCE(t.recurrence_group_id, t.id) AS grp
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.family_id = ? AND t.type = 'expense' AND t.is_recurring = 1 AND t.status != 'cancelled'
         AND (t.visibility = 'family' OR t.owner_id = ?)
       ORDER BY t.due_date DESC`,
      [req.familyId, req.userId]
    );
    const seen = new Map();
    for (const r of rows) {
      if (!seen.has(r.grp)) {
        const amt = Number(r.amount);
        const monthlyEq = r.recurrence_interval === 'yearly' ? amt / 12 : r.recurrence_interval === 'weekly' ? amt * 4.33 : amt;
        seen.set(r.grp, {
          title: r.title,
          amount: amt,
          interval: r.recurrence_interval || 'monthly',
          monthly_equivalent: Number(monthlyEq.toFixed(2)),
          yearly_equivalent: Number((monthlyEq * 12).toFixed(2)),
          category_name: r.category_name || 'Fixa',
          category_color: r.category_color || '#0891b2',
        });
      }
    }
    const items = Array.from(seen.values()).sort((a, b) => b.monthly_equivalent - a.monthly_equivalent);
    const totalMonthly = items.reduce((s, i) => s + i.monthly_equivalent, 0);
    res.json({
      items,
      totalMonthly: Number(totalMonthly.toFixed(2)),
      totalYearly: Number((totalMonthly * 12).toFixed(2)),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Importação em lote via CSV
app.post('/api/transactions/import-csv', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { items, credit_card_id = null, visibility = 'family', split_type = 'none' } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Nenhum lançamento válido encontrado para importar.' });
    }
    let imported = 0;
    for (const it of items) {
      if (!it.title || !it.amount || !it.due_date) continue;
      const amt = Math.abs(Number(it.amount));
      if (!Number.isFinite(amt) || amt <= 0) continue;
      const txId = uuid();
      await pool.query(
        `INSERT INTO transactions (
          id, family_id, title, type, amount, category_id, due_date, status, payment_method, credit_card_id, invoice_month, owner_id, visibility, split_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
        [
          txId,
          req.familyId,
          String(it.title).trim().slice(0, 180),
          it.type === 'income' ? 'income' : 'expense',
          amt,
          it.category_id || null,
          it.due_date,
          credit_card_id ? 'credito' : 'debito',
          credit_card_id || null,
          credit_card_id ? String(it.due_date).slice(0, 7) : null,
          req.userId,
          visibility,
          it.type === 'income' ? 'none' : split_type,
        ]
      );
      if (it.type !== 'income' && split_type !== 'none') {
        const splits = await computeSplits(amt, split_type, [], [], req.familyId);
        for (const s of splits) {
          await pool.query(
            `INSERT INTO transaction_splits (id, transaction_id, member_id, share_percentage, share_amount) VALUES (?, ?, ?, ?, ?)`,
            [uuid(), txId, s.member_id, s.share_percentage, s.share_amount]
          );
        }
      }
      imported++;
    }
    res.status(201).json({ imported });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 14. FASE 2 — COFRE DA CASA, GARAGEM/MANUTENÇÃO & SAÚDE/PETS
// ==============================================================================
app.get('/api/vault', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [docs] = await pool.query(
      `SELECT v.*, u.name AS owner_name
       FROM vault_documents v
       JOIN users u ON u.id = v.owner_id
       WHERE v.family_id = ?
       ORDER BY v.created_at DESC`,
      [req.familyId]
    );
    res.json({ documents: docs.filter((d) => d.visibility === 'family' || d.owner_id === req.userId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vault', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const {
      title,
      category = 'Documento',
      file_url = null,
      notes = null,
      warranty_expiry = null,
      visibility = 'family',
      is_protected = false,
    } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Título é obrigatório.' });
    const protectedFlag = is_protected ? 1 : 0;
    if (protectedFlag) {
      const [[pinRow]] = await pool.query(
        `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'parental_pin'`,
        [req.familyId]
      );
      if (!String(pinRow?.setting_value || '').trim()) {
        return res.status(400).json({ error: 'Cadastre um PIN da família antes de proteger documentos.' });
      }
    }
    const id = uuid();
    await pool.query(
      `INSERT INTO vault_documents (id, family_id, title, category, file_url, notes, warranty_expiry, owner_id, visibility, is_protected)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, title.trim(), category, file_url, notes, warranty_expiry || null, req.userId, visibility, protectedFlag]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/vault/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const {
      title,
      category = 'Documento',
      file_url,
      notes = null,
      warranty_expiry = null,
      visibility = 'family',
      is_protected = false,
    } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Título é obrigatório.' });
    const protectedFlag = is_protected ? 1 : 0;
    if (protectedFlag) {
      const [[pinRow]] = await pool.query(
        `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'parental_pin'`,
        [req.familyId]
      );
      if (!String(pinRow?.setting_value || '').trim()) {
        return res.status(400).json({ error: 'Cadastre um PIN da família antes de proteger documentos.' });
      }
    }
    await pool.query(
      `UPDATE vault_documents
       SET title = ?, category = ?, file_url = COALESCE(?, file_url), notes = ?, warranty_expiry = ?, visibility = ?, is_protected = ?
       WHERE id = ? AND family_id = ?`,
      [title.trim(), category, file_url !== undefined ? (file_url || null) : null, notes?.trim() || null, warranty_expiry || null, visibility, protectedFlag, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/vault/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(`DELETE FROM vault_documents WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Garagem & Manutenção Preventiva
app.get('/api/maintenance', authenticate, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT * FROM maintenance_items WHERE family_id = ? ORDER BY next_due_date IS NULL, next_due_date ASC`,
      [req.familyId]
    );
    res.json({ items: items.map((i) => ({ ...i, estimated_cost: Number(i.estimated_cost || 0) })) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/maintenance', authenticate, async (req, res) => {
  try {
    const { asset_name, asset_type = 'vehicle', service_title, last_done_date, next_due_date, current_km, next_due_km, estimated_cost = 0, notes } = req.body;
    if (!asset_name?.trim() || !service_title?.trim()) return res.status(400).json({ error: 'Bem/Veículo e serviço são obrigatórios.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO maintenance_items (id, family_id, asset_name, asset_type, service_title, last_done_date, next_due_date, current_km, next_due_km, estimated_cost, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, asset_name.trim(), asset_type, service_title.trim(), last_done_date || null, next_due_date || null, current_km || null, next_due_km || null, Number(estimated_cost || 0), notes || null]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/maintenance/:id', authenticate, async (req, res) => {
  try {
    const { asset_name, asset_type = 'vehicle', service_title, last_done_date, next_due_date, current_km, next_due_km, estimated_cost = 0, notes } = req.body;
    if (!asset_name?.trim() || !service_title?.trim()) return res.status(400).json({ error: 'Bem/Veículo e serviço são obrigatórios.' });
    await pool.query(
      `UPDATE maintenance_items
       SET asset_name = ?, asset_type = ?, service_title = ?, last_done_date = ?, next_due_date = ?,
           current_km = ?, next_due_km = ?, estimated_cost = ?, notes = ?
       WHERE id = ? AND family_id = ?`,
      [
        asset_name.trim(), asset_type, service_title.trim(),
        last_done_date || null, next_due_date || null,
        current_km !== '' && current_km !== null && current_km !== undefined ? Number(current_km) : null,
        next_due_km !== '' && next_due_km !== null && next_due_km !== undefined ? Number(next_due_km) : null,
        Number(estimated_cost || 0), notes?.trim() || null, req.params.id, req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/maintenance/:id/done', authenticate, async (req, res) => {
  try {
    const [[item]] = await pool.query(`SELECT * FROM maintenance_items WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!item) return res.status(404).json({ error: 'Manutenção não encontrada.' });
    const today = formatDateOnly(new Date());
    const {
      done_date = today,
      next_months = 6,
      next_due_date = null,
      current_km = null,
      next_due_km = null,
      actual_cost = 0,
      launch_expense = false,
    } = req.body;

    const cleanDone = normDateOnly(done_date) || today;
    const computedNext = normDateOnly(next_due_date) || addMonths(cleanDone, Math.max(1, parseInt(next_months || 6, 10)));
    const newCurKm = current_km !== '' && current_km !== null && current_km !== undefined ? Number(current_km) : item.current_km;
    const newNextKm = next_due_km !== '' && next_due_km !== null && next_due_km !== undefined
      ? Number(next_due_km)
      : (newCurKm && item.asset_type === 'vehicle' ? Number(newCurKm) + 10000 : item.next_due_km);

    await pool.query(
      `UPDATE maintenance_items
       SET last_done_date = ?, next_due_date = ?, current_km = ?, next_due_km = ?
       WHERE id = ? AND family_id = ?`,
      [cleanDone, computedNext, newCurKm || null, newNextKm || null, req.params.id, req.familyId]
    );

    let transactionId = null;
    const costVal = Number(actual_cost || 0);
    if (launch_expense && costVal > 0) {
      const [[ruleRow]] = await pool.query(
        `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key IN ('default_split_mode', 'finance_default_split') LIMIT 1`,
        [req.familyId]
      ).catch(() => [[null]]);
      const splitMode = ruleRow?.setting_value === 'equal' ? 'equal' : ruleRow?.setting_value === 'none' ? 'none' : 'proportional';
      transactionId = uuid();
      await pool.query(
        `INSERT INTO transactions (
          id, family_id, title, type, amount, due_date, paid_date, status, payment_method, owner_id, paid_by_id, visibility, split_type
        ) VALUES (?, ?, ?, 'expense', ?, ?, ?, 'paid', 'pix', ?, ?, 'family', ?)`,
        [transactionId, req.familyId, `${item.asset_name}: ${item.service_title}`, costVal, cleanDone, cleanDone, req.userId, req.userId, splitMode]
      );
      if (splitMode !== 'none') {
        const splits = await computeSplits(costVal, splitMode, [], [], req.familyId);
        for (const s of splits) {
          await pool.query(
            `INSERT INTO transaction_splits (id, transaction_id, member_id, share_percentage, share_amount, is_settled)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [uuid(), transactionId, s.member_id, s.share_percentage, s.share_amount, s.member_id === req.userId ? 1 : 0]
          );
        }
      }
    }

    res.json({ ok: true, last_done_date: cleanDone, next_due_date: computedNext, transactionId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/maintenance/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM maintenance_items WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Saúde & Pets
app.get('/api/health-records', authenticate, async (req, res) => {
  try {
    const [records] = await pool.query(
      `SELECT * FROM health_records WHERE family_id = ? ORDER BY next_due_date IS NULL, next_due_date ASC, created_at DESC`,
      [req.familyId]
    );
    res.json({ records });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health-records', authenticate, async (req, res) => {
  try {
    const { subject_name, subject_type = 'member', record_type = 'vaccine', title, schedule_info, record_date, next_due_date, provider_name, notes } = req.body;
    if (!subject_name?.trim() || !title?.trim()) return res.status(400).json({ error: 'Pessoa/Pet e título são obrigatórios.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO health_records (id, family_id, subject_name, subject_type, record_type, title, schedule_info, record_date, next_due_date, provider_name, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, subject_name.trim(), subject_type, record_type, title.trim(), schedule_info || null, record_date || null, next_due_date || null, provider_name || null, notes || null]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health-records/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM health_records WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 15. FASE 2 — ENGAJAMENTO (PONTOS, MESADA/RECOMPENSAS) & RESUMO DIÁRIO
// ==============================================================================
app.get('/api/gamification', authenticate, async (req, res) => {
  try {
    const [members] = await pool.query(
      `SELECT id, name, color, relationship FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet'`,
      [req.familyId]
    );
    const [logs] = await pool.query(
      `SELECT l.member_id, SUM(l.points) AS total_points
       FROM member_points_log l
       JOIN users u ON u.id = l.member_id
       WHERE u.family_id = ?
       GROUP BY l.member_id`,
      [req.familyId]
    );
    const ptsMap = new Map(logs.map((l) => [l.member_id, Number(l.total_points || 0)]));

    const leaderboard = members
      .map((m) => ({ ...m, points: ptsMap.get(m.id) || 0 }))
      .sort((a, b) => b.points - a.points);

    const [rewards] = await pool.query(
      `SELECT * FROM family_rewards WHERE family_id = ? AND is_active = 1 ORDER BY points_cost ASC`,
      [req.familyId]
    );
    const [history] = await pool.query(
      `SELECT l.*, u.name AS member_name, u.color AS member_color
       FROM member_points_log l JOIN users u ON u.id = l.member_id
       WHERE u.family_id = ? AND u.role != 'tablet'
       ORDER BY l.created_at DESC LIMIT 20`,
      [req.familyId]
    );

    res.json({
      leaderboard,
      rewards: rewards.map((r) => ({ ...r, allowance_value: Number(r.allowance_value || 0) })),
      history,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rewards', authenticate, async (req, res) => {
  try {
    const { title, points_cost = 50, allowance_value = 0 } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Título da recompensa é obrigatório.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO family_rewards (id, family_id, title, points_cost, allowance_value) VALUES (?, ?, ?, ?, ?)`,
      [id, req.familyId, title.trim(), Math.max(1, Number(points_cost)), Number(allowance_value || 0)]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rewards/:id/redeem', authenticate, async (req, res) => {
  try {
    const memberId = req.body.member_id || req.userId;
    const [[reward]] = await pool.query(`SELECT * FROM family_rewards WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!reward) return res.status(404).json({ error: 'Recompensa não encontrada.' });

    const [[ptsRow]] = await pool.query(
      `SELECT COALESCE(SUM(points), 0) AS total FROM member_points_log WHERE member_id = ?`,
      [memberId]
    );
    if (Number(ptsRow.total) < reward.points_cost) {
      return res.status(400).json({ error: 'Pontos insuficientes para resgatar esta recompensa.' });
    }

    await pool.query(
      `INSERT INTO reward_redemptions (id, reward_id, member_id, points_spent) VALUES (?, ?, ?, ?)`,
      [uuid(), reward.id, memberId, reward.points_cost]
    );
    await pool.query(
      `INSERT INTO member_points_log (id, member_id, points, reason) VALUES (?, ?, ?, ?)`,
      [uuid(), memberId, -reward.points_cost, `Resgate: ${reward.title}`]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/rewards/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`UPDATE family_rewards SET is_active = 0 WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Resumo Diário Estruturado (para tela de Resumo / WhatsApp / Notificação)
app.get('/api/digest/today', authenticate, async (req, res) => {
  try {
    const today = formatDateOnly(new Date());
    const inThreeDays = addDays(today, 3);
    const inThirtyDays = addDays(today, 30);

    const canSeeSensitive = hasSensitivePinAccess(req);
    const [bills] = !canSeeSensitive
      ? [[]]
      : await pool.query(
          `SELECT title, amount, due_date, type FROM transactions
           WHERE family_id = ? AND status = 'pending' AND due_date <= ? AND (visibility = 'family' OR owner_id = ?)
           ORDER BY due_date ASC`,
          [req.familyId, inThreeDays, req.userId]
        );
    const [tasks] = await pool.query(
      `SELECT t.title, t.priority, t.due_date, u.name AS assignee_name
       FROM tasks t LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.family_id = ? AND t.status != 'done' AND (t.due_date IS NULL OR t.due_date <= ?)
         AND (t.visibility = 'family' OR t.created_by = ? OR t.assigned_to = ?)
       ORDER BY t.due_date ASC LIMIT 10`,
      [req.familyId, inThreeDays, req.userId, req.userId]
    );
    const [events] = await pool.query(
      `SELECT title, start_at, location FROM calendar_events
       WHERE family_id = ? AND DATE(start_at) = ? AND (visibility = 'family' OR owner_id = ?)
       ORDER BY start_at ASC`,
      [req.familyId, today, req.userId]
    );
    const [alertsMaint] = await pool.query(
      `SELECT asset_name, service_title, next_due_date FROM maintenance_items
       WHERE family_id = ? AND next_due_date IS NOT NULL AND next_due_date <= ?`,
      [req.familyId, inThirtyDays]
    );
    const [alertsHealth] = await pool.query(
      `SELECT subject_name, title, next_due_date FROM health_records
       WHERE family_id = ? AND next_due_date IS NOT NULL AND next_due_date <= ?`,
      [req.familyId, inThirtyDays]
    );
    const [alertsWarranty] = !canSeeSensitive
      ? [[]]
      : await pool.query(
          `SELECT title, warranty_expiry FROM vault_documents
           WHERE family_id = ? AND warranty_expiry IS NOT NULL AND warranty_expiry <= ? AND (visibility = 'family' OR owner_id = ?)`,
          [req.familyId, inThirtyDays, req.userId]
        );

    res.json({
      date: today,
      bills: bills.map((b) => ({ ...b, amount: Number(b.amount) })),
      tasks,
      events,
      alerts: {
        maintenance: alertsMaint,
        health: alertsHealth,
        warranties: alertsWarranty,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 16. FASE 3 — GESTÃO ESCOLAR COMPLETA PARA AS CRIANÇAS
// ==============================================================================
app.get('/api/school/students', authenticate, async (req, res) => {
  try {
    const [students] = await pool.query(`SELECT * FROM students WHERE family_id = ? ORDER BY name ASC`, [req.familyId]);
    res.json({ students });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/school/students', authenticate, async (req, res) => {
  try {
    const { name, school_name, grade_level, shift = 'morning', teacher_name, school_phone, portal_url, color = '#7c3aed' } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Nome da criança é obrigatório.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO students (id, family_id, name, school_name, grade_level, shift, teacher_name, school_phone, portal_url, color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, name.trim(), school_name || null, grade_level || null, shift, teacher_name || null, school_phone || null, portal_url || null, color]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/school/students/:id', authenticate, async (req, res) => {
  try {
    const { name, school_name, grade_level, shift = 'morning', teacher_name, school_phone, portal_url, color = '#7c3aed' } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Nome da criança é obrigatório.' });
    await pool.query(
      `UPDATE students
       SET name = ?, school_name = ?, grade_level = ?, shift = ?, teacher_name = ?, school_phone = ?, portal_url = ?, color = ?
       WHERE id = ? AND family_id = ?`,
      [name.trim(), school_name?.trim() || null, grade_level?.trim() || null, shift, teacher_name?.trim() || null, school_phone?.trim() || null, portal_url?.trim() || null, color || '#7c3aed', req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/school/students/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM students WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Grade Horária & Atividades Extras
app.get('/api/school/schedule', authenticate, async (req, res) => {
  try {
    const { student_id } = req.query;
    let sql = `SELECT sc.*, s.name AS student_name, s.color AS student_color
               FROM school_schedule sc JOIN students s ON s.id = sc.student_id
               WHERE s.family_id = ?`;
    const params = [req.familyId];
    if (student_id) {
      sql += ` AND sc.student_id = ?`;
      params.push(student_id);
    }
    sql += ` ORDER BY sc.day_of_week ASC, sc.start_time ASC`;
    const [items] = await pool.query(sql, params);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/school/schedule', authenticate, async (req, res) => {
  try {
    const { student_id, day_of_week, start_time, end_time, subject, activity_type = 'class', bring_items, location } = req.body;
    if (!student_id || day_of_week === undefined || !start_time || !subject?.trim()) {
      return res.status(400).json({ error: 'Criança, dia, horário e matéria/atividade são obrigatórios.' });
    }
    if (end_time && String(end_time) < String(start_time)) {
      return res.status(400).json({ error: 'O horário de término não pode ser anterior ao início.' });
    }
    const [[st]] = await pool.query(`SELECT id FROM students WHERE id = ? AND family_id = ?`, [student_id, req.familyId]);
    if (!st) return res.status(404).json({ error: 'Criança não encontrada.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO school_schedule (id, student_id, day_of_week, start_time, end_time, subject, activity_type, bring_items, location)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, student_id, Number(day_of_week), start_time, end_time || null, subject.trim(), activity_type, bring_items || null, location || null]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/school/schedule/:id', authenticate, async (req, res) => {
  try {
    const { student_id, day_of_week, start_time, end_time, subject, activity_type = 'class', bring_items, location } = req.body;
    if (day_of_week === undefined || !start_time || !subject?.trim()) {
      return res.status(400).json({ error: 'Dia, horário e matéria/atividade são obrigatórios.' });
    }
    if (end_time && String(end_time) < String(start_time)) {
      return res.status(400).json({ error: 'O horário de término não pode ser anterior ao início.' });
    }
    await pool.query(
      `UPDATE school_schedule sc
       JOIN students s ON s.id = sc.student_id
       SET sc.student_id = COALESCE(?, sc.student_id),
           sc.day_of_week = ?,
           sc.start_time = ?,
           sc.end_time = ?,
           sc.subject = ?,
           sc.activity_type = ?,
           sc.bring_items = ?,
           sc.location = ?
       WHERE sc.id = ? AND s.family_id = ?`,
      [student_id || null, Number(day_of_week), start_time, end_time || null, subject.trim(), activity_type, bring_items?.trim() || null, location?.trim() || null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/school/schedule/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE sc FROM school_schedule sc JOIN students s ON s.id = sc.student_id WHERE sc.id = ? AND s.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Provas, Trabalhos & Deveres de Casa
app.get('/api/school/assignments', authenticate, async (req, res) => {
  try {
    const { student_id } = req.query;
    let sql = `SELECT a.*, s.name AS student_name, s.color AS student_color
               FROM school_assignments a JOIN students s ON s.id = a.student_id
               WHERE s.family_id = ?`;
    const params = [req.familyId];
    if (student_id) {
      sql += ` AND a.student_id = ?`;
      params.push(student_id);
    }
    sql += ` ORDER BY FIELD(a.status, 'pending', 'studying', 'done'), a.due_date ASC`;
    const [items] = await pool.query(sql, params);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/school/assignments', authenticate, async (req, res) => {
  try {
    const { student_id, subject, title, assignment_type = 'homework', due_date, status = 'pending', notes } = req.body;
    if (!student_id || !subject?.trim() || !title?.trim() || !due_date) {
      return res.status(400).json({ error: 'Criança, matéria, título e data são obrigatórios.' });
    }
    const [[st]] = await pool.query(`SELECT id FROM students WHERE id = ? AND family_id = ?`, [student_id, req.familyId]);
    if (!st) return res.status(404).json({ error: 'Criança não encontrada.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO school_assignments (id, student_id, subject, title, assignment_type, due_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, student_id, subject.trim(), title.trim(), assignment_type, due_date, status, notes || null]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/school/assignments/:id', authenticate, async (req, res) => {
  try {
    const { student_id, subject, title, assignment_type = 'homework', due_date, status = 'pending', notes = null } = req.body;
    if (!subject?.trim() || !title?.trim() || !due_date) {
      return res.status(400).json({ error: 'Matéria, título e data são obrigatórios.' });
    }
    await pool.query(
      `UPDATE school_assignments a
       JOIN students s ON s.id = a.student_id
       SET a.student_id = COALESCE(?, a.student_id),
           a.subject = ?,
           a.title = ?,
           a.assignment_type = ?,
           a.due_date = ?,
           a.status = ?,
           a.notes = ?
       WHERE a.id = ? AND s.family_id = ?`,
      [student_id || null, subject.trim(), title.trim(), assignment_type, due_date, status, notes?.trim() || null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/school/assignments/:id', authenticate, async (req, res) => {
  try {
    const { status } = req.body;
    await pool.query(
      `UPDATE school_assignments a JOIN students s ON s.id = a.student_id SET a.status = ? WHERE a.id = ? AND s.family_id = ?`,
      [status, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/school/assignments/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE a FROM school_assignments a JOIN students s ON s.id = a.student_id WHERE a.id = ? AND s.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Boletim & Notas
app.get('/api/school/grades', authenticate, async (req, res) => {
  try {
    const { student_id } = req.query;
    let sql = `SELECT g.*, s.name AS student_name
               FROM school_grades g JOIN students s ON s.id = g.student_id
               WHERE s.family_id = ?`;
    const params = [req.familyId];
    if (student_id) {
      sql += ` AND g.student_id = ?`;
      params.push(student_id);
    }
    sql += ` ORDER BY g.subject ASC, g.term ASC`;
    const [items] = await pool.query(sql, params);
    res.json({
      items: items.map((g) => ({
        ...g,
        score: Number(g.score),
        max_score: Number(g.max_score),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/school/grades', authenticate, async (req, res) => {
  try {
    const { student_id, subject, term = '1º Bimestre', score, max_score = 10, notes } = req.body;
    if (!student_id || !subject?.trim() || score === undefined || score === '') {
      return res.status(400).json({ error: 'Criança, matéria e nota são obrigatórios.' });
    }
    const scoreNum = Number(String(score).replace(',', '.'));
    const maxNum = Number(String(max_score || 10).replace(',', '.'));
    if (!Number.isFinite(scoreNum) || !Number.isFinite(maxNum) || maxNum <= 0 || scoreNum < 0 || scoreNum > maxNum) {
      return res.status(400).json({ error: 'Informe uma nota válida entre 0 e a nota máxima.' });
    }
    const [[st]] = await pool.query(`SELECT id FROM students WHERE id = ? AND family_id = ?`, [student_id, req.familyId]);
    if (!st) return res.status(404).json({ error: 'Criança não encontrada.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO school_grades (id, student_id, subject, term, score, max_score, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, student_id, subject.trim(), term, scoreNum, maxNum, notes || null]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/school/grades/:id', authenticate, async (req, res) => {
  try {
    const { student_id, subject, term = '1º Bimestre', score, max_score = 10, notes = null } = req.body;
    if (!subject?.trim() || score === undefined || score === '') {
      return res.status(400).json({ error: 'Matéria e nota são obrigatórios.' });
    }
    const scoreNum = Number(String(score).replace(',', '.'));
    const maxNum = Number(String(max_score || 10).replace(',', '.'));
    if (!Number.isFinite(scoreNum) || !Number.isFinite(maxNum) || maxNum <= 0 || scoreNum < 0 || scoreNum > maxNum) {
      return res.status(400).json({ error: 'Informe uma nota válida entre 0 e a nota máxima.' });
    }
    await pool.query(
      `UPDATE school_grades g
       JOIN students s ON s.id = g.student_id
       SET g.student_id = COALESCE(?, g.student_id),
           g.subject = ?,
           g.term = ?,
           g.score = ?,
           g.max_score = ?,
           g.notes = ?
       WHERE g.id = ? AND s.family_id = ?`,
      [student_id || null, subject.trim(), term, scoreNum, maxNum, notes?.trim() || null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/school/grades/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE g FROM school_grades g JOIN students s ON s.id = g.student_id WHERE g.id = ? AND s.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lista de Materiais, Livros & Uniformes (+ envio direto p/ Lista de Compras)
app.get('/api/school/supplies', authenticate, async (req, res) => {
  try {
    const { student_id } = req.query;
    let sql = `SELECT sp.*, s.name AS student_name
               FROM school_supplies sp JOIN students s ON s.id = sp.student_id
               WHERE s.family_id = ?`;
    const params = [req.familyId];
    if (student_id) {
      sql += ` AND sp.student_id = ?`;
      params.push(student_id);
    }
    sql += ` ORDER BY sp.is_acquired ASC, sp.category ASC, sp.item_name ASC`;
    const [items] = await pool.query(sql, params);
    res.json({ items: items.map((i) => ({ ...i, is_acquired: Boolean(i.is_acquired) })) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/school/supplies', authenticate, async (req, res) => {
  try {
    const { student_id, item_name, quantity = '1 un', category = 'Material' } = req.body;
    if (!student_id || !item_name?.trim()) return res.status(400).json({ error: 'Criança e item são obrigatórios.' });
    const [[st]] = await pool.query(`SELECT id FROM students WHERE id = ? AND family_id = ?`, [student_id, req.familyId]);
    if (!st) return res.status(404).json({ error: 'Criança não encontrada.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO school_supplies (id, student_id, item_name, quantity, category) VALUES (?, ?, ?, ?, ?)`,
      [id, student_id, item_name.trim(), quantity, category]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/school/supplies/:id', authenticate, async (req, res) => {
  try {
    const { item_name, quantity = '1 un', category = 'Material' } = req.body;
    if (!item_name?.trim()) return res.status(400).json({ error: 'O nome do item é obrigatório.' });
    await pool.query(
      `UPDATE school_supplies sp
       JOIN students s ON s.id = sp.student_id
       SET sp.item_name = ?, sp.quantity = ?, sp.category = ?
       WHERE sp.id = ? AND s.family_id = ?`,
      [item_name.trim(), quantity, category, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/school/supplies/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `UPDATE school_supplies sp JOIN students s ON s.id = sp.student_id SET sp.is_acquired = ? WHERE sp.id = ? AND s.family_id = ?`,
      [req.body.is_acquired ? 1 : 0, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/school/supplies/to-shopping', authenticate, async (req, res) => {
  try {
    const { student_id } = req.body;
    let sql = `SELECT sp.item_name, sp.quantity
               FROM school_supplies sp JOIN students s ON s.id = sp.student_id
               WHERE s.family_id = ? AND sp.is_acquired = 0`;
    const params = [req.familyId];
    if (student_id) {
      sql += ` AND sp.student_id = ?`;
      params.push(student_id);
    }
    const [pending] = await pool.query(sql, params);
    for (const it of pending) {
      await pool.query(
        `INSERT INTO shopping_items (id, family_id, name, quantity, category, added_by) VALUES (?, ?, ?, ?, 'Outros', ?)`,
        [uuid(), req.familyId, `🎒 ${it.item_name}`, it.quantity || '1 un', req.userId]
      );
    }
    res.json({ added: pending.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/school/supplies/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE sp FROM school_supplies sp JOIN students s ON s.id = sp.student_id WHERE sp.id = ? AND s.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 17. FASE 4 — PREMIUM OURO (PREVISÃO 12M, CLIMA, MOCHILA, EMERGÊNCIA, VIAGENS, BACKUP)
// ==============================================================================

// Item 1: Previsão Financeira 12 Meses ("Bola de Cristal")
app.get('/api/finance/forecast', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const monthsCount = Math.min(12, Math.max(3, parseInt(req.query.months || '12', 10)));
    const startMonth = formatDateOnly(new Date()).slice(0, 7);

    // Renda mensal base dos membros adultos como referência caso algum mês futuro ainda não tenha salário lançado
    const [[incomeBaseRow]] = await pool.query(
      `SELECT COALESCE(SUM(monthly_income), 0) AS total_base FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet'`,
      [req.familyId]
    );
    const baseSalarySum = Number(incomeBaseRow.total_base || 0);

    // Custo fixo recorrente mensal estimado
    const [recRows] = await pool.query(
      `SELECT COALESCE(recurrence_group_id, id) AS grp, amount, recurrence_interval
       FROM transactions
       WHERE family_id = ? AND type = 'expense' AND is_recurring = 1 AND status != 'cancelled'
         AND (visibility = 'family' OR owner_id = ?)`,
      [req.familyId, req.userId]
    );
    const seenRec = new Map();
    for (const r of recRows) {
      if (!seenRec.has(r.grp)) {
        const amt = Number(r.amount);
        seenRec.set(r.grp, r.recurrence_interval === 'yearly' ? amt / 12 : r.recurrence_interval === 'weekly' ? amt * 4.33 : amt);
      }
    }
    const recurringBaseline = Array.from(seenRec.values()).reduce((s, v) => s + v, 0);

    const endMonth = addMonths(`${startMonth}-01`, monthsCount - 1).slice(0, 7);
    const [allMonthRows] = await pool.query(
      `SELECT COALESCE(invoice_month, DATE_FORMAT(due_date, '%Y-%m')) AS ref_month,
              type,
              SUM(amount) AS total,
              SUM(CASE WHEN installment_total IS NOT NULL AND installment_total > 1 THEN amount ELSE 0 END) AS installments_total
       FROM transactions
       WHERE family_id = ? AND status != 'cancelled'
         AND COALESCE(invoice_month, DATE_FORMAT(due_date, '%Y-%m')) BETWEEN ? AND ?
         AND (visibility = 'family' OR owner_id = ?)
       GROUP BY ref_month, type`,
      [req.familyId, startMonth, endMonth, req.userId]
    );
    const rowsByMonth = new Map();
    for (const r of allMonthRows) {
      const list = rowsByMonth.get(r.ref_month) || [];
      list.push(r);
      rowsByMonth.set(r.ref_month, list);
    }

    const forecast = [];
    let cumulative = 0;

    for (let i = 0; i < monthsCount; i++) {
      const m = addMonths(`${startMonth}-01`, i).slice(0, 7);
      const rows = rowsByMonth.get(m) || [];

      const scheduledIncome = Number(rows.find((r) => r.type === 'income')?.total || 0);
      const scheduledExpense = Number(rows.find((r) => r.type === 'expense')?.total || 0);
      const installmentsTotal = Number(rows.find((r) => r.type === 'expense')?.installments_total || 0);

      const projectedIncome = scheduledIncome > 0 ? scheduledIncome : baseSalarySum;
      const projectedExpense = scheduledExpense > 0 ? scheduledExpense : Number(recurringBaseline.toFixed(2));
      const balance = Number((projectedIncome - projectedExpense).toFixed(2));
      cumulative = Number((cumulative + balance).toFixed(2));

      forecast.push({
        month: m,
        income: Number(projectedIncome.toFixed(2)),
        expense: Number(projectedExpense.toFixed(2)),
        installments: Number(installmentsTotal.toFixed(2)),
        balance,
        cumulative,
        isEstimated: scheduledIncome === 0 && scheduledExpense === 0,
      });
    }

    res.json({ forecast, baseSalarySum, recurringBaseline: Number(recurringBaseline.toFixed(2)) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Item 4: Clima ao Vivo por Família (módulo server/routes/weather.js)
const lazyPool = { query: (...args) => pool.query(...args) };
registerWeatherRoutes(app, { pool: lazyPool, authenticate, geocodeCityOpenMeteo });
registerAlexaRoutes(app, { pool: lazyPool, jwtVerify: (t) => jwt.verify(t, JWT_SECRET) });
registerJarvisRoutes(app, { pool: lazyPool, authenticate });

// Item 4: Mochila de Hoje (itens escolares do dia da semana atual)
app.get('/api/school/backpack-today', authenticate, async (req, res) => {
  try {
    const todayDow = new Date().getDay(); // 0=Dom, 1=Seg..6=Sab
    const [items] = await pool.query(
      `SELECT sc.*, s.name AS student_name, s.color AS student_color
       FROM school_schedule sc JOIN students s ON s.id = sc.student_id
       WHERE s.family_id = ? AND sc.day_of_week = ?
       ORDER BY sc.start_time ASC`,
      [req.familyId, todayDow]
    );
    res.json({ dayOfWeek: todayDow, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Item 2: Cartão de Emergência
app.get('/api/emergency/profiles', authenticate, async (req, res) => {
  try {
    const [profiles] = await pool.query(
      `SELECT * FROM emergency_profiles WHERE family_id = ? ORDER BY member_name ASC`,
      [req.familyId]
    );
    res.json({ profiles });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/emergency/profiles', authenticate, async (req, res) => {
  try {
    const {
      member_name, blood_type, allergies, doctor_name, health_plan_name, health_plan_number,
      emergency_medications, emergency_contact_name, emergency_contact_phone, notes,
    } = req.body;
    if (!member_name?.trim()) return res.status(400).json({ error: 'Nome é obrigatório.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO emergency_profiles (
        id, family_id, member_name, blood_type, allergies, doctor_name, health_plan_name, health_plan_number,
        emergency_medications, emergency_contact_name, emergency_contact_phone, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, req.familyId, member_name.trim(), blood_type || null, allergies || null, doctor_name || null,
        health_plan_name || null, health_plan_number || null, emergency_medications || null,
        emergency_contact_name || null, emergency_contact_phone || null, notes || null,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/emergency/profiles/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM emergency_profiles WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Item 5: Aniversários & Datas Especiais
app.get('/api/special-dates', authenticate, async (req, res) => {
  try {
    const [dates] = await pool.query(
      `SELECT * FROM special_dates WHERE family_id = ? ORDER BY MONTH(event_date) ASC, DAY(event_date) ASC`,
      [req.familyId]
    );
    res.json({ dates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/special-dates', authenticate, async (req, res) => {
  try {
    const { title, person_name, event_date, category = 'birthday', notes } = req.body;
    if (!title?.trim() || !event_date) return res.status(400).json({ error: 'Título e data são obrigatórios.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO special_dates (id, family_id, title, person_name, event_date, category, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, title.trim(), person_name || null, event_date, category, notes || null]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/special-dates/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM special_dates WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Item 5: Lista de Desejos (Wishlists)
app.get('/api/wishlist', authenticate, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT * FROM wishlist_items WHERE family_id = ? ORDER BY is_fulfilled ASC, FIELD(priority, 'high', 'medium', 'low'), created_at DESC`,
      [req.familyId]
    );
    res.json({
      items: items.map((i) => ({ ...i, estimated_price: Number(i.estimated_price || 0), is_fulfilled: Boolean(i.is_fulfilled) })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/wishlist', authenticate, async (req, res) => {
  try {
    const { member_name, title, estimated_price = 0, link_url, priority = 'medium' } = req.body;
    if (!member_name?.trim() || !title?.trim()) return res.status(400).json({ error: 'Membro e item são obrigatórios.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO wishlist_items (id, family_id, member_name, title, estimated_price, link_url, priority) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, member_name.trim(), title.trim(), Number(estimated_price || 0), link_url || null, priority]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/wishlist/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`UPDATE wishlist_items SET is_fulfilled = ? WHERE id = ? AND family_id = ?`, [req.body.is_fulfilled ? 1 : 0, req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/wishlist/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM wishlist_items WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Item 6: Modo Viagem & Checklist de Malas Reutilizável
const PACKING_TEMPLATES = {
  beach: [
    ['Documentos & Carteirinha Plano', 'Documentos'],
    ['Protetor Solar & Pós-sol', 'Higiene'],
    ['Roupas de Banho (Maiô / Sunga)', 'Roupas'],
    ['Chinelos & Óculos de Sol', 'Roupas'],
    ['Toalhas de Praia', 'Acessórios'],
    ['Carregadores & Powerbank', 'Eletrônicos'],
    ['Kit Remédios Básicos', 'Saúde'],
  ],
  cold: [
    ['Documentos & Carteirinha Plano', 'Documentos'],
    ['Casacos Pesados & Segunda Pele', 'Roupas'],
    ['Meias Grossas, Gorro & Cachecol', 'Roupas'],
    ['Hidratante Labial & Creme', 'Higiene'],
    ['Carregadores & Powerbank', 'Eletrônicos'],
    ['Kit Remédios (Gripe / Febre)', 'Saúde'],
  ],
  weekend: [
    ['Documentos & CNH', 'Documentos'],
    ['Trocas de Roupa + Pijama', 'Roupas'],
    ['Escova de Dente & Higiene', 'Higiene'],
    ['Carregadores de Celular', 'Eletrônicos'],
    ['Remédios de Uso Contínuo', 'Saúde'],
  ],
};

app.get('/api/trips', authenticate, async (req, res) => {
  try {
    const [trips] = await pool.query(
      `SELECT * FROM trips WHERE family_id = ? ORDER BY start_date IS NULL, start_date ASC, created_at DESC`,
      [req.familyId]
    );
    const packingByTrip = new Map();
    if (trips.length > 0) {
      const tripIds = trips.map((t) => t.id);
      const placeholders = tripIds.map(() => '?').join(',');
      const [allPacking] = await pool.query(
        `SELECT * FROM trip_packing_items WHERE trip_id IN (${placeholders}) ORDER BY is_packed ASC, person_name ASC, category ASC`,
        tripIds
      );
      for (const p of allPacking) {
        const list = packingByTrip.get(p.trip_id) || [];
        list.push({ ...p, is_packed: Boolean(p.is_packed) });
        packingByTrip.set(p.trip_id, list);
      }
    }
    const result = trips.map((t) => ({
      ...t,
      packing: packingByTrip.get(t.id) || [],
    }));
    res.json({ trips: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trips', authenticate, async (req, res) => {
  try {
    const { title, destination, start_date, end_date, template_type = 'custom', hotel_info, transport_info, notes } = req.body;
    if (!title?.trim() || !destination?.trim()) return res.status(400).json({ error: 'Título e destino são obrigatórios.' });
    if (start_date && end_date && String(end_date) < String(start_date)) {
      return res.status(400).json({ error: 'A data de volta não pode ser anterior à data de ida.' });
    }
    const id = uuid();
    await pool.query(
      `INSERT INTO trips (id, family_id, title, destination, start_date, end_date, template_type, hotel_info, transport_info, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, title.trim(), destination.trim(), start_date || null, end_date || null, template_type, hotel_info || null, transport_info || null, notes || null]
    );

    const templateItems = PACKING_TEMPLATES[template_type] || [];
    for (const [itemName, category] of templateItems) {
      await pool.query(
        `INSERT INTO trip_packing_items (id, trip_id, person_name, item_name, category) VALUES (?, ?, 'Família', ?, ?)`,
        [uuid(), id, itemName, category]
      );
    }

    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/trips/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM trips WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trips/:id/packing', authenticate, async (req, res) => {
  try {
    const { person_name = 'Família', item_name, category = 'Roupas' } = req.body;
    if (!item_name?.trim()) return res.status(400).json({ error: 'Item é obrigatório.' });
    const [[trip]] = await pool.query(`SELECT id FROM trips WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!trip) return res.status(404).json({ error: 'Viagem não encontrada.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO trip_packing_items (id, trip_id, person_name, item_name, category) VALUES (?, ?, ?, ?, ?)`,
      [id, req.params.id, person_name.trim(), item_name.trim(), category]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/packing/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `UPDATE trip_packing_items p JOIN trips t ON t.id = p.trip_id SET p.is_packed = ? WHERE p.id = ? AND t.family_id = ?`,
      [req.body.is_packed ? 1 : 0, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/packing/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE p FROM trip_packing_items p JOIN trips t ON t.id = p.trip_id WHERE p.id = ? AND t.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Item 7: Backup Completo Isolado por Família (Admin)
const FAMILY_SCOPED_BACKUP_QUERIES = {
  categories: `SELECT * FROM categories WHERE family_id = ?`,
  credit_cards: `SELECT * FROM credit_cards WHERE family_id = ?`,
  projects: `SELECT * FROM projects WHERE family_id = ?`,
  project_milestones: `SELECT m.* FROM project_milestones m JOIN projects p ON p.id = m.project_id WHERE p.family_id = ?`,
  transactions: `SELECT * FROM transactions WHERE family_id = ?`,
  transaction_splits: `SELECT s.* FROM transaction_splits s JOIN transactions t ON t.id = s.transaction_id WHERE t.family_id = ?`,
  tasks: `SELECT * FROM tasks WHERE family_id = ?`,
  calendar_events: `SELECT * FROM calendar_events WHERE family_id = ?`,
  family_settings: `SELECT * FROM family_settings WHERE family_id = ?`,
  shopping_items: `SELECT * FROM shopping_items WHERE family_id = ?`,
  meal_plans: `SELECT * FROM meal_plans WHERE family_id = ?`,
  family_notes: `SELECT * FROM family_notes WHERE family_id = ?`,
  useful_contacts: `SELECT * FROM useful_contacts WHERE family_id = ?`,
  savings_goals: `SELECT * FROM savings_goals WHERE family_id = ?`,
  goal_contributions: `SELECT c.* FROM goal_contributions c JOIN savings_goals g ON g.id = c.goal_id WHERE g.family_id = ?`,
  category_budgets: `SELECT * FROM category_budgets WHERE family_id = ?`,
  vault_documents: `SELECT * FROM vault_documents WHERE family_id = ?`,
  maintenance_items: `SELECT * FROM maintenance_items WHERE family_id = ?`,
  health_records: `SELECT * FROM health_records WHERE family_id = ?`,
  family_rewards: `SELECT * FROM family_rewards WHERE family_id = ?`,
  member_points_log: `SELECT l.* FROM member_points_log l JOIN users u ON u.id = l.member_id WHERE u.family_id = ?`,
  students: `SELECT * FROM students WHERE family_id = ?`,
  school_schedule: `SELECT sc.* FROM school_schedule sc JOIN students s ON s.id = sc.student_id WHERE s.family_id = ?`,
  school_assignments: `SELECT a.* FROM school_assignments a JOIN students s ON s.id = a.student_id WHERE s.family_id = ?`,
  school_grades: `SELECT g.* FROM school_grades g JOIN students s ON s.id = g.student_id WHERE s.family_id = ?`,
  school_supplies: `SELECT sp.* FROM school_supplies sp JOIN students s ON s.id = sp.student_id WHERE s.family_id = ?`,
  emergency_profiles: `SELECT * FROM emergency_profiles WHERE family_id = ?`,
  special_dates: `SELECT * FROM special_dates WHERE family_id = ?`,
  wishlist_items: `SELECT * FROM wishlist_items WHERE family_id = ?`,
  trips: `SELECT * FROM trips WHERE family_id = ?`,
  trip_packing_items: `SELECT p.* FROM trip_packing_items p JOIN trips t ON t.id = p.trip_id WHERE t.family_id = ?`,
  bank_accounts: `SELECT * FROM bank_accounts WHERE family_id = ?`,
  recipes: `SELECT * FROM recipes WHERE family_id = ?`,
  family_polls: `SELECT * FROM family_polls WHERE family_id = ?`,
  fever_logs: `SELECT * FROM fever_logs WHERE family_id = ?`,
  vaccine_profiles: `SELECT * FROM vaccine_profiles WHERE family_id = ?`,
  vaccine_doses: `SELECT d.* FROM vaccine_doses d JOIN vaccine_profiles p ON p.id = d.profile_id WHERE p.family_id = ?`,
  child_growth_logs: `SELECT * FROM child_growth_logs WHERE family_id = ?`,
  medicine_cabinet: `SELECT * FROM medicine_cabinet WHERE family_id = ?`,
  health_reimbursements: `SELECT * FROM health_reimbursements WHERE family_id = ?`,
  annual_provisions: `SELECT * FROM annual_provisions WHERE family_id = ?`,
  pantry_staples: `SELECT * FROM pantry_staples WHERE family_id = ?`,
  health_timeline_events: `SELECT e.* FROM health_timeline_events e JOIN vaccine_profiles p ON p.id = e.profile_id WHERE p.family_id = ?`,
  health_exams: `SELECT e.* FROM health_exams e JOIN vaccine_profiles p ON p.id = e.profile_id WHERE p.family_id = ?`,
  health_medications: `SELECT m.* FROM health_medications m JOIN vaccine_profiles p ON p.id = m.profile_id WHERE p.family_id = ?`,
  health_vitals: `SELECT v.* FROM health_vitals v JOIN vaccine_profiles p ON p.id = v.profile_id WHERE p.family_id = ?`,
  health_checkups: `SELECT c.* FROM health_checkups c JOIN vaccine_profiles p ON p.id = c.profile_id WHERE p.family_id = ?`,
  health_body_goals: `SELECT g.* FROM health_body_goals g JOIN vaccine_profiles p ON p.id = g.profile_id WHERE p.family_id = ?`,
  health_workouts: `SELECT w.* FROM health_workouts w JOIN vaccine_profiles p ON p.id = w.profile_id WHERE p.family_id = ?`,
  member_routines: `SELECT * FROM member_routines WHERE family_id = ?`,
  member_routine_logs: `SELECT l.* FROM member_routine_logs l JOIN member_routines r ON r.id = l.routine_id WHERE r.family_id = ?`,
  external_calendars: `SELECT * FROM external_calendars WHERE family_id = ?`,
  maintenance_quotes: `SELECT * FROM maintenance_quotes WHERE family_id = ?`,
  home_repairs: `SELECT * FROM home_repairs WHERE family_id = ?`,
  home_assets: `SELECT * FROM home_assets WHERE family_id = ?`,
};

async function exportFamilyBackupPayload(familyId, appLabel = 'CasaPlan — Gestor Familiar') {
  const backup = {
    app: appLabel,
    family_id: familyId,
    exported_at: new Date().toISOString(),
    tables: {},
  };
  const [safeUsers] = await pool.query(
    `SELECT id, family_id, name, email, role, relationship, monthly_income, color, is_active, created_at
     FROM users WHERE family_id = ?`,
    [familyId]
  );
  backup.tables.users = safeUsers;

  for (const [tbl, sql] of Object.entries(FAMILY_SCOPED_BACKUP_QUERIES)) {
    const [rows] = await pool.query(sql, [familyId]).catch(() => [[]]);
    backup.tables[tbl] = rows;
  }
  return backup;
}

app.get('/api/admin/backup', authenticate, requireAdmin, async (req, res) => {
  try {
    const backup = await exportFamilyBackupPayload(req.familyId);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="casaplan-backup-${formatDateOnly(new Date())}.json"`);
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 18. FASE 5 — NÍVEL DIAMANTE (PATRIMÔNIO, BUSCA GLOBAL, RECEITAS, ENQUETES, RESTORE)
// ==============================================================================

// Contas Bancárias & Patrimônio Líquido
app.get('/api/accounts', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.*, u.name AS owner_name
       FROM bank_accounts a JOIN users u ON u.id = a.owner_id
       WHERE a.family_id = ?
       ORDER BY a.account_type ASC, a.name ASC`,
      [req.familyId]
    );
    const visible = rows
      .filter((a) => a.visibility === 'family' || a.owner_id === req.userId)
      .map((a) => ({ ...a, balance: Number(a.balance || 0) }));

    const totalLiquid = visible.filter((a) => ['checking', 'savings', 'cash'].includes(a.account_type)).reduce((s, a) => s + a.balance, 0);
    const totalInvested = visible.filter((a) => a.account_type === 'investment').reduce((s, a) => s + a.balance, 0);
    const totalAssets = visible.filter((a) => a.account_type === 'asset').reduce((s, a) => s + a.balance, 0);

    res.json({
      accounts: visible,
      summary: {
        totalLiquid: Number(totalLiquid.toFixed(2)),
        totalInvested: Number(totalInvested.toFixed(2)),
        totalAssets: Number(totalAssets.toFixed(2)),
        netWorth: Number((totalLiquid + totalInvested + totalAssets).toFixed(2)),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/accounts', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { name, account_type = 'checking', institution, balance = 0, visibility = 'family', color = '#0f766e' } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Nome da conta/bem é obrigatório.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO bank_accounts (id, family_id, name, account_type, institution, balance, owner_id, visibility, color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, name.trim(), account_type, institution || null, Number(balance || 0), req.userId, visibility, color]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/accounts/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { name, balance, institution, account_type } = req.body;
    await pool.query(
      `UPDATE bank_accounts SET
        name = COALESCE(?, name),
        balance = COALESCE(?, balance),
        institution = COALESCE(?, institution),
        account_type = COALESCE(?, account_type)
       WHERE id = ? AND family_id = ?`,
      [name?.trim() || null, balance !== undefined ? Number(balance) : null, institution || null, account_type || null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/accounts/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(`DELETE FROM bank_accounts WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Busca Global Instantânea (Ctrl+K) — 100% isolada por família
app.get('/api/search', authenticate, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const like = `%${q}%`;
    const results = [];

    const canSeeSensitive = hasSensitivePinAccess(req);

    if (canSeeSensitive) {
      const [txs] = await pool.query(
        `SELECT id, title, amount, due_date, type FROM transactions
         WHERE family_id = ? AND title LIKE ? AND (visibility = 'family' OR owner_id = ?) LIMIT 5`,
        [req.familyId, like, req.userId]
      );
      txs.forEach((r) => results.push({ id: r.id, type: 'Finanças', title: r.title, subtitle: `${r.due_date} • R$ ${Number(r.amount).toFixed(2)}`, path: '/financas' }));
    }

    const [tasks] = await pool.query(
      `SELECT id, title, category, due_date FROM tasks
       WHERE family_id = ? AND title LIKE ? AND (visibility = 'family' OR created_by = ? OR assigned_to = ?) LIMIT 5`,
      [req.familyId, like, req.userId, req.userId]
    );
    tasks.forEach((r) => results.push({ id: r.id, type: 'Tarefa', title: r.title, subtitle: `${r.category}${r.due_date ? ` • ${r.due_date}` : ''}`, path: '/tarefas' }));

    const [events] = await pool.query(
      `SELECT id, title, start_at FROM calendar_events
       WHERE family_id = ? AND title LIKE ? AND (visibility = 'family' OR owner_id = ?) LIMIT 5`,
      [req.familyId, like, req.userId]
    );
    events.forEach((r) => results.push({ id: r.id, type: 'Agenda', title: r.title, subtitle: String(r.start_at).slice(0, 16), path: '/calendario' }));

    if (canSeeSensitive) {
      const [docs] = await pool.query(
        `SELECT id, title, category FROM vault_documents
         WHERE family_id = ? AND (title LIKE ? OR notes LIKE ?) AND (visibility = 'family' OR owner_id = ?) LIMIT 5`,
        [req.familyId, like, like, req.userId]
      );
      docs.forEach((r) => results.push({ id: r.id, type: 'Cofre', title: r.title, subtitle: r.category, path: '/cofre' }));
    }

    const [contacts] = await pool.query(
      `SELECT id, name, phone, category FROM useful_contacts WHERE family_id = ? AND (name LIKE ? OR category LIKE ?) LIMIT 5`,
      [req.familyId, like, like]
    );
    contacts.forEach((r) => results.push({ id: r.id, type: 'Contato', title: r.name, subtitle: `${r.category} • ${r.phone}`, path: '/casa-veiculos?tab=contatos' }));

    const [cabinetMeds] = await pool.query(
      `SELECT id, name, form_type, for_who FROM medicine_cabinet WHERE family_id = ? AND (name LIKE ? OR notes LIKE ?) LIMIT 5`,
      [req.familyId, like, like]
    ).catch(() => [[]]);
    (cabinetMeds || []).forEach((r) =>
      results.push({
        id: r.id,
        type: 'Farmacinha',
        title: r.name,
        subtitle: `${r.form_type || 'Medicamento'} • ${r.for_who || 'Família'}`,
        path: '/farmacinha-sos?tab=farmacinha',
      })
    );

    const [school] = await pool.query(
      `SELECT a.id, a.title, a.subject, a.due_date, s.name AS student_name
       FROM school_assignments a JOIN students s ON s.id = a.student_id
       WHERE s.family_id = ? AND (a.title LIKE ? OR a.subject LIKE ?) LIMIT 5`,
      [req.familyId, like, like]
    ).catch(() => [[]]);
    (school || []).forEach((r) => results.push({ id: r.id, type: 'Escola', title: `${r.title} (${r.student_name})`, subtitle: `${r.subject} • ${r.due_date}`, path: '/escola' }));

    const [recipes] = await pool.query(
      `SELECT id, title, category FROM recipes WHERE family_id = ? AND (title LIKE ? OR ingredients LIKE ?) LIMIT 5`,
      [req.familyId, like, like]
    ).catch(() => [[]]);
    (recipes || []).forEach((r) => results.push({ id: r.id, type: 'Receita', title: r.title, subtitle: r.category, path: '/casa' }));

    const [vaccines] = await pool.query(
      `SELECT d.id, d.vaccine_name, d.dose_label, d.applied_date, p.name AS profile_name
       FROM vaccine_doses d JOIN vaccine_profiles p ON p.id = d.profile_id
       WHERE p.family_id = ? AND (d.vaccine_name LIKE ? OR p.name LIKE ? OR d.lot_number LIKE ?)
       ORDER BY d.applied_date DESC LIMIT 5`,
      [req.familyId, like, like, like]
    ).catch(() => [[]]);
    (vaccines || []).forEach((r) =>
      results.push({
        id: r.id,
        type: 'Vacina',
        title: `${r.vaccine_name} — ${r.dose_label} (${r.profile_name})`,
        subtitle: `Aplicada em ${String(r.applied_date).slice(0, 10).split('-').reverse().join('/')}`,
        path: '/saude?tab=vacinas',
      })
    );

    const [exams] = await pool.query(
      `SELECT e.id, e.exam_name, e.category, e.exam_date, p.name AS profile_name
       FROM health_exams e JOIN vaccine_profiles p ON p.id = e.profile_id
       WHERE p.family_id = ? AND (e.exam_name LIKE ? OR e.result_summary LIKE ? OR p.name LIKE ?)
       ORDER BY e.exam_date DESC LIMIT 5`,
      [req.familyId, like, like, like]
    ).catch(() => [[]]);
    (exams || []).forEach((r) =>
      results.push({
        id: r.id,
        type: 'Exame',
        title: `${r.exam_name} (${r.profile_name})`,
        subtitle: `${r.category} • ${String(r.exam_date).slice(0, 10).split('-').reverse().join('/')}`,
        path: '/saude?tab=exames',
      })
    );

    const [tlEvents] = await pool.query(
      `SELECT t.id, t.title, t.event_date, t.specialty_or_place, p.name AS profile_name
       FROM health_timeline_events t JOIN vaccine_profiles p ON p.id = t.profile_id
       WHERE p.family_id = ? AND (t.title LIKE ? OR t.symptoms LIKE ? OR t.diagnosis_or_outcome LIKE ?)
       ORDER BY t.event_date DESC LIMIT 5`,
      [req.familyId, like, like, like]
    ).catch(() => [[]]);
    (tlEvents || []).forEach((r) =>
      results.push({
        id: r.id,
        type: 'Saúde',
        title: `${r.title} (${r.profile_name})`,
        subtitle: `${String(r.event_date).slice(0, 10).split('-').reverse().join('/')}${r.specialty_or_place ? ` • ${r.specialty_or_place}` : ''}`,
        path: '/saude?tab=timeline',
      })
    );

    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Livro de Receitas da Família
app.get('/api/recipes', authenticate, async (req, res) => {
  try {
    const [recipes] = await pool.query(`SELECT * FROM recipes WHERE family_id = ? ORDER BY created_at DESC`, [req.familyId]);
    res.json({ recipes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/recipes', authenticate, async (req, res) => {
  try {
    const { title, category = 'Prato Principal', prep_time, servings, ingredients, instructions } = req.body;
    if (!title?.trim() || !ingredients?.trim()) return res.status(400).json({ error: 'Título e ingredientes são obrigatórios.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO recipes (id, family_id, title, category, prep_time, servings, ingredients, instructions, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, title.trim(), category, prep_time || null, servings || null, ingredients.trim(), instructions || null, req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/recipes/:id', authenticate, async (req, res) => {
  try {
    const { title, category = 'Prato Principal', prep_time = null, servings = null, ingredients, instructions = null } = req.body;
    if (!title?.trim() || !ingredients?.trim()) return res.status(400).json({ error: 'Título e ingredientes são obrigatórios.' });
    await pool.query(
      `UPDATE recipes SET title = ?, category = ?, prep_time = ?, servings = ?, ingredients = ?, instructions = ? WHERE id = ? AND family_id = ?`,
      [title.trim(), category, prep_time || null, servings || null, ingredients.trim(), instructions || null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/recipes/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM recipes WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Enquetes / Votações da Família
app.get('/api/polls', authenticate, async (req, res) => {
  try {
    const [polls] = await pool.query(
      `SELECT p.*, u.name AS creator_name
       FROM family_polls p LEFT JOIN users u ON u.id = p.created_by
       WHERE p.family_id = ? AND p.is_active = 1
       ORDER BY p.created_at DESC`,
      [req.familyId]
    );
    res.json({
      polls: polls.map((p) => ({ ...p, options: parseJsonSafe(p.options, []) })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/polls', authenticate, async (req, res) => {
  try {
    const { question, options } = req.body;
    const cleanOpts = (Array.isArray(options) ? options : [])
      .map((o) => String(o).trim())
      .filter(Boolean)
      .map((label, idx) => ({ id: `opt-${idx + 1}`, label, votes: [] }));
    if (!question?.trim() || cleanOpts.length < 2) {
      return res.status(400).json({ error: 'Informe a pergunta e pelo menos 2 opções.' });
    }
    const id = uuid();
    await pool.query(
      `INSERT INTO family_polls (id, family_id, question, options, created_by) VALUES (?, ?, ?, ?, ?)`,
      [id, req.familyId, question.trim(), JSON.stringify(cleanOpts), req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/polls/:id/vote', authenticate, async (req, res) => {
  try {
    const { option_id } = req.body;
    const [[poll]] = await pool.query(`SELECT options FROM family_polls WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!poll) return res.status(404).json({ error: 'Enquete não encontrada.' });
    const opts = parseJsonSafe(poll.options, []);
    const updated = opts.map((o) => {
      const votes = Array.isArray(o.votes) ? o.votes.filter((uid) => uid !== req.userId) : [];
      if (o.id === option_id) votes.push(req.userId);
      return { ...o, votes };
    });
    await pool.query(`UPDATE family_polls SET options = ? WHERE id = ? AND family_id = ?`, [JSON.stringify(updated), req.params.id, req.familyId]);
    res.json({ options: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/polls/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`UPDATE family_polls SET is_active = 0 WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Restaurar Backup (.JSON) — Admin (blindado com whitelist real de colunas + isolamento family_id)
app.post('/api/admin/restore', authenticate, requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { tables } = req.body;
    if (!tables || typeof tables !== 'object') {
      return res.status(400).json({ error: 'Arquivo de backup inválido.' });
    }
    const allowedTables = Object.keys(FAMILY_SCOPED_BACKUP_QUERIES);

    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    let restoredRows = 0;

    for (const tbl of allowedTables) {
      const rows = tables[tbl];
      if (!Array.isArray(rows) || rows.length === 0) continue;

      const [colMeta] = await conn.query(`SHOW COLUMNS FROM \`${tbl}\``);
      const validCols = new Set(colMeta.map((c) => c.Field));
      const hasFamilyIdCol = validCols.has('family_id');

      for (const rawRow of rows) {
        if (!rawRow || typeof rawRow !== 'object') continue;
        // Não sobrescreve categorias padrão globais do sistema
        if (tbl === 'categories' && !rawRow.family_id && String(rawRow.id || '').startsWith('cat-')) {
          continue;
        }
        const safeRow = { ...rawRow };
        if (hasFamilyIdCol) {
          safeRow.family_id = req.familyId;
        }
        const keys = Object.keys(safeRow).filter((k) => validCols.has(k) && /^[a-zA-Z0-9_]+$/.test(k));
        if (keys.length === 0) continue;

        const cols = keys.map((k) => `\`${k}\``).join(', ');
        const placeholders = keys.map(() => '?').join(', ');
        const updates = keys.map((k) => `\`${k}\` = VALUES(\`${k}\`)`).join(', ');
        const values = keys.map((k) => (typeof safeRow[k] === 'object' && safeRow[k] !== null ? JSON.stringify(safeRow[k]) : safeRow[k]));
        await conn.query(
          `INSERT INTO \`${tbl}\` (${cols}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updates}`,
          values
        );
        restoredRows++;
      }
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    res.json({ ok: true, restoredRows });
  } catch (err) {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// ==============================================================================
// 19. BOT DE WHATSAPP (DESATIVADO TEMPORARIAMENTE NA FASE A — MULTI-TENANT)
// ==============================================================================

// ==============================================================================
// 20. FASE 7 — DIÁRIO DE FEBRE & REMÉDIOS
// ==============================================================================
app.get('/api/fever-logs', authenticate, async (req, res) => {
  try {
    const { patient } = req.query;
    let sql = `SELECT f.*, u.name AS recorded_by_name
               FROM fever_logs f
               LEFT JOIN users u ON u.id = f.recorded_by
               WHERE f.family_id = ?`;
    const params = [req.familyId];
    if (patient && patient !== 'all') {
      sql += ` AND f.patient_name = ?`;
      params.push(patient);
    }
    sql += ` ORDER BY f.measured_at DESC LIMIT 100`;
    const [logs] = await pool.query(sql, params);
    res.json({
      logs: logs.map((l) => ({
        ...l,
        temperature: l.temperature !== null ? Number(l.temperature) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/fever-logs', authenticate, async (req, res) => {
  try {
    const {
      patient_name,
      measured_at,
      temperature = null,
      medication_name = null,
      medication_dose = null,
      interval_hours = null,
      symptoms = null,
      notes = null,
    } = req.body;

    if (!patient_name?.trim()) {
      return res.status(400).json({ error: 'Informe o nome da criança ou membro.' });
    }

    const nowLocal = toMysqlLocalDateTime(new Date());
    const normMeasured = measured_at ? String(measured_at).replace('T', ' ').slice(0, 19) : nowLocal;
    const cleanMeasured = normMeasured.length === 16 ? `${normMeasured}:00` : normMeasured;

    let nextDoseAt = null;
    const hrs = interval_hours ? parseInt(interval_hours, 10) : null;
    if (medication_name?.trim() && hrs && hrs > 0) {
      const dt = new Date(cleanMeasured.replace(' ', 'T'));
      if (!isNaN(dt.getTime())) {
        dt.setHours(dt.getHours() + hrs);
        nextDoseAt = toMysqlLocalDateTime(dt);
      }
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO fever_logs (
        id, family_id, patient_name, measured_at, temperature, medication_name, medication_dose,
        interval_hours, next_dose_at, symptoms, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        patient_name.trim(),
        cleanMeasured,
        temperature !== '' && temperature !== null ? Number(String(temperature).replace(',', '.')) : null,
        medication_name?.trim() || null,
        medication_dose?.trim() || null,
        hrs,
        nextDoseAt,
        symptoms?.trim() || null,
        notes?.trim() || null,
        req.userId,
      ]
    );

    res.status(201).json({ id, next_dose_at: nextDoseAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/fever-logs/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM fever_logs WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 21. FASE 8 — MODO ROTINA GUIADA & PAZ EM CASA
// ==============================================================================
function toMysqlLocalDateTime(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const h = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  const s = String(dt.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${h}:${mi}:${s}`;
}

app.post('/api/laundry/start', authenticate, async (req, res) => {
  try {
    const minutes = Math.max(5, Math.min(300, parseInt(req.body?.minutes || '50', 10)));
    const label = String(req.body?.label || 'Roupas na Máquina').trim();
    const now = new Date();
    const ready = new Date(now.getTime() + minutes * 60000);
    const id = uuid();
    await pool.query(
      `INSERT INTO laundry_cycles (id, family_id, label, started_at, ready_at, status, started_by) VALUES (?, ?, ?, ?, ?, 'washing', ?)`,
      [id, req.familyId, label, toMysqlLocalDateTime(now), toMysqlLocalDateTime(ready), req.userId]
    );
    res.status(201).json({ id, ready_at: toMysqlLocalDateTime(ready) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/laundry/:id/hang', authenticate, async (req, res) => {
  try {
    await pool.query(`UPDATE laundry_cycles SET status = 'done' WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    await pool.query(
      `INSERT INTO member_points_log (id, member_id, points, reason) VALUES (?, ?, 15, 'Estendeu a roupa no horário!')`,
      [uuid(), req.userId]
    ).catch(() => {});
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/routine/focus-complete', authenticate, async (req, res) => {
  try {
    const room = String(req.body?.room || 'Cômodo').trim().slice(0, 80);
    await pool.query(
      `INSERT INTO member_points_log (id, member_id, points, reason) VALUES (?, ?, 15, ?)`,
      [uuid(), req.userId, `Foco 15 min concluído: ${room}`]
    ).catch(() => {});
    res.json({ ok: true, points: 15 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Captura em 1 toque de Receita / Exame / Papel Médico -> grava no Cofre, Histórico e Hub /saude (BUG-007)
app.post('/api/health-records/quick-photo', authenticate, async (req, res) => {
  try {
    const { file_url, subject_name = 'Família', profile_id = null, title } = req.body;
    if (!file_url) return res.status(400).json({ error: 'Foto não encontrada.' });
    const today = formatDateOnly(new Date());

    let matchedProfile = null;
    if (profile_id) {
      const [[p]] = await pool.query(
        `SELECT id, name FROM vaccine_profiles WHERE id = ? AND family_id = ? LIMIT 1`,
        [profile_id, req.familyId]
      );
      matchedProfile = p || null;
    } else if (subject_name) {
      const [[p]] = await pool.query(
        `SELECT id, name FROM vaccine_profiles WHERE family_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
        [req.familyId, String(subject_name).trim()]
      );
      matchedProfile = p || null;
    }

    const finalSubject = matchedProfile?.name || String(subject_name || 'Família').trim();
    const docTitle = title?.trim() || `Papel Médico (${finalSubject}) — ${today.split('-').reverse().join('/')}`;

    const vaultId = uuid();
    await pool.query(
      `INSERT INTO vault_documents (id, family_id, title, category, file_url, notes, owner_id, visibility)
       VALUES (?, ?, ?, 'Saúde / Receita', ?, ?, ?, 'family')`,
      [vaultId, req.familyId, docTitle, file_url, `Paciente: ${finalSubject}`, req.userId]
    );
    await pool.query(
      `INSERT INTO health_records (id, family_id, subject_name, subject_type, record_type, title, record_date, notes)
       VALUES (?, ?, ?, 'member', 'exam', ?, ?, ?)`,
      [uuid(), req.familyId, finalSubject, docTitle, today, `Foto salva no Cofre: ${file_url}`]
    );

    let examId = null;
    if (matchedProfile) {
      examId = uuid();
      await pool.query(
        `INSERT INTO health_exams (
          id, profile_id, exam_name, category, exam_date, result_summary, status, attachment_url, recorded_by
        ) VALUES (?, ?, ?, 'Receita / Laudo Rápido', ?, 'Captura rápida via foto', 'normal', ?, ?)`,
        [examId, matchedProfile.id, docTitle, today, file_url, req.userId]
      ).catch(() => { examId = null; });
    }

    res.status(201).json({ id: vaultId, exam_id: examId, title: docTitle, subject_name: finalSubject });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Hub consolidado de Paz em Casa (Máquina + Preparar Amanhã + Semáforo Semanal)
app.get('/api/routine/peace-hub', authenticate, async (req, res) => {
  try {
    const now = new Date();
    const nowStr = toMysqlLocalDateTime(now);

    // Atualiza ciclos que já terminaram apenas desta família
    await pool.query(
      `UPDATE laundry_cycles SET status = 'waiting_hang' WHERE family_id = ? AND status = 'washing' AND ready_at <= ?`,
      [req.familyId, nowStr]
    ).catch(() => {});

    const [laundry] = await pool.query(
      `SELECT l.*, u.name AS started_by_name
       FROM laundry_cycles l LEFT JOIN users u ON u.id = l.started_by
       WHERE l.family_id = ? AND l.status != 'done'
       ORDER BY l.ready_at ASC`,
      [req.familyId]
    ).catch(() => [[]]);

    // Preparar Amanhã (Escola + Compromissos de amanhã)
    const tom = new Date(now.getTime() + 86400000);
    const tomDow = tom.getDay();
    const tomDate = formatDateOnly(tom);
    const inTwoDays = addDays(tomDate, 1);

    const [tomSchedule] = await pool.query(
      `SELECT sc.*, s.name AS student_name, s.color AS student_color
       FROM school_schedule sc JOIN students s ON s.id = sc.student_id
       WHERE s.family_id = ? AND sc.day_of_week = ? ORDER BY sc.start_time ASC`,
      [req.familyId, tomDow]
    ).catch(() => [[]]);

    const [tomAssignments] = await pool.query(
      `SELECT a.*, s.name AS student_name, s.color AS student_color
       FROM school_assignments a JOIN students s ON s.id = a.student_id
       WHERE s.family_id = ? AND a.due_date BETWEEN ? AND ? AND a.status != 'done'
       ORDER BY a.due_date ASC`,
      [req.familyId, tomDate, inTwoDays]
    ).catch(() => [[]]);

    // Semáforo da Semana (gastos variáveis da semana atual Seg..Dom)
    const dayOfWeek = now.getDay(); // 0=Dom..6=Sab
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const mondayStr = addDays(formatDateOnly(now), diffToMonday);
    const sundayStr = addDays(mondayStr, 6);

    const [[limitRow]] = await pool.query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'weekly_spending_limit'`,
      [req.familyId]
    ).catch(() => [[]]);
    const weeklyLimit = Number(limitRow?.setting_value || 600);

    const [[spentRow]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS spent
       FROM transactions
       WHERE family_id = ? AND type = 'expense' AND is_recurring = 0 AND status != 'cancelled'
         AND due_date BETWEEN ? AND ?
         AND (visibility = 'family' OR owner_id = ?)`,
      [req.familyId, mondayStr, sundayStr, req.userId]
    );
    const spentThisWeek = Number(spentRow?.spent || 0);
    const remainingWeek = Number((weeklyLimit - spentThisWeek).toFixed(2));
    const pct = weeklyLimit > 0 ? Math.round((spentThisWeek / weeklyLimit) * 100) : 0;
    const trafficLight = pct >= 100 ? 'red' : pct >= 75 ? 'yellow' : 'green';
    const canSeeSensitive = hasSensitivePinAccess(req);

    res.json({
      laundry,
      tomorrow: {
        date: tomDate,
        schedule: tomSchedule || [],
        assignments: tomAssignments || [],
      },
      weeklySemaphore: {
        weeklyLimit: canSeeSensitive ? weeklyLimit : 0,
        spentThisWeek: canSeeSensitive ? Number(spentThisWeek.toFixed(2)) : 0,
        remainingWeek: canSeeSensitive ? remainingWeek : 0,
        masked: !canSeeSensitive,
        percentage: pct,
        trafficLight,
        mondayStr,
        sundayStr,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Watcher proativo a cada 45s: avisa no WhatsApp quando a máquina terminar de lavar!
setInterval(async () => {
  if (!pool) return;
  try {
    const nowStr = toMysqlLocalDateTime(new Date());
    const [finished] = await pool.query(
      `SELECT id, family_id, label FROM laundry_cycles WHERE status != 'done' AND whatsapp_notified = 0 AND ready_at <= ?`,
      [nowStr]
    );
    for (const cycle of finished) {
      await pool.query(
        `UPDATE laundry_cycles SET status = 'waiting_hang', whatsapp_notified = 1 WHERE id = ?`,
        [cycle.id]
      );
      await whatsappBot.broadcastToFamily(
        `🧺 *Aviso da CasaPlan:* O ciclo "${cycle.label}" acabou de terminar!\nQuando puder, estenda as roupas no varal (e responda *estendi* aqui para encerrar o lembrete). ✨`,
        cycle.family_id || 'fam-default'
      );
    }
  } catch {
    // ignore
  }
}, 45_000);

// ==============================================================================
// 22. FASE 9 — GESTOR DE CARTEIRA DE VACINAÇÃO (PNI / MINISTÉRIO DA SAÚDE)
// ==============================================================================
function normDateOnly(val) {
  if (!val) return null;
  const s = String(val).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

app.get('/api/vaccines/profiles', authenticate, async (req, res) => {
  try {
    const [profiles] = await pool.query(
      `SELECT p.*,
              (SELECT COUNT(*) FROM vaccine_doses d WHERE d.profile_id = p.id) AS doses_count,
              (SELECT MAX(d.applied_date) FROM vaccine_doses d WHERE d.profile_id = p.id) AS last_vaccine_date,
              (SELECT g.weight_kg FROM child_growth_logs g WHERE g.family_id = p.family_id AND (g.profile_id = p.id OR LOWER(g.child_name) = LOWER(p.name)) AND g.weight_kg IS NOT NULL ORDER BY g.measured_date DESC LIMIT 1) AS latest_weight_kg,
              (SELECT COUNT(*) FROM health_exams e WHERE e.profile_id = p.id) AS exams_count,
              (SELECT COUNT(*) FROM health_timeline_events te WHERE te.profile_id = p.id) AS timeline_count
       FROM vaccine_profiles p
       WHERE p.family_id = ?
       ORDER BY FIELD(COALESCE(p.profile_type, 'child'), 'child', 'adult', 'pet'), p.birth_date DESC, p.created_at ASC`,
      [req.familyId]
    );
    res.json({
      profiles: profiles.map((p) => ({
        ...p,
        profile_type: p.profile_type || 'child',
        birth_date: p.birth_date ? String(p.birth_date).slice(0, 10) : null,
        last_vaccine_date: p.last_vaccine_date ? String(p.last_vaccine_date).slice(0, 10) : null,
        doses_count: Number(p.doses_count || 0),
        exams_count: Number(p.exams_count || 0),
        timeline_count: Number(p.timeline_count || 0),
        latest_weight_kg: p.latest_weight_kg !== null && p.latest_weight_kg !== undefined ? Number(p.latest_weight_kg) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vaccines/profiles', authenticate, async (req, res) => {
  try {
    const {
      name,
      birth_date,
      sex = null,
      profile_type = 'child',
      cns_sus = null,
      blood_type = null,
      pediatrician_name = null,
      allergies = null,
      chronic_conditions = null,
      surgeries_history = null,
      family_history = null,
      species = null,
      breed = null,
      is_neutered = null,
      microchip = null,
      health_plan = null,
      health_plan_card = null,
      emergency_contact = null,
      avatar_color = '#0d9488',
      notes = null,
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ error: 'Informe o nome da pessoa ou pet.' });
    }
    const cleanBirth = normDateOnly(birth_date);
    if (!cleanBirth) {
      return res.status(400).json({ error: 'Informe uma data de nascimento válida (AAAA-MM-DD).' });
    }
    if (cleanBirth > formatDateOnly(new Date())) {
      return res.status(400).json({ error: 'A data de nascimento não pode ser no futuro.' });
    }

    const id = uuid();
    const validSex = ['F', 'M', 'O'].includes(sex) ? sex : null;
    const validType = ['child', 'adult', 'pet'].includes(profile_type) ? profile_type : 'child';
    const cleanNeutered = is_neutered === null || is_neutered === undefined || is_neutered === '' ? null : (is_neutered ? 1 : 0);
    await pool.query(
      `INSERT INTO vaccine_profiles (
        id, family_id, name, birth_date, sex, profile_type, species, breed, is_neutered, microchip,
        cns_sus, blood_type, pediatrician_name, allergies, chronic_conditions, surgeries_history, family_history,
        health_plan, health_plan_card, emergency_contact, avatar_color, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        name.trim(),
        cleanBirth,
        validSex,
        validType,
        species?.trim() || null,
        breed?.trim() || null,
        cleanNeutered,
        microchip?.trim() || null,
        cns_sus?.trim() || null,
        blood_type?.trim() || null,
        pediatrician_name?.trim() || null,
        allergies?.trim() || null,
        chronic_conditions?.trim() || null,
        surgeries_history?.trim() || null,
        family_history?.trim() || null,
        health_plan?.trim() || null,
        health_plan_card?.trim() || null,
        emergency_contact?.trim() || null,
        avatar_color || '#0d9488',
        notes?.trim() || null,
        req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/vaccines/profiles/:id', authenticate, async (req, res) => {
  try {
    const {
      name,
      birth_date,
      sex = null,
      profile_type = 'child',
      cns_sus = null,
      blood_type = null,
      pediatrician_name = null,
      allergies = null,
      chronic_conditions = null,
      surgeries_history = null,
      family_history = null,
      species = null,
      breed = null,
      is_neutered = null,
      microchip = null,
      health_plan = null,
      health_plan_card = null,
      emergency_contact = null,
      avatar_color = '#0d9488',
      notes = null,
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ error: 'Informe o nome da pessoa ou pet.' });
    }
    const cleanBirth = normDateOnly(birth_date);
    if (!cleanBirth) {
      return res.status(400).json({ error: 'Informe uma data de nascimento válida.' });
    }
    if (cleanBirth > formatDateOnly(new Date())) {
      return res.status(400).json({ error: 'A data de nascimento não pode ser no futuro.' });
    }

    const validSex = ['F', 'M', 'O'].includes(sex) ? sex : null;
    const validType = ['child', 'adult', 'pet'].includes(profile_type) ? profile_type : 'child';
    const cleanNeutered = is_neutered === null || is_neutered === undefined || is_neutered === '' ? null : (is_neutered ? 1 : 0);
    await pool.query(
      `UPDATE vaccine_profiles
       SET name = ?, birth_date = ?, sex = ?, profile_type = ?, species = ?, breed = ?, is_neutered = ?, microchip = ?,
           cns_sus = ?, blood_type = ?, pediatrician_name = ?, allergies = ?, chronic_conditions = ?, surgeries_history = ?, family_history = ?,
           health_plan = ?, health_plan_card = ?, emergency_contact = ?, avatar_color = ?, notes = ?
       WHERE id = ? AND family_id = ?`,
      [
        name.trim(),
        cleanBirth,
        validSex,
        validType,
        species?.trim() || null,
        breed?.trim() || null,
        cleanNeutered,
        microchip?.trim() || null,
        cns_sus?.trim() || null,
        blood_type?.trim() || null,
        pediatrician_name?.trim() || null,
        allergies?.trim() || null,
        chronic_conditions?.trim() || null,
        surgeries_history?.trim() || null,
        family_history?.trim() || null,
        health_plan?.trim() || null,
        health_plan_card?.trim() || null,
        emergency_contact?.trim() || null,
        avatar_color || '#0d9488',
        notes?.trim() || null,
        req.params.id,
        req.familyId,
      ]
    );
    await pool.query(`UPDATE child_growth_logs SET child_name = ? WHERE profile_id = ? AND family_id = ?`, [name.trim(), req.params.id, req.familyId]).catch(() => {});
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/vaccines/profiles/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM vaccine_profiles WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/vaccines/doses', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    let sql = `SELECT d.*, u.name AS recorded_by_name
               FROM vaccine_doses d
               JOIN vaccine_profiles p ON p.id = d.profile_id
               LEFT JOIN users u ON u.id = d.recorded_by
               WHERE p.family_id = ?`;
    const params = [req.familyId];
    if (profile_id) {
      sql += ` AND d.profile_id = ?`;
      params.push(profile_id);
    }
    sql += ` ORDER BY d.applied_date DESC, d.created_at DESC`;
    const [doses] = await pool.query(sql, params);
    res.json({
      doses: doses.map((d) => ({
        ...d,
        applied_date: d.applied_date ? String(d.applied_date).slice(0, 10) : null,
        next_due_date: d.next_due_date ? String(d.next_due_date).slice(0, 10) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vaccines/doses', authenticate, async (req, res) => {
  try {
    const {
      profile_id,
      schedule_code = null,
      vaccine_name,
      dose_label,
      applied_date,
      next_due_date = null,
      lot_number = null,
      manufacturer = null,
      network_type = 'sus',
      location_name = null,
      professional_name = null,
      application_site = null,
      reactions = null,
      attachment_url = null,
      notes = null,
    } = req.body;

    if (!profile_id) return res.status(400).json({ error: 'Selecione o perfil.' });
    if (!vaccine_name?.trim()) return res.status(400).json({ error: 'Informe o nome da vacina.' });
    if (!dose_label?.trim()) return res.status(400).json({ error: 'Informe a dose.' });
    const cleanApplied = normDateOnly(applied_date);
    if (!cleanApplied) return res.status(400).json({ error: 'Informe uma data de aplicação válida.' });

    const [[profile]] = await pool.query(
      `SELECT id, birth_date FROM vaccine_profiles WHERE id = ? AND family_id = ?`,
      [profile_id, req.familyId]
    );
    if (!profile) return res.status(404).json({ error: 'Perfil não encontrado.' });
    if (profile.birth_date && cleanApplied < String(profile.birth_date).slice(0, 10)) {
      return res.status(400).json({ error: 'A data de aplicação não pode ser anterior ao nascimento.' });
    }

    const cleanNext = normDateOnly(next_due_date);
    const cleanNetwork = network_type === 'private' ? 'private' : 'sus';
    const cleanCode = schedule_code?.trim() || null;

    if (cleanCode) {
      const [existing] = await pool.query(
        `SELECT id FROM vaccine_doses WHERE profile_id = ? AND schedule_code = ? LIMIT 1`,
        [profile_id, cleanCode]
      );
      if (existing.length > 0) {
        await pool.query(
          `UPDATE vaccine_doses
           SET vaccine_name = ?, dose_label = ?, applied_date = ?, next_due_date = ?, lot_number = ?,
               manufacturer = ?, network_type = ?, location_name = ?, professional_name = ?,
               application_site = ?, reactions = ?, attachment_url = ?, notes = ?
           WHERE id = ?`,
          [
            vaccine_name.trim(),
            dose_label.trim(),
            cleanApplied,
            cleanNext,
            lot_number?.trim() || null,
            manufacturer?.trim() || null,
            cleanNetwork,
            location_name?.trim() || null,
            professional_name?.trim() || null,
            application_site?.trim() || null,
            reactions?.trim() || null,
            attachment_url?.trim() || null,
            notes?.trim() || null,
            existing[0].id,
          ]
        );
        return res.status(200).json({ id: existing[0].id, updated: true });
      }
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO vaccine_doses (
        id, profile_id, schedule_code, vaccine_name, dose_label, applied_date, next_due_date,
        lot_number, manufacturer, network_type, location_name, professional_name,
        application_site, reactions, attachment_url, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        profile_id,
        cleanCode,
        vaccine_name.trim(),
        dose_label.trim(),
        cleanApplied,
        cleanNext,
        lot_number?.trim() || null,
        manufacturer?.trim() || null,
        cleanNetwork,
        location_name?.trim() || null,
        professional_name?.trim() || null,
        application_site?.trim() || null,
        reactions?.trim() || null,
        attachment_url?.trim() || null,
        notes?.trim() || null,
        req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vaccines/doses/batch', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      profile_id,
      applied_date,
      network_type = 'sus',
      location_name = null,
      professional_name = null,
      notes = null,
      items = [],
    } = req.body;

    if (!profile_id) return res.status(400).json({ error: 'Selecione o perfil.' });
    const cleanApplied = applied_date ? normDateOnly(applied_date) : null;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Selecione ao menos uma vacina para registrar.' });
    }

    const [[profile]] = await conn.query(
      `SELECT id, birth_date FROM vaccine_profiles WHERE id = ? AND family_id = ?`,
      [profile_id, req.familyId]
    );
    if (!profile) return res.status(404).json({ error: 'Perfil não encontrado.' });

    const cleanNetwork = network_type === 'private' ? 'private' : 'sus';
    await conn.beginTransaction();

    let saved = 0;
    for (const item of items) {
      if (!item?.vaccine_name?.trim() || !item?.dose_label?.trim()) continue;
      const itemApplied = normDateOnly(item.applied_date) || cleanApplied;
      if (!itemApplied) continue;
      const itemNetwork = item.network_type === 'private' ? 'private' : item.network_type === 'sus' ? 'sus' : cleanNetwork;
      const cleanCode = item.schedule_code?.trim() || null;

      if (cleanCode) {
        const [existing] = await conn.query(
          `SELECT id FROM vaccine_doses WHERE profile_id = ? AND schedule_code = ? LIMIT 1`,
          [profile_id, cleanCode]
        );
        if (existing.length > 0) {
          await conn.query(
            `UPDATE vaccine_doses
             SET vaccine_name = ?, dose_label = ?, applied_date = ?, lot_number = ?, manufacturer = ?,
                 network_type = ?, location_name = ?, professional_name = ?, application_site = ?, notes = ?
             WHERE id = ?`,
            [
              item.vaccine_name.trim(),
              item.dose_label.trim(),
              itemApplied,
              item.lot_number?.trim() || null,
              item.manufacturer?.trim() || null,
              itemNetwork,
              location_name?.trim() || null,
              professional_name?.trim() || null,
              item.application_site?.trim() || null,
              notes?.trim() || null,
              existing[0].id,
            ]
          );
          saved++;
          continue;
        }
      }

      await conn.query(
        `INSERT INTO vaccine_doses (
          id, profile_id, schedule_code, vaccine_name, dose_label, applied_date,
          lot_number, manufacturer, network_type, location_name, professional_name,
          application_site, notes, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uuid(),
          profile_id,
          cleanCode,
          item.vaccine_name.trim(),
          item.dose_label.trim(),
          itemApplied,
          item.lot_number?.trim() || null,
          item.manufacturer?.trim() || null,
          itemNetwork,
          location_name?.trim() || null,
          professional_name?.trim() || null,
          item.application_site?.trim() || null,
          notes?.trim() || null,
          req.userId,
        ]
      );
      saved++;
    }

    await conn.commit();
    res.status(201).json({ ok: true, saved });
  } catch (err) {
    await conn.rollback().catch(() => {});
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// BUG-001 corrigido: removida linha inválida que referenciava `name` inexistente
app.put('/api/vaccines/doses/:id', authenticate, async (req, res) => {
  try {
    const {
      vaccine_name,
      dose_label,
      applied_date,
      next_due_date = null,
      lot_number = null,
      manufacturer = null,
      network_type = 'sus',
      location_name = null,
      professional_name = null,
      application_site = null,
      reactions = null,
      attachment_url = null,
      notes = null,
    } = req.body;

    if (!vaccine_name?.trim()) return res.status(400).json({ error: 'Informe o nome da vacina.' });
    if (!dose_label?.trim()) return res.status(400).json({ error: 'Informe a dose.' });
    const cleanApplied = normDateOnly(applied_date);
    if (!cleanApplied) return res.status(400).json({ error: 'Informe uma data de aplicação válida.' });

    const [[doseRow]] = await pool.query(
      `SELECT d.id, p.birth_date
       FROM vaccine_doses d JOIN vaccine_profiles p ON p.id = d.profile_id
       WHERE d.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!doseRow) return res.status(404).json({ error: 'Dose não encontrada.' });
    if (doseRow.birth_date && cleanApplied < String(doseRow.birth_date).slice(0, 10)) {
      return res.status(400).json({ error: 'A data de aplicação não pode ser anterior ao nascimento.' });
    }

    const cleanNext = normDateOnly(next_due_date);
    const cleanNetwork = network_type === 'private' ? 'private' : 'sus';

    await pool.query(
      `UPDATE vaccine_doses
       SET vaccine_name = ?, dose_label = ?, applied_date = ?, next_due_date = ?, lot_number = ?,
           manufacturer = ?, network_type = ?, location_name = ?, professional_name = ?,
           application_site = ?, reactions = ?, attachment_url = ?, notes = ?
       WHERE id = ?`,
      [
        vaccine_name.trim(),
        dose_label.trim(),
        cleanApplied,
        cleanNext,
        lot_number?.trim() || null,
        manufacturer?.trim() || null,
        cleanNetwork,
        location_name?.trim() || null,
        professional_name?.trim() || null,
        application_site?.trim() || null,
        reactions?.trim() || null,
        attachment_url?.trim() || null,
        notes?.trim() || null,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/vaccines/doses/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE d FROM vaccine_doses d JOIN vaccine_profiles p ON p.id = d.profile_id WHERE d.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vaccines/schedule-calendar', authenticate, async (req, res) => {
  try {
    const { title, date, description = null, location = 'UBS / Posto de Saúde' } = req.body;
    const cleanDate = normDateOnly(date);
    if (!title?.trim() || !cleanDate) {
      return res.status(400).json({ error: 'Informe título e data para agendar.' });
    }
    const id = uuid();
    await pool.query(
      `INSERT INTO calendar_events (id, family_id, title, description, location, start_at, end_at, all_day, category, color, owner_id, visibility, participants)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'Saúde', '#0d9488', ?, 'family', '[]')`,
      [id, req.familyId, title.trim(), description, location, `${cleanDate} 09:00:00`, `${cleanDate} 10:00:00`, req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 23. FASE 10 — ECOSSISTEMA PROATIVO (CRESCIMENTO, FARMACINHA, REEMBOLSOS,
//     IRPF, PROVISÃO ANUAL, ITENS FIXOS, INSIGHTS, BACKUP AUTO & AGENDADOR)
// ==============================================================================
const BACKUPS_DIR = path.join(__dirname, 'backups');

const PNI_CORE_CHECKS = [
  { code: 'bcg_du', name: 'BCG', dose: 'Dose única', months: 0 },
  { code: 'hepb_d0', name: 'Hepatite B', dose: 'Ao nascer', months: 0 },
  { code: 'penta_d1', name: 'Penta', dose: '1ª dose', months: 2 },
  { code: 'vip_d1', name: 'VIP (Pólio)', dose: '1ª dose', months: 2 },
  { code: 'pneumo10_d1', name: 'Pneumocócica', dose: '1ª dose', months: 2 },
  { code: 'rotavirus_d1', name: 'Rotavírus', dose: '1ª dose', months: 2, maxMonths: 8 },
  { code: 'meningo_d1', name: 'Meningocócica', dose: '1ª dose', months: 3 },
  { code: 'penta_d2', name: 'Penta', dose: '2ª dose', months: 4 },
  { code: 'vip_d2', name: 'VIP (Pólio)', dose: '2ª dose', months: 4 },
  { code: 'pneumo10_d2', name: 'Pneumocócica', dose: '2ª dose', months: 4 },
  { code: 'rotavirus_d2', name: 'Rotavírus', dose: '2ª dose', months: 4, maxMonths: 24 },
  { code: 'meningo_d2', name: 'Meningocócica', dose: '2ª dose', months: 5 },
  { code: 'penta_d3', name: 'Penta', dose: '3ª dose', months: 6 },
  { code: 'vip_d3', name: 'VIP (Pólio)', dose: '3ª dose', months: 6 },
  { code: 'febre_amarela_d1', name: 'Febre Amarela', dose: '1ª dose', months: 9 },
  { code: 'triplice_viral_d1', name: 'Tríplice Viral', dose: '1ª dose', months: 12 },
  { code: 'pneumo10_ref', name: 'Pneumocócica', dose: 'Reforço', months: 12 },
  { code: 'meningo_ref', name: 'Meningo C/ACWY', dose: 'Reforço', months: 12 },
  { code: 'dtp_ref1', name: 'DTP', dose: '1º reforço', months: 15 },
  { code: 'vip_ref', name: 'VIP (Pólio)', dose: 'Reforço', months: 15 },
  { code: 'hepa_du', name: 'Hepatite A', dose: 'Dose única', months: 15 },
  { code: 'tetra_viral_du', name: 'Tetra Viral', dose: 'Dose única', months: 15 },
  { code: 'dtp_ref2', name: 'DTP', dose: '2º reforço', months: 48 },
  { code: 'febre_amarela_ref', name: 'Febre Amarela', dose: 'Reforço', months: 48 },
  { code: 'varicela_d2', name: 'Varicela', dose: '2ª dose', months: 48 },
  { code: 'hpv_du', name: 'HPV', dose: 'Dose única', months: 108 },
];

async function computeQuickVaccineAlerts(familyId = 'fam-default') {
  const [profiles] = await pool.query(
    `SELECT id, name, birth_date, COALESCE(profile_type, 'child') AS profile_type FROM vaccine_profiles WHERE family_id = ? ORDER BY birth_date DESC`,
    [familyId]
  ).catch(() => [[]]);
  const [doses] = await pool.query(
    `SELECT d.profile_id, d.schedule_code, d.vaccine_name, d.dose_label, d.applied_date, d.next_due_date
     FROM vaccine_doses d JOIN vaccine_profiles p ON p.id = d.profile_id
     WHERE p.family_id = ?`,
    [familyId]
  ).catch(() => [[]]);
  const today = formatDateOnly(new Date());
  const in30Days = addDays(today, 30);
  const summary = [];

  for (const p of profiles) {
    const birth = String(p.birth_date).slice(0, 10);
    const [by, bm, bd] = birth.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    let ageMonths = (ty - by) * 12 + (tm - bm);
    if (td < bd) ageMonths--;

    const pDoses = doses.filter((d) => d.profile_id === p.id);
    const overdue = [];
    const dueSoon = [];

    if (p.profile_type === 'child') {
      const takenCodes = new Set(pDoses.map((d) => d.schedule_code).filter(Boolean));
      for (const d of pDoses) {
        const n = String(d.vaccine_name || '').toLowerCase();
        const dl = String(d.dose_label || '').toLowerCase();
        if (n.includes('hexavalente')) {
          if (dl.includes('1')) { takenCodes.add('penta_d1'); takenCodes.add('vip_d1'); }
          if (dl.includes('2')) { takenCodes.add('penta_d2'); takenCodes.add('vip_d2'); }
          if (dl.includes('3')) { takenCodes.add('penta_d3'); takenCodes.add('vip_d3'); }
        }
        if (n.includes('pneumo')) {
          if (dl.includes('1')) takenCodes.add('pneumo10_d1');
          if (dl.includes('2')) takenCodes.add('pneumo10_d2');
          if (dl.includes('refor')) takenCodes.add('pneumo10_ref');
        }
        if (n.includes('acwy')) {
          if (dl.includes('1')) takenCodes.add('meningo_d1');
          if (dl.includes('2')) takenCodes.add('meningo_d2');
          if (dl.includes('12') || dl.includes('1º')) takenCodes.add('meningo_ref');
        }
      }

      for (const item of PNI_CORE_CHECKS) {
        if (takenCodes.has(item.code)) continue;
        if (item.maxMonths && ageMonths >= item.maxMonths) continue;
        const target = addMonths(birth, item.months);
        if (target < today) overdue.push({ name: `${item.name} (${item.dose})`, date: target });
        else if (target <= in30Days) dueSoon.push({ name: `${item.name} (${item.dose})`, date: target });
      }
    }

    for (const d of pDoses) {
      if (!d.next_due_date) continue;
      if (p.profile_type === 'child' && d.schedule_code) continue;
      const nd = String(d.next_due_date).slice(0, 10);
      const alreadyFollowed = pDoses.some(
        (o) => o.vaccine_name.toLowerCase() === d.vaccine_name.toLowerCase() && String(o.applied_date).slice(0, 10) > String(d.applied_date).slice(0, 10)
      );
      if (alreadyFollowed) continue;
      if (nd < today) overdue.push({ name: `${d.vaccine_name} (próx.)`, date: nd });
      else if (nd <= in30Days) dueSoon.push({ name: `${d.vaccine_name} (próx.)`, date: nd });
    }

    summary.push({
      profile_id: p.id,
      name: p.name,
      birth_date: birth,
      overdue_count: overdue.length,
      due_soon_count: dueSoon.length,
      overdue: overdue.slice(0, 5),
      due_soon: dueSoon.slice(0, 5),
    });
  }
  return summary;
}

// 23.1 Curva de Crescimento Infantil & Pesagens/Medidas Corporais
app.get('/api/health/growth', authenticate, async (req, res) => {
  try {
    const { child, profile_id } = req.query;
    let where = `WHERE family_id = ?`;
    const params = [req.familyId];
    if (profile_id && child && child !== 'all') {
      where += ` AND (profile_id = ? OR (profile_id IS NULL AND LOWER(child_name) = LOWER(?)))`;
      params.push(profile_id, child);
    } else if (profile_id) {
      where += ` AND profile_id = ?`;
      params.push(profile_id);
    } else if (child && child !== 'all') {
      where += ` AND child_name = ?`;
      params.push(child);
    }
    const [logs] = await pool.query(
      `SELECT * FROM child_growth_logs ${where} ORDER BY measured_date ASC, created_at ASC`,
      params
    );
    res.json({
      logs: logs.map((l) => {
        const w = l.weight_kg !== null ? Number(l.weight_kg) : null;
        const h = l.height_cm !== null ? Number(l.height_cm) : null;
        const bmi = w && h && h > 0 ? Number((w / ((h / 100) * (h / 100))).toFixed(1)) : null;
        return {
          ...l,
          measured_date: String(l.measured_date).slice(0, 10),
          weight_kg: w,
          height_cm: h,
          head_cm: l.head_cm !== null ? Number(l.head_cm) : null,
          waist_cm: l.waist_cm !== undefined && l.waist_cm !== null ? Number(l.waist_cm) : null,
          body_fat_pct: l.body_fat_pct !== undefined && l.body_fat_pct !== null ? Number(l.body_fat_pct) : null,
          bmi,
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/growth', authenticate, async (req, res) => {
  try {
    const {
      profile_id = null, child_name, measured_date, weight_kg = null, height_cm = null,
      head_cm = null, waist_cm = null, body_fat_pct = null, notes = null,
    } = req.body;
    if (!child_name?.trim()) return res.status(400).json({ error: 'Informe o nome do membro.' });
    const cleanDate = normDateOnly(measured_date) || formatDateOnly(new Date());
    const parsedWeight = weight_kg !== '' && weight_kg !== null ? Number(String(weight_kg).replace(',', '.')) : null;
    const parsedHeight = height_cm !== '' && height_cm !== null ? Number(String(height_cm).replace(',', '.')) : null;
    const parsedHead = head_cm !== '' && head_cm !== null ? Number(String(head_cm).replace(',', '.')) : null;
    const parsedWaist = waist_cm !== '' && waist_cm !== null ? Number(String(waist_cm).replace(',', '.')) : null;
    const parsedBf = body_fat_pct !== '' && body_fat_pct !== null ? Number(String(body_fat_pct).replace(',', '.')) : null;
    const id = uuid();
    await pool.query(
      `INSERT INTO child_growth_logs (id, family_id, profile_id, child_name, measured_date, weight_kg, height_cm, head_cm, waist_cm, body_fat_pct, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        profile_id || null,
        child_name.trim(),
        cleanDate,
        parsedWeight,
        parsedHeight,
        parsedHead,
        parsedWaist,
        parsedBf,
        notes?.trim() || null,
        req.userId,
      ]
    );
    if (profile_id && parsedHeight && parsedHeight > 0) {
      await pool.query(
        `UPDATE health_body_goals SET height_cm = ? WHERE profile_id = ? AND height_cm IS NULL`,
        [parsedHeight, profile_id]
      ).catch(() => {});
    }
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/growth/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM child_growth_logs WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sincronizar Perfil Unificado com Cartão S.O.S. (BUG-002 corrigido + multi-família)
app.post('/api/health/sync-child-profile', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.body;
    const [[vp]] = await pool.query(
      `SELECT * FROM vaccine_profiles WHERE id = ? AND family_id = ?`,
      [profile_id, req.familyId]
    );
    if (!vp) return res.status(404).json({ error: 'Perfil não encontrado.' });

    const [existingSos] = await pool.query(
      `SELECT id FROM emergency_profiles WHERE family_id = ? AND LOWER(member_name) = LOWER(?) LIMIT 1`,
      [req.familyId, vp.name]
    );
    const susNote = vp.cns_sus ? `Cartão SUS: ${vp.cns_sus}` : null;
    if (existingSos.length === 0) {
      await pool.query(
        `INSERT INTO emergency_profiles (
          id, family_id, member_name, blood_type, allergies, doctor_name,
          health_plan_name, health_plan_number, emergency_contact_name, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uuid(),
          req.familyId,
          vp.name,
          vp.blood_type || null,
          vp.allergies || null,
          vp.pediatrician_name || null,
          vp.health_plan || null,
          vp.health_plan_card || null,
          vp.emergency_contact || null,
          susNote,
        ]
      );
    } else {
      await pool.query(
        `UPDATE emergency_profiles
         SET blood_type = COALESCE(?, blood_type),
             allergies = COALESCE(?, allergies),
             doctor_name = COALESCE(?, doctor_name),
             health_plan_name = COALESCE(?, health_plan_name),
             health_plan_number = COALESCE(?, health_plan_number),
             emergency_contact_name = COALESCE(?, emergency_contact_name),
             notes = COALESCE(?, notes)
         WHERE id = ? AND family_id = ?`,
        [
          vp.blood_type || null,
          vp.allergies || null,
          vp.pediatrician_name || null,
          vp.health_plan || null,
          vp.health_plan_card || null,
          vp.emergency_contact || null,
          susNote,
          existingSos[0].id,
          req.familyId,
        ]
      );
    }
    res.json({ ok: true, syncedSos: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.2 Farmacinha de Casa (Estoque & Validade de Remédios)
function formatCabinetConcentration(val, unit, vol) {
  if (val === null || val === undefined || val === '') return '';
  const v = Number(val);
  if (!Number.isFinite(v) || v <= 0) return '';
  const u = String(unit || 'mg').trim() || 'mg';
  const volNum = vol !== null && vol !== undefined && vol !== '' ? Number(vol) : null;
  if (volNum && Number.isFinite(volNum) && volNum > 0) {
    return volNum === 1 ? `${v} ${u}/mL` : `${v} ${u} / ${volNum} mL`;
  }
  return `${v} ${u}`;
}

function parseCabinetConcentration(body) {
  const rawVal = body.concentration_value;
  const concVal = rawVal !== null && rawVal !== undefined && rawVal !== '' && Number.isFinite(Number(rawVal)) && Number(rawVal) > 0
    ? Number(rawVal)
    : null;
  const concUnit = concVal !== null
    ? (String(body.concentration_unit || 'mg').trim().slice(0, 16) || 'mg')
    : null;
  const rawVol = body.concentration_volume;
  const concVol = concVal !== null && rawVol !== null && rawVol !== undefined && rawVol !== '' && Number.isFinite(Number(rawVol)) && Number(rawVol) > 0
    ? Number(rawVol)
    : null;
  return { concVal, concUnit, concVol };
}

app.get('/api/health/cabinet', authenticate, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT * FROM medicine_cabinet WHERE family_id = ? ORDER BY CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END, expiry_date ASC, name ASC`,
      [req.familyId]
    );
    res.json({
      items: items.map((i) => ({
        ...i,
        concentration_value: i.concentration_value != null ? Number(i.concentration_value) : null,
        concentration_unit: i.concentration_unit || null,
        concentration_volume: i.concentration_volume != null ? Number(i.concentration_volume) : null,
        expiry_date: i.expiry_date ? String(i.expiry_date).slice(0, 10) : null,
        is_low_stock: Boolean(i.is_low_stock),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/cabinet', authenticate, async (req, res) => {
  try {
    const {
      name, active_ingredient = null, form_type = 'Xarope', quantity_label = null,
      expiry_date = null, location_hint = null, for_who = 'Família', is_low_stock = false, notes = null,
    } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Informe o nome do medicamento.' });
    const { concVal, concUnit, concVol } = parseCabinetConcentration(req.body);
    const id = uuid();
    await pool.query(
      `INSERT INTO medicine_cabinet (id, family_id, name, active_ingredient, form_type, concentration_value, concentration_unit, concentration_volume, quantity_label, expiry_date, location_hint, for_who, is_low_stock, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, name.trim(), active_ingredient?.trim() || null, form_type, concVal, concUnit, concVol, quantity_label?.trim() || null, normDateOnly(expiry_date), location_hint?.trim() || null, for_who, is_low_stock ? 1 : 0, notes?.trim() || null, req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/health/cabinet/:id', authenticate, async (req, res) => {
  try {
    const {
      name, active_ingredient = null, form_type = 'Xarope', quantity_label = null,
      expiry_date = null, location_hint = null, for_who = 'Família', notes = null,
    } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Informe o nome do medicamento.' });
    const { concVal, concUnit, concVol } = parseCabinetConcentration(req.body);
    await pool.query(
      `UPDATE medicine_cabinet
       SET name = ?, active_ingredient = ?, form_type = ?,
           concentration_value = ?, concentration_unit = ?, concentration_volume = ?,
           quantity_label = ?, expiry_date = ?, location_hint = ?, for_who = ?, notes = ?
       WHERE id = ? AND family_id = ?`,
      [
        name.trim(),
        active_ingredient?.trim() || null,
        form_type,
        concVal,
        concUnit,
        concVol,
        quantity_label?.trim() || null,
        normDateOnly(expiry_date),
        location_hint?.trim() || null,
        for_who,
        notes?.trim() || null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/health/cabinet/:id', authenticate, async (req, res) => {
  try {
    const { is_low_stock, expiry_date, quantity_label } = req.body;
    await pool.query(
      `UPDATE medicine_cabinet
       SET is_low_stock = COALESCE(?, is_low_stock),
           expiry_date = COALESCE(?, expiry_date),
           quantity_label = COALESCE(?, quantity_label)
       WHERE id = ? AND family_id = ?`,
      [
        is_low_stock !== undefined ? (is_low_stock ? 1 : 0) : null,
        expiry_date !== undefined ? normDateOnly(expiry_date) : null,
        quantity_label !== undefined ? quantity_label : null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/cabinet/:id/to-shopping', authenticate, async (req, res) => {
  try {
    const [[med]] = await pool.query(`SELECT * FROM medicine_cabinet WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!med) return res.status(404).json({ error: 'Medicamento não encontrado.' });
    const concLabel = formatCabinetConcentration(med.concentration_value, med.concentration_unit, med.concentration_volume);
    const shoppingName = `${med.name}${concLabel ? ` ${concLabel}` : ''}${med.form_type ? ` (${med.form_type})` : ''}`;
    await pool.query(
      `INSERT INTO shopping_items (id, family_id, name, quantity, category, added_by) VALUES (?, ?, ?, '1 un', 'Farmácia', ?)`,
      [uuid(), req.familyId, shoppingName, req.userId]
    );
    await pool.query(`UPDATE medicine_cabinet SET is_low_stock = 1 WHERE id = ? AND family_id = ?`, [med.id, req.familyId]);
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/cabinet/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM medicine_cabinet WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.3 Itens Fixos da Casa (Reposição em 1 Toque na Lista de Compras)
app.get('/api/pantry/staples', authenticate, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT * FROM pantry_staples WHERE family_id = ? ORDER BY category ASC, name ASC`,
      [req.familyId]
    );
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pantry/staples', authenticate, async (req, res) => {
  try {
    const { name, quantity = '1 un', category = 'Mercado' } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Informe o nome do item fixo.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO pantry_staples (id, family_id, name, quantity, category) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), category = VALUES(category)`,
      [id, req.familyId, name.trim(), quantity.trim() || '1 un', category]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pantry/staples/:id/to-shopping', authenticate, async (req, res) => {
  try {
    const [[st]] = await pool.query(`SELECT * FROM pantry_staples WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!st) return res.status(404).json({ error: 'Item não encontrado.' });
    await pool.query(
      `INSERT INTO shopping_items (id, family_id, name, quantity, category, added_by) VALUES (?, ?, ?, ?, ?, ?)`,
      [uuid(), req.familyId, st.name, st.quantity || '1 un', st.category || 'Mercado', req.userId]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/pantry/staples/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM pantry_staples WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.4 Reembolsos de Plano de Saúde / Convênio
app.get('/api/finance/reimbursements', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT * FROM health_reimbursements WHERE family_id = ? ORDER BY service_date DESC, created_at DESC`,
      [req.familyId]
    );
    res.json({
      items: items.map((r) => ({
        ...r,
        service_date: String(r.service_date).slice(0, 10),
        amount_paid: Number(r.amount_paid || 0),
        expected_refund: Number(r.expected_refund || 0),
        received_amount: Number(r.received_amount || 0),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/finance/reimbursements', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const {
      patient_name, provider_name, procedure_title, service_date,
      amount_paid = 0, expected_refund = 0, protocol_number = null, notes = null,
    } = req.body;
    if (!patient_name?.trim() || !procedure_title?.trim()) {
      return res.status(400).json({ error: 'Informe paciente e procedimento.' });
    }
    const id = uuid();
    await pool.query(
      `INSERT INTO health_reimbursements (id, family_id, patient_name, provider_name, procedure_title, service_date, amount_paid, expected_refund, protocol_number, notes, owner_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, req.familyId, patient_name.trim(), provider_name?.trim() || 'Plano de Saúde', procedure_title.trim(),
        normDateOnly(service_date) || formatDateOnly(new Date()),
        Number(amount_paid || 0), Number(expected_refund || 0),
        protocol_number?.trim() || null, notes?.trim() || null, req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/finance/reimbursements/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { status, received_amount, create_income = false } = req.body;
    const [[existing]] = await pool.query(`SELECT * FROM health_reimbursements WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!existing) return res.status(404).json({ error: 'Reembolso não encontrado.' });

    const finalReceived = received_amount !== undefined ? Number(received_amount) : Number(existing.received_amount || existing.expected_refund || 0);
    let txId = existing.transaction_id;

    if (status === 'paid' && create_income && !txId && finalReceived > 0) {
      txId = uuid();
      const today = formatDateOnly(new Date());
      await pool.query(
        `INSERT INTO transactions (id, family_id, title, description, type, amount, due_date, paid_date, status, payment_method, owner_id, paid_by_id, visibility, shared_with, split_type)
         VALUES (?, ?, ?, ?, 'income', ?, ?, ?, 'paid', 'transferencia', ?, ?, 'family', '[]', 'none')`,
        [
          txId,
          req.familyId,
          `Reembolso Convênio: ${existing.procedure_title} (${existing.patient_name})`,
          `Convênio: ${existing.provider_name}${existing.protocol_number ? ` • Protocolo: ${existing.protocol_number}` : ''}`,
          finalReceived,
          today,
          today,
          req.userId,
          req.userId,
        ]
      );
    }

    await pool.query(
      `UPDATE health_reimbursements SET status = COALESCE(?, status), received_amount = ?, transaction_id = ? WHERE id = ? AND family_id = ?`,
      [status || null, finalReceived, txId, req.params.id, req.familyId]
    );
    res.json({ ok: true, transaction_id: txId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/finance/reimbursements/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(`DELETE FROM health_reimbursements WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.5 Relatório Anual de Despesas Dedutíveis IRPF
app.get('/api/finance/irpf', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const year = parseInt(String(req.query.year || new Date().getFullYear()), 10);
    const [items] = await pool.query(
      `SELECT t.id, t.title, t.description, t.amount, t.due_date, t.paid_date, t.status, t.irpf_category,
              c.name AS category_name, u.name AS owner_name
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN users u ON u.id = t.owner_id
       WHERE t.family_id = ? AND t.type = 'expense' AND t.status != 'cancelled'
         AND t.is_irpf_deductible = 1
         AND YEAR(COALESCE(t.paid_date, t.due_date)) = ?
         AND (t.visibility = 'family' OR t.owner_id = ?)
       ORDER BY COALESCE(t.paid_date, t.due_date) ASC`,
      [req.familyId, year, req.userId]
    );

    const byCategory = {};
    let total = 0;
    for (const r of items) {
      const val = Number(r.amount || 0);
      total += val;
      const cat = r.irpf_category || r.category_name || 'Saúde';
      byCategory[cat] = Number(((byCategory[cat] || 0) + val).toFixed(2));
    }
    res.json({
      year,
      total: Number(total.toFixed(2)),
      byCategory,
      items: items.map((r) => ({
        ...r,
        amount: Number(r.amount || 0),
        due_date: String(r.due_date).slice(0, 10),
        paid_date: r.paid_date ? String(r.paid_date).slice(0, 10) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.6 Provisão de Contas Anuais (IPVA, IPTU, Seguro, Material Escolar)
app.get('/api/finance/annual-provisions', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT * FROM annual_provisions WHERE family_id = ? ORDER BY due_month ASC, title ASC`,
      [req.familyId]
    );
    const totalAnnual = items.reduce((s, i) => s + Number(i.estimated_amount || 0), 0);
    const totalSaved = items.reduce((s, i) => s + Number(i.saved_amount || 0), 0);
    const monthlyReserve = Number((totalAnnual / 12).toFixed(2));
    res.json({
      items: items.map((i) => ({
        ...i,
        estimated_amount: Number(i.estimated_amount || 0),
        saved_amount: Number(i.saved_amount || 0),
        due_month: Number(i.due_month || 1),
        monthly_slice: Number((Number(i.estimated_amount || 0) / 12).toFixed(2)),
      })),
      summary: {
        totalAnnual: Number(totalAnnual.toFixed(2)),
        totalSaved: Number(totalSaved.toFixed(2)),
        monthlyReserve,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/finance/annual-provisions', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { title, category = 'Imposto / Taxa', estimated_amount = 0, due_month = 1, saved_amount = 0, notes = null } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Informe o nome da conta anual.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO annual_provisions (id, family_id, title, category, estimated_amount, due_month, saved_amount, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.familyId, title.trim(), category, Number(estimated_amount || 0), Math.max(1, Math.min(12, Number(due_month || 1))), Number(saved_amount || 0), notes?.trim() || null, req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/finance/annual-provisions/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { saved_amount, estimated_amount } = req.body;
    await pool.query(
      `UPDATE annual_provisions
       SET saved_amount = COALESCE(?, saved_amount),
           estimated_amount = COALESCE(?, estimated_amount)
       WHERE id = ? AND family_id = ?`,
      [saved_amount !== undefined ? Number(saved_amount) : null, estimated_amount !== undefined ? Number(estimated_amount) : null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/finance/annual-provisions/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(`DELETE FROM annual_provisions WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.7 Radar de Insights Financeiros Automáticos (mês atual vs anterior + parcelas acabando)
app.get('/api/finance/insights', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const month = String(req.query.month || formatDateOnly(new Date()).slice(0, 7));
    const prevMonth = addMonths(`${month}-01`, -1).slice(0, 7);

    const [curCats] = await pool.query(
      `SELECT COALESCE(c.name, 'Outros') AS category, COALESCE(c.color, '#64748b') AS color, SUM(t.amount) AS total
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.family_id = ? AND t.type = 'expense' AND t.status != 'cancelled'
         AND DATE_FORMAT(t.due_date, '%Y-%m') = ?
         AND (t.visibility = 'family' OR t.owner_id = ?)
       GROUP BY category, color`,
      [req.familyId, month, req.userId]
    );

    const [prevCats] = await pool.query(
      `SELECT COALESCE(c.name, 'Outros') AS category, SUM(t.amount) AS total
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.family_id = ? AND t.type = 'expense' AND t.status != 'cancelled'
         AND DATE_FORMAT(t.due_date, '%Y-%m') = ?
         AND (t.visibility = 'family' OR t.owner_id = ?)
       GROUP BY category`,
      [req.familyId, prevMonth, req.userId]
    );

    const prevMap = new Map(prevCats.map((r) => [r.category, Number(r.total || 0)]));
    const comparisons = curCats
      .map((r) => {
        const cur = Number(r.total || 0);
        const prev = prevMap.get(r.category) || 0;
        const diff = Number((cur - prev).toFixed(2));
        const pct = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;
        return { category: r.category, color: r.color, current: cur, previous: prev, diff, pct };
      })
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

    const [endingInstallments] = await pool.query(
      `SELECT id, title, amount, due_date, installment_number, installment_total
       FROM transactions
       WHERE family_id = ? AND type = 'expense' AND status != 'cancelled'
         AND installment_total > 1 AND installment_number = installment_total
         AND DATE_FORMAT(due_date, '%Y-%m') = ?
         AND (visibility = 'family' OR owner_id = ?)`,
      [req.familyId, month, req.userId]
    );

    const freedNextMonth = Number(
      endingInstallments.reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2)
    );
    const curTotal = Number(curCats.reduce((s, r) => s + Number(r.total || 0), 0).toFixed(2));
    const prevTotal = Number(prevCats.reduce((s, r) => s + Number(r.total || 0), 0).toFixed(2));

    res.json({
      month,
      prevMonth,
      curTotal,
      prevTotal,
      totalDiffPct: prevTotal > 0 ? Math.round(((curTotal - prevTotal) / prevTotal) * 100) : null,
      comparisons: comparisons.slice(0, 8),
      endingInstallments: endingInstallments.map((i) => ({ ...i, amount: Number(i.amount || 0), due_date: String(i.due_date).slice(0, 10) })),
      freedNextMonth,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.8 Resumo Vivo de Saúde para o Painel (Vacinas + Febre Ativa + Farmacinha)
app.get('/api/health/dashboard-pulse', authenticate, async (req, res) => {
  try {
    const vaccines = await computeQuickVaccineAlerts(req.familyId);
    const today = formatDateOnly(new Date());
    const in30Days = addDays(today, 30);

    const [recentFever] = await pool.query(
      `SELECT * FROM fever_logs
       WHERE family_id = ? AND measured_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
       ORDER BY measured_at DESC LIMIT 20`,
      [req.familyId]
    ).catch(() => [[]]);

    const activeFeverByPatient = [];
    const seenPatients = new Set();
    for (const f of recentFever) {
      if (seenPatients.has(f.patient_name)) continue;
      seenPatients.add(f.patient_name);
      const tempNum = f.temperature !== null && f.temperature !== undefined ? Number(f.temperature) : null;
      // Só considera "febre ativa" se a medição mais recente das últimas 24h for >= 37.8°C
      if (tempNum === null || Number.isNaN(tempNum) || tempNum < 37.8) continue;
      activeFeverByPatient.push({
        id: f.id,
        patient_name: f.patient_name,
        temperature: tempNum,
        medication_name: f.medication_name,
        medication_dose: f.medication_dose,
        measured_at: f.measured_at,
        next_dose_at: f.next_dose_at,
      });
    }

    const [expiringMeds] = await pool.query(
      `SELECT id, name, expiry_date, is_low_stock FROM medicine_cabinet
       WHERE family_id = ? AND ((expiry_date IS NOT NULL AND expiry_date <= ?) OR is_low_stock = 1)
       ORDER BY expiry_date ASC LIMIT 10`,
      [req.familyId, in30Days]
    ).catch(() => [[]]);

    const [dueCheckups] = await pool.query(
      `SELECT c.id, c.profile_id, c.title, c.next_due_date, p.name AS profile_name
       FROM health_checkups c JOIN vaccine_profiles p ON p.id = c.profile_id
       WHERE p.family_id = ? AND c.next_due_date IS NOT NULL AND c.next_due_date <= ?
       ORDER BY c.next_due_date ASC LIMIT 8`,
      [req.familyId, addDays(today, 15)]
    ).catch(() => [[]]);

    const [lowCont] = await pool.query(
      `SELECT m.id, m.profile_id, m.name, m.stock_units, m.daily_units, p.name AS profile_name
       FROM health_medications m JOIN vaccine_profiles p ON p.id = m.profile_id
       WHERE p.family_id = ? AND m.med_mode = 'continuous' AND m.is_active = 1
         AND m.stock_units IS NOT NULL AND m.daily_units IS NOT NULL AND m.daily_units > 0
         AND (m.stock_units / m.daily_units) <= 7`,
      [req.familyId]
    ).catch(() => [[]]);

    res.json({
      vaccines,
      activeFever: activeFeverByPatient,
      cabinetAlerts: expiringMeds.map((m) => ({
        ...m,
        expiry_date: m.expiry_date ? String(m.expiry_date).slice(0, 10) : null,
        is_low_stock: Boolean(m.is_low_stock),
      })),
      checkupAlerts: dueCheckups.map((c) => ({
        ...c,
        next_due_date: String(c.next_due_date).slice(0, 10),
      })),
      lowContinuousMeds: lowCont,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.9 Backup Automático Agendado no Disco por Família (backups/<familyId>/ — retenção das últimas 8 cópias)
async function performAutoBackupFile(familyId = 'fam-default') {
  const safeFam = String(familyId || 'fam-default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const famDir = path.join(BACKUPS_DIR, safeFam);
  await fs.mkdir(famDir, { recursive: true });
  const backup = await exportFamilyBackupPayload(familyId, 'CasaPlan — Backup Automático');

  const today = formatDateOnly(new Date());
  const fileName = `casaplan-auto-${today}.json`;
  const filePath = path.join(famDir, fileName);
  await fs.writeFile(filePath, JSON.stringify(backup, null, 2), 'utf8');

  // Retenção das últimas 8 cópias por família
  const files = (await fs.readdir(famDir)).filter((f) => f.startsWith('casaplan-auto-') && f.endsWith('.json')).sort();
  while (files.length > 8) {
    const oldest = files.shift();
    await fs.unlink(path.join(famDir, oldest)).catch(() => {});
  }

  await pool.query(
    `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'auto_backup_last_date', ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [familyId, today]
  );
  return { fileName, date: today };
}

app.get('/api/admin/auto-backups', authenticate, requireAdmin, async (req, res) => {
  try {
    const safeFam = String(req.familyId || 'fam-default').replace(/[^a-zA-Z0-9_-]/g, '_');
    const famDir = path.join(BACKUPS_DIR, safeFam);
    await fs.mkdir(famDir, { recursive: true });
    const names = (await fs.readdir(famDir)).filter((f) => f.endsWith('.json')).sort().reverse();
    const files = [];
    for (const name of names) {
      const st = await fs.stat(path.join(famDir, name)).catch(() => null);
      if (st) files.push({ name, size_kb: Math.round(st.size / 1024), updated_at: st.mtime.toISOString() });
    }
    res.json({ files });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/auto-backups/run', authenticate, requireAdmin, async (req, res) => {
  try {
    const result = await performAutoBackupFile(req.familyId);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/auto-backups/download/:filename', authenticate, requireAdmin, async (req, res) => {
  try {
    const safeFam = String(req.familyId || 'fam-default').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeName = path.basename(req.params.filename);
    if (!safeName.endsWith('.json')) return res.status(400).json({ error: 'Arquivo inválido.' });
    const filePath = path.join(BACKUPS_DIR, safeFam, safeName);
    res.download(filePath, safeName);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23.10 Agendador Proativo Global por Família (60s): Remédios/Febre + Bom Dia + Alertas Saúde/Casa + Backup Semanal
setInterval(async () => {
  if (!pool) return;
  try {
    const now = new Date();
    const today = formatDateOnly(now);
    const nowStr = toMysqlLocalDateTime(now);
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const [families] = await pool.query(`SELECT id FROM families`).catch(() => [[{ id: 'fam-default' }]]);
    const famList = families.length > 0 ? families : [{ id: 'fam-default' }];

    for (const fam of famList) {
      const famId = fam.id;
      const [settingsRows] = await pool.query(
        `SELECT setting_key, setting_value FROM family_settings WHERE family_id = ?`,
        [famId]
      ).catch(() => [[]]);
      const cfg = {};
      for (const r of settingsRows) cfg[r.setting_key] = r.setting_value;

      // A) Lembrete imediato de próxima dose de remédio no Diário de Febre
      if (cfg.proactive_alerts_enabled !== '0') {
        const [dueMeds] = await pool.query(
          `SELECT id, patient_name, medication_name, medication_dose, next_dose_at
           FROM fever_logs
           WHERE family_id = ? AND medication_name IS NOT NULL AND next_dose_at IS NOT NULL
             AND whatsapp_notified = 0
             AND next_dose_at <= ?
             AND measured_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`,
          [famId, nowStr]
        ).catch(() => [[]]);

        for (const m of dueMeds) {
          await pool.query(`UPDATE fever_logs SET whatsapp_notified = 1 WHERE id = ?`, [m.id]);
          await whatsappBot.broadcastToFamily(
            `🌡️ *Hora do Remédio (${m.patient_name}):*\n` +
            `Já deu o horário da próxima dose de *${m.medication_name}*${m.medication_dose ? ` (${m.medication_dose})` : ''}.\n` +
            `_Se quiser registrar a nova temperatura por aqui, envie: "febre ${m.patient_name} 37.5 ${m.medication_name}"_`,
            famId
          );
        }
      }

      // B) Bom Dia Automático (horário configurável, 1x por dia)
      const morningTime = cfg.proactive_morning_time || '07:30';
      if (cfg.proactive_morning_enabled === '1' && cfg.proactive_last_morning_date !== today && hhmm >= morningTime && hhmm <= '11:30') {
        await pool.query(
          `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'proactive_last_morning_date', ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [famId, today]
        );
        const dow = now.getDay();
        const [backpack] = await pool.query(
          `SELECT s.name AS student_name, sc.subject, sc.bring_items
           FROM school_schedule sc JOIN students s ON s.id = sc.student_id
           WHERE s.family_id = ? AND sc.day_of_week = ?`,
          [famId, dow]
        ).catch(() => [[]]);
        const [billsToday] = await pool.query(
          `SELECT title, amount FROM transactions WHERE family_id = ? AND type = 'expense' AND visibility = 'family' AND status = 'pending' AND due_date = ? LIMIT 5`,
          [famId, today]
        ).catch(() => [[]]);
        const [tasksOpen] = await pool.query(
          `SELECT title FROM tasks WHERE family_id = ? AND status != 'done' AND visibility = 'family' AND (due_date IS NULL OR due_date <= ?) LIMIT 5`,
          [famId, today]
        ).catch(() => [[]]);
        const [todayRoutines] = await pool.query(
          `SELECT person_name, scheduled_time, title, days_of_week
           FROM member_routines
           WHERE family_id = ? AND is_active = 1 AND visibility = 'family'
           ORDER BY CASE WHEN scheduled_time IS NULL OR scheduled_time = '' THEN 1 ELSE 0 END ASC, scheduled_time ASC
           LIMIT 12`,
          [famId]
        ).catch(() => [[]]);
        const routinesForDow = todayRoutines.filter((r) =>
          String(r.days_of_week || '0,1,2,3,4,5,6')
            .split(',')
            .map((x) => Number(x.trim()))
            .includes(dow)
        );

        const lines = [`☀️ *Bom dia, ${cfg.family_name || 'Família'}!* (${today.split('-').reverse().join('/')})`, ''];
        if (routinesForDow.length > 0) {
          lines.push('⏰ *Rotinas de hoje:*');
          routinesForDow.slice(0, 8).forEach((r) =>
            lines.push(`• ${r.scheduled_time ? `${r.scheduled_time} ` : ''}${r.title} _(${String(r.person_name).split(' ')[0]})_`)
          );
          lines.push('');
        }
        if (backpack.length > 0) {
          lines.push('🎒 *Escola / Mochila hoje:*');
          backpack.forEach((b) => lines.push(`• ${b.student_name}: ${b.subject}${b.bring_items ? ` _(levar: ${b.bring_items})_` : ''}`));
          lines.push('');
        }
        if (billsToday.length > 0) {
          lines.push('💸 *Contas vencendo hoje:*');
          billsToday.forEach((b) => lines.push(`• ${b.title} — R$ ${Number(b.amount).toFixed(2)}`));
          lines.push('');
        }
        if (tasksOpen.length > 0) {
          lines.push('✅ *Tarefas do dia:*');
          tasksOpen.forEach((t) => lines.push(`• ${t.title}`));
        }
        if (lines.length > 2) {
          await whatsappBot.broadcastToFamily(lines.join('\n'), famId);
        }
      }

      // C) Alertas Cirúrgicos Diários (09:00, 1x por dia)
      if (cfg.proactive_alerts_enabled === '1' && cfg.proactive_last_alerts_date !== today && hhmm >= '09:00' && hhmm <= '12:00') {
        await pool.query(
          `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'proactive_last_alerts_date', ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [famId, today]
        );
        const alertLines = [];
        const vacSummary = await computeQuickVaccineAlerts(famId);
        for (const v of vacSummary) {
          if (v.overdue_count > 0) {
            alertLines.push(`💉 *Vacinas em atraso (${v.name}):* ${v.overdue.map((x) => x.name).join(', ')}`);
          } else if (v.due_soon_count > 0) {
            alertLines.push(`💉 *Vacina próxima (${v.name}):* ${v.due_soon[0].name} em ${v.due_soon[0].date.split('-').reverse().join('/')}`);
          }
        }
        const in15 = addDays(today, 15);
        const [expMeds] = await pool.query(
          `SELECT name, expiry_date FROM medicine_cabinet WHERE family_id = ? AND expiry_date IS NOT NULL AND expiry_date <= ? LIMIT 4`,
          [famId, in15]
        ).catch(() => [[]]);
        if (expMeds.length > 0) {
          alertLines.push(`💊 *Farmacinha vencendo/vencida:* ${expMeds.map((m) => `${m.name} (${String(m.expiry_date).slice(0, 10).split('-').reverse().join('/')})`).join(', ')}`);
        }
        const currentMonth = today.slice(0, 7);
        const [budgetCheckRows] = await pool.query(
          `SELECT c.id, c.name, c.parent_id, COALESCE(b.monthly_limit, 0) AS monthly_limit,
                  COALESCE(SUM(CASE WHEN t.type = 'expense' AND t.status != 'cancelled' AND (DATE_FORMAT(t.due_date, '%Y-%m') = ? OR t.invoice_month = ?) THEN t.amount ELSE 0 END), 0) AS direct_spent
           FROM categories c
           LEFT JOIN category_budgets b ON b.category_id = c.id AND b.family_id = ?
           LEFT JOIN transactions t ON t.category_id = c.id AND t.family_id = ?
           WHERE c.type = 'expense' AND (c.family_id IS NULL OR c.family_id = ?)
           GROUP BY c.id, c.name, c.parent_id, b.monthly_limit`,
          [currentMonth, currentMonth, famId, famId, famId]
        ).catch(() => [[]]);
        const childSpent = new Map();
        for (const r of budgetCheckRows) {
          if (r.parent_id) {
            childSpent.set(r.parent_id, (childSpent.get(r.parent_id) || 0) + Number(r.direct_spent || 0));
          }
        }
        for (const r of budgetCheckRows) {
          const limit = Number(r.monthly_limit || 0);
          if (limit <= 0) continue;
          const spent = r.parent_id
            ? Number(r.direct_spent || 0)
            : Number(r.direct_spent || 0) + (childSpent.get(r.id) || 0);
          const pct = Math.round((spent / limit) * 100);
          if (pct >= 100) {
            alertLines.push(`🔴 *Teto estourado (${r.name}):* R$ ${spent.toFixed(2)} / R$ ${limit.toFixed(2)} (${pct}%)`);
          } else if (pct >= 80) {
            alertLines.push(`🟡 *Teto próximo do limite (${r.name}):* R$ ${spent.toFixed(2)} / R$ ${limit.toFixed(2)} (${pct}%)`);
          }
        }
        if (alertLines.length > 0) {
          await whatsappBot.broadcastToFamily(`🔔 *Alertas CasaPlan:*\n\n${alertLines.join('\n')}`, famId);
        }
      }

      // D) Backup Automático Semanal por Família
      if (cfg.auto_backup_enabled !== '0') {
        const lastBkp = cfg.auto_backup_last_date || '';
        const shouldRun = !lastBkp || addDays(lastBkp, 7) <= today;
        if (shouldRun) {
          await performAutoBackupFile(famId).catch(() => {});
        }
      }
    }
  } catch {
    // ignore
  }
}, 60_000);

// ==============================================================================
// 24. FASE 11 — HUB PESSOAL DE SAÚDE POR MEMBRO (TIMELINE, EXAMES/LAUDOS,
//     MEDICAÇÕES/DOSES/TRATAMENTOS, SINAIS VITAIS & CHECK-UPS PREVENTIVOS)
// ==============================================================================
async function assertProfileInFamily(profileId, familyId) {
  if (!profileId) return false;
  const [[row]] = await pool.query(
    `SELECT id FROM vaccine_profiles WHERE id = ? AND family_id = ? LIMIT 1`,
    [profileId, familyId]
  );
  return Boolean(row);
}

// 24.1 Linha do Tempo Clínica
app.get('/api/health/timeline', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    if (!profile_id) return res.json({ events: [] });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.json({ events: [] });
    const [events] = await pool.query(
      `SELECT * FROM health_timeline_events WHERE profile_id = ? ORDER BY event_date DESC, created_at DESC`,
      [profile_id]
    );
    res.json({
      events: events.map((e) => ({
        ...e,
        event_date: e.event_date ? String(e.event_date).slice(0, 10) : null,
        end_date: e.end_date ? String(e.end_date).slice(0, 10) : null,
        follow_up_date: e.follow_up_date ? String(e.follow_up_date).slice(0, 10) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/timeline', authenticate, async (req, res) => {
  try {
    const {
      profile_id, event_type = 'illness', title, event_date, end_date = null,
      specialty_or_place = null, doctor_name = null, symptoms = null,
      diagnosis_or_outcome = null, medications_used = null, follow_up_date = null,
      attachment_url = null, notes = null,
    } = req.body;
    if (!profile_id || !title?.trim()) return res.status(400).json({ error: 'Informe perfil e título do episódio.' });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO health_timeline_events (
        id, profile_id, event_type, title, event_date, end_date, specialty_or_place, doctor_name,
        symptoms, diagnosis_or_outcome, medications_used, follow_up_date, attachment_url, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, profile_id, event_type, title.trim(),
        normDateOnly(event_date) || formatDateOnly(new Date()),
        normDateOnly(end_date),
        specialty_or_place?.trim() || null,
        doctor_name?.trim() || null,
        symptoms?.trim() || null,
        diagnosis_or_outcome?.trim() || null,
        medications_used?.trim() || null,
        normDateOnly(follow_up_date),
        attachment_url?.trim() || null,
        notes?.trim() || null,
        req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/health/timeline/:id', authenticate, async (req, res) => {
  try {
    const {
      event_type = 'illness', title, event_date, end_date = null,
      specialty_or_place = null, doctor_name = null, symptoms = null,
      diagnosis_or_outcome = null, medications_used = null, follow_up_date = null,
      attachment_url = null, notes = null,
    } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Informe o título do episódio.' });
    await pool.query(
      `UPDATE health_timeline_events e
       JOIN vaccine_profiles p ON p.id = e.profile_id
       SET e.event_type = ?, e.title = ?, e.event_date = ?, e.end_date = ?, e.specialty_or_place = ?, e.doctor_name = ?,
           e.symptoms = ?, e.diagnosis_or_outcome = ?, e.medications_used = ?, e.follow_up_date = ?, e.attachment_url = ?, e.notes = ?
       WHERE e.id = ? AND p.family_id = ?`,
      [
        event_type, title.trim(),
        normDateOnly(event_date) || formatDateOnly(new Date()),
        normDateOnly(end_date),
        specialty_or_place?.trim() || null,
        doctor_name?.trim() || null,
        symptoms?.trim() || null,
        diagnosis_or_outcome?.trim() || null,
        medications_used?.trim() || null,
        normDateOnly(follow_up_date),
        attachment_url?.trim() || null,
        notes?.trim() || null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/timeline/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE e FROM health_timeline_events e JOIN vaccine_profiles p ON p.id = e.profile_id WHERE e.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 24.2 Central de Exames, Laudos (PDF/Foto) & Marcadores
app.get('/api/health/exams', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    if (!profile_id) return res.json({ exams: [] });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.json({ exams: [] });
    const [exams] = await pool.query(
      `SELECT * FROM health_exams WHERE profile_id = ? ORDER BY exam_date DESC, created_at DESC`,
      [profile_id]
    );
    res.json({
      exams: exams.map((e) => {
        let markers = [];
        try {
          markers = typeof e.markers_json === 'string' ? JSON.parse(e.markers_json) : (e.markers_json || []);
        } catch {
          markers = [];
        }
        return {
          ...e,
          exam_date: e.exam_date ? String(e.exam_date).slice(0, 10) : null,
          markers: Array.isArray(markers) ? markers : [],
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/exams', authenticate, async (req, res) => {
  try {
    const {
      profile_id, exam_name, category = 'Laboratorial', exam_date,
      lab_or_clinic = null, doctor_name = null, result_summary = null,
      status = 'normal', markers = [], attachment_url = null,
    } = req.body;
    if (!profile_id || !exam_name?.trim()) return res.status(400).json({ error: 'Informe perfil e nome do exame.' });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const id = uuid();
    const cleanMarkers = Array.isArray(markers)
      ? markers
          .filter((m) => m?.name?.trim() && m.value !== '' && m.value !== null && !isNaN(Number(String(m.value).replace(',', '.'))))
          .map((m) => ({ name: m.name.trim(), value: Number(String(m.value).replace(',', '.')), unit: (m.unit || '').trim() }))
      : [];

    await pool.query(
      `INSERT INTO health_exams (
        id, profile_id, exam_name, category, exam_date, lab_or_clinic, doctor_name,
        result_summary, status, markers_json, attachment_url, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, profile_id, exam_name.trim(), category,
        normDateOnly(exam_date) || formatDateOnly(new Date()),
        lab_or_clinic?.trim() || null,
        doctor_name?.trim() || null,
        result_summary?.trim() || null,
        ['normal', 'attention', 'altered', 'pending'].includes(status) ? status : 'normal',
        cleanMarkers.length > 0 ? JSON.stringify(cleanMarkers) : null,
        attachment_url?.trim() || null,
        req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/health/exams/:id', authenticate, async (req, res) => {
  try {
    const {
      exam_name, category = 'Laboratorial', exam_date,
      lab_or_clinic = null, doctor_name = null, result_summary = null,
      status = 'normal', markers = [], attachment_url = null,
    } = req.body;
    if (!exam_name?.trim()) return res.status(400).json({ error: 'Informe o nome do exame.' });
    const cleanMarkers = Array.isArray(markers)
      ? markers
          .filter((m) => m?.name?.trim() && m.value !== '' && m.value !== null && !isNaN(Number(String(m.value).replace(',', '.'))))
          .map((m) => ({ name: m.name.trim(), value: Number(String(m.value).replace(',', '.')), unit: (m.unit || '').trim() }))
      : [];

    await pool.query(
      `UPDATE health_exams e
       JOIN vaccine_profiles p ON p.id = e.profile_id
       SET e.exam_name = ?, e.category = ?, e.exam_date = ?, e.lab_or_clinic = ?, e.doctor_name = ?,
           e.result_summary = ?, e.status = ?, e.markers_json = ?, e.attachment_url = ?
       WHERE e.id = ? AND p.family_id = ?`,
      [
        exam_name.trim(), category,
        normDateOnly(exam_date) || formatDateOnly(new Date()),
        lab_or_clinic?.trim() || null,
        doctor_name?.trim() || null,
        result_summary?.trim() || null,
        ['normal', 'attention', 'altered', 'pending'].includes(status) ? status : 'normal',
        cleanMarkers.length > 0 ? JSON.stringify(cleanMarkers) : null,
        attachment_url?.trim() || null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/exams/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE e FROM health_exams e JOIN vaccine_profiles p ON p.id = e.profile_id WHERE e.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 24.3 Tabela de Medicações, Doses Prescritas, Uso Contínuo & Tratamentos Ativos
app.get('/api/health/medications', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    if (!profile_id) return res.json({ medications: [] });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.json({ medications: [] });
    const [rows] = await pool.query(
      `SELECT * FROM health_medications WHERE profile_id = ? ORDER BY is_active DESC, med_mode ASC, created_at DESC`,
      [profile_id]
    );
    res.json({
      medications: rows.map((m) => ({
        ...m,
        is_active: Boolean(m.is_active),
        weight_ref_kg: m.weight_ref_kg !== null ? Number(m.weight_ref_kg) : null,
        daily_units: m.daily_units !== null ? Number(m.daily_units) : null,
        start_date: m.start_date ? String(m.start_date).slice(0, 10) : null,
        end_date: m.end_date ? String(m.end_date).slice(0, 10) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/medications', authenticate, async (req, res) => {
  try {
    const {
      profile_id, med_mode = 'pediatric_guide', name, dose_instruction,
      frequency_label = null, indication = null, prescribed_by = null,
      weight_ref_kg = null, total_doses = null, taken_doses = 0,
      stock_units = null, daily_units = null, start_date = null, end_date = null, notes = null,
    } = req.body;
    if (!profile_id || !name?.trim() || !dose_instruction?.trim()) {
      return res.status(400).json({ error: 'Informe nome do medicamento e dose.' });
    }
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO health_medications (
        id, profile_id, med_mode, name, dose_instruction, frequency_label, indication, prescribed_by,
        weight_ref_kg, total_doses, taken_doses, stock_units, daily_units, start_date, end_date, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, profile_id, ['pediatric_guide', 'continuous', 'course'].includes(med_mode) ? med_mode : 'pediatric_guide',
        name.trim(), dose_instruction.trim(), frequency_label?.trim() || null, indication?.trim() || null,
        prescribed_by?.trim() || null,
        weight_ref_kg !== '' && weight_ref_kg !== null ? Number(String(weight_ref_kg).replace(',', '.')) : null,
        total_doses ? parseInt(total_doses, 10) : null,
        parseInt(taken_doses || 0, 10),
        stock_units !== '' && stock_units !== null ? parseInt(stock_units, 10) : null,
        daily_units !== '' && daily_units !== null ? Number(String(daily_units).replace(',', '.')) : null,
        normDateOnly(start_date),
        normDateOnly(end_date),
        notes?.trim() || null,
        req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/health/medications/:id', authenticate, async (req, res) => {
  try {
    const { taken_doses, stock_units, is_active, dose_instruction, weight_ref_kg } = req.body;
    await pool.query(
      `UPDATE health_medications m
       JOIN vaccine_profiles p ON p.id = m.profile_id
       SET m.taken_doses = COALESCE(?, m.taken_doses),
           m.stock_units = COALESCE(?, m.stock_units),
           m.is_active = COALESCE(?, m.is_active),
           m.dose_instruction = COALESCE(?, m.dose_instruction),
           m.weight_ref_kg = COALESCE(?, m.weight_ref_kg)
       WHERE m.id = ? AND p.family_id = ?`,
      [
        taken_doses !== undefined ? parseInt(taken_doses, 10) : null,
        stock_units !== undefined ? parseInt(stock_units, 10) : null,
        is_active !== undefined ? (is_active ? 1 : 0) : null,
        dose_instruction || null,
        weight_ref_kg !== undefined && weight_ref_kg !== '' ? Number(String(weight_ref_kg).replace(',', '.')) : null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/health/medications/:id', authenticate, async (req, res) => {
  try {
    const {
      med_mode = 'pediatric_guide', name, dose_instruction,
      frequency_label = null, indication = null, prescribed_by = null,
      weight_ref_kg = null, total_doses = null, stock_units = null,
      daily_units = null, start_date = null, notes = null,
    } = req.body;
    if (!name?.trim() || !dose_instruction?.trim()) {
      return res.status(400).json({ error: 'Informe medicamento e dose.' });
    }
    const numOrNull = (v) => (v !== '' && v !== null && v !== undefined ? Number(String(v).replace(',', '.')) : null);
    await pool.query(
      `UPDATE health_medications m
       JOIN vaccine_profiles p ON p.id = m.profile_id
       SET m.med_mode = ?, m.name = ?, m.dose_instruction = ?, m.frequency_label = ?, m.indication = ?, m.prescribed_by = ?,
           m.weight_ref_kg = ?, m.total_doses = ?, m.stock_units = ?, m.daily_units = ?, m.start_date = ?, m.notes = ?
       WHERE m.id = ? AND p.family_id = ?`,
      [
        ['pediatric_guide', 'continuous', 'course'].includes(med_mode) ? med_mode : 'pediatric_guide',
        name.trim(),
        dose_instruction.trim(),
        frequency_label?.trim() || null,
        indication?.trim() || null,
        prescribed_by?.trim() || null,
        numOrNull(weight_ref_kg),
        total_doses !== '' && total_doses !== null && total_doses !== undefined ? parseInt(total_doses, 10) : null,
        stock_units !== '' && stock_units !== null && stock_units !== undefined ? parseInt(stock_units, 10) : null,
        numOrNull(daily_units),
        normDateOnly(start_date),
        notes?.trim() || null,
        req.params.id,
        req.familyId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/medications/:id/to-shopping', authenticate, async (req, res) => {
  try {
    const [[med]] = await pool.query(
      `SELECT m.*, p.name AS profile_name
       FROM health_medications m JOIN vaccine_profiles p ON p.id = m.profile_id
       WHERE m.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!med) return res.status(404).json({ error: 'Medicação não encontrada.' });
    const itemName = `${med.name} (${med.dose_instruction} — ${med.profile_name})`;
    await pool.query(
      `INSERT INTO shopping_items (id, family_id, name, quantity, category, added_by) VALUES (?, ?, ?, '1 cx', 'Farmácia', ?)`,
      [uuid(), req.familyId, itemName.slice(0, 150), req.userId]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/medications/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE m FROM health_medications m JOIN vaccine_profiles p ON p.id = m.profile_id WHERE m.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 24.4 Sinais Vitais & Sintomas
app.get('/api/health/vitals', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    if (!profile_id) return res.json({ vitals: [] });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.json({ vitals: [] });
    const [rows] = await pool.query(
      `SELECT * FROM health_vitals WHERE profile_id = ? ORDER BY measured_at DESC LIMIT 80`,
      [profile_id]
    );
    res.json({
      vitals: rows.map((v) => ({
        ...v,
        weight_kg: v.weight_kg !== null ? Number(v.weight_kg) : null,
        clinical_details: parseJsonSafe(v.clinical_details, null),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/vitals', authenticate, async (req, res) => {
  try {
    const {
      profile_id, symptom_category = null, measured_at, systolic = null, diastolic = null, heart_rate = null,
      spo2 = null, glucose_mgdl = null, weight_kg = null, pain_or_symptom = null, clinical_details = null, notes = null,
    } = req.body;
    if (!profile_id) return res.status(400).json({ error: 'Selecione o perfil.' });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const nowStr = toMysqlLocalDateTime(new Date());
    const normAt = measured_at ? String(measured_at).replace('T', ' ').slice(0, 19) : nowStr;
    const cleanAt = normAt.length === 16 ? `${normAt}:00` : normAt;
    const id = uuid();
    await pool.query(
      `INSERT INTO health_vitals
       (id, profile_id, symptom_category, measured_at, systolic, diastolic, heart_rate, spo2, glucose_mgdl, weight_kg, pain_or_symptom, clinical_details, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        profile_id,
        symptom_category ? String(symptom_category).slice(0, 40) : null,
        cleanAt,
        systolic ? parseInt(systolic, 10) : null,
        diastolic ? parseInt(diastolic, 10) : null,
        heart_rate ? parseInt(heart_rate, 10) : null,
        spo2 ? parseInt(spo2, 10) : null,
        glucose_mgdl ? parseInt(glucose_mgdl, 10) : null,
        weight_kg !== '' && weight_kg !== null ? Number(String(weight_kg).replace(',', '.')) : null,
        pain_or_symptom?.trim()?.slice(0, 160) || null,
        clinical_details ? JSON.stringify(clinical_details) : null,
        notes?.trim()?.slice(0, 255) || null,
        req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/vitals/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE v FROM health_vitals v JOIN vaccine_profiles p ON p.id = v.profile_id WHERE v.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 24.5 Agenda de Check-ups Preventivos & Puericultura
app.get('/api/health/checkups', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    if (!profile_id) return res.json({ checkups: [] });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.json({ checkups: [] });
    const [rows] = await pool.query(
      `SELECT * FROM health_checkups WHERE profile_id = ? ORDER BY CASE WHEN next_due_date IS NULL THEN 1 ELSE 0 END, next_due_date ASC`,
      [profile_id]
    );
    res.json({
      checkups: rows.map((c) => ({
        ...c,
        last_done_date: c.last_done_date ? String(c.last_done_date).slice(0, 10) : null,
        next_due_date: c.next_due_date ? String(c.next_due_date).slice(0, 10) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/checkups', authenticate, async (req, res) => {
  try {
    const { profile_id, title, frequency_months = 12, last_done_date = null, doctor_or_clinic = null, notes = null } = req.body;
    if (!profile_id || !title?.trim()) return res.status(400).json({ error: 'Informe perfil e check-up.' });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const cleanLast = normDateOnly(last_done_date);
    const freq = Math.max(1, parseInt(frequency_months || 12, 10));
    const nextDue = cleanLast ? addMonths(cleanLast, freq) : formatDateOnly(new Date());
    const id = uuid();
    await pool.query(
      `INSERT INTO health_checkups (id, profile_id, title, frequency_months, last_done_date, next_due_date, doctor_or_clinic, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, profile_id, title.trim(), freq, cleanLast, nextDue, doctor_or_clinic?.trim() || null, notes?.trim() || null]
    );
    res.status(201).json({ id, next_due_date: nextDue });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/health/checkups/:id/done', authenticate, async (req, res) => {
  try {
    const [[ck]] = await pool.query(
      `SELECT c.* FROM health_checkups c JOIN vaccine_profiles p ON p.id = c.profile_id WHERE c.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!ck) return res.status(404).json({ error: 'Check-up não encontrado.' });
    const doneDate = normDateOnly(req.body?.done_date) || formatDateOnly(new Date());
    const nextDue = addMonths(doneDate, Number(ck.frequency_months || 12));
    await pool.query(
      `UPDATE health_checkups SET last_done_date = ?, next_due_date = ? WHERE id = ?`,
      [doneDate, nextDue, req.params.id]
    );
    res.json({ ok: true, last_done_date: doneDate, next_due_date: nextDue });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/checkups/seed', authenticate, async (req, res) => {
  try {
    const { profile_id, profile_type = 'adult' } = req.body;
    if (!profile_id) return res.status(400).json({ error: 'Informe o perfil.' });
    const [profRows] = await pool.query(
      `SELECT id, sex, birth_date, profile_type FROM vaccine_profiles WHERE id = ? AND family_id = ? LIMIT 1`,
      [profile_id, req.familyId]
    );
    if (!profRows.length) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const prof = profRows[0];
    const effectiveType = prof.profile_type || profile_type;
    const ageYears = prof.birth_date
      ? Math.floor((Date.now() - new Date(prof.birth_date).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : 30;

    let presets;
    if (effectiveType === 'child') {
      presets = [
        { title: 'Consulta de Puericultura (Pediatra)', freq: 3 },
        { title: 'Odontopediatra', freq: 6 },
        { title: 'Oftalmologista Infantil', freq: 12 },
      ];
    } else if (effectiveType === 'pet') {
      presets = [
        { title: 'Consulta Veterinária Anual', freq: 12 },
        { title: 'Antipulgas / Carrapatos', freq: 1 },
        { title: 'Vermífugo', freq: 6 },
      ];
    } else {
      presets = [
        { title: 'Exame de Sangue (Check-up Anual)', freq: 12 },
        { title: 'Dentista (Limpeza / Avaliação)', freq: 6 },
        { title: 'Oftalmologista', freq: 12 },
        { title: 'Cardiologista / Eletrocardiograma', freq: 12 },
        { title: 'Dermatologista', freq: 12 },
      ];
      if (prof.sex === 'F') {
        presets.push({ title: 'Ginecologista / Papanicolau', freq: 12 });
        if (ageYears >= 40) presets.push({ title: 'Mamografia / USG Mamas', freq: 12 });
      } else if (prof.sex === 'M') {
        presets.push({ title: ageYears >= 45 ? 'Urologista / PSA' : 'Urologista', freq: 12 });
      } else {
        presets.push({ title: 'Ginecologista / Urologista', freq: 12 });
      }
      if (ageYears >= 45) {
        presets.push({ title: 'Colonoscopia / Rastreio Intestinal', freq: 60 });
      }
    }

    let added = 0;
    const today = formatDateOnly(new Date());
    for (const p of presets) {
      const [exists] = await pool.query(
        `SELECT id FROM health_checkups WHERE profile_id = ? AND LOWER(title) = LOWER(?) LIMIT 1`,
        [profile_id, p.title]
      );
      if (exists.length === 0) {
        await pool.query(
          `INSERT INTO health_checkups (id, profile_id, title, frequency_months, next_due_date) VALUES (?, ?, ?, ?, ?)`,
          [uuid(), profile_id, p.title, p.freq, today]
        );
        added++;
      }
    }
    res.status(201).json({ ok: true, added });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/health/checkups/:id', authenticate, async (req, res) => {
  try {
    const { title, frequency_months = 12, last_done_date = null, next_due_date = null, doctor_or_clinic = null, notes = null } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Informe o nome do check-up.' });
    const cleanLast = normDateOnly(last_done_date);
    const freq = Math.max(1, parseInt(frequency_months || 12, 10));
    const computedNext = normDateOnly(next_due_date) || (cleanLast ? addMonths(cleanLast, freq) : formatDateOnly(new Date()));
    await pool.query(
      `UPDATE health_checkups c
       JOIN vaccine_profiles p ON p.id = c.profile_id
       SET c.title = ?, c.frequency_months = ?, c.last_done_date = ?, c.next_due_date = ?, c.doctor_or_clinic = ?, c.notes = ?
       WHERE c.id = ? AND p.family_id = ?`,
      [title.trim(), freq, cleanLast, computedNext, doctor_or_clinic?.trim() || null, notes?.trim() || null, req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/checkups/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE c FROM health_checkups c JOIN vaccine_profiles p ON p.id = c.profile_id WHERE c.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 24.6 Corpo, IMC, Metas de Peso & Atividade Física (Adultos)
app.get('/api/health/body-goal', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    if (!profile_id) return res.json({ goal: null });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.json({ goal: null });
    const [[row]] = await pool.query(`SELECT * FROM health_body_goals WHERE profile_id = ? LIMIT 1`, [profile_id]);
    if (!row) return res.json({ goal: null });
    res.json({
      goal: {
        ...row,
        height_cm: row.height_cm !== null ? Number(row.height_cm) : null,
        start_weight_kg: row.start_weight_kg !== null ? Number(row.start_weight_kg) : null,
        target_weight_kg: row.target_weight_kg !== null ? Number(row.target_weight_kg) : null,
        target_date: row.target_date ? String(row.target_date).slice(0, 10) : null,
        weekly_workout_goal: Number(row.weekly_workout_goal || 3),
        weekly_minutes_goal: Number(row.weekly_minutes_goal || 150),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/health/body-goal', authenticate, async (req, res) => {
  try {
    const {
      profile_id, height_cm = null, goal_type = 'maintain', start_weight_kg = null,
      target_weight_kg = null, target_date = null, weekly_workout_goal = 3,
      weekly_minutes_goal = 150, notes = null,
    } = req.body;
    if (!profile_id) return res.status(400).json({ error: 'Selecione o perfil.' });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const safeGoal = ['lose', 'gain', 'maintain'].includes(goal_type) ? goal_type : 'maintain';
    const numOrNull = (v) => (v !== '' && v !== null && v !== undefined ? Number(String(v).replace(',', '.')) : null);
    const id = uuid();
    await pool.query(
      `INSERT INTO health_body_goals (id, profile_id, height_cm, goal_type, start_weight_kg, target_weight_kg, target_date, weekly_workout_goal, weekly_minutes_goal, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         height_cm = VALUES(height_cm),
         goal_type = VALUES(goal_type),
         start_weight_kg = VALUES(start_weight_kg),
         target_weight_kg = VALUES(target_weight_kg),
         target_date = VALUES(target_date),
         weekly_workout_goal = VALUES(weekly_workout_goal),
         weekly_minutes_goal = VALUES(weekly_minutes_goal),
         notes = VALUES(notes)`,
      [
        id,
        profile_id,
        numOrNull(height_cm),
        safeGoal,
        numOrNull(start_weight_kg),
        numOrNull(target_weight_kg),
        normDateOnly(target_date),
        Math.max(1, Math.min(14, parseInt(weekly_workout_goal || 3, 10))),
        Math.max(30, Math.min(1500, parseInt(weekly_minutes_goal || 150, 10))),
        notes?.trim() || null,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health/workouts', authenticate, async (req, res) => {
  try {
    const { profile_id } = req.query;
    if (!profile_id) return res.json({ workouts: [], summary: { weekSessions: 0, weekMinutes: 0, weekCalories: 0, monthSessions: 0, monthMinutes: 0 } });
    if (!(await assertProfileInFamily(profile_id, req.familyId))) {
      return res.json({ workouts: [], summary: { weekSessions: 0, weekMinutes: 0, weekCalories: 0, monthSessions: 0, monthMinutes: 0 } });
    }
    const [rows] = await pool.query(
      `SELECT * FROM health_workouts WHERE profile_id = ? ORDER BY workout_date DESC, created_at DESC LIMIT 120`,
      [profile_id]
    );
    const workouts = rows.map((w) => ({
      ...w,
      workout_date: String(w.workout_date).slice(0, 10),
      duration_minutes: Number(w.duration_minutes || 0),
      distance_km: w.distance_km !== null ? Number(w.distance_km) : null,
      calories_kcal: w.calories_kcal !== null ? Number(w.calories_kcal) : null,
    }));

    const now = new Date();
    const dow = (now.getDay() + 6) % 7;
    const weekStart = formatDateOnly(new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow));
    const monthPrefix = formatDateOnly(now).slice(0, 7);

    const weekList = workouts.filter((w) => w.workout_date >= weekStart);
    const monthList = workouts.filter((w) => w.workout_date.startsWith(monthPrefix));

    res.json({
      workouts,
      summary: {
        weekStart,
        weekSessions: weekList.length,
        weekMinutes: weekList.reduce((s, w) => s + w.duration_minutes, 0),
        weekCalories: weekList.reduce((s, w) => s + (w.calories_kcal || 0), 0),
        monthSessions: monthList.length,
        monthMinutes: monthList.reduce((s, w) => s + w.duration_minutes, 0),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/health/workouts', authenticate, async (req, res) => {
  try {
    const {
      profile_id, workout_date, activity_type, duration_minutes = 30,
      intensity = 'moderate', distance_km = null, calories_kcal = null, notes = null,
    } = req.body;
    if (!profile_id || !activity_type?.trim()) {
      return res.status(400).json({ error: 'Informe o perfil e a atividade física.' });
    }
    if (!(await assertProfileInFamily(profile_id, req.familyId))) return res.status(404).json({ error: 'Perfil não encontrado.' });
    const cleanDate = normDateOnly(workout_date) || formatDateOnly(new Date());
    const safeIntensity = ['light', 'moderate', 'vigorous'].includes(intensity) ? intensity : 'moderate';
    const dur = Math.max(1, parseInt(duration_minutes || 30, 10));
    const dist = distance_km !== '' && distance_km !== null ? Number(String(distance_km).replace(',', '.')) : null;
    const kcal = calories_kcal !== '' && calories_kcal !== null ? parseInt(calories_kcal, 10) : null;
    const id = uuid();
    await pool.query(
      `INSERT INTO health_workouts (id, profile_id, workout_date, activity_type, duration_minutes, intensity, distance_km, calories_kcal, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, profile_id, cleanDate, activity_type.trim(), dur, safeIntensity, dist, kcal, notes?.trim() || null, req.userId]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/health/workouts/:id', authenticate, async (req, res) => {
  try {
    await pool.query(
      `DELETE w FROM health_workouts w JOIN vaccine_profiles p ON p.id = w.profile_id WHERE w.id = ? AND p.family_id = ?`,
      [req.params.id, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// FASE 17: OPEN FINANCE BRASIL (MEU PLUGGY GRATUITO POR MEMBRO DA FAMÍLIA)
// ==============================================================================

async function pluggyAuthenticate(clientId, clientSecret) {
  const resp = await fetch('https://api.pluggy.ai/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: String(clientId).trim(), clientSecret: String(clientSecret).trim() }),
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`Falha na autenticação Pluggy (${resp.status}): verifique seu Client ID e Client Secret. ${txt.slice(0, 140)}`);
  }
  const data = await resp.json();
  if (!data?.apiKey) throw new Error('A Pluggy não retornou uma chave apiKey válida.');
  return data.apiKey;
}

async function pluggyGet(apiKey, endpointPath) {
  const resp = await fetch(`https://api.pluggy.ai${endpointPath}`, {
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`Erro Pluggy (${resp.status}) em ${endpointPath}: ${txt.slice(0, 160)}`);
  }
  return resp.json();
}

function cleanBankDescription(raw) {
  if (!raw) return 'Lançamento Bancário';
  let s = String(raw)
    .replace(/^(PAG\*|PG\s*\*|MP\s*\*|PIX\s+ENVIADO\s*-?\s*|PIX\s+RECEBIDO\s*-?\s*|COMPRA\s+NO\s+DEBITO\s*-?\s*|COMPRA\s+CARTAO\s*-?\s*|DEB\s+AUT\s*-?\s*)/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!s) s = String(raw).trim();
  if (s === s.toUpperCase() && s.length > 3) {
    s = s
      .toLowerCase()
      .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
  }
  return s.slice(0, 160);
}

function suggestCategoryId(description, type, categories) {
  const text = String(description || '').toLowerCase();
  const candidates = categories.filter((c) => c.type === type);
  if (candidates.length === 0) return null;

  const rules = [
    { keys: ['mercado', 'supermercado', 'atacadao', 'assai', 'carrefour', 'pao de acucar', 'hortifruti', 'padaria', 'acougue', 'ifood', 'restaurante', 'lanchonete', 'cafe'], match: ['alimenta', 'mercado', 'supermercado', 'comida'] },
    { keys: ['farmacia', 'drogaria', 'droga', 'raia', 'drogasil', 'pague menos', 'panvel', 'hospital', 'clinica', 'laboratorio', 'medico', 'dentista', 'unimed', 'amil', 'sulamerica'], match: ['saude', 'saúde', 'farmacia', 'medic'] },
    { keys: ['uber', '99app', '99pop', 'posto', 'combustivel', 'shell', 'ipiranga', 'petrobras', 'estacionamento', 'pedagio', 'sem parar', 'veloe'], match: ['transporte', 'carro', 'combust', 'veicul'] },
    { keys: ['energia', 'enel', 'cpfl', 'cemig', 'light', 'copel', 'agua', 'sabesp', 'sanepar', 'internet', 'vivo', 'claro', 'tim', 'oi', 'aluguel', 'condominio', 'gas'], match: ['moradia', 'casa', 'conta', 'resid'] },
    { keys: ['escola', 'colegio', 'faculdade', 'curso', 'livraria', 'papelaria', 'mensalidade'], match: ['educa', 'escola'] },
    { keys: ['netflix', 'spotify', 'disney', 'amazon prime', 'cinema', 'ingresso', 'viagem', 'hotel', 'airbnb'], match: ['lazer', 'assinatura', 'entreten'] },
    { keys: ['salario', 'salário', 'pagamento', 'folha', 'prolabore', 'rendimento'], match: ['salario', 'salário', 'renda'] },
  ];

  for (const rule of rules) {
    if (rule.keys.some((k) => text.includes(k))) {
      const found = candidates.find((c) =>
        rule.match.some((m) => String(c.name || '').toLowerCase().includes(m))
      );
      if (found) return found.id;
    }
  }
  return null;
}

async function syncSingleConnection(connRow) {
  const plainSecret = decryptSecret(connRow.client_secret);
  const apiKey = await pluggyAuthenticate(connRow.client_id, plainSecret);
  const itemData = await pluggyGet(apiKey, `/items/${encodeURIComponent(connRow.item_id)}`);
  const accountsRes = await pluggyGet(apiKey, `/accounts?itemId=${encodeURIComponent(connRow.item_id)}`);
  const accounts = Array.isArray(accountsRes?.results) ? accountsRes.results : [];

  const instName = itemData?.connector?.name || connRow.institution_name || 'Banco Conectado';
  const instLogo = itemData?.connector?.imageUrl || connRow.institution_logo || null;
  const status = itemData?.status || 'UPDATED';

  await pool.query(
    `UPDATE openfinance_connections
     SET institution_name = ?, institution_logo = ?, status = ?, last_sync_at = NOW()
     WHERE id = ?`,
    [instName, instLogo, status, connRow.id]
  );

  for (const acc of accounts) {
    const accType = acc.type === 'CREDIT' ? 'CREDIT' : 'BANK';
    const balance = Number(acc.balance || 0);
    const creditLimit = acc.creditData?.creditLimit != null ? Number(acc.creditData.creditLimit) : null;
    const availLimit = acc.creditData?.availableCreditLimit != null ? Number(acc.creditData.availableCreditLimit) : null;

    await pool.query(
      `INSERT INTO openfinance_accounts
        (id, family_id, connection_id, member_id, pluggy_account_id, account_type, subtype, name, number_mask, balance, credit_limit, available_credit_limit, currency_code, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
        connection_id = VALUES(connection_id),
        member_id = VALUES(member_id),
        account_type = VALUES(account_type),
        subtype = VALUES(subtype),
        name = VALUES(name),
        number_mask = VALUES(number_mask),
        balance = VALUES(balance),
        credit_limit = VALUES(credit_limit),
        available_credit_limit = VALUES(available_credit_limit),
        currency_code = VALUES(currency_code),
        synced_at = NOW()`,
      [
        uuid(),
        connRow.family_id || 'fam-default',
        connRow.id,
        connRow.member_id,
        acc.id,
        accType,
        acc.subtype || null,
        acc.name || acc.marketingName || (accType === 'CREDIT' ? 'Cartão de Crédito' : 'Conta Corrente'),
        acc.number || null,
        balance,
        creditLimit,
        availLimit,
        acc.currencyCode || 'BRL',
      ]
    );
  }

  return { institution_name: instName, status, accounts_count: accounts.length };
}

app.get('/api/openfinance/overview', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const [members] = await pool.query(
      `SELECT id, name, color, avatar_url, role FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet' ORDER BY name ASC`,
      [req.familyId]
    );
    const [creds] = await pool.query(
      `SELECT id, member_id, provider, label, client_id, updated_at FROM openfinance_credentials WHERE family_id = ? ORDER BY created_at ASC`,
      [req.familyId]
    );
    const [connections] = await pool.query(
      `SELECT c.id, c.member_id, c.credential_id, c.item_id, c.institution_name, c.institution_logo, c.status, c.last_sync_at,
              u.name AS member_name, u.color AS member_color
       FROM openfinance_connections c
       JOIN users u ON u.id = c.member_id
       WHERE c.family_id = ?
       ORDER BY u.name ASC, c.institution_name ASC`,
      [req.familyId]
    );
    const [accounts] = await pool.query(
      `SELECT a.*, c.institution_name, c.institution_logo, u.name AS member_name, u.color AS member_color
       FROM openfinance_accounts a
       JOIN openfinance_connections c ON c.id = a.connection_id
       JOIN users u ON u.id = a.member_id
       WHERE a.family_id = ?
       ORDER BY u.name ASC, a.account_type ASC, a.name ASC`,
      [req.familyId]
    );

    let totalBankBalance = 0;
    let totalCreditBalance = 0;
    const byMemberMap = new Map();
    for (const m of members) {
      byMemberMap.set(m.id, {
        member_id: m.id,
        name: m.name,
        color: m.color,
        bankBalance: 0,
        creditBalance: 0,
        accountsCount: 0,
      });
    }

    for (const acc of accounts) {
      const val = Number(acc.balance || 0);
      const entry = byMemberMap.get(acc.member_id);
      if (acc.account_type === 'CREDIT') {
        totalCreditBalance += val;
        if (entry) entry.creditBalance += val;
      } else {
        totalBankBalance += val;
        if (entry) entry.bankBalance += val;
      }
      if (entry) entry.accountsCount += 1;
    }

    res.json({
      members,
      credentials: creds.map((cr) => ({
        ...cr,
        client_id_masked: cr.client_id.length > 8 ? `${cr.client_id.slice(0, 6)}•••${cr.client_id.slice(-4)}` : '••••',
      })),
      connections,
      accounts,
      totals: {
        totalBankBalance: Number(totalBankBalance.toFixed(2)),
        totalCreditBalance: Number(totalCreditBalance.toFixed(2)),
        byMember: Array.from(byMemberMap.values()),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/openfinance/credentials', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const planCtx = await getFamilyPlanContext(req.familyId);
    if (!planCtx.plan.allowOpenFinance) {
      return res.status(403).json({
        error: 'O Open Finance (Meu Pluggy) faz parte do Plano Casa Pro. Faça upgrade em Configurações → Plano.',
        code: 'PLAN_UPGRADE_REQUIRED',
      });
    }
    const { member_id, label, client_id, client_secret } = req.body;
    const targetMemberId = member_id || req.userId;
    if (!client_id || !client_secret) {
      return res.status(400).json({ error: 'Client ID e Client Secret do Meu Pluggy são obrigatórios.' });
    }

    // Valida na Pluggy antes de gravar
    await pluggyAuthenticate(client_id, client_secret);

    const encryptedSecret = encryptSecret(client_secret.trim());
    const id = uuid();
    await pool.query(
      `INSERT INTO openfinance_credentials (id, family_id, member_id, provider, label, client_id, client_secret)
       VALUES (?, ?, ?, 'pluggy', ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         label = VALUES(label),
         client_id = VALUES(client_id),
         client_secret = VALUES(client_secret),
         updated_at = NOW()`,
      [id, req.familyId, targetMemberId, label?.trim() || 'Meu Pluggy', client_id.trim(), encryptedSecret]
    );

    res.status(201).json({ ok: true, message: 'Credenciais Meu Pluggy validadas e salvas com criptografia!' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/openfinance/credentials/:memberId', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(
      `DELETE FROM openfinance_credentials WHERE member_id = ? AND family_id = ? AND provider = 'pluggy'`,
      [req.params.memberId, req.familyId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/openfinance/connections', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const planCtx = await getFamilyPlanContext(req.familyId);
    if (!planCtx.plan.allowOpenFinance) {
      return res.status(403).json({
        error: 'O Open Finance (Meu Pluggy) faz parte do Plano Casa Pro.',
        code: 'PLAN_UPGRADE_REQUIRED',
      });
    }
    const { member_id, item_id } = req.body;
    const targetMemberId = member_id || req.userId;
    const cleanItemId = String(item_id || '').trim();
    if (!cleanItemId) {
      return res.status(400).json({ error: 'Informe o Item ID da conta bancária conectada no Meu Pluggy.' });
    }

    const [[cred]] = await pool.query(
      `SELECT * FROM openfinance_credentials WHERE member_id = ? AND family_id = ? AND provider = 'pluggy'`,
      [targetMemberId, req.familyId]
    );
    if (!cred) {
      return res.status(400).json({ error: 'Configure primeiro o Client ID e Client Secret do Meu Pluggy para este membro.' });
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO openfinance_connections (id, family_id, member_id, credential_id, item_id, status)
       VALUES (?, ?, ?, ?, ?, 'CONNECTING')
       ON DUPLICATE KEY UPDATE credential_id = VALUES(credential_id)`,
      [id, req.familyId, targetMemberId, cred.id, cleanItemId]
    );

    const [[connRow]] = await pool.query(
      `SELECT c.*, cr.client_id, cr.client_secret
       FROM openfinance_connections c
       JOIN openfinance_credentials cr ON cr.id = c.credential_id
       WHERE c.family_id = ? AND c.member_id = ? AND c.item_id = ?`,
      [req.familyId, targetMemberId, cleanItemId]
    );

    const syncResult = await syncSingleConnection(connRow);
    res.status(201).json({ ok: true, connection_id: connRow.id, ...syncResult });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/openfinance/connections/:id', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    await pool.query(`DELETE FROM openfinance_connections WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/openfinance/sync', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { connection_id, member_id } = req.body || {};
    let sql = `SELECT c.*, cr.client_id, cr.client_secret
               FROM openfinance_connections c
               JOIN openfinance_credentials cr ON cr.id = c.credential_id
               WHERE c.family_id = ?`;
    const params = [req.familyId];
    if (connection_id) {
      sql += ` AND c.id = ?`;
      params.push(connection_id);
    } else if (member_id) {
      sql += ` AND c.member_id = ?`;
      params.push(member_id);
    }

    const [rows] = await pool.query(sql, params);
    if (rows.length === 0) {
      return res.status(400).json({ error: 'Nenhuma conexão bancária encontrada para sincronizar.' });
    }

    const results = [];
    for (const row of rows) {
      try {
        const r = await syncSingleConnection(row);
        results.push({ id: row.id, ok: true, ...r });
      } catch (e) {
        results.push({ id: row.id, ok: false, error: e.message });
      }
    }
    res.json({ synced: results.filter((r) => r.ok).length, total: results.length, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/openfinance/accounts/:accountId/preview-transactions', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const month = String(req.query.month || formatDateOnly(new Date()).slice(0, 7)).slice(0, 7);
    const [y, m] = month.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const fromDate = `${month}-01`;
    const toDate = `${month}-${String(lastDay).padStart(2, '0')}`;

    const [[acc]] = await pool.query(
      `SELECT a.*, c.institution_name, cr.client_id, cr.client_secret, u.name AS member_name
       FROM openfinance_accounts a
       JOIN openfinance_connections c ON c.id = a.connection_id
       JOIN openfinance_credentials cr ON cr.id = c.credential_id
       JOIN users u ON u.id = a.member_id
       WHERE a.id = ? AND a.family_id = ?`,
      [req.params.accountId, req.familyId]
    );
    if (!acc) return res.status(404).json({ error: 'Conta bancária não encontrada.' });

    const apiKey = await pluggyAuthenticate(acc.client_id, decryptSecret(acc.client_secret));
    const txRes = await pluggyGet(
      apiKey,
      `/transactions?accountId=${encodeURIComponent(acc.pluggy_account_id)}&from=${fromDate}&to=${toDate}&pageSize=150`
    );
    const rawList = Array.isArray(txRes?.results) ? txRes.results : [];

    const [existingRows] = await pool.query(
      `SELECT external_id FROM transactions WHERE family_id = ? AND external_id IS NOT NULL`,
      [req.familyId]
    );
    const existingSet = new Set(existingRows.map((r) => r.external_id));

    const [categories] = await pool.query(
      `SELECT id, name, type FROM categories WHERE family_id IS NULL OR family_id = ? ORDER BY name ASC`,
      [req.familyId]
    );

    const preview = rawList.map((tx) => {
      const extId = `pluggy:${tx.id}`;
      const rawAmount = Number(tx.amount || 0);
      const isExpense =
        tx.type === 'DEBIT' ||
        (acc.account_type === 'BANK' && rawAmount < 0) ||
        (acc.account_type === 'CREDIT' && tx.type !== 'CREDIT' && rawAmount > 0);
      const txType = isExpense ? 'expense' : 'income';
      const absAmount = Number(Math.abs(rawAmount).toFixed(2));
      const rawDesc = tx.description || tx.descriptionRaw || 'Lançamento Bancário';
      const cleanTitle = cleanBankDescription(rawDesc);
      const txDate = String(tx.date || fromDate).slice(0, 10);
      const lowerRaw = String(rawDesc).toLowerCase();
      const isInternalTransfer =
        lowerRaw.includes('pagamento de fatura') ||
        lowerRaw.includes('pagamento fatura') ||
        lowerRaw.includes('pagto fatura') ||
        lowerRaw.includes('pgto fatura') ||
        lowerRaw.includes('fatura cartao') ||
        lowerRaw.includes('fatura cartão') ||
        lowerRaw.includes('mesma titularidade') ||
        lowerRaw.includes('aplicacao rdb') ||
        lowerRaw.includes('aplicação rdb') ||
        lowerRaw.includes('resgate rdb') ||
        lowerRaw.includes('aplicacao cdb') ||
        lowerRaw.includes('aplicação cdb') ||
        lowerRaw.includes('resgate cdb') ||
        lowerRaw.includes('dinheiro guardado') ||
        lowerRaw.includes('cofrinho');

      return {
        external_id: extId,
        raw_description: rawDesc,
        suggested_title: cleanTitle,
        type: txType,
        amount: absAmount,
        due_date: txDate,
        payment_method: acc.account_type === 'CREDIT' ? 'credito' : 'debito',
        suggested_category_id: suggestCategoryId(rawDesc, txType, categories),
        already_imported: existingSet.has(extId),
        is_internal_transfer: isInternalTransfer,
      };
    });

    res.json({
      account: {
        id: acc.id,
        name: acc.name,
        institution_name: acc.institution_name,
        account_type: acc.account_type,
        member_id: acc.member_id,
        member_name: acc.member_name,
      },
      month,
      transactions: preview,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/openfinance/import', authenticate, requireSensitiveAccess, async (req, res) => {
  try {
    const { member_id, items } = req.body;
    const ownerId = member_id || req.userId;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Selecione ao menos um lançamento para importar.' });
    }

    const [activeUsers] = await pool.query(
      `SELECT id FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet'`,
      [req.familyId]
    );
    const allMemberIds = activeUsers.map((u) => u.id);

    const [existingRows] = await pool.query(
      `SELECT external_id FROM transactions WHERE family_id = ? AND external_id IS NOT NULL`,
      [req.familyId]
    );
    const existingSet = new Set(existingRows.map((r) => r.external_id));

    let importedCount = 0;
    let skippedCount = 0;

    for (const item of items) {
      const extId = item.external_id ? String(item.external_id).trim() : null;
      if (extId && existingSet.has(extId)) {
        skippedCount++;
        continue;
      }

      const txType = item.type === 'income' ? 'income' : 'expense';
      const amt = Number(item.amount || 0);
      if (!item.title || !Number.isFinite(amt) || amt <= 0 || !item.due_date) {
        skippedCount++;
        continue;
      }

      const id = uuid();
      const splitType = txType === 'expense' ? (item.split_type || 'none') : 'none';
      const visibility = item.visibility === 'private' ? 'private' : 'family';
      const paymentMethod = item.payment_method || 'debito';
      const noteParts = [];
      if (item.raw_description && item.raw_description.trim() !== item.title.trim()) {
        noteParts.push(`Original do banco: ${item.raw_description.trim()}`);
      }
      if (item.institution_name) {
        noteParts.push(`Via Open Finance (${item.institution_name})`);
      }

      await pool.query(
        `INSERT INTO transactions (
          id, family_id, title, description, type, amount, category_id, due_date, paid_date, status,
          payment_method, owner_id, paid_by_id, visibility, shared_with, split_type, external_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, '[]', ?, ?)`,
        [
          id,
          req.familyId,
          String(item.title).trim().slice(0, 180),
          noteParts.length > 0 ? noteParts.join(' • ') : null,
          txType,
          amt,
          item.category_id || null,
          String(item.due_date).slice(0, 10),
          String(item.due_date).slice(0, 10),
          paymentMethod,
          ownerId,
          ownerId,
          visibility,
          splitType,
          extId,
        ]
      );

      if (txType === 'expense' && splitType !== 'none') {
        const splits = await computeSplits(amt, splitType, allMemberIds, [], req.familyId);
        for (const s of splits) {
          await pool.query(
            `INSERT INTO transaction_splits (id, transaction_id, member_id, share_percentage, share_amount, is_settled)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [uuid(), id, s.member_id, s.share_percentage, s.share_amount, ownerId === s.member_id ? 1 : 0]
          );
        }
      }

      if (extId) existingSet.add(extId);
      importedCount++;
    }

    res.status(201).json({ ok: true, imported: importedCount, skipped: skippedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// FASE 19: ROTINAS & HÁBITOS POR MEMBRO DA FAMÍLIA (HORÁRIOS + CONSISTÊNCIA)
// ==============================================================================

function formatLocalIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDateLocal(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function shiftIsoDate(iso, deltaDays) {
  const d = parseIsoDateLocal(iso);
  d.setDate(d.getDate() + deltaDays);
  return formatLocalIsoDate(d);
}

app.get('/api/routines', authenticate, async (req, res) => {
  try {
    const todayIso = formatLocalIsoDate(new Date());
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
      ? String(req.query.date)
      : todayIso;
    const personFilter = String(req.query.person || '').trim();

    // Pessoas disponíveis na família: adultos ativos (sem tablet) + crianças de vaccine_profiles
    const [adultRows] = await pool.query(
      `SELECT id, name, color, relationship FROM users WHERE family_id = ? AND is_active = 1 AND role != 'tablet' ORDER BY name ASC`,
      [req.familyId]
    );
    const [childRows] = await pool.query(
      `SELECT id, name, avatar_color AS color FROM vaccine_profiles WHERE family_id = ? AND profile_type = 'child' ORDER BY name ASC`,
      [req.familyId]
    ).catch(() => [[]]);

    const peopleMap = new Map();
    for (const a of adultRows) {
      peopleMap.set(a.name.trim().toLowerCase(), {
        member_id: a.id,
        name: a.name.trim(),
        color: a.color || '#0d9488',
        kind: 'adult',
      });
    }
    for (const c of childRows) {
      const key = String(c.name || '').trim().toLowerCase();
      if (key && !peopleMap.has(key)) {
        peopleMap.set(key, {
          member_id: null,
          name: c.name.trim(),
          color: c.color || '#ec4899',
          kind: 'child',
        });
      }
    }

    let routineSql = `SELECT * FROM member_routines WHERE family_id = ? AND is_active = 1 AND (visibility = 'family' OR member_id = ? OR created_by = ?)`;
    const routineParams = [req.familyId, req.userId, req.userId];
    if (personFilter) {
      routineSql += ` AND LOWER(person_name) = LOWER(?)`;
      routineParams.push(personFilter);
    }
    routineSql += ` ORDER BY CASE WHEN scheduled_time IS NULL OR scheduled_time = '' THEN 1 ELSE 0 END ASC, scheduled_time ASC, title ASC`;

    const [routines] = await pool.query(routineSql, routineParams);

    // Logs dos últimos 35 dias até targetDate (ou hoje, o que for maior)
    const maxRefDate = targetDate > todayIso ? targetDate : todayIso;
    const startWindow = shiftIsoDate(maxRefDate, -34);
    const routineIds = routines.map((r) => r.id);

    const logsByRoutine = new Map();
    if (routineIds.length > 0) {
      const placeholders = routineIds.map(() => '?').join(',');
      const [logRows] = await pool.query(
        `SELECT routine_id, DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date
         FROM member_routine_logs
         WHERE routine_id IN (${placeholders}) AND log_date >= ?`,
        [...routineIds, startWindow]
      );
      for (const l of logRows) {
        if (!logsByRoutine.has(l.routine_id)) logsByRoutine.set(l.routine_id, new Set());
        logsByRoutine.get(l.routine_id).add(l.log_date);
      }
    }

    const targetDow = parseIsoDateLocal(targetDate).getDay();

    let expectedOnTarget = 0;
    let doneOnTarget = 0;
    let sum7d = 0;
    let count7d = 0;
    let sum30d = 0;
    let count30d = 0;
    let bestStreak = 0;

    const enriched = routines.map((r) => {
      const daysSet = new Set(
        String(r.days_of_week || '0,1,2,3,4,5,6')
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
      );
      const doneDates = logsByRoutine.get(r.id) || new Set();
      const expectedToday = daysSet.has(targetDow);
      const doneToday = doneDates.has(targetDate);

      if (expectedToday) {
        expectedOnTarget++;
        if (doneToday) doneOnTarget++;
      }

      // Últimos 7 dias (terminando em targetDate)
      const last7Days = [];
      let exp7 = 0;
      let hit7 = 0;
      for (let i = 6; i >= 0; i--) {
        const dIso = shiftIsoDate(targetDate, -i);
        const dow = parseIsoDateLocal(dIso).getDay();
        const expected = daysSet.has(dow);
        const done = doneDates.has(dIso);
        if (expected) {
          exp7++;
          if (done) hit7++;
        }
        last7Days.push({ date: dIso, dow, expected, done });
      }
      const consistency7d = exp7 > 0 ? Math.round((hit7 / exp7) * 100) : 100;
      if (exp7 > 0) {
        sum7d += consistency7d;
        count7d++;
      }

      // Últimos 30 dias (terminando em targetDate)
      let exp30 = 0;
      let hit30 = 0;
      for (let i = 29; i >= 0; i--) {
        const dIso = shiftIsoDate(targetDate, -i);
        const dow = parseIsoDateLocal(dIso).getDay();
        if (daysSet.has(dow)) {
          exp30++;
          if (doneDates.has(dIso)) hit30++;
        }
      }
      const consistency30d = exp30 > 0 ? Math.round((hit30 / exp30) * 100) : 100;
      if (exp30 > 0) {
        sum30d += consistency30d;
        count30d++;
      }

      // Sequência atual (streak): conta dias previstos consecutivos concluídos indo para trás a partir de targetDate
      let streak = 0;
      for (let i = 0; i < 35; i++) {
        const dIso = shiftIsoDate(targetDate, -i);
        const dow = parseIsoDateLocal(dIso).getDay();
        if (!daysSet.has(dow)) continue;
        if (doneDates.has(dIso)) {
          streak++;
        } else {
          // Se for hoje (i === 0) e ainda não marcou, permite continuar contando a sequência até ontem
          if (i === 0) continue;
          break;
        }
      }
      if (streak > bestStreak) bestStreak = streak;

      return {
        ...r,
        expected_on_date: expectedToday,
        done_on_date: doneToday,
        current_streak: streak,
        consistency_7d: consistency7d,
        consistency_30d: consistency30d,
        last_7_days: last7Days,
      };
    });

    res.json({
      date: targetDate,
      today: todayIso,
      people: Array.from(peopleMap.values()),
      routines: enriched,
      summary: {
        expectedOnDate: expectedOnTarget,
        doneOnDate: doneOnTarget,
        todayPct: expectedOnTarget > 0 ? Math.round((doneOnTarget / expectedOnTarget) * 100) : 0,
        avgConsistency7d: count7d > 0 ? Math.round(sum7d / count7d) : 0,
        avgConsistency30d: count30d > 0 ? Math.round(sum30d / count30d) : 0,
        bestStreak,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/routines', authenticate, async (req, res) => {
  try {
    const {
      member_id = null,
      person_name,
      title,
      kind = 'routine',
      scheduled_time = null,
      category = 'Rotina',
      days_of_week = '0,1,2,3,4,5,6',
      weekly_goal = 7,
      color = '#0d9488',
      visibility = 'family',
    } = req.body;

    if (!person_name || !title) {
      return res.status(400).json({ error: 'Informe a pessoa e o título da rotina.' });
    }

    const cleanKind = kind === 'habit' ? 'habit' : 'routine';
    const cleanTime = scheduled_time && /^\d{2}:\d{2}$/.test(String(scheduled_time).trim())
      ? String(scheduled_time).trim()
      : null;
    const cleanGoal = Math.min(7, Math.max(1, Number(weekly_goal || 7)));
    const safeVis = visibility === 'private' ? 'private' : 'family';

    const id = uuid();
    await pool.query(
      `INSERT INTO member_routines (id, family_id, member_id, person_name, title, kind, scheduled_time, category, days_of_week, weekly_goal, color, visibility, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        member_id || null,
        String(person_name).trim().slice(0, 100),
        String(title).trim().slice(0, 160),
        cleanKind,
        cleanTime,
        String(category || 'Rotina').trim().slice(0, 50),
        String(days_of_week || '0,1,2,3,4,5,6').trim().slice(0, 30),
        cleanGoal,
        color || '#0d9488',
        safeVis,
        req.userId,
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/routines/:id', authenticate, async (req, res) => {
  try {
    const { title, kind, scheduled_time, category, days_of_week, weekly_goal, color, visibility, person_name, member_id } = req.body;
    const fields = [];
    const params = [];
    if (title !== undefined) { fields.push('title = ?'); params.push(String(title).trim().slice(0, 160)); }
    if (kind !== undefined) { fields.push('kind = ?'); params.push(kind === 'habit' ? 'habit' : 'routine'); }
    if (scheduled_time !== undefined) {
      const cleanTime = scheduled_time && /^\d{2}:\d{2}$/.test(String(scheduled_time).trim()) ? String(scheduled_time).trim() : null;
      fields.push('scheduled_time = ?');
      params.push(cleanTime);
    }
    if (category !== undefined) { fields.push('category = ?'); params.push(String(category).trim().slice(0, 50)); }
    if (days_of_week !== undefined) { fields.push('days_of_week = ?'); params.push(String(days_of_week).trim().slice(0, 30)); }
    if (weekly_goal !== undefined) { fields.push('weekly_goal = ?'); params.push(Math.min(7, Math.max(1, Number(weekly_goal || 7)))); }
    if (color !== undefined) { fields.push('color = ?'); params.push(color); }
    if (visibility !== undefined) { fields.push('visibility = ?'); params.push(visibility === 'private' ? 'private' : 'family'); }
    if (person_name !== undefined) { fields.push('person_name = ?'); params.push(String(person_name).trim().slice(0, 100)); }
    if (member_id !== undefined) { fields.push('member_id = ?'); params.push(member_id || null); }

    if (fields.length > 0) {
      params.push(req.params.id, req.familyId);
      await pool.query(`UPDATE member_routines SET ${fields.join(', ')} WHERE id = ? AND family_id = ?`, params);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/routines/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM member_routines WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/routines/:id/toggle', authenticate, async (req, res) => {
  try {
    const [[routine]] = await pool.query(`SELECT id FROM member_routines WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    if (!routine) return res.status(404).json({ error: 'Rotina não encontrada.' });
    const todayIso = formatLocalIsoDate(new Date());
    const logDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || ''))
      ? String(req.body.date)
      : todayIso;

    const [[existing]] = await pool.query(
      `SELECT id FROM member_routine_logs WHERE routine_id = ? AND log_date = ?`,
      [req.params.id, logDate]
    );

    if (existing) {
      await pool.query(`DELETE FROM member_routine_logs WHERE id = ?`, [existing.id]);
      return res.json({ done: false, date: logDate });
    }

    await pool.query(
      `INSERT INTO member_routine_logs (id, routine_id, log_date, completed_by) VALUES (?, ?, ?, ?)`,
      [uuid(), req.params.id, logDate, req.userId]
    );
    res.json({ done: true, date: logDate });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 26. AGENDAS EXTERNAS COMPARTILHADAS VIA .ICS (Google Calendar, Apple, Outlook)
// ==============================================================================
function normalizeAndValidateIcsUrl(rawUrl) {
  let clean = String(rawUrl || '').trim();
  if (!clean) throw new Error('Informe o link .ics da agenda.');
  if (/^webcal:\/\//i.test(clean)) {
    clean = clean.replace(/^webcal:\/\//i, 'https://');
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error('Link .ics inválido. Cole a URL completa começando com https://');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas links https://, http:// ou webcal:// são permitidos.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error('Endereço interno/privado não permitido para importação de agenda.');
  }
  return parsed.toString();
}

function unescapeIcsText(val) {
  return String(val || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function formatSqlDateTime(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  const ss = String(dateObj.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function parseIcsDateValue(rawValue, params = '') {
  const v = String(rawValue || '').trim();
  const isDateOnly = /VALUE=DATE/i.test(params) || /^\d{8}$/.test(v);
  if (isDateOnly && /^\d{8}/.test(v)) {
    const y = Number(v.slice(0, 4));
    const m = Number(v.slice(4, 6));
    const d = Number(v.slice(6, 8));
    return { date: new Date(y, m - 1, d, 0, 0, 0), allDay: true };
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!m) return null;
  const [, yr, mo, dy, hh, mm, ss, zFlag] = m;
  if (zFlag === 'Z') {
    return { date: new Date(Date.UTC(Number(yr), Number(mo) - 1, Number(dy), Number(hh), Number(mm), Number(ss))), allDay: false };
  }
  return { date: new Date(Number(yr), Number(mo) - 1, Number(dy), Number(hh), Number(mm), Number(ss)), allDay: false };
}

function parseRRuleMap(rrule) {
  const map = {};
  for (const part of String(rrule || '').split(';')) {
    const [k, v] = part.split('=');
    if (k && v) map[k.toUpperCase()] = v.toUpperCase();
  }
  return map;
}

const ICS_DAY_TO_JS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function parseIcsEvents(icsText, windowStart, windowEnd) {
  const unfolded = String(icsText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '');

  const lines = unfolded.split('\n');
  const rawEvents = [];
  let current = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current) rawEvents.push(current);
      current = null;
      continue;
    }
    if (!current || !line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const head = line.slice(0, colonIdx);
    const val = line.slice(colonIdx + 1);
    const semiIdx = head.indexOf(';');
    const prop = (semiIdx === -1 ? head : head.slice(0, semiIdx)).toUpperCase();
    const params = semiIdx === -1 ? '' : head.slice(semiIdx + 1);
    current[prop] = { value: val, params };
  }

  const parsed = [];
  for (const ev of rawEvents) {
    if (ev.STATUS?.value?.toUpperCase() === 'CANCELLED') continue;
    if (!ev.DTSTART?.value) continue;
    const startParsed = parseIcsDateValue(ev.DTSTART.value, ev.DTSTART.params);
    if (!startParsed) continue;

    const uid = String(ev.UID?.value || `${ev.SUMMARY?.value || 'evt'}-${ev.DTSTART.value}`).trim().slice(0, 220);
    const title = unescapeIcsText(ev.SUMMARY?.value || 'Evento Google').slice(0, 180);
    const description = unescapeIcsText(ev.DESCRIPTION?.value || '').slice(0, 2000) || null;
    const location = unescapeIcsText(ev.LOCATION?.value || '').slice(0, 200) || null;

    let durationMs = startParsed.allDay ? 86400000 - 60000 : 3600000;
    if (ev.DTEND?.value) {
      const endParsed = parseIcsDateValue(ev.DTEND.value, ev.DTEND.params);
      if (endParsed && endParsed.date > startParsed.date) {
        durationMs = endParsed.date.getTime() - startParsed.date.getTime();
        // Eventos all-day RFC 5545 usam DTEND exclusivo (+1 dia)
        if (startParsed.allDay && durationMs >= 86400000) {
          durationMs -= 60000;
        }
      }
    }

    const pushOccurrence = (occStart, instanceUid) => {
      const occEnd = new Date(occStart.getTime() + durationMs);
      if (occEnd < windowStart || occStart > windowEnd) return;
      parsed.push({
        uid: instanceUid.slice(0, 255),
        title,
        description,
        location,
        start_at: formatSqlDateTime(occStart),
        end_at: formatSqlDateTime(occEnd),
        all_day: startParsed.allDay ? 1 : 0,
      });
    };

    const rruleStr = ev.RRULE?.value;
    if (!rruleStr) {
      pushOccurrence(startParsed.date, uid);
      continue;
    }

    const rule = parseRRuleMap(rruleStr);
    const freq = rule.FREQ;
    const interval = Math.max(1, Number(rule.INTERVAL || 1));
    const untilDate = rule.UNTIL ? parseIcsDateValue(rule.UNTIL, '')?.date : null;
    const maxCount = rule.COUNT ? Math.min(200, Math.max(1, Number(rule.COUNT))) : 200;
    const effectiveEnd = untilDate && untilDate < windowEnd ? untilDate : windowEnd;

    let emitted = 0;
    const cursor = new Date(startParsed.date);
    if (freq === 'YEARLY') {
      while (cursor <= effectiveEnd && emitted < maxCount) {
        if (cursor >= windowStart) {
          const dayKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
          pushOccurrence(new Date(cursor), `${uid}::${dayKey}`);
          emitted++;
        }
        cursor.setFullYear(cursor.getFullYear() + interval);
      }
    } else if (freq === 'MONTHLY') {
      while (cursor <= effectiveEnd && emitted < maxCount) {
        if (cursor >= windowStart) {
          const dayKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
          pushOccurrence(new Date(cursor), `${uid}::${dayKey}`);
          emitted++;
        }
        cursor.setMonth(cursor.getMonth() + interval);
      }
    } else if (freq === 'WEEKLY') {
      const byDays = rule.BYDAY
        ? rule.BYDAY.split(',').map((d) => ICS_DAY_TO_JS[d.slice(-2)]).filter((n) => n !== undefined)
        : [startParsed.date.getDay()];
      // Começa na semana de windowStart ou startParsed
      const scan = new Date(startParsed.date);
      let safety = 0;
      while (scan <= effectiveEnd && emitted < maxCount && safety < 520) {
        safety++;
        for (const wd of byDays) {
          const occ = new Date(scan);
          occ.setDate(scan.getDate() + (wd - scan.getDay()));
          if (occ < startParsed.date || occ > effectiveEnd || emitted >= maxCount) continue;
          if (occ >= windowStart) {
            const dayKey = `${occ.getFullYear()}-${String(occ.getMonth() + 1).padStart(2, '0')}-${String(occ.getDate()).padStart(2, '0')}`;
            pushOccurrence(occ, `${uid}::${dayKey}`);
            emitted++;
          }
        }
        scan.setDate(scan.getDate() + 7 * interval);
      }
    } else {
      pushOccurrence(startParsed.date, uid);
    }
  }
  return parsed;
}

async function syncExternalCalendar(calRow, fallbackOwnerId) {
  const safeUrl = normalizeAndValidateIcsUrl(calRow.ics_url);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let text = '';
  try {
    const resp = await fetch(safeUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CasaPlan-Calendar-Sync/1.0' },
    });
    if (!resp.ok) {
      throw new Error(`Servidor retornou HTTP ${resp.status}. Verifique se o link secreto .ics está correto.`);
    }
    text = await resp.text();
    if (text.length > 5 * 1024 * 1024) {
      throw new Error('Arquivo .ics excede o limite de 5 MB.');
    }
    if (!text.includes('BEGIN:VCALENDAR')) {
      throw new Error('O link informado não retornou um arquivo iCalendar (.ics) válido.');
    }
  } finally {
    clearTimeout(timeout);
  }

  const now = new Date();
  const windowStart = new Date(now.getTime() - 30 * 86400000);
  const windowEnd = new Date(now.getTime() + 180 * 86400000);
  const events = parseIcsEvents(text, windowStart, windowEnd);

  const ownerId = calRow.owner_id || fallbackOwnerId;
  let imported = 0;
  let updated = 0;
  const seenUids = new Set();

  for (const ev of events) {
    seenUids.add(ev.uid);
    const [[existing]] = await pool.query(
      `SELECT id FROM calendar_events WHERE family_id = ? AND external_calendar_id = ? AND external_uid = ?`,
      [calRow.family_id, calRow.id, ev.uid]
    );
    if (existing) {
      await pool.query(
        `UPDATE calendar_events
         SET title = ?, description = ?, location = ?, start_at = ?, end_at = ?, all_day = ?,
             category = ?, color = ?, visibility = ?
         WHERE id = ?`,
        [
          ev.title,
          ev.description,
          ev.location,
          ev.start_at,
          ev.end_at,
          ev.all_day,
          calRow.name.slice(0, 60),
          calRow.color || '#2563eb',
          calRow.visibility === 'private' ? 'private' : 'family',
          existing.id,
        ]
      );
      updated++;
    } else {
      await pool.query(
        `INSERT INTO calendar_events
         (id, family_id, title, description, location, start_at, end_at, all_day, category, color, owner_id, visibility, external_calendar_id, external_uid)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uuid(),
          calRow.family_id,
          ev.title,
          ev.description,
          ev.location,
          ev.start_at,
          ev.end_at,
          ev.all_day,
          calRow.name.slice(0, 60),
          calRow.color || '#2563eb',
          ownerId,
          calRow.visibility === 'private' ? 'private' : 'family',
          calRow.id,
          ev.uid,
        ]
      );
      imported++;
    }
  }

  // Remove eventos futuros desta agenda que não existem mais no feed
  const [storedRows] = await pool.query(
    `SELECT id, external_uid FROM calendar_events
     WHERE family_id = ? AND external_calendar_id = ? AND DATE(start_at) >= ?`,
    [calRow.family_id, calRow.id, formatLocalIsoDate(windowStart)]
  );
  let removed = 0;
  for (const row of storedRows) {
    if (!seenUids.has(row.external_uid)) {
      await pool.query(`DELETE FROM calendar_events WHERE id = ?`, [row.id]);
      removed++;
    }
  }

  await pool.query(
    `UPDATE external_calendars SET last_sync_at = NOW(), last_error = NULL WHERE id = ?`,
    [calRow.id]
  );

  return { total: events.length, imported, updated, removed };
}

app.get('/api/calendar/external', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT ec.*,
              (SELECT COUNT(*) FROM calendar_events e WHERE e.external_calendar_id = ec.id AND e.family_id = ec.family_id) AS events_count
       FROM external_calendars ec
       WHERE ec.family_id = ?
       ORDER BY ec.created_at ASC`,
      [req.familyId]
    );
    const calendars = rows
      .filter((c) => c.visibility !== 'private' || c.owner_id === req.userId)
      .map((c) => ({ ...c, is_enabled: Boolean(c.is_enabled), events_count: Number(c.events_count || 0) }));
    res.json({ calendars });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/calendar/external', authenticate, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ error: 'Informe um nome para identificar a agenda.' });
    const safeUrl = normalizeAndValidateIcsUrl(req.body?.ics_url);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || '')) ? req.body.color : '#2563eb';
    const visibility = req.body?.visibility === 'private' ? 'private' : 'family';

    const id = uuid();
    await pool.query(
      `INSERT INTO external_calendars (id, family_id, name, ics_url, color, visibility, owner_id, is_enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, req.familyId, name, safeUrl, color, visibility, req.userId]
    );

    const [[calRow]] = await pool.query(`SELECT * FROM external_calendars WHERE id = ?`, [id]);
    let syncResult = null;
    let syncError = null;
    try {
      syncResult = await syncExternalCalendar(calRow, req.userId);
    } catch (syncErr) {
      syncError = syncErr.message || 'Falha ao sincronizar a agenda.';
      await pool.query(`UPDATE external_calendars SET last_error = ? WHERE id = ?`, [syncError.slice(0, 500), id]);
    }

    const [[fresh]] = await pool.query(`SELECT * FROM external_calendars WHERE id = ?`, [id]);
    res.status(201).json({
      calendar: { ...fresh, is_enabled: Boolean(fresh.is_enabled) },
      sync: syncResult,
      syncError,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/calendar/external/:id', authenticate, async (req, res) => {
  try {
    const [[existing]] = await pool.query(
      `SELECT * FROM external_calendars WHERE id = ? AND family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!existing) return res.status(404).json({ error: 'Agenda não encontrada.' });

    const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 120) : existing.name;
    if (!name) return res.status(400).json({ error: 'O nome da agenda não pode ficar vazio.' });
    const icsUrl = req.body?.ics_url !== undefined ? normalizeAndValidateIcsUrl(req.body.ics_url) : existing.ics_url;
    const color =
      req.body?.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(req.body.color))
        ? req.body.color
        : existing.color;
    const visibility =
      req.body?.visibility !== undefined
        ? req.body.visibility === 'private'
          ? 'private'
          : 'family'
        : existing.visibility;
    const isEnabled = req.body?.is_enabled !== undefined ? (req.body.is_enabled ? 1 : 0) : existing.is_enabled;

    await pool.query(
      `UPDATE external_calendars SET name = ?, ics_url = ?, color = ?, visibility = ?, is_enabled = ? WHERE id = ? AND family_id = ?`,
      [name, icsUrl, color, visibility, isEnabled, req.params.id, req.familyId]
    );

    // Propaga mudança de nome/cor/visibilidade para eventos já importados
    await pool.query(
      `UPDATE calendar_events SET category = ?, color = ?, visibility = ? WHERE external_calendar_id = ? AND family_id = ?`,
      [name.slice(0, 60), color, visibility, req.params.id, req.familyId]
    );

    const [[fresh]] = await pool.query(`SELECT * FROM external_calendars WHERE id = ?`, [req.params.id]);
    res.json({ calendar: { ...fresh, is_enabled: Boolean(fresh.is_enabled) } });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/calendar/external/:id/sync', authenticate, async (req, res) => {
  try {
    const [[calRow]] = await pool.query(
      `SELECT * FROM external_calendars WHERE id = ? AND family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!calRow) return res.status(404).json({ error: 'Agenda não encontrada.' });
    try {
      const result = await syncExternalCalendar(calRow, req.userId);
      res.json({ ok: true, ...result });
    } catch (syncErr) {
      const msg = syncErr.message || 'Falha ao sincronizar.';
      await pool.query(`UPDATE external_calendars SET last_error = ? WHERE id = ?`, [msg.slice(0, 500), calRow.id]);
      res.status(502).json({ error: msg });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/calendar/external/sync-all', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM external_calendars WHERE family_id = ? AND is_enabled = 1`,
      [req.familyId]
    );
    let imported = 0;
    let updated = 0;
    let failed = 0;
    for (const calRow of rows) {
      try {
        const resOne = await syncExternalCalendar(calRow, req.userId);
        imported += resOne.imported;
        updated += resOne.updated;
      } catch (err) {
        failed++;
        await pool.query(`UPDATE external_calendars SET last_error = ? WHERE id = ?`, [
          String(err.message || 'Falha ao sincronizar').slice(0, 500),
          calRow.id,
        ]);
      }
    }
    res.json({ ok: true, synced: rows.length - failed, failed, imported, updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/calendar/external/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM calendar_events WHERE external_calendar_id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    await pool.query(`DELETE FROM external_calendars WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 27. HUB MANUTENÇÃO (ORÇAMENTOS COMPARATIVOS, PEQUENOS REPAROS E INVENTÁRIO)
// ==============================================================================
app.get('/api/maintenance/quotes', authenticate, async (req, res) => {
  try {
    const scope = req.query?.scope === 'vehicle' ? 'vehicle' : req.query?.scope === 'home' ? 'home' : null;
    const sql = scope
      ? `SELECT * FROM maintenance_quotes WHERE family_id = ? AND scope = ? ORDER BY created_at DESC`
      : `SELECT * FROM maintenance_quotes WHERE family_id = ? ORDER BY created_at DESC`;
    const params = scope ? [req.familyId, scope] : [req.familyId];
    const [rows] = await pool.query(sql, params);
    res.json({
      quotes: rows.map((q) => ({ ...q, amount: Number(q.amount || 0) })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/maintenance/quotes', authenticate, async (req, res) => {
  try {
    const serviceGroup = String(req.body?.service_group || '').trim().slice(0, 140);
    const providerName = String(req.body?.provider_name || '').trim().slice(0, 120);
    if (!serviceGroup || !providerName) {
      return res.status(400).json({ error: 'Informe o serviço/item e o nome do prestador ou loja.' });
    }
    const scope = req.body?.scope === 'vehicle' ? 'vehicle' : 'home';
    const id = uuid();
    await pool.query(
      `INSERT INTO maintenance_quotes
       (id, family_id, scope, service_group, provider_name, provider_phone, description, amount, delivery_deadline, payment_terms, status, attachment_url, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      [
        id,
        req.familyId,
        scope,
        serviceGroup,
        providerName,
        req.body?.provider_phone ? String(req.body.provider_phone).slice(0, 40) : null,
        req.body?.description ? String(req.body.description).slice(0, 255) : null,
        Number(req.body?.amount || 0),
        req.body?.delivery_deadline ? String(req.body.delivery_deadline).slice(0, 80) : null,
        req.body?.payment_terms ? String(req.body.payment_terms).slice(0, 100) : null,
        req.body?.attachment_url ? String(req.body.attachment_url).slice(0, 500) : null,
        req.body?.notes || null,
        req.userId,
      ]
    );
    const [[quote]] = await pool.query(`SELECT * FROM maintenance_quotes WHERE id = ?`, [id]);
    res.status(201).json({ quote: { ...quote, amount: Number(quote.amount || 0) } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/maintenance/quotes/:id', authenticate, async (req, res) => {
  try {
    const [[existing]] = await pool.query(
      `SELECT * FROM maintenance_quotes WHERE id = ? AND family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!existing) return res.status(404).json({ error: 'Orçamento não encontrado.' });
    const nextStatus = ['pending', 'approved', 'rejected'].includes(req.body?.status)
      ? req.body.status
      : existing.status;

    await pool.query(
      `UPDATE maintenance_quotes
       SET service_group = ?, provider_name = ?, provider_phone = ?, description = ?, amount = ?,
           delivery_deadline = ?, payment_terms = ?, status = ?, attachment_url = ?, notes = ?
       WHERE id = ? AND family_id = ?`,
      [
        req.body?.service_group !== undefined ? String(req.body.service_group).trim().slice(0, 140) : existing.service_group,
        req.body?.provider_name !== undefined ? String(req.body.provider_name).trim().slice(0, 120) : existing.provider_name,
        req.body?.provider_phone !== undefined ? req.body.provider_phone || null : existing.provider_phone,
        req.body?.description !== undefined ? req.body.description || null : existing.description,
        req.body?.amount !== undefined ? Number(req.body.amount || 0) : existing.amount,
        req.body?.delivery_deadline !== undefined ? req.body.delivery_deadline || null : existing.delivery_deadline,
        req.body?.payment_terms !== undefined ? req.body.payment_terms || null : existing.payment_terms,
        nextStatus,
        req.body?.attachment_url !== undefined ? req.body.attachment_url || null : existing.attachment_url,
        req.body?.notes !== undefined ? req.body.notes || null : existing.notes,
        req.params.id,
        req.familyId,
      ]
    );
    const [[fresh]] = await pool.query(`SELECT * FROM maintenance_quotes WHERE id = ?`, [req.params.id]);
    res.json({ quote: { ...fresh, amount: Number(fresh.amount || 0) } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/maintenance/quotes/:id/approve', authenticate, async (req, res) => {
  try {
    const [[quote]] = await pool.query(
      `SELECT * FROM maintenance_quotes WHERE id = ? AND family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!quote) return res.status(404).json({ error: 'Orçamento não encontrado.' });

    await pool.query(
      `UPDATE maintenance_quotes SET status = 'rejected' WHERE family_id = ? AND service_group = ? AND id != ?`,
      [req.familyId, quote.service_group, quote.id]
    );
    await pool.query(
      `UPDATE maintenance_quotes SET status = 'approved' WHERE id = ? AND family_id = ?`,
      [quote.id, req.familyId]
    );

    let transactionId = null;
    if (req.body?.create_expense) {
      transactionId = uuid();
      const todayIso = formatLocalIsoDate(new Date());
      await pool.query(
        `INSERT INTO transactions
         (id, family_id, title, description, type, amount, due_date, status, payment_method, owner_id, paid_by_id, visibility, split_type)
         VALUES (?, ?, ?, ?, 'expense', ?, ?, 'pending', 'pix', ?, ?, 'family', 'proportional')`,
        [
          transactionId,
          req.familyId,
          `${quote.service_group} — ${quote.provider_name}`.slice(0, 180),
          quote.description || `Orçamento aprovado (${quote.payment_terms || 'a combinar'})`,
          Number(quote.amount || 0),
          todayIso,
          req.userId,
          req.userId,
        ]
      );
    }

    res.json({ ok: true, transactionId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/maintenance/quotes/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM maintenance_quotes WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// CADASTRO DE VEÍCULOS DA FAMÍLIA
// ==============================================================================
app.get('/api/maintenance/vehicles', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM vehicles WHERE family_id = ? ORDER BY name ASC`,
      [req.familyId]
    );
    res.json({ vehicles: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/maintenance/vehicles', authenticate, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ error: 'Informe o nome ou apelido do veículo.' });
    const id = uuid();
    await pool.query(
      `INSERT INTO vehicles (
         id, family_id, name, brand_model, plate, year_model, color, fuel_type, current_km,
         renavam, chassi, insurance_company, insurance_policy, insurance_expires_at, licensing_month, notes, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        name,
        req.body?.brand_model ? String(req.body.brand_model).trim().slice(0, 140) : null,
        req.body?.plate ? String(req.body.plate).trim().toUpperCase().slice(0, 20) : null,
        req.body?.year_model ? String(req.body.year_model).trim().slice(0, 20) : null,
        req.body?.color ? String(req.body.color).trim().slice(0, 40) : null,
        req.body?.fuel_type ? String(req.body.fuel_type).trim().slice(0, 40) : null,
        req.body?.current_km ? Number(req.body.current_km) : null,
        req.body?.renavam ? String(req.body.renavam).trim().slice(0, 40) : null,
        req.body?.chassi ? String(req.body.chassi).trim().toUpperCase().slice(0, 40) : null,
        req.body?.insurance_company ? String(req.body.insurance_company).trim().slice(0, 100) : null,
        req.body?.insurance_policy ? String(req.body.insurance_policy).trim().slice(0, 80) : null,
        req.body?.insurance_expires_at || null,
        req.body?.licensing_month ? String(req.body.licensing_month).trim().slice(0, 30) : null,
        req.body?.notes || null,
        req.userId,
      ]
    );
    const [[vehicle]] = await pool.query(`SELECT * FROM vehicles WHERE id = ?`, [id]);
    res.status(201).json({ vehicle });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/maintenance/vehicles/:id', authenticate, async (req, res) => {
  try {
    const [[existing]] = await pool.query(
      `SELECT * FROM vehicles WHERE id = ? AND family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!existing) return res.status(404).json({ error: 'Veículo não encontrado.' });

    await pool.query(
      `UPDATE vehicles SET
         name = ?, brand_model = ?, plate = ?, year_model = ?, color = ?, fuel_type = ?, current_km = ?,
         renavam = ?, chassi = ?, insurance_company = ?, insurance_policy = ?, insurance_expires_at = ?,
         licensing_month = ?, notes = ?
       WHERE id = ? AND family_id = ?`,
      [
        req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 120) : existing.name,
        req.body?.brand_model !== undefined ? req.body.brand_model || null : existing.brand_model,
        req.body?.plate !== undefined ? (req.body.plate ? String(req.body.plate).toUpperCase() : null) : existing.plate,
        req.body?.year_model !== undefined ? req.body.year_model || null : existing.year_model,
        req.body?.color !== undefined ? req.body.color || null : existing.color,
        req.body?.fuel_type !== undefined ? req.body.fuel_type || null : existing.fuel_type,
        req.body?.current_km !== undefined ? (req.body.current_km !== '' && req.body.current_km !== null ? Number(req.body.current_km) : null) : existing.current_km,
        req.body?.renavam !== undefined ? req.body.renavam || null : existing.renavam,
        req.body?.chassi !== undefined ? (req.body.chassi ? String(req.body.chassi).toUpperCase() : null) : existing.chassi,
        req.body?.insurance_company !== undefined ? req.body.insurance_company || null : existing.insurance_company,
        req.body?.insurance_policy !== undefined ? req.body.insurance_policy || null : existing.insurance_policy,
        req.body?.insurance_expires_at !== undefined ? req.body.insurance_expires_at || null : existing.insurance_expires_at,
        req.body?.licensing_month !== undefined ? req.body.licensing_month || null : existing.licensing_month,
        req.body?.notes !== undefined ? req.body.notes || null : existing.notes,
        req.params.id,
        req.familyId,
      ]
    );
    const [[fresh]] = await pool.query(`SELECT * FROM vehicles WHERE id = ?`, [req.params.id]);
    res.json({ vehicle: fresh });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/maintenance/vehicles/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM vehicles WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/maintenance/repairs', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM home_repairs WHERE family_id = ? ORDER BY FIELD(status, 'open', 'waiting_parts', 'done'), FIELD(priority, 'high', 'medium', 'low'), created_at DESC`,
      [req.familyId]
    );
    res.json({
      repairs: rows.map((r) => ({
        ...r,
        estimated_cost: r.estimated_cost !== null ? Number(r.estimated_cost) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/maintenance/repairs', authenticate, async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 180);
    if (!title) return res.status(400).json({ error: 'Descreva o reparo.' });
    const id = uuid();
    const priority = ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : 'medium';
    const status = ['open', 'waiting_parts', 'done'].includes(req.body?.status) ? req.body.status : 'open';

    await pool.query(
      `INSERT INTO home_repairs
       (id, family_id, title, location_area, priority, status, assigned_provider, estimated_cost, notes, completed_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        title,
        String(req.body?.location_area || 'Casa').slice(0, 80),
        priority,
        status,
        req.body?.assigned_provider ? String(req.body.assigned_provider).slice(0, 120) : null,
        req.body?.estimated_cost ? Number(req.body.estimated_cost) : null,
        req.body?.notes || null,
        status === 'done' ? new Date() : null,
        req.userId,
      ]
    );
    const [[repair]] = await pool.query(`SELECT * FROM home_repairs WHERE id = ?`, [id]);
    res.status(201).json({ repair });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/maintenance/repairs/:id', authenticate, async (req, res) => {
  try {
    const [[existing]] = await pool.query(
      `SELECT * FROM home_repairs WHERE id = ? AND family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!existing) return res.status(404).json({ error: 'Reparo não encontrado.' });

    const nextStatus = ['open', 'waiting_parts', 'done'].includes(req.body?.status) ? req.body.status : existing.status;
    const completedAt =
      nextStatus === 'done' ? existing.completed_at || new Date() : null;

    await pool.query(
      `UPDATE home_repairs
       SET title = ?, location_area = ?, priority = ?, status = ?, assigned_provider = ?, estimated_cost = ?, notes = ?, completed_at = ?
       WHERE id = ? AND family_id = ?`,
      [
        req.body?.title !== undefined ? String(req.body.title).trim().slice(0, 180) : existing.title,
        req.body?.location_area !== undefined ? String(req.body.location_area).slice(0, 80) : existing.location_area,
        ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : existing.priority,
        nextStatus,
        req.body?.assigned_provider !== undefined ? req.body.assigned_provider || null : existing.assigned_provider,
        req.body?.estimated_cost !== undefined
          ? req.body.estimated_cost !== null && req.body.estimated_cost !== ''
            ? Number(req.body.estimated_cost)
            : null
          : existing.estimated_cost,
        req.body?.notes !== undefined ? req.body.notes || null : existing.notes,
        completedAt,
        req.params.id,
        req.familyId,
      ]
    );
    const [[fresh]] = await pool.query(`SELECT * FROM home_repairs WHERE id = ?`, [req.params.id]);
    res.json({ repair: fresh });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/maintenance/repairs/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM home_repairs WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/maintenance/assets', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM home_assets WHERE family_id = ? ORDER BY name ASC`,
      [req.familyId]
    );
    res.json({
      assets: rows.map((a) => ({
        ...a,
        purchase_price: a.purchase_price !== null ? Number(a.purchase_price) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/maintenance/assets', authenticate, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 140);
    if (!name) return res.status(400).json({ error: 'Informe o nome do bem/aparelho.' });
    const id = uuid();
    const voltage = ['110V', '220V', 'Bivolt', 'N/A'].includes(req.body?.voltage) ? req.body.voltage : 'Bivolt';

    await pool.query(
      `INSERT INTO home_assets
       (id, family_id, name, category, brand_model, voltage, serial_number, location_room, purchase_date, purchase_price, warranty_until, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.familyId,
        name,
        String(req.body?.category || 'Eletrodoméstico').slice(0, 60),
        req.body?.brand_model ? String(req.body.brand_model).slice(0, 140) : null,
        voltage,
        req.body?.serial_number ? String(req.body.serial_number).slice(0, 100) : null,
        req.body?.location_room ? String(req.body.location_room).slice(0, 80) : null,
        req.body?.purchase_date || null,
        req.body?.purchase_price ? Number(req.body.purchase_price) : null,
        req.body?.warranty_until || null,
        req.body?.notes || null,
        req.userId,
      ]
    );
    const [[asset]] = await pool.query(`SELECT * FROM home_assets WHERE id = ?`, [id]);
    res.status(201).json({ asset });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/maintenance/assets/:id', authenticate, async (req, res) => {
  try {
    const [[existing]] = await pool.query(
      `SELECT * FROM home_assets WHERE id = ? AND family_id = ?`,
      [req.params.id, req.familyId]
    );
    if (!existing) return res.status(404).json({ error: 'Bem não encontrado.' });
    const voltage = ['110V', '220V', 'Bivolt', 'N/A'].includes(req.body?.voltage) ? req.body.voltage : existing.voltage;

    await pool.query(
      `UPDATE home_assets
       SET name = ?, category = ?, brand_model = ?, voltage = ?, serial_number = ?, location_room = ?,
           purchase_date = ?, purchase_price = ?, warranty_until = ?, notes = ?
       WHERE id = ? AND family_id = ?`,
      [
        req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 140) : existing.name,
        req.body?.category !== undefined ? String(req.body.category).slice(0, 60) : existing.category,
        req.body?.brand_model !== undefined ? req.body.brand_model || null : existing.brand_model,
        voltage,
        req.body?.serial_number !== undefined ? req.body.serial_number || null : existing.serial_number,
        req.body?.location_room !== undefined ? req.body.location_room || null : existing.location_room,
        req.body?.purchase_date !== undefined ? req.body.purchase_date || null : existing.purchase_date,
        req.body?.purchase_price !== undefined
          ? req.body.purchase_price !== null && req.body.purchase_price !== ''
            ? Number(req.body.purchase_price)
            : null
          : existing.purchase_price,
        req.body?.warranty_until !== undefined ? req.body.warranty_until || null : existing.warranty_until,
        req.body?.notes !== undefined ? req.body.notes || null : existing.notes,
        req.params.id,
        req.familyId,
      ]
    );
    const [[fresh]] = await pool.query(`SELECT * FROM home_assets WHERE id = ?`, [req.params.id]);
    res.json({ asset: fresh });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/maintenance/assets/:id', authenticate, async (req, res) => {
  try {
    await pool.query(`DELETE FROM home_assets WHERE id = ? AND family_id = ?`, [req.params.id, req.familyId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// FASE C — PLANOS, ASSINATURA MERCADOPAGO & SUPER-ADMIN
// ==============================================================================
app.get('/api/billing/status', authenticate, async (req, res) => {
  try {
    const ctx = await getFamilyPlanContext(req.familyId);
    const usedBytes = await getFamilyStorageBytes(req.familyId);
    const [[adultCount]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users WHERE family_id = ? AND role != 'tablet' AND is_active = 1`,
      [req.familyId]
    );
    res.json({
      plan_code: ctx.rawPlan,
      effective_plan: ctx.effectiveCode,
      subscription_status: ctx.status,
      trial_expired: ctx.trialExpired,
      trial_ends_at: ctx.trialEndsAt,
      current_period_end: ctx.currentPeriodEnd,
      storage_used_mb: Number((usedBytes / (1024 * 1024)).toFixed(2)),
      storage_limit_mb: ctx.storageLimitMb,
      adults_count: Number(adultCount.total),
      mp_configured: Boolean((process.env.MP_ACCESS_TOKEN || '').trim()),
      catalog: Object.values(PLAN_CATALOG),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/billing/mercadopago/checkout', authenticate, requireAdmin, async (req, res) => {
  try {
    const mpToken = (process.env.MP_ACCESS_TOKEN || '').trim();
    if (!mpToken) {
      return res.status(503).json({
        error: 'Mercado Pago ainda não configurado no servidor (defina MP_ACCESS_TOKEN no .env de produção).',
      });
    }
    const planCode = req.body?.plan_code === 'casa_pro' ? 'casa_pro' : 'casa';
    const plan = PLAN_CATALOG[planCode];
    const [[me]] = await pool.query(`SELECT email FROM users WHERE id = ? LIMIT 1`, [req.userId]);
    const [[fam]] = await pool.query(`SELECT name FROM families WHERE id = ? LIMIT 1`, [req.familyId]);

    const mpResp = await fetch('https://api.mercadopago.com/preapproval', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mpToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reason: `CasaPlan ${plan.name} — ${fam?.name || 'Família'}`,
        external_reference: `${req.familyId}::${planCode}`,
        payer_email: me?.email,
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: plan.priceBrl,
          currency_id: 'BRL',
        },
        back_url: `${getPublicBaseUrl(req)}/configuracoes?tab=plano&billing=return`,
        status: 'pending',
      }),
    });
    const mpData = await mpResp.json();
    if (!mpResp.ok || !mpData?.init_point) {
      return res.status(400).json({ error: mpData?.message || 'Erro ao criar assinatura no Mercado Pago.' });
    }
    await pool.query(`UPDATE families SET mp_preapproval_id = ? WHERE id = ?`, [mpData.id || null, req.familyId]);
    res.json({ init_point: mpData.init_point, id: mpData.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/billing/mercadopago/webhook', async (req, res) => {
  try {
    const mpToken = (process.env.MP_ACCESS_TOKEN || '').trim();
    if (!mpToken) return res.status(200).json({ ignored: true });

    const webhookSecret = (process.env.MP_WEBHOOK_SECRET || '').trim();
    if (webhookSecret && req.query.secret && req.query.secret !== webhookSecret) {
      return res.status(403).json({ error: 'Assinatura do webhook inválida.' });
    }

    const preapprovalId = req.body?.data?.id || req.query['data.id'];
    const eventType = req.body?.type || req.query.type || '';
    if (!preapprovalId || (!String(eventType).includes('preapproval') && !String(req.body?.action || '').includes('preapproval'))) {
      return res.status(200).json({ ok: true });
    }

    const mpResp = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(preapprovalId)}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
    });
    if (!mpResp.ok) return res.status(200).json({ ok: true });
    const sub = await mpResp.json();

    const [extFamilyId, extPlan] = String(sub.external_reference || '').split('::');
    if (!extFamilyId) return res.status(200).json({ ok: true });

    const planCode = PLAN_CATALOG[extPlan] ? extPlan : 'casa';
    const mpStatus = String(sub.status || '').toLowerCase();
    const mappedStatus =
      mpStatus === 'authorized'
        ? 'active'
        : mpStatus === 'cancelled'
        ? 'canceled'
        : mpStatus === 'paused'
        ? 'past_due'
        : 'trialing';

    const limitMb = PLAN_CATALOG[planCode].storageLimitMb;
    await pool.query(
      `UPDATE families
       SET plan_code = ?, subscription_status = ?, storage_limit_mb = ?, mp_preapproval_id = ?, mp_payer_email = ?,
           current_period_end = IF(? = 'active', DATE_ADD(NOW(), INTERVAL 32 DAY), current_period_end)
       WHERE id = ?`,
      [planCode, mappedStatus, limitMb, preapprovalId, sub.payer_email || null, mappedStatus, extFamilyId]
    );
    await pool.query(
      `INSERT INTO subscription_events (id, family_id, source, event_type, plan_code, status, payload)
       VALUES (?, ?, 'mercadopago', ?, ?, ?, ?)`,
      [uuid(), extFamilyId, eventType || 'preapproval_update', planCode, mappedStatus, JSON.stringify({ mp_status: mpStatus, preapprovalId })]
    );

    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/super-admin/families', authenticate, requireSuperAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT f.*,
              COUNT(CASE WHEN u.role != 'tablet' AND u.is_active = 1 THEN 1 END) AS adults_count,
              COUNT(CASE WHEN u.role = 'tablet' AND u.is_active = 1 THEN 1 END) AS tablets_count
       FROM families f
       LEFT JOIN users u ON u.family_id = f.id
       GROUP BY f.id
       ORDER BY f.created_at DESC`
    );
    const enriched = await Promise.all(
      rows.map(async (f) => {
        const bytes = await getFamilyStorageBytes(f.id);
        return {
          ...f,
          adults_count: Number(f.adults_count || 0),
          tablets_count: Number(f.tablets_count || 0),
          storage_used_mb: Number((bytes / (1024 * 1024)).toFixed(2)),
        };
      })
    );
    res.json({ families: enriched });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/super-admin/families/:id/plan', authenticate, requireSuperAdmin, async (req, res) => {
  try {
    const { plan_code, subscription_status, storage_limit_mb, extra_trial_days } = req.body || {};
    const validPlan = PLAN_CATALOG[plan_code] ? plan_code : 'casa_pro';
    const validStatus = ['trialing', 'active', 'past_due', 'canceled', 'lifetime'].includes(subscription_status)
      ? subscription_status
      : 'active';
    const limitMb = Math.max(50, Number(storage_limit_mb || PLAN_CATALOG[validPlan].storageLimitMb));

    await pool.query(
      `UPDATE families
       SET plan_code = ?, subscription_status = ?, storage_limit_mb = ?,
           trial_ends_at = IF(? > 0, DATE_ADD(NOW(), INTERVAL ? DAY), trial_ends_at)
       WHERE id = ?`,
      [validPlan, validStatus, limitMb, Number(extra_trial_days || 0), Number(extra_trial_days || 0), req.params.id]
    );
    await pool.query(
      `INSERT INTO subscription_events (id, family_id, source, event_type, plan_code, status, payload)
       VALUES (?, ?, 'super_admin', 'manual_plan_update', ?, ?, ?)`,
      [uuid(), req.params.id, validPlan, validStatus, JSON.stringify({ by: req.userId, storage_limit_mb: limitMb })]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// WEB PUSH NATIVO (PWA) & AUTO-EXCLUSÃO LGPD
// ==============================================================================
let vapidPublicKeyCache = null;

async function initWebPush() {
  try {
    let pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
    let priv = (process.env.VAPID_PRIVATE_KEY || '').trim();

    if (!pub || !priv) {
      const dataDir = path.join(__dirname, 'data');
      const keyFile = path.join(dataDir, 'vapid-keys.json');
      try {
        const raw = await fs.readFile(keyFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed?.publicKey && parsed?.privateKey) {
          pub = parsed.publicKey;
          priv = parsed.privateKey;
        }
      } catch {
        const generated = webpush.generateVAPIDKeys();
        pub = generated.publicKey;
        priv = generated.privateKey;
        await fs.mkdir(dataDir, { recursive: true });
        await fs.writeFile(keyFile, JSON.stringify({ publicKey: pub, privateKey: priv }, null, 2), 'utf8');
      }
    }

    const contact = process.env.VAPID_SUBJECT || 'mailto:suporte@casaplan.local';
    webpush.setVapidDetails(contact, pub, priv);
    vapidPublicKeyCache = pub;
  } catch (err) {
    console.warn('[WebPush] Falha ao inicializar chaves VAPID:', err.message);
  }
}

async function sendFamilyPush(familyId, payload, targetUserId = null) {
  if (!vapidPublicKeyCache) return { sent: 0 };
  let sql = `SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE family_id = ?`;
  const params = [familyId];
  if (targetUserId) {
    sql += ` AND user_id = ?`;
    params.push(targetUserId);
  }
  const [subs] = await pool.query(sql, params).catch(() => [[]]);
  let sent = 0;
  const bodyStr = JSON.stringify({
    title: payload.title || 'CasaPlan',
    body: payload.body || '',
    url: payload.url || '/',
    tag: payload.tag || 'casaplan-alert',
  });

  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        bodyStr
      );
      sent += 1;
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await pool.query(`DELETE FROM push_subscriptions WHERE id = ?`, [s.id]).catch(() => {});
      }
    }
  }
  return { sent };
}

function startPushReminderLoop() {
  setInterval(async () => {
    if (!vapidPublicKeyCache) return;
    try {
      const [dueDoses] = await pool.query(
        `SELECT id, family_id, patient_name, medication_name, next_dose_at
         FROM fever_logs
         WHERE next_dose_at IS NOT NULL
           AND next_dose_at <= DATE_ADD(NOW(), INTERVAL 15 MINUTE)
           AND next_dose_at >= DATE_SUB(NOW(), INTERVAL 2 HOUR)
           AND COALESCE(whatsapp_notified, 0) = 0
         LIMIT 20`
      ).catch(() => [[]]);

      for (const d of dueDoses) {
        const hora = String(d.next_dose_at).slice(11, 16);
        await sendFamilyPush(d.family_id, {
          title: `⏰ Horário de medicação — ${d.patient_name}`,
          body: `${d.medication_name || 'Remédio'} previsto para ${hora}.`,
          url: '/saude?tab=sintomas',
          tag: `dose-${d.id}`,
        });
        await pool.query(`UPDATE fever_logs SET whatsapp_notified = 1 WHERE id = ?`, [d.id]).catch(() => {});
      }
    } catch {
      // ignora erro transitório no loop
    }
  }, 15 * 60 * 1000);
}

app.get('/api/push/vapid-public-key', authenticate, (_req, res) => {
  if (!vapidPublicKeyCache) {
    return res.status(503).json({ error: 'Web Push indisponível no momento.' });
  }
  res.json({ publicKey: vapidPublicKeyCache });
});

app.get('/api/push/status', authenticate, async (req, res) => {
  try {
    const [[row]] = await pool.query(
      `SELECT COUNT(*) AS total FROM push_subscriptions WHERE family_id = ? AND user_id = ?`,
      [req.familyId, req.userId]
    ).catch(() => [{ total: 0 }]);
    res.json({
      vapidReady: Boolean(vapidPublicKeyCache),
      subscriptionsCount: Number(row?.total || 0),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/push/subscribe', authenticate, async (req, res) => {
  try {
    const sub = req.body?.subscription || req.body;
    const endpoint = String(sub?.endpoint || '').trim();
    const p256dh = String(sub?.keys?.p256dh || '').trim();
    const auth = String(sub?.keys?.auth || '').trim();
    if (!endpoint || !p256dh || !auth) {
      return res.status(400).json({ error: 'Assinatura Push inválida.' });
    }
    await pool.query(
      `INSERT INTO push_subscriptions (id, family_id, user_id, endpoint, p256dh, auth, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         family_id = VALUES(family_id),
         user_id = VALUES(user_id),
         p256dh = VALUES(p256dh),
         auth = VALUES(auth),
         user_agent = VALUES(user_agent)`,
      [uuid(), req.familyId, req.userId, endpoint.slice(0, 512), p256dh.slice(0, 255), auth.slice(0, 255), String(req.headers['user-agent'] || '').slice(0, 255)]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/push/unsubscribe', authenticate, async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim();
    if (endpoint) {
      await pool.query(`DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?`, [endpoint, req.userId]);
    } else {
      await pool.query(`DELETE FROM push_subscriptions WHERE user_id = ?`, [req.userId]);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/push/test', authenticate, async (req, res) => {
  try {
    const result = await sendFamilyPush(
      req.familyId,
      {
        title: '🏠 CasaPlan — Notificações Ativas!',
        body: 'Este aparelho agora recebe alertas de medicação, contas e lembretes da casa.',
        url: '/',
        tag: 'casaplan-test',
      },
      req.userId
    );
    if (result.sent === 0) {
      return res.status(400).json({ error: 'Nenhum aparelho inscrito para este usuário ainda.' });
    }
    res.json({ ok: true, sent: result.sent });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Auto-exclusão LGPD (conta individual ou encerramento completo da Casa)
app.post('/api/auth/delete-account', authenticate, async (req, res) => {
  try {
    const { password, mode = 'member', confirmText } = req.body || {};
    if (!password) {
      return res.status(400).json({ error: 'Informe sua senha atual para confirmar.' });
    }

    const [[me]] = await pool.query(`SELECT * FROM users WHERE id = ? AND family_id = ? LIMIT 1`, [req.userId, req.familyId]);
    if (!me) return res.status(404).json({ error: 'Usuário não encontrado.' });

    const ok = await bcrypt.compare(String(password), me.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Senha incorreta.' });
    }

    if (mode === 'family') {
      if (!req.isAdmin) {
        return res.status(403).json({ error: 'Apenas um Administrador pode encerrar toda a Casa.' });
      }
      if (String(confirmText || '').trim().toUpperCase() !== 'EXCLUIR CASA') {
        return res.status(400).json({ error: 'Digite EXCLUIR CASA para confirmar.' });
      }

      // Remove arquivos em disco da família
      const famUploadsDir = path.join(uploadsDir, sanitizeFamilySegment(req.familyId));
      await fs.rm(famUploadsDir, { recursive: true, force: true }).catch(() => {});

      const tablesWithFamilyId = [
        'push_subscriptions',
        'subscription_events',
        'family_invites',
        'password_reset_tokens',
        'tablet_pairing_codes',
        'member_routine_logs',
        'member_routines',
        'openfinance_accounts',
        'openfinance_connections',
        'openfinance_credentials',
        'transaction_splits',
        'transactions',
        'credit_cards',
        'category_budgets',
        'categories',
        'tasks',
        'calendar_events',
        'shopping_items',
        'projects',
        'meal_plans',
        'family_notes',
        'useful_contacts',
        'savings_goals',
        'vault_documents',
        'maintenance_items',
        'health_records',
        'family_rewards',
        'students',
        'emergency_profiles',
        'special_dates',
        'wishlist_items',
        'trips',
        'bank_accounts',
        'recipes',
        'family_polls',
        'fever_logs',
        'laundry_cycles',
        'child_growth_logs',
        'medicine_cabinet',
        'health_reimbursements',
        'annual_provisions',
        'pantry_staples',
        'vaccine_profiles',
        'home_repairs',
        'home_assets',
        'family_settings',
        'users',
      ];
      for (const tbl of tablesWithFamilyId) {
        await pool.query(`DELETE FROM \`${tbl}\` WHERE family_id = ?`, [req.familyId]).catch(() => {});
      }
      await pool.query(`DELETE FROM families WHERE id = ?`, [req.familyId]).catch(() => {});
      clearSessionCookie(res);
      return res.json({ ok: true, deleted: 'family' });
    }

    // Exclusão individual de conta
    if (String(confirmText || '').trim().toUpperCase() !== 'EXCLUIR CONTA') {
      return res.status(400).json({ error: 'Digite EXCLUIR CONTA para confirmar.' });
    }

    const [[otherUsers]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users WHERE family_id = ? AND id != ? AND role != 'tablet'`,
      [req.familyId, req.userId]
    );
    if (Number(otherUsers?.total || 0) === 0) {
      return res.status(400).json({
        error: 'Você é o único usuário adulto da casa. Use a opção "Encerrar e Excluir toda a Casa".',
      });
    }
    if (req.isAdmin) {
      const [[otherAdmins]] = await pool.query(
        `SELECT COUNT(*) AS total FROM users WHERE family_id = ? AND id != ? AND role = 'admin' AND is_active = 1`,
        [req.familyId, req.userId]
      );
      if (Number(otherAdmins?.total || 0) === 0) {
        return res.status(400).json({
          error: 'Promova outro membro a Administrador em Membros antes de excluir sua conta.',
        });
      }
    }

    await pool.query(`DELETE FROM users WHERE id = ? AND family_id = ?`, [req.userId, req.familyId]);
    clearSessionCookie(res);
    return res.json({ ok: true, deleted: 'member' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Tratamento global de erros da API (evita vazamento de stack trace em produção)
app.use('/api', (err, _req, res, _next) => {
  console.error('[CasaPlan API Error]', err?.message || err);
  if (res.headersSent) return;
  res.status(err?.status || 500).json({ error: err?.message || 'Erro interno no servidor.' });
});

// Servir frontend buildado em produção
const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(404).send('Frontend ainda não compilado. Execute npm run dev.');
  });
});

process.on('unhandledRejection', (reason) => {
  console.error('[CasaPlan] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[CasaPlan] Uncaught Exception:', err);
});

// Inicialização
initDb()
  .then(async () => {
    await initWebPush();
    startPushReminderLoop();
    app.listen(PORT, () => {
      console.log(`🏠 CasaPlan API rodando em http://localhost:${PORT} (Banco: ${process.env.MYSQL_DATABASE || 'gestao_familiar'})`);
    });
  })
  .catch((err) => {
    console.error('❌ Falha fatal ao iniciar CasaPlan API:', err.message);
    process.exit(1);
  });
