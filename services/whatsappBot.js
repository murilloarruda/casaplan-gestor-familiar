import path from 'path';
import { promises as fs } from 'fs';
import { fileURLToPath } from 'url';
import { processWhatsAppMessage } from './whatsappBrain.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SESSION_DIR = path.resolve(__dirname, '..', '.whatsapp-session');

function cleanPhone(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
}

class WhatsAppBotManager {
  constructor() {
    this.sock = null;
    this.status = 'disconnected'; // disconnected | connecting | qr | connected | error
    this.qrDataUrl = null;
    this.connectedPhone = null;
    this.lastError = null;
    this.pool = null;
    this.computeSplits = null;
  }

  init({ pool, computeSplits }) {
    this.pool = pool;
    this.computeSplits = computeSplits;
  }

  getStatus() {
    return {
      status: this.status,
      qrDataUrl: this.qrDataUrl,
      connectedPhone: this.connectedPhone,
      lastError: this.lastError,
    };
  }

  async connect() {
    if (this.status === 'connecting' || this.status === 'connected') {
      return this.getStatus();
    }

    this.status = 'connecting';
    this.lastError = null;
    this.qrDataUrl = null;

    try {
      const baileys = await import('@whiskeysockets/baileys');
      const makeWASocket = baileys.default || baileys.makeWASocket;
      const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = baileys;
      const QRCode = (await import('qrcode')).default;
      const pino = (await import('pino')).default;

      await fs.mkdir(SESSION_DIR, { recursive: true });
      const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
      const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: [2, 3000, 1015901307] }));

      const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: ['CasaPlan Familia', 'Chrome', '1.0.0'],
      });

      this.sock = sock;
      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.status = 'qr';
          this.qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
        }

        if (connection === 'open') {
          this.status = 'connected';
          this.qrDataUrl = null;
          this.connectedPhone = cleanPhone(sock.user?.id || '');
          this.lastError = null;
          console.log(`📱 [WHATSAPP-BOT] Conectado com sucesso! Número: ${this.connectedPhone}`);
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const loggedOut = statusCode === DisconnectReason?.loggedOut;
          this.sock = null;
          this.qrDataUrl = null;

          if (loggedOut) {
            this.status = 'disconnected';
            this.connectedPhone = null;
            await fs.rm(SESSION_DIR, { recursive: true, force: true }).catch(() => {});
          } else {
            this.status = 'disconnected';
            this.lastError = 'Conexão encerrada. Clique em Conectar novamente.';
          }
        }
      });

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' || !this.pool) return;

        for (const msg of messages) {
          if (!msg.message) continue;
          const remoteJid = msg.key.remoteJid || '';
          if (remoteJid === 'status@broadcast' || remoteJid.endsWith('@g.us')) continue;

          const text =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            '';
          if (!text.trim()) continue;

          // Evita loop infinito com respostas do próprio bot
          if (msg.key.fromMe) {
            const [[selfRow]] = await this.pool.query(
              `SELECT setting_value FROM family_settings WHERE setting_key = 'whatsapp_allow_self_chat' LIMIT 1`
            ).catch(() => [[]]);
            const isSelfChat = cleanPhone(remoteJid) === this.connectedPhone;
            // Só processa mensagem enviada por si mesmo se estiver no chat consigo mesmo E não começar com emoji de resposta do bot
            if (!isSelfChat || selfRow?.setting_value !== '1' || /^(🏠|💰|🧾|🛒|💸|✅|📌|🎓|🍽️|📅|🤖|🎉)/.test(text.trim())) {
              continue;
            }
          }

          const senderPhone = cleanPhone(remoteJid);

          // Verifica Whitelist de números autorizados da família
          const [allowed] = await this.pool.query(
            `SELECT * FROM whatsapp_contacts WHERE is_active = 1`
          ).catch(() => [[]]);

          let matchedContact = null;
          if (allowed.length > 0) {
            matchedContact = allowed.find((c) => {
              const cDigits = cleanPhone(c.phone);
              return cDigits && (senderPhone.endsWith(cDigits.slice(-8)) || cDigits.endsWith(senderPhone.slice(-8)));
            });
            // Se existir whitelist e o remetente não for o próprio chat nem estiver autorizado, ignora silenciosamente!
            if (!matchedContact && senderPhone !== this.connectedPhone) {
              continue;
            }
          }

          try {
            const { reply } = await processWhatsAppMessage({
              pool: this.pool,
              familyId: matchedContact?.family_id || 'fam-default',
              text,
              memberId: matchedContact?.member_id || null,
              senderName: matchedContact?.label || msg.pushName || 'Família',
              phone: senderPhone,
              computeSplits: this.computeSplits,
            });

            if (reply) {
              await sock.sendMessage(remoteJid, { text: reply });
            }
          } catch (err) {
            console.error('[WHATSAPP-BOT] Erro ao processar mensagem:', err.message);
          }
        }
      });

      return this.getStatus();
    } catch (err) {
      this.status = 'error';
      this.lastError = err.message || 'Falha ao inicializar conector WhatsApp.';
      return this.getStatus();
    }
  }

  async broadcastToFamily(text, familyId = null) {
    if (!this.sock || this.status !== 'connected' || !this.pool) return 0;
    try {
      const [contacts] = familyId
        ? await this.pool.query(`SELECT phone FROM whatsapp_contacts WHERE family_id = ? AND is_active = 1`, [familyId]).catch(() => [[]])
        : await this.pool.query(`SELECT phone FROM whatsapp_contacts WHERE is_active = 1`).catch(() => [[]]);
      let sent = 0;
      const targets = contacts.length > 0
        ? contacts.map((c) => `${cleanPhone(c.phone)}@s.whatsapp.net`)
        : this.connectedPhone ? [`${this.connectedPhone}@s.whatsapp.net`] : [];

      for (const jid of targets) {
        await this.sock.sendMessage(jid, { text }).catch(() => {});
        sent++;
      }
      return sent;
    } catch {
      return 0;
    }
  }

  async disconnect(clearSession = false) {
    try {
      if (this.sock) {
        if (clearSession) await this.sock.logout().catch(() => {});
        else this.sock.end?.();
      }
    } catch {
      // ignore
    }
    this.sock = null;
    this.status = 'disconnected';
    this.qrDataUrl = null;
    this.connectedPhone = null;
    if (clearSession) {
      await fs.rm(SESSION_DIR, { recursive: true, force: true }).catch(() => {});
    }
    return this.getStatus();
  }
}

export const whatsappBot = new WhatsAppBotManager();
