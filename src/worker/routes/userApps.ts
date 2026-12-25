import { Hono } from 'hono';
import { userAppCreateSchema, userAppUpdateSchema } from '../../shared/schemas';
import type { UserAppDto, UserAppStatus } from '../../shared/types';
import { canTransitionUserAppStatus, isUserAppOwner } from '../../shared/user-apps';
import { requireAdmin } from '../auth';
import { logAudit } from '../db';
import type { AppEnv } from '../env';
import { badRequest, forbidden, newId, notFound, nowIso, readJsonBody, validate } from '../http';

interface UserAppRow {
  id: string;
  user_id: string;
  app_id: string | null;
  source_url: string | null;
  status: UserAppStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  app_slug?: string | null;
  app_name?: string | null;
}

const SELECT_OWNED = `SELECT u.*, a.slug AS app_slug, a.name AS app_name
                      FROM user_apps u LEFT JOIN apps a ON a.id = u.app_id`;

export function mapUserAppRow(row: UserAppRow): UserAppDto {
  return {
    id: row.id,
    userId: row.user_id,
    appId: row.app_id,
    appSlug: row.app_slug ?? null,
    appName: row.app_name ?? null,
    sourceUrl: row.source_url ?? null,
    status: row.status,
    notes: row.notes ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function loadOwnedRow(
  env: AppEnv['Bindings'],
  id: string,
  userId: string,
): Promise<UserAppRow> {
  const row = await env.DB.prepare(`${SELECT_OWNED} WHERE u.id = ?`)
    .bind(id)
    .first<UserAppRow>();
  if (!row) throw notFound('التسجيل غير موجود.');
  // عدم كشف وجود سجلات المستخدمين الآخرين: يُعامل كما لو أنها غير موجودة.
  if (!isUserAppOwner(row.user_id, userId)) throw notFound('التسجيل غير موجود.');
  return row;
}

export const userAppsRoutes = new Hono<AppEnv>().basePath('/api/user-apps');

userAppsRoutes.use('*', requireAdmin);

userAppsRoutes.get('/', async (c) => {
  const admin = c.get('admin');
  const result = await c.env.DB.prepare(`${SELECT_OWNED} WHERE u.user_id = ? ORDER BY u.updated_at DESC LIMIT 200`)
    .bind(admin.id)
    .all<UserAppRow>();
  return c.json({ items: (result.results ?? []).map(mapUserAppRow) });
});

userAppsRoutes.post('/', async (c) => {
  const admin = c.get('admin');
  const body = validate(userAppCreateSchema, await readJsonBody(c));
  if (body.appId) {
    const app = await c.env.DB.prepare('SELECT id FROM apps WHERE id = ?').bind(body.appId).first();
    if (!app) throw notFound('التطبيق المحدد غير موجود في الكتالوج.');
  }
  const id = newId();
  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO user_apps (id, user_id, app_id, source_url, status, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)`,
  )
    .bind(id, admin.id, body.appId ?? null, body.sourceUrl ?? null, body.notes ?? null, now, now)
    .run();
  await logAudit(c.env, admin.id, 'user_app.create', 'user_app', id, { appId: body.appId ?? null });
  const row = await loadOwnedRow(c.env, id, admin.id);
  return c.json({ item: mapUserAppRow(row) }, 201);
});

userAppsRoutes.patch('/:id', async (c) => {
  const admin = c.get('admin');
  const id = c.req.param('id');
  const owned = await loadOwnedRow(c.env, id, admin.id);
  const body = validate(userAppUpdateSchema, await readJsonBody(c));
  if (body.status !== undefined && !canTransitionUserAppStatus(owned.status, body.status)) {
    throw badRequest(`لا يمكن تغيير الحالة من «${owned.status}» إلى «${body.status}».`);
  }
  const fields: string[] = [];
  const bindings: unknown[] = [];
  if (body.status !== undefined) {
    fields.push('status = ?');
    bindings.push(body.status);
  }
  if (body.sourceUrl !== undefined) {
    fields.push('source_url = ?');
    bindings.push(body.sourceUrl);
  }
  if (body.notes !== undefined) {
    fields.push('notes = ?');
    bindings.push(body.notes);
  }
  if (fields.length === 0) throw forbidden('لا توجد حقول للتحديث.');
  bindings.push(nowIso(), id, admin.id);
  await c.env.DB.prepare(`UPDATE user_apps SET ${fields.join(', ')}, updated_at = ? WHERE id = ? AND user_id = ?`)
    .bind(...bindings)
    .run();
  await logAudit(c.env, admin.id, 'user_app.update', 'user_app', id, { status: body.status ?? null });
  const row = await loadOwnedRow(c.env, id, admin.id);
  return c.json({ item: mapUserAppRow(row) });
});

userAppsRoutes.delete('/:id', async (c) => {
  const admin = c.get('admin');
  const id = c.req.param('id');
  await loadOwnedRow(c.env, id, admin.id);
  await c.env.DB.prepare('DELETE FROM user_apps WHERE id = ? AND user_id = ?')
    .bind(id, admin.id)
    .run();
  await logAudit(c.env, admin.id, 'user_app.delete', 'user_app', id);
  return c.json({ ok: true });
});
