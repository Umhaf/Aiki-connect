import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { adminUsers, customerProfiles, platformSettings, users } from '../db/schema.ts';

// Derive a stable signing key when SESSION_SECRET is unset using private server secrets
function resolveSessionKey(): string {
  const explicit = process.env['SESSION_SECRET']?.trim();
  if (explicit) return explicit;
  const seed =
    process.env['DATABASE_URL']?.trim() ||
    process.env['SQL_PASSWORD']?.trim() ||
    process.env['PAYSTACK_SECRET_KEY']?.trim();
  if (seed) {
    return crypto.createHmac('sha256', seed).update('aikiconnect-session-v1').digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_KEY = resolveSessionKey();
const SESSION_COOKIE_NAME = 'akc_session';
const INITIAL_ADMIN_EMAIL = 'us6311749@gmail.com';

export function extractSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export function setSessionCookie(res: Response, req: Request, token: string): void {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${60 * 60 * 12}`,
  ];
  if (isSecure) attrs.push('Secure');
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(res: Response, req: Request): void {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) attrs.push('Secure');
  res.append('Set-Cookie', attrs.join('; '));
}

export interface AuthenticatedUser {
  id: string;
  uid: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: string;
  language: string;
  isPhoneVerified: boolean;
  isAdmin: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashOtp(code: string): string {
  return crypto.createHmac('sha256', SESSION_KEY).update(code).digest('hex');
}

export function signSessionToken(userId: string, uid: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 hours
  const payload = Buffer.from(JSON.stringify({ sub: userId, uid, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_KEY).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { sub: string; uid: string; exp: number } | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_KEY).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.sub || !parsed?.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function syncFirebaseUserToDb(
  uid: string,
  email: string,
  fullName?: string,
): Promise<AuthenticatedUser> {
  const normalizedEmail = (email || `${uid}@firebase.local`).toLowerCase();
  const isInitialAdmin = normalizedEmail === INITIAL_ADMIN_EMAIL;

  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing[0]) {
    const row = existing[0];
    const adminRow = await db.select().from(adminUsers).where(eq(adminUsers.userId, row.id)).limit(1);
    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      phone: row.phone,
      fullName: row.fullName,
      role: row.role,
      language: row.language,
      isPhoneVerified: row.isPhoneVerified,
      isAdmin: row.role === 'admin' || isInitialAdmin || adminRow.length > 0,
    };
  }

  const [upserted] = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      fullName: fullName || normalizedEmail.split('@')[0] || 'AikiConnect User',
      role: 'customer',
      language: 'en',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: normalizedEmail, updatedAt: new Date() },
    })
    .returning();

  await db
    .insert(customerProfiles)
    .values({ userId: upserted.id })
    .onConflictDoNothing();

  const adminRow = await db.select().from(adminUsers).where(eq(adminUsers.userId, upserted.id)).limit(1);

  return {
    id: upserted.id,
    uid: upserted.uid,
    email: upserted.email,
    phone: upserted.phone,
    fullName: upserted.fullName,
    role: upserted.role,
    language: upserted.language,
    isPhoneVerified: upserted.isPhoneVerified,
    isAdmin: upserted.role === 'admin' || isInitialAdmin || adminRow.length > 0,
  };
}

export async function resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
  // 1. Check local HMAC session token first if it matches structure (2 parts)
  if (token.split('.').length === 2) {
    const session = verifySessionToken(token);
    if (session) {
      const rows = await db.select().from(users).where(eq(users.id, session.sub)).limit(1);
      if (rows[0] && rows[0].isActive) {
        const u = rows[0];
        const adminRow = await db.select().from(adminUsers).where(eq(adminUsers.userId, u.id)).limit(1);
        return {
          id: u.id,
          uid: u.uid,
          email: u.email,
          phone: u.phone,
          fullName: u.fullName,
          role: u.role,
          language: u.language,
          isPhoneVerified: u.isPhoneVerified,
          isAdmin: u.role === 'admin' || u.email.toLowerCase() === INITIAL_ADMIN_EMAIL || adminRow.length > 0,
        };
      }
      return null;
    }
  }

  // 2. Verify Firebase ID Token (3-part JWT)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return await syncFirebaseUserToDb(
      decoded.uid,
      decoded.email ?? `${decoded.uid}@firebase.local`,
      decoded.name,
    );
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';
  const token = bearerToken || extractSessionCookie(req.headers.cookie) || '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const user = await resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }
  req.authUser = user;
  next();
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';
  const token = bearerToken || extractSessionCookie(req.headers.cookie) || '';
  if (token) {
    req.authUser = (await resolveUserFromToken(token)) ?? undefined;
  }
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.authUser.isAdmin) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
};

// Sliding-window rate limiter for auth, OTP, and payment endpoints
const rateBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait briefly and try again.' });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

export async function getAdminPasscodeStatus(): Promise<{
  envConfigured: boolean;
  claimedInDb: boolean;
}> {
  const envConfigured = Boolean(process.env['ADMIN_PASSCODE']?.trim());
  const rows = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'admin_passcode_hash'))
    .limit(1);
  return { envConfigured, claimedInDb: rows.length > 0 };
}

export async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
  if (envPasscode) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPasscode);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const rows = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'admin_passcode_hash'))
    .limit(1);
  if (!rows[0]) return false;
  return verifyPassword(passcode, rows[0].value);
}
