import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from './db.ts';

const RUNTIME_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  if (isEnvAdminConfigured()) {
    return crypto
      .createHmac('sha256', 'genie-bazar-env-session')
      .update(`${process.env.ADMIN_EMAIL!.trim()}:${process.env.ADMIN_PASSWORD!.trim()}`)
      .digest('hex');
  }
  return RUNTIME_SESSION_SECRET;
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(secret, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

interface AdminRow {
  id: number;
  email: string;
  password_hash: string;
  recovery_key_hash: string;
  token_version: number;
}

interface SessionPayload {
  sub: number;
  email: string;
  v: number;
  exp: number;
  mode: 'db' | 'env';
}

export function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
}

export function hasDbAdmin(): boolean {
  const row = getDb().prepare('SELECT COUNT(*) AS count FROM admins').get() as { count: number };
  return row.count > 0;
}

export function needsAdminBootstrap(): boolean {
  return !isEnvAdminConfigured() && !hasDbAdmin();
}

export function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  if (!timingSafeTextEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateRecoveryKey(): string {
  return crypto
    .randomBytes(12)
    .toString('hex')
    .toUpperCase()
    .match(/.{1,4}/g)!
    .join('-');
}

export function bootstrapFirstAdmin(email: string, password: string): {
  token: string;
  email: string;
  recoveryKey: string;
} {
  if (!needsAdminBootstrap()) {
    throw new Error('Admin account is already initialized.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const recoveryKey = generateRecoveryKey();
  const now = new Date().toISOString();

  const insert = getDb().prepare(
    `INSERT INTO admins (email, password_hash, recovery_key_hash, token_version, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)`
  );
  const result = insert.run(
    normalizedEmail,
    hashSecret(password),
    hashSecret(recoveryKey),
    now,
    now
  );

  const token = signSessionToken({
    sub: Number(result.lastInsertRowid),
    email: normalizedEmail,
    v: 1,
    exp: Date.now() + 1000 * 60 * 60 * 12,
    mode: 'db',
  });

  return { token, email: normalizedEmail, recoveryKey };
}

export function authenticateAdmin(email: string, password: string): {
  token: string;
  email: string;
} | null {
  const normalizedEmail = email.trim().toLowerCase();

  // Configured environment credentials override fallback hash when both are set
  if (isEnvAdminConfigured()) {
    const envEmail = process.env.ADMIN_EMAIL!.trim().toLowerCase();
    const envPass = process.env.ADMIN_PASSWORD!.trim();
    if (
      timingSafeTextEqual(normalizedEmail, envEmail) &&
      timingSafeTextEqual(password, envPass)
    ) {
      const token = signSessionToken({
        sub: 0,
        email: envEmail,
        v: 1,
        exp: Date.now() + 1000 * 60 * 60 * 12,
        mode: 'env',
      });
      return { token, email: envEmail };
    }
    return null;
  }

  const admin = getDb()
    .prepare('SELECT * FROM admins WHERE LOWER(email) = ?')
    .get(normalizedEmail) as AdminRow | undefined;

  if (!admin) return null;
  if (!verifySecret(password, admin.password_hash)) return null;

  const token = signSessionToken({
    sub: admin.id,
    email: admin.email,
    v: admin.token_version,
    exp: Date.now() + 1000 * 60 * 60 * 12,
    mode: 'db',
  });
  return { token, email: admin.email };
}

export function startPasswordReset(email: string, recoveryKey: string): string | null {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanKey = recoveryKey.trim();
  const admin = getDb()
    .prepare('SELECT * FROM admins WHERE LOWER(email) = ?')
    .get(normalizedEmail) as AdminRow | undefined;

  if (!admin) return null;

  const envResetKey = process.env.ADMIN_RESET_KEY?.trim();
  const envResetMatches = envResetKey ? timingSafeTextEqual(cleanKey, envResetKey) : false;
  const dbResetMatches = verifySecret(cleanKey.toUpperCase(), admin.recovery_key_hash) ||
    verifySecret(cleanKey, admin.recovery_key_hash);

  if (!envResetMatches && !dbResetMatches) {
    return null;
  }

  const rawResetToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1000);

  getDb().prepare(
    'INSERT INTO password_resets (admin_id, token_hash, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)'
  ).run(admin.id, tokenHash, expires.toISOString(), now.toISOString());

  return rawResetToken;
}

export function completePasswordReset(
  email: string,
  resetToken: string,
  newPassword: string
): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  const database = getDb();
  const admin = database
    .prepare('SELECT * FROM admins WHERE LOWER(email) = ?')
    .get(normalizedEmail) as AdminRow | undefined;

  if (!admin) return false;

  const tokenHash = crypto.createHash('sha256').update(resetToken.trim()).digest('hex');
  const resetRow = database
    .prepare(
      `SELECT * FROM password_resets
       WHERE admin_id = ? AND token_hash = ? AND used = 0
       ORDER BY id DESC LIMIT 1`
    )
    .get(admin.id, tokenHash) as
    | { id: number; expires_at: string }
    | undefined;

  if (!resetRow) return false;
  if (new Date(resetRow.expires_at).getTime() < Date.now()) return false;

  const now = new Date().toISOString();
  const tx = database.transaction(() => {
    database.prepare(
      'UPDATE admins SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?'
    ).run(hashSecret(newPassword), now, admin.id);
    database.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
  });
  tx();
  return true;
}

export function changeAdminPassword(
  adminId: number,
  currentPassword: string,
  newPassword: string
): boolean {
  const database = getDb();
  const admin = database.prepare('SELECT * FROM admins WHERE id = ?').get(adminId) as
    | AdminRow
    | undefined;
  if (!admin) return false;
  if (!verifySecret(currentPassword, admin.password_hash)) return false;

  const now = new Date().toISOString();
  database.prepare(
    'UPDATE admins SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?'
  ).run(hashSecret(newPassword), now, admin.id);
  return true;
}

export function rotateRecoveryKey(adminId: number): string | null {
  const database = getDb();
  const admin = database.prepare('SELECT * FROM admins WHERE id = ?').get(adminId) as
    | AdminRow
    | undefined;
  if (!admin) return null;

  const nextKey = generateRecoveryKey();
  database.prepare('UPDATE admins SET recovery_key_hash = ?, updated_at = ? WHERE id = ?').run(
    hashSecret(nextKey),
    new Date().toISOString(),
    admin.id
  );
  return nextKey;
}

export interface AuthenticatedRequest extends Request {
  admin?: {
    id: number;
    email: string;
    mode: 'db' | 'env';
  };
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  if (payload.mode === 'env') {
    if (!isEnvAdminConfigured()) {
      res.status(401).json({ error: 'Session expired' });
      return;
    }
    const envEmail = process.env.ADMIN_EMAIL!.trim().toLowerCase();
    if (!timingSafeTextEqual(payload.email, envEmail)) {
      res.status(401).json({ error: 'Session expired' });
      return;
    }
    req.admin = { id: 0, email: envEmail, mode: 'env' };
    next();
    return;
  }

  const admin = getDb()
    .prepare('SELECT id, email, token_version FROM admins WHERE id = ?')
    .get(payload.sub) as { id: number; email: string; token_version: number } | undefined;

  if (!admin || admin.token_version !== payload.v) {
    res.status(401).json({ error: 'Session expired' });
    return;
  }

  req.admin = { id: admin.id, email: admin.email, mode: 'db' };
  next();
}
