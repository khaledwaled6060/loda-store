import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { SESSION_COOKIE, SESSION_DAYS } from '../shared/constants';
import type { AdminUser } from '../shared/types';
import type { AdminRow, AppEnv } from './env';
import { sha256Hex, randomToken } from './crypto';
import { ApiError, nowIso, newId } from './http';

const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

export function isSecureRequest(c: Context<AppEnv>): boolean {
  return new URL(c.req.url).protocol === 'https:';
}

export function clientIp(c: Context<AppEnv>): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    '0.0.0.0'
  );
}

export async function hashClientIp(c: Context<AppEnv>): Promise<string> {
  return sha256Hex(`loda-ip:${clientIp(c)}`);
}

export function setSessionCookie(c: Context<AppEnv>, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureRequest(c),
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  deleteCookie(c, SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureRequest(c),
    path: '/',
  });
}

export async function createSession(
  c: Context<AppEnv>,
  adminId: string,
): Promise<{ token: string; sessionId: string; expiresAt: string }> {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const sessionId = newId();
  const now = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_MS).toISOString();
  const userAgent = (c.req.header('user-agent') ?? '').slice(0, 300) || null;
  const ipHash = await hashClientIp(c);
  await c.env.DB.prepare(
    `INSERT INTO sessions (id, admin_id, token_hash, expires_at, created_at, user_agent, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(sessionId, adminId, tokenHash, expiresAt, now, userAgent, ipHash)
    .run();
  return { token, sessionId, expiresAt };
}

export function toAdminUser(row: AdminRow): AdminUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role ?? 'owner',
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) throw new ApiError(401, 'unauthorized', 'يجب تسجيل الدخول للمتابعة.');
  const tokenHash = await sha256Hex(token);
  const now = nowIso();
  const row = await c.env.DB.prepare(
    `SELECT s.id AS session_id, s.expires_at, a.id, a.email, a.role, a.password_hash, a.password_salt,
            a.iterations, a.created_at, a.updated_at, a.last_login_at
     FROM sessions s JOIN admins a ON a.id = s.admin_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(tokenHash, now)
    .first<AdminRow & { session_id: string; expires_at: string }>();
  if (!row) {
    clearSessionCookie(c);
    throw new ApiError(401, 'unauthorized', 'انتهت الجلسة. سجّل الدخول من جديد.');
  }

  // تمديد الجلسة تلقائيًا إذا بقي أقل من يومين على انتهائها.
  const remaining = new Date(row.expires_at).getTime() - Date.now();
  if (remaining < 2 * 24 * 60 * 60 * 1000) {
    const newExpiry = new Date(Date.now() + SESSION_MS).toISOString();
    await c.env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?')
      .bind(newExpiry, row.session_id)
      .run();
  }

  const { session_id: sessionId, expires_at: _expiresAt, ...admin } = row;
  c.set('admin', admin);
  c.set('sessionId', sessionId);
  await next();
});
