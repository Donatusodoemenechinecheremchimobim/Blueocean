import 'dotenv/config';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDbPath = path.resolve(__dirname, 'data', 'blueocean.db');
export const dbFilePath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : defaultDbPath;
fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });

export const db = new Database(dbFilePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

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
    balance REAL NOT NULL DEFAULT 0,
    savings_balance REAL NOT NULL DEFAULT 0,
    account_status TEXT NOT NULL DEFAULT 'active',
    transfers_blocked INTEGER NOT NULL DEFAULT 0,
    transfer_block_reason TEXT NOT NULL DEFAULT '',
    admin_notes TEXT NOT NULL DEFAULT '',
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

  CREATE TABLE IF NOT EXISTS user_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    merchant TEXT NOT NULL,
    category TEXT NOT NULL,
    account_bucket TEXT NOT NULL DEFAULT 'checking',
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Posted',
    amount REAL NOT NULL,
    reference TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_username TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_username TEXT NOT NULL,
    user_id INTEGER,
    target_label TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    amount_delta REAL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
  CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
  CREATE INDEX IF NOT EXISTS idx_users_svnr ON users(svnr);
  CREATE INDEX IF NOT EXISTS idx_user_tx_user_id ON user_transactions(user_id);
  CREATE INDEX IF NOT EXISTS idx_admin_sessions_token_hash ON admin_sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_admin_audit_created_at ON admin_audit_logs(created_at);
`);

// Safe migrations for databases created before balance/status/notes columns were added
const existingUserCols = new Set(
  (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name)
);

if (!existingUserCols.has('balance')) {
  db.exec('ALTER TABLE users ADD COLUMN balance REAL NOT NULL DEFAULT 0');
}
if (!existingUserCols.has('savings_balance')) {
  db.exec('ALTER TABLE users ADD COLUMN savings_balance REAL NOT NULL DEFAULT 0');
}
if (!existingUserCols.has('account_status')) {
  db.exec("ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active'");
}
if (!existingUserCols.has('admin_notes')) {
  db.exec("ALTER TABLE users ADD COLUMN admin_notes TEXT NOT NULL DEFAULT ''");
}
if (!existingUserCols.has('transfers_blocked')) {
  db.exec('ALTER TABLE users ADD COLUMN transfers_blocked INTEGER NOT NULL DEFAULT 0');
}
if (!existingUserCols.has('transfer_block_reason')) {
  db.exec("ALTER TABLE users ADD COLUMN transfer_block_reason TEXT NOT NULL DEFAULT ''");
}

export interface UserRow {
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
  balance: number;
  savings_balance: number;
  account_status: string;
  transfers_blocked: number;
  transfer_block_reason: string;
  admin_notes: string;
  created_at: string;
}

export interface UserTransactionRow {
  id: number;
  user_id: number;
  date: string;
  merchant: string;
  category: string;
  account_bucket: 'checking' | 'savings';
  type: 'credit' | 'debit';
  status: 'Posted' | 'Pending';
  amount: number;
  reference: string;
  created_at: string;
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function constantTimeEqualString(a: string, b: string): boolean {
  const aBuf = crypto.createHash('sha256').update(a).digest();
  const bBuf = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeSvnr(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function maskSvnr(svnr: string): string {
  if (svnr.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, svnr.length - 4))}${svnr.slice(-4)}`;
}

export function generateUniqueUsername(firstName: string, surname: string): string {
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

export function getUserTransactions(userId: number, limit = 50): UserTransactionRow[] {
  return db
    .prepare(
      `SELECT id, user_id, date, merchant, category, account_bucket, type, status, amount, reference, created_at
       FROM user_transactions
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(userId, limit) as UserTransactionRow[];
}

export function sanitizeUser(row: UserRow) {
  return {
    id: row.id,
    username: row.username,
    firstName: row.first_name,
    surname: row.surname,
    fullName: `${row.first_name} ${row.surname}`.trim(),
    email: row.email,
    svnrMasked: maskSvnr(row.svnr),
    accountType: row.account_type === 'business' ? ('business' as const) : ('personal' as const),
    businessName: row.business_name ?? undefined,
    emailVerified: Boolean(row.email_verified),
    balance: Number(row.balance ?? 0),
    savingsBalance: Number(row.savings_balance ?? 0),
    accountStatus:
      row.account_status === 'frozen' || row.account_status === 'under_review'
        ? row.account_status
        : 'active',
    transfersBlocked: Boolean(row.transfers_blocked),
    transferBlockReason: row.transfer_block_reason ?? '',
    createdAt: row.created_at,
  };
}

export function sanitizeUserForAdmin(row: UserRow) {
  return {
    ...sanitizeUser(row),
    svnr: row.svnr,
    adminNotes: row.admin_notes ?? '',
  };
}
