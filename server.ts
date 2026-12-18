import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import Database from 'better-sqlite3';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// --- SQLite Database Initialization ---
const defaultDbPath = path.resolve(__dirname, 'data', 'blueocean.db');
const dbFilePath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : defaultDbPath;
fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });

const db = new Database(dbFilePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    first_name TEXT NOT NULL,
    surname TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    svnr TEXT UNIQUE NOT NULL,
    account_type TEXT NOT NULL DEFAULT 'personal',
    business_name TEXT,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    verification_token_hash TEXT,
    verification_code_hash TEXT,
    verification_expires_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
  CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
  CREATE INDEX IF NOT EXISTS idx_users_svnr ON users(svnr);
`);

interface UserRow {
  id: number;
  username: string;
  first_name: string;
  surname: string;
  email: string;
  svnr: string;
  account_type: string;
  business_name: string | null;
  password_hash: string;
  email_verified: number;
  verification_token_hash: string | null;
  verification_code_hash: string | null;
  verification_expires_at: string | null;
  created_at: string;
}

interface SessionUserRow extends UserRow {
  session_expires_at: string;
}

// --- Crypto & Validation Helpers ---
function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeSvnr(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

function maskSvnr(svnr: string): string {
  if (svnr.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, svnr.length - 4))}${svnr.slice(-4)}`;
}

function generateUniqueUsername(firstName: string, surname: string): string {
  const cleanFirst = firstName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
  const cleanSur = surname
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
  const base = `${cleanFirst || 'member'}.${cleanSur || 'user'}`;

  const existsStmt = db.prepare('SELECT 1 FROM users WHERE username = ?');
  for (let attempt = 0; attempt < 25; attempt++) {
    const suffix = crypto.randomInt(100, 9999);
    const candidate = `${base}${suffix}`;
    if (!existsStmt.get(candidate)) {
      return candidate;
    }
  }
  return `${base}${crypto.randomBytes(3).toString('hex')}`;
}

function sanitizeUser(row: UserRow) {
  return {
    id: row.id,
    username: row.username,
    firstName: row.first_name,
    surname: row.surname,
    fullName: `${row.first_name} ${row.surname}`.trim(),
    email: row.email,
    svnrMasked: maskSvnr(row.svnr),
    accountType: row.account_type === 'business' ? 'business' : 'personal',
    businessName: row.business_name ?? undefined,
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
  };
}

function createSession(userId: number): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  db.prepare(
    'INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(userId, tokenHash, expires.toISOString(), now.toISOString());

  return rawToken;
}

function getAuthenticatedUser(req: Request): UserRow | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;

  const tokenHash = sha256(rawToken);
  const row = db
    .prepare(
      `SELECT u.*, s.expires_at AS session_expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as SessionUserRow | undefined;

  if (!row) return null;
  if (new Date(row.session_expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row;
}

// --- Confirmation Email Sender (SMTP via Nodemailer) ---
function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function sendConfirmationEmail(params: {
  to: string;
  firstName: string;
  surname: string;
  username: string;
  verificationCode: string;
  verificationUrl: string;
}): Promise<{ delivered: boolean; mode: 'sent' | 'smtp_not_configured' | 'smtp_error' }> {
  if (!isSmtpConfigured()) {
    return { delivered: false, mode: 'smtp_not_configured' };
  }

  try {
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const fromAddress =
      process.env.SMTP_FROM || `BlueOcean International Bank <${process.env.SMTP_USER}>`;

    const safeFirst = escapeHtml(params.firstName);
    const safeSur = escapeHtml(params.surname);
    const safeUser = escapeHtml(params.username);
    const safeCode = escapeHtml(params.verificationCode);
    const safeUrl = escapeHtml(params.verificationUrl);

    await transporter.sendMail({
      from: fromAddress,
      to: params.to,
      subject: 'Confirm your BlueOcean International Bank account',
      text: [
        `Welcome to BlueOcean International Bank, ${params.firstName} ${params.surname}!`,
        '',
        `Your assigned banking username is: ${params.username}`,
        `Your 6-digit email confirmation code is: ${params.verificationCode}`,
        '',
        `Or click this link to confirm your email:`,
        params.verificationUrl,
        '',
        'This link and code expire in 24 hours.',
      ].join('\n'),
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 28px; background: #F4F7FB; color: #0A1D37;">
          <div style="background: #071D38; color: #ffffff; padding: 22px 24px; border-radius: 16px 16px 0 0;">
            <h1 style="margin: 0; font-size: 20px; font-weight: 700;">BlueOcean International Bank</h1>
            <p style="margin: 6px 0 0; font-size: 13px; color: #A6CBE8;">Confirm your new online banking account</p>
          </div>
          <div style="background: #ffffff; padding: 24px; border-radius: 0 0 16px 16px; border: 1px solid #D9E4F0;">
            <p style="margin-top: 0; font-size: 15px;">Hello <strong>${safeFirst} ${safeSur}</strong>,</p>
            <p style="font-size: 14px; color: #36506E; line-height: 1.6;">
              Your BlueOcean account has been created. Save your assigned username below—you can sign in anytime using your username, email, or SVNR.
            </p>
            <div style="margin: 18px 0; padding: 14px 16px; border-radius: 12px; background: #EDF4FB; border: 1px solid #CBE0F5;">
              <div style="font-size: 12px; color: #4A6482;">Assigned Username</div>
              <div style="font-family: monospace; font-size: 18px; font-weight: 700; color: #0A5C99; margin-top: 4px;">${safeUser}</div>
            </div>
            <div style="margin: 18px 0; padding: 14px 16px; border-radius: 12px; background: #FDF3F5; border: 1px solid #F2CFD6;">
              <div style="font-size: 12px; color: #6B323E;">6-Digit Confirmation Code</div>
              <div style="font-family: monospace; font-size: 22px; font-weight: 700; letter-spacing: 4px; color: #921B2D; margin-top: 4px;">${safeCode}</div>
            </div>
            <p style="margin: 22px 0;">
              <a href="${safeUrl}" style="display: inline-block; padding: 12px 22px; background: #0A5C99; color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 600; font-size: 14px;">
                Confirm Email Address
              </a>
            </p>
            <p style="font-size: 12px; color: #6E8299; margin-bottom: 0;">
              This confirmation link and code expire in 24 hours. If you did not register this account, you can safely ignore this email.
            </p>
          </div>
        </div>
      `,
    });

    return { delivered: true, mode: 'sent' };
  } catch (err) {
    console.error('[BlueOcean Mail] Failed to send confirmation email:', err);
    return { delivered: false, mode: 'smtp_error' };
  }
}

