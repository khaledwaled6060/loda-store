import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { PBKDF2_ITERATIONS, SESSION_COOKIE } from '../../shared/constants';
import { changePasswordSchema, loginSchema, setupSchema } from '../../shared/schemas';
import type { AppEnv, AdminRow } from '../env';
import {
  clearSessionCookie,
  createSession,
  hashClientIp,
  requireAdmin,
  setSessionCookie,
  toAdminUser,
} from '../auth';
import {
  DUMMY_SALT_BASE64,
  base64ToBytes,
  constantTimeEqualString,
  derivePassword,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../crypto';
import { ApiError, conflict, forbidden, nowIso, newId, readJsonBody, validate } from '../http';
import { logAudit } from '../db';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 8;

async function recordAttempt(
  env: AppEnv['Bindings'],
  ipHash: string,
  email: string,
  success: boolean,
): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO login_attempts (ip_hash, email, success, created_at) VALUES (?, ?, ?, ?)',
  )
    .bind(ipHash, email, success ? 1 : 0, nowIso())
    .run();
}

async function tooManyFailures(env: AppEnv['Bindings'], ipHash: string, email: string): Promise<boolean> {
  const since = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS count FROM login_attempts
     WHERE success = 0 AND created_at > ? AND (ip_hash = ? OR email = ?)`,
  )
    .bind(since, ipHash, email)
    .first<{ count: number }>();
  return Number(row?.count ?? 0) >= MAX_LOGIN_FAILURES;
}

export const authRoutes = new Hono<AppEnv>().basePath('/api');

authRoutes.get('/setup/status', async (c) => {
  const row = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM admins').first<{ count: number }>();
  return c.json({
    needsSetup: Number(row?.count ?? 0) === 0,
    setupEnabled: Boolean(c.env.SETUP_TOKEN),
  });
});

authRoutes.post('/setup', async (c) => {
  const body = validate(setupSchema, await readJsonBody(c));
  if (!c.env.SETUP_TOKEN) {
    throw forbidden('الإعداد الأولي غير مفعّل على هذا الخادم.');
  }
  if (!constantTimeEqualString(body.setupToken, c.env.SETUP_TOKEN)) {
    throw forbidden('رمز الإعداد غير صحيح.');
  }

  const existing = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM admins').first<{ count: number }>();
  if (Number(existing?.count ?? 0) > 0) {
    throw conflict('تم إعداد حساب المشرف مسبقًا. سجّل الدخول بدلًا من ذلك.');
  }

  const password = await hashPassword(body.password, PBKDF2_ITERATIONS);
  const adminId = newId();
  const now = nowIso();
  const insert = await c.env.DB.prepare(
    `INSERT INTO admins (id, email, role, password_hash, password_salt, iterations, created_at, updated_at)
     SELECT ?, ?, 'owner', ?, ?, ?, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM admins)`,
  )
    .bind(adminId, body.email, password.hash, password.salt, password.iterations, now, now)
    .run();

  if (Number(insert.meta?.changes ?? 0) !== 1) {
    throw conflict('تم إعداد حساب المشرف مسبقًا. سجّل الدخول بدلًا من ذلك.');
  }

  const session = await createSession(c, adminId);
  setSessionCookie(c, session.token);
  await logAudit(c.env, adminId, 'admin.setup', 'admin', adminId, { email: body.email });
  return c.json(
    {
      admin: {
        id: adminId,
        email: body.email,
        role: 'owner',
        createdAt: now,
        lastLoginAt: null,
      },
    },
    201,
  );
});

authRoutes.post('/auth/login', async (c) => {
  const body = validate(loginSchema, await readJsonBody(c));
  const ipHash = await hashClientIp(c);
  if (await tooManyFailures(c.env, ipHash, body.email)) {
    c.header('Retry-After', '900');
    return c.json(
      {
        error: 'rate_limited',
        message: 'محاولات دخول كثيرة غير ناجحة. حاول مرة أخرى بعد 15 دقيقة.',
      },
      429,
    );
  }

  const admin = await c.env.DB.prepare('SELECT * FROM admins WHERE email = ?')
    .bind(body.email)
    .first<AdminRow>();
  if (!admin) {
    // تنفيذ عملية اشتقاق وهمية لتقليل فرق التوقيت بين البريد الموجود وغير الموجود.
    await derivePassword(body.password, base64ToBytes(DUMMY_SALT_BASE64), PBKDF2_ITERATIONS);
    await recordAttempt(c.env, ipHash, body.email, false);
    throw new ApiError(401, 'invalid_credentials', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }

  const valid = await verifyPassword(body.password, admin.password_salt, admin.password_hash, admin.iterations);
  if (!valid) {
    await recordAttempt(c.env, ipHash, body.email, false);
    throw new ApiError(401, 'invalid_credentials', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }

  const now = nowIso();
  await recordAttempt(c.env, ipHash, body.email, true);
  await c.env.DB.prepare('UPDATE admins SET last_login_at = ?, updated_at = ? WHERE id = ?')
    .bind(now, now, admin.id)
    .run();
  const session = await createSession(c, admin.id);
  setSessionCookie(c, session.token);
  await logAudit(c.env, admin.id, 'auth.login', 'admin', admin.id);
  return c.json({
    admin: toAdminUser({ ...admin, last_login_at: now, updated_at: now }),
  });
});

authRoutes.post('/auth/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const tokenHash = await sha256Hex(token);
    const row = await c.env.DB.prepare(
      'SELECT admin_id FROM sessions WHERE token_hash = ?',
    )
      .bind(tokenHash)
      .first<{ admin_id: string }>();
    await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    if (row?.admin_id) {
      await logAudit(c.env, row.admin_id, 'auth.logout', 'admin', row.admin_id);
    }
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get('/auth/me', requireAdmin, (c) => {
  return c.json({ admin: toAdminUser(c.get('admin')) });
});

authRoutes.post('/auth/password', requireAdmin, async (c) => {
  const body = validate(changePasswordSchema, await readJsonBody(c));
  const admin = c.get('admin');
  const valid = await verifyPassword(
    body.currentPassword,
    admin.password_salt,
    admin.password_hash,
    admin.iterations,
  );
  if (!valid) {
    throw new ApiError(400, 'current_password_incorrect', 'كلمة المرور الحالية غير صحيحة.');
  }
  const password = await hashPassword(body.newPassword, PBKDF2_ITERATIONS);
  const now = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE admins SET password_hash = ?, password_salt = ?, iterations = ?, updated_at = ? WHERE id = ?',
    ).bind(password.hash, password.salt, password.iterations, now, admin.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND id != ?').bind(
      admin.id,
      c.get('sessionId'),
    ),
  ]);
  await logAudit(c.env, admin.id, 'auth.password_changed', 'admin', admin.id);
  return c.json({ ok: true });
});
