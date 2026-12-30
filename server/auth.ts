import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getAdminPasswordHash, setAdminPasswordHash } from './db.ts';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 10;

const activeSessions = new Map<string, number>(); // tokenHash -> expiresAt
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

export function getEnvAdminPassword(): string {
  const exact = process.env.admin_password?.trim() ?? '';
  if (exact) return exact;
  return process.env.ADMIN_PASSWORD?.trim() ?? '';
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [tokenHash, expiresAt] of activeSessions.entries()) {
    if (expiresAt <= now) {
      activeSessions.delete(tokenHash);
    }
  }
}

export function createSession(): string {
  cleanupExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(hashToken(token), Date.now() + SESSION_TTL_MS);
  return token;
}

export function revokeSession(token: string | null): void {
  if (!token) return;
  activeSessions.delete(hashToken(token));
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  cleanupExpiredSessions();
  const expiresAt = activeSessions.get(hashToken(token));
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    activeSessions.delete(hashToken(token));
    return false;
  }
  return true;
}

function getClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function isRateLimited(req: Request): boolean {
  const key = getClientKey(req);
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry) return false;
  if (entry.resetAt <= now) {
    failedAttempts.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

export function recordFailedAttempt(req: Request): void {
  const key = getClientKey(req);
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    failedAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailedAttempts(req: Request): void {
  failedAttempts.delete(getClientKey(req));
}

export async function getAuthStatus(req: Request) {
  const envConfigured = Boolean(getEnvAdminPassword());
  const storedHash = envConfigured ? null : await getAdminPasswordHash();
  const setupRequired = !envConfigured && !storedHash;
  const authenticated = isTokenValid(extractBearerToken(req));
  return { envConfigured, setupRequired, authenticated };
}

export async function verifyAdminPassword(candidate: string): Promise<boolean> {
  if (!candidate || typeof candidate !== 'string') return false;
  const envPassword = getEnvAdminPassword();
  // Configured env secret always overrides any first-run fallback hash
  if (envPassword) {
    return timingSafeCompareStrings(candidate, envPassword);
  }
  const storedHash = await getAdminPasswordHash();
  if (!storedHash) return false;
  return verifyPasswordScrypt(candidate, storedHash);
}

export async function claimFirstRunPassword(password: string): Promise<{
  ok: boolean;
  reason?: string;
}> {
  if (getEnvAdminPassword()) {
    return {
      ok: false,
      reason: 'An admin password is already configured via environment variable.',
    };
  }
  const hash = hashPasswordScrypt(password);
  const saved = await setAdminPasswordHash(hash);
  if (!saved) {
    return {
      ok: false,
      reason: 'Admin password has already been initialized.',
    };
  }
  return { ok: true };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}
