import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  db,
  UserRow,
  sha256,
  hashPassword,
  verifyPassword,
  constantTimeEqualString,
  normalizeSvnr,
  generateUniqueUsername,
  sanitizeUserForAdmin,
  getUserTransactions,
} from './db.ts';

interface AdminConfigRow {
  id: number;
  username: string;
  password_hash: string;
  updated_at: string;
}

interface AdminSessionRow {
  id: number;
  admin_username: string;
  token_hash: string;
  expires_at: string;
  created_at: string;
}

interface AdminRequest extends Request {
  adminUsername?: string;
}

const adminRateMap = new Map<string, { count: number; resetAt: number }>();

function adminRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = adminRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    adminRateMap.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 120) {
    res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    return;
  }
  next();
}

function getAdminAuthConfigStatus(): {
  configured: boolean;
  source: 'env' | 'db' | 'none';
} {
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0) {
    return { configured: true, source: 'env' };
  }
  const dbRow = db.prepare('SELECT id FROM admin_config WHERE id = 1').get();
  if (dbRow) {
    return { configured: true, source: 'db' };
  }
  return { configured: false, source: 'none' };
}

function createAdminSession(adminUsername: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 12 * 60 * 60 * 1000);

  db.prepare(
    'INSERT INTO admin_sessions (admin_username, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(adminUsername, tokenHash, expires.toISOString(), now.toISOString());

  return rawToken;
}

function getAuthenticatedAdmin(req: Request): AdminSessionRow | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;

  const tokenHash = sha256(rawToken);
  const row = db
    .prepare('SELECT * FROM admin_sessions WHERE token_hash = ? LIMIT 1')
    .get(tokenHash) as AdminSessionRow | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row;
}

function requireAdmin(req: AdminRequest, res: Response, next: NextFunction): void {
  const session = getAuthenticatedAdmin(req);
  if (!session) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  req.adminUsername = session.admin_username;
  next();
}