// --- Simple In-Memory Rate Limiter for Auth Routes ---
const rateMap = new Map<string, { count: number; resetAt: number }>();

function authRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 60) {
    res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    return;
  }
  next();
}

function getBaseUrl(req: Request): string {
  if (process.env.APP_URL && /^https?:\/\//i.test(process.env.APP_URL)) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  // --- API Health Check ---
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      smtpConfigured: isSmtpConfigured(),
    });
  });

  // --- Auth: Sign Up ---
  app.post('/api/auth/signup', authRateLimit, async (req, res) => {
    try {
      const body = req.body ?? {};
      const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
      const surname = typeof body.surname === 'string' ? body.surname.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const rawSvnr = typeof body.svnr === 'string' ? body.svnr.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const accountType = body.accountType === 'business' ? 'business' : 'personal';
      const businessName =
        accountType === 'business' && typeof body.businessName === 'string'
          ? body.businessName.trim().slice(0, 80)
          : null;

      if (firstName.length < 2 || firstName.length > 50) {
        res.status(400).json({ error: 'Please enter a valid first name (2–50 characters).' });
        return;
      }
      if (surname.length < 2 || surname.length > 50) {
        res.status(400).json({ error: 'Please enter a valid surname (2–50 characters).' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const normalizedSvnr = normalizeSvnr(rawSvnr);
      if (!/^[A-Z0-9]{8,16}$/.test(normalizedSvnr)) {
        res.status(400).json({
          error: 'Please enter a valid SVNR (8–16 digits/characters, e.g. 1234 010190).',
        });
        return;
      }

      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }
      if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        res.status(400).json({
          error: 'Password must include at least one letter and one number.',
        });
        return;
      }
      if (accountType === 'business' && (!businessName || businessName.length < 2)) {
        res.status(400).json({ error: 'Please enter your business or company name.' });
        return;
      }

      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this email address already exists.' });
        return;
      }

      const existingSvnr = db.prepare('SELECT id FROM users WHERE svnr = ?').get(normalizedSvnr);
      if (existingSvnr) {
        res.status(409).json({ error: 'An account with this SVNR is already registered.' });
        return;
      }

      const username = generateUniqueUsername(firstName, surname);
      const passwordHash = hashPassword(password);
      const verificationToken = crypto.randomBytes(24).toString('hex');
      const verificationCode = String(crypto.randomInt(100000, 999999));
      const now = new Date();
      const verificationExpires = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

      const insertResult = db
        .prepare(
          `INSERT INTO users (
            username, first_name, surname, email, svnr, account_type, business_name,
            password_hash, email_verified, verification_token_hash, verification_code_hash,
            verification_expires_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
        )
        .run(
          username,
          firstName,
          surname,
          email,
          normalizedSvnr,
          accountType,
          businessName,
          passwordHash,
          sha256(verificationToken),
          sha256(verificationCode),
          verificationExpires,
          now.toISOString()
        );

      const createdUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(Number(insertResult.lastInsertRowid)) as UserRow;

      const sessionToken = createSession(createdUser.id);
      const verificationUrl = `${getBaseUrl(req)}/api/auth/verify?token=${encodeURIComponent(verificationToken)}`;

      const mailResult = await sendConfirmationEmail({
        to: email,
        firstName,
        surname,
        username,
        verificationCode,
        verificationUrl,
      });

      res.status(201).json({
        token: sessionToken,
        user: sanitizeUser(createdUser),
        emailDelivery: mailResult.mode,
        // Only surface a preview verification code when SMTP is not yet configured on the server
        ...(mailResult.mode === 'smtp_not_configured'
          ? { verificationCodePreview: verificationCode }
          : {}),
      });
    } catch (err) {
      console.error('[BlueOcean Auth] Signup error:', err);
      res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
    }
  });

  // --- Auth: Login (Username, Email, or SVNR + Password) ---
  app.post('/api/auth/login', authRateLimit, (req, res) => {
    try {
      const body = req.body ?? {};
      const identifierRaw =
        typeof body.identifier === 'string' ? body.identifier.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!identifierRaw || !password) {
        res.status(400).json({
          error: 'Enter your assigned username, email, or SVNR and your password.',
        });
        return;
      }

      const lowerId = identifierRaw.toLowerCase();
      const svnrId = normalizeSvnr(identifierRaw);

      const user = db
        .prepare(
          `SELECT * FROM users
           WHERE LOWER(username) = ? OR LOWER(email) = ? OR svnr = ?
           LIMIT 1`
        )
        .get(lowerId, lowerId, svnrId) as UserRow | undefined;

      if (!user || !verifyPassword(password, user.password_hash)) {
        res.status(401).json({ error: 'Invalid login credentials. Please check and try again.' });
        return;
      }

      const sessionToken = createSession(user.id);
      res.json({
        token: sessionToken,
        user: sanitizeUser(user),
      });
    } catch (err) {
      console.error('[BlueOcean Auth] Login error:', err);
      res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
    }
  });

  // --- Auth: Current User ---
  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  // --- Auth: Verify Email via 6-Digit Code or Link Token ---
  app.post('/api/auth/verify-email', authRateLimit, (req, res) => {
    try {
      const body = req.body ?? {};
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const token = typeof body.token === 'string' ? body.token.trim() : '';

      let targetUser: UserRow | undefined;

      if (token) {
        const tokenHash = sha256(token);
        targetUser = db
          .prepare('SELECT * FROM users WHERE verification_token_hash = ? LIMIT 1')
          .get(tokenHash) as UserRow | undefined;
      } else if (code) {
        const authed = getAuthenticatedUser(req);
        if (!authed) {
          res.status(401).json({ error: 'Please sign in first to confirm your code.' });
          return;
        }
        if (authed.email_verified) {
          res.json({ ok: true, user: sanitizeUser(authed) });
          return;
        }
        if (
          !authed.verification_code_hash ||
          authed.verification_code_hash !== sha256(code)
        ) {
          res.status(400).json({ error: 'Invalid confirmation code. Please check and try again.' });
          return;
        }
        targetUser = authed;
      } else {
        res.status(400).json({ error: 'Provide a confirmation code or verification token.' });
        return;
      }

      if (!targetUser) {
        res.status(400).json({ error: 'Invalid or expired confirmation link.' });
        return;
      }

      if (
        targetUser.verification_expires_at &&
        new Date(targetUser.verification_expires_at).getTime() < Date.now()
      ) {
        res.status(400).json({ error: 'Confirmation code expired. Please request a new one.' });
        return;
      }

      db.prepare(
        `UPDATE users
         SET email_verified = 1,
             verification_token_hash = NULL,
             verification_code_hash = NULL,
             verification_expires_at = NULL
         WHERE id = ?`
      ).run(targetUser.id);

      const updated = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(targetUser.id) as UserRow;

      res.json({ ok: true, user: sanitizeUser(updated) });
    } catch (err) {
      console.error('[BlueOcean Auth] Verify error:', err);
      res.status(500).json({ error: 'Verification failed. Please try again.' });
    }
  });

  // --- Auth: Direct Confirmation Email Link Endpoint ---
  app.get('/api/auth/verify', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!token) {
      res.status(400).send('Missing verification token.');
      return;
    }

    const tokenHash = sha256(token);
    const user = db
      .prepare('SELECT * FROM users WHERE verification_token_hash = ? LIMIT 1')
      .get(tokenHash) as UserRow | undefined;

    if (
      !user ||
      (user.verification_expires_at &&
        new Date(user.verification_expires_at).getTime() < Date.now())
    ) {
      res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8').send(`
        <!doctype html>
        <html lang="en"><head><meta charset="utf-8"><title>Confirmation Expired · BlueOcean</title></head>
        <body style="font-family:system-ui,sans-serif;background:#F4F7FB;color:#0A1D37;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">
          <div style="max-width:440px;background:#fff;padding:32px;border-radius:20px;box-shadow:0 16px 40px rgba(7,28,54,0.12);text-align:center;">
            <h1 style="margin:0 0 12px;font-size:22px;">Confirmation Link Expired</h1>
            <p style="font-size:14px;color:#4A607A;line-height:1.6;">Sign in to your BlueOcean Customer Portal to request a fresh confirmation email.</p>
            <a href="/#/portal" style="display:inline-block;margin-top:16px;padding:12px 22px;background:#0A5C99;color:#fff;text-decoration:none;border-radius:12px;font-weight:600;font-size:14px;">Return to Customer Portal</a>
          </div>
        </body></html>
      `);
      return;
    }

    db.prepare(
      `UPDATE users
       SET email_verified = 1,
           verification_token_hash = NULL,
           verification_code_hash = NULL,
           verification_expires_at = NULL
       WHERE id = ?`
    ).run(user.id);

    const safeUsername = escapeHtml(user.username);
    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(`
      <!doctype html>
      <html lang="en"><head><meta charset="utf-8"><title>Email Confirmed · BlueOcean</title></head>
      <body style="font-family:system-ui,sans-serif;background:#071D38;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">
        <div style="max-width:460px;background:#0D2A4E;border:1px solid rgba(120,199,246,0.28);padding:32px;border-radius:22px;text-align:center;">
          <div style="font-size:13px;color:#78C7F6;font-weight:600;margin-bottom:8px;">BlueOcean International Bank</div>
          <h1 style="margin:0 0 12px;font-size:24px;">Email Address Confirmed</h1>
          <p style="font-size:14px;color:#C8DDF1;line-height:1.6;">
            Your account <strong style="color:#fff;font-family:monospace;">${safeUsername}</strong> is verified and ready to use.
          </p>
          <a href="/#/portal" style="display:inline-block;margin-top:18px;padding:12px 24px;background:#921B2D;color:#fff;text-decoration:none;border-radius:12px;font-weight:600;font-size:14px;">Open Customer Portal</a>
        </div>
      </body></html>
    `);
  });

  // --- Auth: Resend Confirmation Email ---
  app.post('/api/auth/resend-verification', authRateLimit, async (req, res) => {
    try {
      const user = getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      if (user.email_verified) {
        res.json({ ok: true, alreadyVerified: true });
        return;
      }

      const verificationToken = crypto.randomBytes(24).toString('hex');
      const verificationCode = String(crypto.randomInt(100000, 999999));
      const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      db.prepare(
        `UPDATE users
         SET verification_token_hash = ?,
             verification_code_hash = ?,
             verification_expires_at = ?
         WHERE id = ?`
      ).run(sha256(verificationToken), sha256(verificationCode), verificationExpires, user.id);

      const verificationUrl = `${getBaseUrl(req)}/api/auth/verify?token=${encodeURIComponent(verificationToken)}`;
      const mailResult = await sendConfirmationEmail({
        to: user.email,
        firstName: user.first_name,
        surname: user.surname,
        username: user.username,
        verificationCode,
        verificationUrl,
      });

      res.json({
        ok: true,
        emailDelivery: mailResult.mode,
        ...(mailResult.mode === 'smtp_not_configured'
          ? { verificationCodePreview: verificationCode }
          : {}),
      });
    } catch (err) {
      console.error('[BlueOcean Auth] Resend verification error:', err);
      res.status(500).json({ error: 'Unable to resend confirmation email.' });
    }
  });

  // --- Auth: Logout ---
  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const rawToken = authHeader.slice(7).trim();
      if (rawToken) {
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
      }
    }
    res.json({ ok: true });
  });

  // Return JSON 404 for unknown API paths instead of falling through to index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // --- Frontend Serving (Vite Middleware in Dev, Static dist/ in Production) ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '14d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[BlueOcean Server] Running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('[BlueOcean Server] Fatal startup error:', err);
  process.exit(1);
});
