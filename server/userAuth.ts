import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import {
  createUserSession,
  deleteUserSession,
  getUserBySessionTokenHash,
} from './db.ts';
import type { CustomerUser } from '../src/types/store.ts';

export const USER_SESSION_COOKIE = 'keno_user_session';
export const OAUTH_NONCE_COOKIE = 'oauth_state_nonce';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OAUTH_STATES = 5000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 12;

interface OAuthStateEntry {
  nonce: string;
  provider: 'google' | 'facebook';
  expiresAt: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __kenoOAuthStates: Map<string, OAuthStateEntry> | undefined;
  // eslint-disable-next-line no-var
  var __kenoUserAuthRateLimit: Map<string, RateLimitEntry> | undefined;
}

const oauthStates: Map<string, OAuthStateEntry> =
  globalThis.__kenoOAuthStates ?? new Map<string, OAuthStateEntry>();
globalThis.__kenoOAuthStates = oauthStates;

const userRateLimits: Map<string, RateLimitEntry> =
  globalThis.__kenoUserAuthRateLimit ?? new Map<string, RateLimitEntry>();
globalThis.__kenoUserAuthRateLimit = userRateLimits;

export interface AuthenticatedRequest extends Request {
  customerUser?: CustomerUser;
  customerTokenHash?: string;
}

function getClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function isUserAuthRateLimited(req: Request): boolean {
  const key = getClientKey(req);
  const entry = userRateLimits.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    userRateLimits.delete(key);
    return false;
  }
  return entry.count >= RATE_LIMIT_MAX_ATTEMPTS;
}

export function recordUserAuthFailure(req: Request): void {
  const key = getClientKey(req);
  const now = Date.now();
  const entry = userRateLimits.get(key);
  if (!entry || now > entry.resetAt) {
    if (userRateLimits.size > 5000) {
      for (const [k, v] of userRateLimits) {
        if (now > v.resetAt) userRateLimits.delete(k);
      }
    }
    userRateLimits.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

export function clearUserAuthFailures(req: Request): void {
  userRateLimits.delete(getClientKey(req));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string | null
): Promise<boolean> {
  if (!storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, 64, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function getAppBaseUrl(): string {
  const raw = process.env['APP_URL']?.trim() ?? '';
  if (!raw) return '';
  return raw.replace(/\/+$/, '');
}

export function getAllowedAppOrigin(req: Request): string | null {
  const configured = getAppBaseUrl();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      return null;
    }
  }
  const host = req.get('host');
  if (!host) return null;
  const proto = req.secure || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

export function getOAuthProviderStatus() {
  return {
    google: Boolean(
      process.env['GOOGLE_CLIENT_ID']?.trim() &&
        process.env['GOOGLE_CLIENT_SECRET']?.trim()
    ),
    facebook: Boolean(
      process.env['FACEBOOK_APP_ID']?.trim() &&
        process.env['FACEBOOK_APP_SECRET']?.trim()
    ),
  };
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(USER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(USER_SESSION_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
  });
}

export async function issueUserSession(
  res: Response,
  userId: string
): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await createUserSession(tokenHash, userId, expiresAtIso);
  setSessionCookie(res, rawToken);
  return rawToken;
}

function extractCustomerToken(req: Request): {
  token: string;
  source: 'bearer' | 'cookie';
} | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookieToken = req.cookies?.[USER_SESSION_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), source: 'cookie' };
  }
  return null;
}

export async function resolveCustomerUser(
  req: Request
): Promise<{ user: CustomerUser; tokenHash: string; source: 'bearer' | 'cookie' } | null> {
  const extracted = extractCustomerToken(req);
  if (!extracted) return null;
  const tokenHash = hashSessionToken(extracted.token);
  const user = await getUserBySessionTokenHash(tokenHash);
  if (!user) return null;
  return { user, tokenHash, source: extracted.source };
}

export async function revokeCustomerSession(req: Request, res: Response): Promise<void> {
  const extracted = extractCustomerToken(req);
  if (extracted) {
    await deleteUserSession(hashSessionToken(extracted.token));
  }
  clearSessionCookie(res);
}

function isOriginAllowedForCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const originHeader = req.headers.origin;
  if (!originHeader || typeof originHeader !== 'string') return false;

  const allowedOrigins = new Set<string>();
  const appBase = getAppBaseUrl();
  if (appBase) {
    try {
      allowedOrigins.add(new URL(appBase).origin);
    } catch {
      // ignore invalid URL
    }
  }
  const host = req.get('host');
  if (host) {
    allowedOrigins.add(`https://${host}`);
    if (
      host.startsWith('localhost') ||
      host.startsWith('127.0.0.1') ||
      process.env.NODE_ENV !== 'production'
    ) {
      allowedOrigins.add(`http://${host}`);
    }
  }

  return allowedOrigins.has(originHeader);
}

export async function requireUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const resolved = await resolveCustomerUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    if (resolved.source === 'cookie' && !isOriginAllowedForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    req.customerUser = resolved.user;
    req.customerTokenHash = resolved.tokenHash;
    next();
  } catch (err) {
    console.error('Customer auth check failed:', err);
    res.status(500).json({ error: 'Authentication check failed.' });
  }
}

// --- OAUTH 2.0 POPUP FLOW (GOOGLE & FACEBOOK) ---

function pruneOAuthStates(): void {
  const now = Date.now();
  for (const [key, entry] of oauthStates) {
    if (now > entry.expiresAt) oauthStates.delete(key);
  }
  if (oauthStates.size >= MAX_OAUTH_STATES) {
    const overflow = oauthStates.size - MAX_OAUTH_STATES + 1;
    let removed = 0;
    for (const key of oauthStates.keys()) {
      oauthStates.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

function createOAuthState(
  res: Response,
  provider: 'google' | 'facebook'
): string {
  pruneOAuthStates();
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  oauthStates.set(state, {
    nonce,
    provider,
    expiresAt: Date.now() + OAUTH_STATE_TTL_MS,
  });
  res.cookie(OAUTH_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/auth/callback',
    maxAge: OAUTH_STATE_TTL_MS,
  });
  return state;
}

export function verifyAndConsumeOAuthState(
  req: Request,
  res: Response,
  provider: 'google' | 'facebook'
): boolean {
  const stateParam = typeof req.query.state === 'string' ? req.query.state : '';
  const cookieNonce =
    typeof req.cookies?.[OAUTH_NONCE_COOKIE] === 'string'
      ? req.cookies[OAUTH_NONCE_COOKIE]
      : '';

  res.clearCookie(OAUTH_NONCE_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/auth/callback',
  });

  if (!stateParam || !cookieNonce) return false;
  const entry = oauthStates.get(stateParam);
  if (!entry) return false;
  oauthStates.delete(stateParam);

  if (entry.provider !== provider || Date.now() > entry.expiresAt) {
    return false;
  }

  const a = Buffer.from(entry.nonce, 'utf8');
  const b = Buffer.from(cookieNonce, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildGoogleAuthUrl(res: Response): string {
  const clientId = process.env['GOOGLE_CLIENT_ID']?.trim() ?? '';
  const appBase = getAppBaseUrl();
  if (!clientId || !process.env['GOOGLE_CLIENT_SECRET']?.trim() || !appBase) {
    throw new Error('Google sign-in is not configured yet.');
  }
  const state = createOAuthState(res, 'google');
  const redirectUri = `${appBase}/auth/callback/google`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(code: string): Promise<{
  providerId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}> {
  const clientId = process.env['GOOGLE_CLIENT_ID']?.trim() ?? '';
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET']?.trim() ?? '';
  const appBase = getAppBaseUrl();
  const redirectUri = `${appBase}/auth/callback/google`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    throw new Error('Could not complete Google token exchange.');
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Missing Google access token.');
  }

  const profileRes = await fetch(
    'https://openidconnect.googleapis.com/v1/userinfo',
    {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    }
  );
  if (!profileRes.ok) {
    throw new Error('Could not retrieve Google profile.');
  }
  const profile = (await profileRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
    email_verified?: boolean;
  };
  if (!profile.email || !profile.sub) {
    throw new Error('Your Google account did not provide an email address.');
  }
  return {
    providerId: profile.sub,
    email: profile.email.trim().toLowerCase(),
    name: (profile.name || profile.email.split('@')[0] || 'Customer').trim().slice(0, 80),
    avatarUrl: typeof profile.picture === 'string' ? profile.picture : null,
  };
}

export function buildFacebookAuthUrl(res: Response): string {
  const appId = process.env['FACEBOOK_APP_ID']?.trim() ?? '';
  const appBase = getAppBaseUrl();
  if (!appId || !process.env['FACEBOOK_APP_SECRET']?.trim() || !appBase) {
    throw new Error('Facebook sign-in is not configured yet.');
  }
  const state = createOAuthState(res, 'facebook');
  const redirectUri = `${appBase}/auth/callback/facebook`;
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'email,public_profile',
    state,
  });
  return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`;
}

export async function exchangeFacebookCode(code: string): Promise<{
  providerId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}> {
  const appId = process.env['FACEBOOK_APP_ID']?.trim() ?? '';
  const appSecret = process.env['FACEBOOK_APP_SECRET']?.trim() ?? '';
  const appBase = getAppBaseUrl();
  const redirectUri = `${appBase}/auth/callback/facebook`;

  const tokenParams = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code,
  });
  const tokenRes = await fetch(
    `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`
  );
  if (!tokenRes.ok) {
    throw new Error('Could not complete Facebook token exchange.');
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Missing Facebook access token.');
  }

  const profileParams = new URLSearchParams({
    fields: 'id,name,email,picture.type(large)',
    access_token: tokenData.access_token,
  });
  const profileRes = await fetch(
    `https://graph.facebook.com/v21.0/me?${profileParams.toString()}`
  );
  if (!profileRes.ok) {
    throw new Error('Could not retrieve Facebook profile.');
  }
  const profile = (await profileRes.json()) as {
    id?: string;
    name?: string;
    email?: string;
    picture?: { data?: { url?: string } };
  };
  if (!profile.id || !profile.email) {
    throw new Error(
      'Your Facebook account did not share an email address. Please sign in with Google or Email.'
    );
  }
  return {
    providerId: profile.id,
    email: profile.email.trim().toLowerCase(),
    name: (profile.name || profile.email.split('@')[0] || 'Customer').trim().slice(0, 80),
    avatarUrl:
      typeof profile.picture?.data?.url === 'string'
        ? profile.picture.data.url
        : null,
  };
}

function escapeJsHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderOAuthCallbackHtml(options: {
  ok: boolean;
  provider: 'google' | 'facebook';
  message: string;
  targetOrigin: string;
}): string {
  const safeMsg = escapeJsHtml(options.message);
  const payload = JSON.stringify(
    options.ok
      ? { type: 'OAUTH_AUTH_SUCCESS', provider: options.provider }
      : {
          type: 'OAUTH_AUTH_ERROR',
          provider: options.provider,
          message: options.message,
        }
  );
  const originJson = JSON.stringify(options.targetOrigin);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>KenoStores Sign-In</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#090b10;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;}
    .card{max-width:380px;background:#111521;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:28px;}
    h1{font-size:18px;margin:0 0 8px;}
    p{font-size:14px;color:#94a3b8;line-height:1.5;margin:0 0 18px;}
    a,button{display:inline-block;padding:10px 18px;border-radius:999px;background:#2563eb;color:#fff;text-decoration:none;border:0;font-weight:600;font-size:13px;cursor:pointer;}
  </style>
</head>
<body>
  <div class="card">
    <h1>${options.ok ? 'Signed in to KenoStores' : 'Sign-in could not finish'}</h1>
    <p>${safeMsg}</p>
    <button type="button" onclick="window.close()">Close Window</button>
  </div>
  <script>
    (function(){
      var data = ${payload};
      var targetOrigin = ${originJson};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(data, targetOrigin);
          setTimeout(function(){ window.close(); }, 350);
        }
      } catch (e) {}
    })();
  </script>
</body>
</html>`;
}