function logAdminAction(params: {
  adminUsername: string;
  userId?: number | null;
  targetLabel: string;
  action: string;
  details: string;
  amountDelta?: number | null;
}): void {
  db.prepare(
    `INSERT INTO admin_audit_logs (
      admin_username, user_id, target_label, action, details, amount_delta, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.adminUsername,
    params.userId ?? null,
    params.targetLabel,
    params.action,
    params.details,
    params.amountDelta ?? null,
    new Date().toISOString()
  );
}

export function createAdminRouter(): express.Router {
  const router = express.Router();

  // Health check for the Admin API
  router.get('/health', (_req, res) => {
    const authStatus = getAdminAuthConfigStatus();
    res.json({
      ok: true,
      service: 'blueocean-admin',
      adminConfigured: authStatus.configured,
      authSource: authStatus.source,
    });
  });

  // Check whether Admin credentials are configured (.env or one-time DB setup)
  router.get('/auth/status', (_req, res) => {
    res.json(getAdminAuthConfigStatus());
  });

  // One-time first-run Admin setup (only active when ADMIN_PASSWORD env is unset and DB not yet claimed)
  router.post('/auth/setup', adminRateLimit, (req, res) => {
    try {
      const status = getAdminAuthConfigStatus();
      if (status.configured) {
        res.status(409).json({
          error: 'Admin access is already configured. Please sign in instead.',
        });
        return;
      }

      const body = req.body ?? {};
      const username =
        typeof body.username === 'string' && body.username.trim().length >= 3
          ? body.username.trim().slice(0, 40)
          : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) {
        res.status(400).json({
          error: 'Admin username must be 3–40 characters (letters, numbers, dots, underscores, or hyphens).',
        });
        return;
      }
      if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        res.status(400).json({
          error: 'Admin password must be at least 10 characters and include both letters and numbers.',
        });
        return;
      }

      const hash = hashPassword(password);
      const now = new Date().toISOString();

      // Atomic insert constrained by CHECK (id = 1) so it can only succeed once
      const insertStmt = db.prepare(
        'INSERT OR IGNORE INTO admin_config (id, username, password_hash, updated_at) VALUES (1, ?, ?, ?)'
      );
      const info = insertStmt.run(username, hash, now);
      if (info.changes === 0) {
        res.status(409).json({ error: 'Admin access has already been set up.' });
        return;
      }

      const token = createAdminSession(username);
      logAdminAction({
        adminUsername: username,
        targetLabel: username,
        action: 'Admin Setup',
        details: 'Initial admin credentials created.',
      });

      res.status(201).json({
        ok: true,
        token,
        admin: { username, source: 'db' },
      });
    } catch (err) {
      console.error('[BlueOcean Admin] Setup error:', err);
      res.status(500).json({ error: 'Unable to complete admin setup.' });
    }
  });

  // Admin Login (env ADMIN_PASSWORD overrides DB config)
  router.post('/auth/login', adminRateLimit, (req, res) => {
    try {
      const body = req.body ?? {};
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!username || !password) {
        res.status(400).json({ error: 'Enter your admin username and password.' });
        return;
      }

      const envPassword = process.env.ADMIN_PASSWORD?.trim();
      const envUsername = (process.env.ADMIN_USERNAME || 'admin').trim();

      if (envPassword) {
        const userOk = constantTimeEqualString(username.toLowerCase(), envUsername.toLowerCase());
        const passOk = constantTimeEqualString(password, envPassword);
        if (!userOk || !passOk) {
          res.status(401).json({ error: 'Invalid admin username or password.' });
          return;
        }
        const token = createAdminSession(envUsername);
        res.json({ ok: true, token, admin: { username: envUsername, source: 'env' } });
        return;
      }

      const dbConfig = db
        .prepare('SELECT * FROM admin_config WHERE id = 1')
        .get() as AdminConfigRow | undefined;

      if (!dbConfig) {
        res.status(400).json({ error: 'Admin access is not set up yet. Complete initial setup first.' });
        return;
      }

      const userOk = constantTimeEqualString(
        username.toLowerCase(),
        dbConfig.username.toLowerCase()
      );
      const passOk = verifyPassword(password, dbConfig.password_hash);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid admin username or password.' });
        return;
      }

      const token = createAdminSession(dbConfig.username);
      res.json({ ok: true, token, admin: { username: dbConfig.username, source: 'db' } });
    } catch (err) {
      console.error('[BlueOcean Admin] Login error:', err);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  // Admin Current Session
  router.get('/auth/me', requireAdmin, (req: AdminRequest, res) => {
    const status = getAdminAuthConfigStatus();
    res.json({
      admin: {
        username: req.adminUsername,
        source: status.source,
      },
    });
  });

  // Admin Logout
  router.post('/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const rawToken = authHeader.slice(7).trim();
      if (rawToken) {
        db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(sha256(rawToken));
      }
    }
    res.json({ ok: true });
  });

  // Overview Summary Metrics
  router.get('/overview', requireAdmin, (_req, res) => {
    const stats = db
      .prepare(
        `SELECT
          COUNT(*) AS totalUsers,
          SUM(CASE WHEN account_type = 'personal' THEN 1 ELSE 0 END) AS personalCount,
          SUM(CASE WHEN account_type = 'business' THEN 1 ELSE 0 END) AS businessCount,
          COALESCE(SUM(balance), 0) AS totalCheckingBalance,
          COALESCE(SUM(savings_balance), 0) AS totalSavingsBalance,
          SUM(CASE WHEN email_verified = 0 THEN 1 ELSE 0 END) AS unverifiedCount,
          SUM(CASE WHEN account_status != 'active' THEN 1 ELSE 0 END) AS flaggedCount,
          SUM(CASE WHEN transfers_blocked = 1 THEN 1 ELSE 0 END) AS transfersBlockedCount
        FROM users`
      )
      .get() as {
      totalUsers: number;
      personalCount: number | null;
      businessCount: number | null;
      totalCheckingBalance: number;
      totalSavingsBalance: number;
      unverifiedCount: number | null;
      flaggedCount: number | null;
      transfersBlockedCount: number | null;
    };

    res.json({
      totalUsers: stats.totalUsers || 0,
      personalCount: stats.personalCount || 0,
      businessCount: stats.businessCount || 0,
      totalCheckingBalance: Number(stats.totalCheckingBalance || 0),
      totalSavingsBalance: Number(stats.totalSavingsBalance || 0),
      totalCombinedBalance:
        Number(stats.totalCheckingBalance || 0) + Number(stats.totalSavingsBalance || 0),
      unverifiedCount: stats.unverifiedCount || 0,
      flaggedCount: stats.flaggedCount || 0,
      transfersBlockedCount: stats.transfersBlockedCount || 0,
    });
  });

  // List Customer Accounts (Search + Filter)
  router.get('/users', requireAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const filter = typeof req.query.filter === 'string' ? req.query.filter.trim() : 'all';

    const whereClauses: string[] = [];
    const params: (string | number)[] = [];

    if (filter === 'personal') {
      whereClauses.push("account_type = 'personal'");
    } else if (filter === 'business') {
      whereClauses.push("account_type = 'business'");
    } else if (filter === 'unverified') {
      whereClauses.push('email_verified = 0');
    } else if (filter === 'flagged') {
      whereClauses.push("account_status != 'active'");
    } else if (filter === 'transfers_blocked') {
      whereClauses.push('transfers_blocked = 1');
    }

    if (search) {
      const like = `%${search}%`;
      whereClauses.push(
        `(LOWER(username) LIKE ? OR LOWER(first_name) LIKE ? OR LOWER(surname) LIKE ? OR LOWER(first_name || ' ' || surname) LIKE ? OR LOWER(email) LIKE ? OR LOWER(svnr) LIKE ? OR LOWER(COALESCE(business_name, '')) LIKE ?)`
      );
      params.push(like, like, like, like, like, like, like);
    }

    const sql = `SELECT * FROM users ${whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : ''} ORDER BY id DESC LIMIT 250`;
    const rows = db.prepare(sql).all(...params) as UserRow[];

    res.json({
      users: rows.map(sanitizeUserForAdmin),
    });
  });

  // Create a Customer Account directly from Admin Console
  router.post('/users', requireAdmin, (req: AdminRequest, res) => {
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
      const startingBalance = Number(body.startingBalance ?? 0);
      const emailVerified = body.emailVerified ? 1 : 0;

      if (firstName.length < 2 || surname.length < 2) {
        res.status(400).json({ error: 'First name and surname must be at least 2 characters.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const normalizedSvnr = normalizeSvnr(rawSvnr);
      if (!/^[A-Z0-9]{8,16}$/.test(normalizedSvnr)) {
        res.status(400).json({ error: 'SVNR must be 8–16 alphanumeric characters.' });
        return;
      }
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        res.status(400).json({
          error: 'Password must be at least 8 characters and include a letter and a number.',
        });
        return;
      }
      if (!Number.isFinite(startingBalance) || startingBalance < 0 || startingBalance > 1000000000) {
        res.status(400).json({ error: 'Starting balance must be a valid non-negative amount.' });
        return;
      }

      if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      if (db.prepare('SELECT id FROM users WHERE svnr = ?').get(normalizedSvnr)) {
        res.status(409).json({ error: 'An account with this SVNR already exists.' });
        return;
      }

      const username = generateUniqueUsername(firstName, surname);
      const now = new Date().toISOString();
      const roundedBalance = Number(startingBalance.toFixed(2));

      const createTx = db.transaction(() => {
        const result = db
          .prepare(
            `INSERT INTO users (
              username, first_name, surname, email, svnr, account_type, business_name,
              password_hash, email_verified, balance, savings_balance, account_status, admin_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', '', ?)`
          )
          .run(
            username,
            firstName,
            surname,
            email,
            normalizedSvnr,
            accountType,
            businessName,
            hashPassword(password),
            emailVerified,
            roundedBalance,
            now
          );

        const newId = Number(result.lastInsertRowid);
        if (roundedBalance > 0) {
          db.prepare(
            `INSERT INTO user_transactions (
              user_id, date, merchant, category, account_bucket, type, status, amount, reference, created_at
            ) VALUES (?, ?, ?, ?, 'checking', 'credit', 'Posted', ?, ?, ?)`
          ).run(
            newId,
            now.slice(0, 10),
            'Opening Deposit (Admin Issued)',
            'Admin Adjustment',
            roundedBalance,
            `BO-ADM-${crypto.randomInt(10000, 99999)}`,
            now
          );
        }

        logAdminAction({
          adminUsername: req.adminUsername || 'admin',
          userId: newId,
          targetLabel: `${firstName} ${surname} (@${username})`,
          action: 'Create Account',
          details: `Created ${accountType} account with opening balance $${roundedBalance.toFixed(2)}.`,
          amountDelta: roundedBalance > 0 ? roundedBalance : null,
        });

        return newId;
      });

      const createdId = createTx();
      const createdRow = db.prepare('SELECT * FROM users WHERE id = ?').get(createdId) as UserRow;

      res.status(201).json({
        ok: true,
        user: sanitizeUserForAdmin(createdRow),
      });
    } catch (err) {
      console.error('[BlueOcean Admin] Create user error:', err);
      res.status(500).json({ error: 'Unable to create customer account.' });
    }
  });

  // Get Single Customer Details + Transactions + Audit History
  router.get('/users/:id', requireAdmin, (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }

    const transactions = getUserTransactions(userId, 50);
    const auditLogs = db
      .prepare('SELECT * FROM admin_audit_logs WHERE user_id = ? ORDER BY id DESC LIMIT 30')
      .all(userId);
    const activeSessionsCount = (
      db
        .prepare('SELECT COUNT(*) AS cnt FROM sessions WHERE user_id = ? AND expires_at > ?')
        .get(userId, new Date().toISOString()) as { cnt: number }
    ).cnt;

    res.json({
      user: sanitizeUserForAdmin(row),
      transactions,
      auditLogs,
      activeSessionsCount,
    });
  });

  // Edit Customer Account Details (Name, Email, Username, SVNR, Type, Status, Verification, Notes)
  router.patch('/users/:id', requireAdmin, (req: AdminRequest, res) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
        | UserRow
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Customer account not found.' });
        return;
      }

      const body = req.body ?? {};
      const firstName =
        typeof body.firstName === 'string' ? body.firstName.trim() : existing.first_name;
      const surname = typeof body.surname === 'string' ? body.surname.trim() : existing.surname;
      const email =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : existing.email;
      const username =
        typeof body.username === 'string'
          ? body.username.trim().toLowerCase()
          : existing.username;
      const svnr =
        typeof body.svnr === 'string' ? normalizeSvnr(body.svnr.trim()) : existing.svnr;
      const accountType =
        body.accountType === 'business'
          ? 'business'
          : body.accountType === 'personal'
            ? 'personal'
            : existing.account_type;
      const businessName =
        accountType === 'business'
          ? typeof body.businessName === 'string'
            ? body.businessName.trim().slice(0, 80) || null
            : existing.business_name
          : null;
      const accountStatus =
        body.accountStatus === 'active' ||
        body.accountStatus === 'frozen' ||
        body.accountStatus === 'under_review'
          ? body.accountStatus
          : existing.account_status;
      const emailVerified =
        typeof body.emailVerified === 'boolean'
          ? body.emailVerified
            ? 1
            : 0
          : existing.email_verified;
      const adminNotes =
        typeof body.adminNotes === 'string'
          ? body.adminNotes.trim().slice(0, 1000)
          : existing.admin_notes;
      const transfersBlocked =
        typeof body.transfersBlocked === 'boolean'
          ? body.transfersBlocked
            ? 1
            : 0
          : existing.transfers_blocked;
      const transferBlockReason =
        typeof body.transferBlockReason === 'string'
          ? body.transferBlockReason.trim().slice(0, 240)
          : existing.transfer_block_reason;

      if (firstName.length < 2 || firstName.length > 50) {
        res.status(400).json({ error: 'First name must be 2–50 characters.' });
        return;
      }
      if (surname.length < 2 || surname.length > 50) {
        res.status(400).json({ error: 'Surname must be 2–50 characters.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
        res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, ., _, -).' });
        return;
      }
      if (!/^[A-Z0-9]{8,16}$/.test(svnr)) {
        res.status(400).json({ error: 'SVNR must be 8–16 alphanumeric characters.' });
        return;
      }

      // Uniqueness checks against other accounts
      if (db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?').get(email, userId)) {
        res.status(409).json({ error: 'Another account already uses this email address.' });
        return;
      }
      if (
        db.prepare('SELECT id FROM users WHERE LOWER(username) = ? AND id != ?').get(username, userId)
      ) {
        res.status(409).json({ error: 'Another account already uses this username.' });
        return;
      }
      if (db.prepare('SELECT id FROM users WHERE svnr = ? AND id != ?').get(svnr, userId)) {
        res.status(409).json({ error: 'Another account already uses this SVNR.' });
        return;
      }

      const changes: string[] = [];
      if (firstName !== existing.first_name || surname !== existing.surname) {
        changes.push(`Name → ${firstName} ${surname}`);
      }
      if (email !== existing.email) changes.push(`Email → ${email}`);
      if (username !== existing.username) changes.push(`Username → @${username}`);
      if (svnr !== existing.svnr) changes.push('SVNR updated');
      if (accountType !== existing.account_type) changes.push(`Type → ${accountType}`);
      if (accountStatus !== existing.account_status) changes.push(`Status → ${accountStatus}`);
      if (emailVerified !== existing.email_verified) {
        changes.push(emailVerified ? 'Marked email verified' : 'Marked email unverified');
      }
      if (transfersBlocked !== existing.transfers_blocked) {
        changes.push(
          transfersBlocked
            ? `Blocked client transfers${transferBlockReason ? ` (${transferBlockReason})` : ''}`
            : 'Unblocked client transfers'
        );
      } else if (transferBlockReason !== existing.transfer_block_reason && transfersBlocked) {
        changes.push(`Updated transfer block reason (${transferBlockReason || 'default'})`);
      }
      if (adminNotes !== existing.admin_notes) changes.push('Support notes updated');

      const updateTx = db.transaction(() => {
        db.prepare(
          `UPDATE users
           SET first_name = ?,
               surname = ?,
               email = ?,
               username = ?,
               svnr = ?,
               account_type = ?,
               business_name = ?,
               account_status = ?,
               email_verified = ?,
               transfers_blocked = ?,
               transfer_block_reason = ?,
               admin_notes = ?
           WHERE id = ?`
        ).run(
          firstName,
          surname,
          email,
          username,
          svnr,
          accountType,
          businessName,
          accountStatus,
          emailVerified,
          transfersBlocked,
          transferBlockReason,
          adminNotes,
          userId
        );

        // Immediately sign out user if their account was frozen
        if (accountStatus === 'frozen' && existing.account_status !== 'frozen') {
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
        }

        if (changes.length > 0) {
          logAdminAction({
            adminUsername: req.adminUsername || 'admin',
            userId,
            targetLabel: `${firstName} ${surname} (@${username})`,
            action: 'Update Account Details',
            details: changes.join(' · '),
          });
        }
      });

      updateTx();

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
      res.json({ ok: true, user: sanitizeUserForAdmin(updated) });
    } catch (err) {
      console.error('[BlueOcean Admin] Update user error:', err);
      res.status(500).json({ error: 'Unable to save account changes.' });
    }
  });

  // Dedicated Endpoint: Block or Unblock Client Transfers
  router.post('/users/:id/transfer-block', requireAdmin, (req: AdminRequest, res) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
        | UserRow
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Customer account not found.' });
        return;
      }

      const blocked = Boolean(req.body?.blocked);
      const reason =
        typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 240) : '';

      const blockTx = db.transaction(() => {
        db.prepare(
          'UPDATE users SET transfers_blocked = ?, transfer_block_reason = ? WHERE id = ?'
        ).run(blocked ? 1 : 0, blocked ? reason : '', userId);

        logAdminAction({
          adminUsername: req.adminUsername || 'admin',
          userId,
          targetLabel: `${existing.first_name} ${existing.surname} (@${existing.username})`,
          action: blocked ? 'Block Transfers' : 'Unblock Transfers',
          details: blocked
            ? `Outbound transfers blocked${reason ? `: ${reason}` : '.'}`
            : 'Outbound transfers re-enabled for this customer.',
        });
      });

      blockTx();
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
      res.json({ ok: true, user: sanitizeUserForAdmin(updated) });
    } catch (err) {
      console.error('[BlueOcean Admin] Transfer block error:', err);
      res.status(500).json({ error: 'Unable to update transfer restriction.' });
    }
  });

  // Adjust Customer Balance (Add Funds / Deduct Funds / Set Exact Balance)
  router.post('/users/:id/balance', requireAdmin, (req: AdminRequest, res) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
        | UserRow
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Customer account not found.' });
        return;
      }

      const body = req.body ?? {};
      const accountBucket = body.accountBucket === 'savings' ? 'savings' : 'checking';
      const mode =
        body.mode === 'credit' || body.mode === 'debit' || body.mode === 'set' ? body.mode : null;
      const amount = Number(body.amount);
      const reason =
        typeof body.reason === 'string' && body.reason.trim().length > 0
          ? body.reason.trim().slice(0, 140)
          : '';

      if (!mode) {
        res.status(400).json({ error: 'Choose whether to Add Funds, Deduct Funds, or Set Exact Balance.' });
        return;
      }
      if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000) {
        res.status(400).json({ error: 'Enter a valid dollar amount.' });
        return;
      }
      if ((mode === 'credit' || mode === 'debit') && amount <= 0) {
        res.status(400).json({ error: 'Amount must be greater than $0.00.' });
        return;
      }
      if (!reason) {
        res.status(400).json({
          error: 'Please enter a short reason for this balance change (recorded in the ledger & audit log).',
        });
        return;
      }

      const currentBalance =
        accountBucket === 'savings'
          ? Number(existing.savings_balance ?? 0)
          : Number(existing.balance ?? 0);

      let newBalance = currentBalance;
      if (mode === 'credit') {
        newBalance = Number((currentBalance + amount).toFixed(2));
      } else if (mode === 'debit') {
        newBalance = Number((currentBalance - amount).toFixed(2));
      } else {
        newBalance = Number(amount.toFixed(2));
      }

      if (newBalance < 0) {
        res.status(400).json({
          error: `Balance cannot go below $0.00 (current balance is $${currentBalance.toFixed(2)}).`,
        });
        return;
      }

      const delta = Number((newBalance - currentBalance).toFixed(2));
      const now = new Date().toISOString();
      const refCode = `BO-ADM-${crypto.randomInt(10000, 99999)}`;
      const bucketLabel = accountBucket === 'savings' ? 'Savings Account' : 'Checking / Operating Account';

      const applyAdjustment = db.transaction(() => {
        if (accountBucket === 'savings') {
          db.prepare('UPDATE users SET savings_balance = ? WHERE id = ?').run(newBalance, userId);
        } else {
          db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBalance, userId);
        }

        if (delta !== 0) {
          db.prepare(
            `INSERT INTO user_transactions (
              user_id, date, merchant, category, account_bucket, type, status, amount, reference, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Posted', ?, ?, ?)`
          ).run(
            userId,
            now.slice(0, 10),
            reason,
            'Account Adjustment',
            accountBucket,
            delta > 0 ? 'credit' : 'debit',
            Math.abs(delta),
            refCode,
            now
          );
        }

        logAdminAction({
          adminUsername: req.adminUsername || 'admin',
          userId,
          targetLabel: `${existing.first_name} ${existing.surname} (@${existing.username})`,
          action:
            mode === 'credit'
              ? 'Add Funds'
              : mode === 'debit'
                ? 'Deduct Funds'
                : 'Set Exact Balance',
          details: `${bucketLabel}: $${currentBalance.toFixed(2)} → $${newBalance.toFixed(2)} (${reason})`,
          amountDelta: delta,
        });
      });

      applyAdjustment();

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
      res.json({
        ok: true,
        user: sanitizeUserForAdmin(updated),
        transactions: getUserTransactions(userId, 50),
        delta,
        reference: refCode,
      });
    } catch (err) {
      console.error('[BlueOcean Admin] Balance adjustment error:', err);
      res.status(500).json({ error: 'Unable to update balance.' });
    }
  });

  // Reset Customer Password
  router.post('/users/:id/reset-password', requireAdmin, (req: AdminRequest, res) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
        | UserRow
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Customer account not found.' });
        return;
      }

      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
        res.status(400).json({
          error: 'New password must be at least 8 characters and include both a letter and a number.',
        });
        return;
      }

      const resetTx = db.transaction(() => {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
          hashPassword(newPassword),
          userId
        );
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
        logAdminAction({
          adminUsername: req.adminUsername || 'admin',
          userId,
          targetLabel: `${existing.first_name} ${existing.surname} (@${existing.username})`,
          action: 'Reset Password',
          details: 'Password reset by admin and all existing sessions signed out.',
        });
      });

      resetTx();
      res.json({ ok: true });
    } catch (err) {
      console.error('[BlueOcean Admin] Reset password error:', err);
      res.status(500).json({ error: 'Unable to reset customer password.' });
    }
  });

  // Force Sign Out Customer Sessions
  router.post('/users/:id/revoke-sessions', requireAdmin, (req: AdminRequest, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
      | UserRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }

    const info = db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    logAdminAction({
      adminUsername: req.adminUsername || 'admin',
      userId,
      targetLabel: `${existing.first_name} ${existing.surname} (@${existing.username})`,
      action: 'Revoke Sessions',
      details: `Cleared ${info.changes} active login session(s).`,
    });

    res.json({ ok: true, revokedCount: info.changes });
  });

  // Permanently Delete Customer Account
  router.delete('/users/:id', requireAdmin, (req: AdminRequest, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
      | UserRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }

    const deleteTx = db.transaction(() => {
      db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      logAdminAction({
        adminUsername: req.adminUsername || 'admin',
        userId: null,
        targetLabel: `${existing.first_name} ${existing.surname} (@${existing.username})`,
        action: 'Delete Account',
        details: `Deleted account ${existing.email} (Checking: $${Number(existing.balance).toFixed(2)}, Savings: $${Number(existing.savings_balance).toFixed(2)}).`,
      });
    });

    deleteTx();
    res.json({ ok: true });
  });

  // Recent Admin Audit Logs
  router.get('/audit-logs', requireAdmin, (_req, res) => {
    const logs = db
      .prepare('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 100')
      .all();
    res.json({ logs });
  });

  return router;
}
