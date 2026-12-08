import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export type UserRole = 'admin' | 'production_manager' | 'branch_manager';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branch_id: number | null;
  branch_name?: string | null;
  isDemo?: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function getDemoUser(): AuthUser {
  return {
    id: 0,
    name: 'Guest Judge (Demo Mode)',
    email: 'demo@trackflow.local',
    role: 'admin',
    branch_id: null,
    branch_name: null,
    isDemo: true,
  };
}

function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    const seed =
      process.env.VERCEL_GIT_COMMIT_SHA ||
      process.env.VERCEL_DEPLOYMENT_ID ||
      process.env.VERCEL_PROJECT_ID ||
      process.env.VERCEL_URL ||
      'trackflow-vercel-session';
    return crypto.createHash('sha256').update(seed).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

interface TokenPayload {
  uid: number;
  role: UserRole;
  exp: number;
  isDemo?: boolean;
}

export function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
    isDemo: Boolean(user.isDemo),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (typeof parsed.uid !== 'number' || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getAuthStatus(): { needsSetup: boolean; envAdminConfigured: boolean; hasUsers: boolean } {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin' AND is_active = 1")
    .get() as { cnt: number };
  const totalUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  return {
    needsSetup: row.cnt === 0 && envPass.length === 0,
    envAdminConfigured: envPass.length > 0,
    hasUsers: totalUsers.cnt > 0,
  };
}

export function loadUserById(uid: number): AuthUser | null {
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.branch_id, b.name as branch_name
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.id = ? AND u.is_active = 1`
    )
    .get(uid) as AuthUser | undefined;
  return row || null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  if (payload.isDemo && payload.uid === 0) {
    req.user = getDemoUser();
    next();
    return;
  }
  const user = loadUserById(payload.uid);
  if (!user) {
    res.status(401).json({ error: 'User account not found or deactivated.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
