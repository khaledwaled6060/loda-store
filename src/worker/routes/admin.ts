import { Hono, type Context } from 'hono';
import {
  MAX_ICON_SIZE,
  MAX_SCREENSHOTS_PER_APP,
  MAX_SCREENSHOT_SIZE,
  WORKER_VERSION,
} from '../../shared/constants';
import {
  adminCreateSchema,
  adminUpdateSchema,
  appCreateSchema,
  appStatusSchema,
  appUpdateSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  settingsUpdateSchema,
  versionUpdateSchema,
} from '../../shared/schemas';
import type {
  AdminAppDetail,
  AnalyticsResponse,
  AuditEntry,
  BackupEntry,
  CategoryDto,
  SystemInfo,
} from '../../shared/types';
import { createBackup, isSafeBackupFilename, listBackups } from '../backup';
import {
  categoryRefFromAppRow,
  getAdminApp,
  getAdminAppRow,
  getPublicBaseUrl,
  getSettings,
  listAdminApps,
  listCategories,
  logAudit,
  mapAdminVersion,
  mapCategory,
  mapScreenshot,
  mediaUrl,
  refreshAppLatest,
  type AppRow,
  type CategoryRow,
  type ScreenshotRow,
  type VersionRow,
} from '../db';
import type { AdminRow, AppEnv } from '../env';
import { PBKDF2_ITERATIONS } from '../../shared/constants';
import type { AdminUser } from '../../shared/types';
import { toAdminUser } from '../auth';
import { hashPassword } from '../crypto';
import {
  badRequest,
  conflict,
  forbidden,
  newId,
  notFound,
  nowIso,
  readJsonBody,
  validate,
} from '../http';
import { contentDisposition } from '../range';

type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

function detectImageMime(bytes: Uint8Array): ImageMime | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function extensionForMime(mime: ImageMime): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpg';
  return 'webp';
}

async function readImageFromForm(c: Context<AppEnv>, maxSize: number) {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    throw badRequest('تعذّر قراءة نموذج رفع الصورة.');
  }
  const entry = form.get('file');
  if (!entry || typeof entry === 'string') {
    throw badRequest('اختر ملف صورة أولًا.');
  }
  const file = entry as File;
  if (file.size <= 0) throw badRequest('ملف الصورة فارغ.');
  if (file.size > maxSize) {
    throw badRequest(`حجم الصورة أكبر من الحد المسموح (${Math.round(maxSize / (1024 * 1024))} ميجابايت).`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectImageMime(bytes);
  if (!mime) {
    throw badRequest('صيغة الصورة غير مدعومة. استخدم PNG أو JPEG أو WebP فقط.');
  }
  return { form, bytes, mime, size: file.size, originalName: file.name || `image.${extensionForMime(mime)}` };
}

function parseDimension(value: string | File | null): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 20000) return null;
  return parsed;
}

async function deleteObjectsQuietly(env: AppEnv['Bindings'], keys: string[]): Promise<void> {
  await Promise.allSettled(keys.filter(Boolean).map((key) => env.BUCKET.delete(key)));
}

async function loadCategoryIfExists(env: AppEnv['Bindings'], categoryId: string | null): Promise<string | null> {
  if (!categoryId) return null;
  const row = await env.DB.prepare('SELECT id FROM categories WHERE id = ?')
    .bind(categoryId)
    .first<{ id: string }>();
  if (!row) throw badRequest('التصنيف المحدد غير موجود.');
  return row.id;
}

export const adminRoutes = new Hono<AppEnv>();

/** التحقق من الدور: المشاهد للقراءة فقط، المحرّر لإدارة المحتوى، المالك لكل شيء. */
adminRoutes.use('/api/admin/*', async (c, next) => {
  const role = c.get('admin').role ?? 'owner';
  if (c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS') {
    await next();
    return;
  }
  if (role === 'viewer') {
    throw forbidden('حسابك بصلاحية المشاهدة فقط ولا يمكنه تعديل البيانات.');
  }
  if (role === 'editor') {
    const path = c.req.path;
    if (
      path.startsWith('/api/admin/admins') ||
      path.startsWith('/api/admin/settings') ||
      path.startsWith('/api/admin/backups')
    ) {
      throw forbidden('هذه العملية متاحة للمالك فقط.');
    }
  }
  await next();
});

/* ------------------------------- التطبيقات ------------------------------- */

adminRoutes.get('/api/admin/apps', async (c) => {
  const base = getPublicBaseUrl(c.env, c.req.url);
  return c.json({ items: await listAdminApps(c.env, base) });
});

adminRoutes.post('/api/admin/apps', async (c) => {
  const admin = c.get('admin');
  const body = validate(appCreateSchema, await readJsonBody(c));
  const categoryId = await loadCategoryIfExists(
    c.env,
    body.categoryId?.trim() ? body.categoryId.trim() : null,
  );
  const existing = await c.env.DB.prepare('SELECT id FROM apps WHERE slug = ?')
    .bind(body.slug)
    .first<{ id: string }>();
  if (existing) throw conflict('المعرّف القصير مستخدم في تطبيق آخر.');

  const id = newId();
  const now = nowIso();
  try {
    await c.env.DB.prepare(
      `INSERT INTO apps (id, slug, name, name_en, bundle_id, developer_name, subtitle, description,
        tint_color, category_id, status, featured, featured_rank, source_url, license_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        body.slug,
        body.name,
        body.nameEn ?? '',
        body.bundleId,
        body.developerName,
        body.subtitle ?? '',
        body.description ?? '',
        body.tintColor ?? '#F5B942',
        categoryId,
        body.featured ? 1 : 0,
        body.featuredRank ?? 0,
        body.sourceUrl?.trim() ? body.sourceUrl.trim() : null,
        body.licenseNote ?? '',
        now,
        now,
      )
      .run();
  } catch (error) {
    console.error('create app failed', error);
    throw conflict('تعذّر إنشاء التطبيق. تأكد من عدم تكرار المعرّف القصير.');
  }
  await logAudit(c.env, admin.id, 'app.create', 'app', id, { slug: body.slug, name: body.name });
  const app = await getAdminApp(c.env, getPublicBaseUrl(c.env, c.req.url), id);
  return c.json({ app }, 201);
});

adminRoutes.get('/api/admin/apps/:id', async (c) => {
  const base = getPublicBaseUrl(c.env, c.req.url);
  const app = await getAdminApp(c.env, base, c.req.param('id'));
  if (!app) throw notFound('التطبيق غير موجود.');
  return c.json({ app });
});

adminRoutes.patch('/api/admin/apps/:id', async (c) => {
  const admin = c.get('admin');
  const appId = c.req.param('id');
  const row = await getAdminAppRow(c.env, appId);
  if (!row) throw notFound('التطبيق غير موجود.');
  const body = validate(appUpdateSchema, await readJsonBody(c));

  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  const add = (column: string, value: string | number | null) => {
    sets.push(`${column} = ?`);
    values.push(value);
  };

  if (body.slug !== undefined && body.slug !== row.slug) {
    const existing = await c.env.DB.prepare('SELECT id FROM apps WHERE slug = ? AND id != ?')
      .bind(body.slug, appId)
      .first<{ id: string }>();
    if (existing) throw conflict('المعرّف القصير مستخدم في تطبيق آخر.');
    add('slug', body.slug);
  }
  if (body.name !== undefined) add('name', body.name);
  if (body.nameEn !== undefined) add('name_en', body.nameEn);
  if (body.bundleId !== undefined) add('bundle_id', body.bundleId);
  if (body.developerName !== undefined) add('developer_name', body.developerName);
  if (body.subtitle !== undefined) add('subtitle', body.subtitle);
  if (body.description !== undefined) add('description', body.description);
  if (body.tintColor !== undefined) add('tint_color', body.tintColor);
  if (body.sourceUrl !== undefined) add('source_url', body.sourceUrl.trim() ? body.sourceUrl.trim() : null);
  if (body.licenseNote !== undefined) add('license_note', body.licenseNote);
  if (body.featured !== undefined) add('featured', body.featured ? 1 : 0);
  if (body.featuredRank !== undefined) add('featured_rank', body.featuredRank);
  if (body.categoryId !== undefined) {
    const categoryId = await loadCategoryIfExists(c.env, body.categoryId?.trim() ? body.categoryId.trim() : null);
    add('category_id', categoryId);
  }

  if (sets.length > 0) {
    add('updated_at', nowIso());
    values.push(appId);
    try {
      await c.env.DB.prepare(`UPDATE apps SET ${sets.join(', ')} WHERE id = ?`)
        .bind(...values)
        .run();
    } catch (error) {
      console.error('update app failed', error);
      throw conflict('تعذّر تحديث التطبيق. تأكد من القيم المدخلة.');
    }
    await logAudit(c.env, admin.id, 'app.update', 'app', appId, { fields: Object.keys(body) });
  }

  const app = await getAdminApp(c.env, getPublicBaseUrl(c.env, c.req.url), appId);
  return c.json({ app });
});

adminRoutes.post('/api/admin/apps/:id/status', async (c) => {
  const admin = c.get('admin');
  const appId = c.req.param('id');
  const row = await getAdminAppRow(c.env, appId);
  if (!row) throw notFound('التطبيق غير موجود.');
  const { status } = validate(appStatusSchema, await readJsonBody(c));
  const now = nowIso();

  if (status === 'published') {
    if (!row.icon_key) {
      throw badRequest('ارفع أيقونة التطبيق قبل نشره.');
    }
    const publishedCount = await c.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM versions WHERE app_id = ? AND status = 'published'`,
    )
      .bind(appId)
      .first<{ count: number }>();
    if (Number(publishedCount?.count ?? 0) === 0) {
      throw badRequest('أضف إصدارًا منشورًا واحدًا على الأقل قبل نشر التطبيق.');
    }
    await c.env.DB.prepare(
      `UPDATE apps SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?`,
    )
      .bind(now, now, appId)
      .run();
    await refreshAppLatest(c.env, appId);
  } else {
    await c.env.DB.prepare('UPDATE apps SET status = ?, updated_at = ? WHERE id = ?')
      .bind(status, now, appId)
      .run();
  }

  await logAudit(c.env, admin.id, 'app.status', 'app', appId, { status, previous: row.status });
  const app = await getAdminApp(c.env, getPublicBaseUrl(c.env, c.req.url), appId);
  return c.json({ app });
});

adminRoutes.delete('/api/admin/apps/:id', async (c) => {
  const admin = c.get('admin');
  const appId = c.req.param('id');
  const row = await getAdminAppRow(c.env, appId);
  if (!row) throw notFound('التطبيق غير موجود.');
  const versionsResult = await c.env.DB.prepare('SELECT r2_key FROM versions WHERE app_id = ?')
    .bind(appId)
    .all<{ r2_key: string }>();
  const shotsResult = await c.env.DB.prepare('SELECT r2_key FROM screenshots WHERE app_id = ?')
    .bind(appId)
    .all<{ r2_key: string }>();
  const keys = [
    ...(row.icon_key ? [row.icon_key] : []),
    ...(versionsResult.results ?? []).map((item) => item.r2_key),
    ...(shotsResult.results ?? []).map((item) => item.r2_key),
  ];

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM screenshots WHERE app_id = ?').bind(appId),
    c.env.DB.prepare('DELETE FROM versions WHERE app_id = ?').bind(appId),
    c.env.DB.prepare('DELETE FROM apps WHERE id = ?').bind(appId),
  ]);
  await deleteObjectsQuietly(c.env, keys);
  await logAudit(c.env, admin.id, 'app.delete', 'app', appId, {
    slug: row.slug,
    name: row.name,
    deletedObjects: keys.length,
  });
  return c.json({ ok: true });
});

/* ------------------------------ الأيقونة والصور ------------------------------ */

adminRoutes.post('/api/admin/apps/:id/icon', async (c) => {
  const admin = c.get('admin');
  const appId = c.req.param('id');
  const row = await getAdminAppRow(c.env, appId);
  if (!row) throw notFound('التطبيق غير موجود.');
  const image = await readImageFromForm(c, MAX_ICON_SIZE);
  const ext = extensionForMime(image.mime);
  const key = `assets/icons/${appId}/${newId()}.${ext}`;
  await c.env.BUCKET.put(key, image.bytes, {
    httpMetadata: { contentType: image.mime, cacheControl: 'public, max-age=31536000, immutable' },
    customMetadata: { appId, originalName: image.originalName.slice(0, 120) },
  });
  const now = nowIso();
  await c.env.DB.prepare('UPDATE apps SET icon_key = ?, updated_at = ? WHERE id = ?')
    .bind(key, now, appId)
    .run();
  if (row.icon_key && row.icon_key !== key) {
    await deleteObjectsQuietly(c.env, [row.icon_key]);
  }
  await logAudit(c.env, admin.id, 'app.icon_update', 'app', appId, { size: image.size, mime: image.mime });
  const app = await getAdminApp(c.env, getPublicBaseUrl(c.env, c.req.url), appId);
  return c.json({ app });
});

adminRoutes.delete('/api/admin/apps/:id/icon', async (c) => {
  const admin = c.get('admin');
  const appId = c.req.param('id');
  const row = await getAdminAppRow(c.env, appId);
  if (!row) throw notFound('التطبيق غير موجود.');
  if (row.icon_key) {
    await deleteObjectsQuietly(c.env, [row.icon_key]);
    await c.env.DB.prepare('UPDATE apps SET icon_key = NULL, updated_at = ? WHERE id = ?')
      .bind(nowIso(), appId)
      .run();
    await logAudit(c.env, admin.id, 'app.icon_delete', 'app', appId);
  }
  const app = await getAdminApp(c.env, getPublicBaseUrl(c.env, c.req.url), appId);
  return c.json({ app });
});

adminRoutes.post('/api/admin/apps/:id/screenshots', async (c) => {
  const admin = c.get('admin');
  const appId = c.req.param('id');
  const row = await getAdminAppRow(c.env, appId);
  if (!row) throw notFound('التطبيق غير موجود.');
  const countRow = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM screenshots WHERE app_id = ?')
    .bind(appId)
    .first<{ count: number }>();
  if (Number(countRow?.count ?? 0) >= MAX_SCREENSHOTS_PER_APP) {
    throw badRequest(`الحد الأقصى لصور التطبيق هو ${MAX_SCREENSHOTS_PER_APP} صور.`);
  }
  const image = await readImageFromForm(c, MAX_SCREENSHOT_SIZE);
  const caption = typeof image.form.get('caption') === 'string' ? String(image.form.get('caption')).trim().slice(0, 200) : '';
  const width = parseDimension(image.form.get('width'));
  const height = parseDimension(image.form.get('height'));
  const ext = extensionForMime(image.mime);
  const key = `assets/screenshots/${appId}/${newId()}.${ext}`;
  await c.env.BUCKET.put(key, image.bytes, {
    httpMetadata: { contentType: image.mime, cacheControl: 'public, max-age=31536000, immutable' },
    customMetadata: { appId, originalName: image.originalName.slice(0, 120) },
  });
  const orderRow = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM screenshots WHERE app_id = ?',
  )
    .bind(appId)
    .first<{ max_order: number }>();
  const id = newId();
  await c.env.DB.prepare(
    `INSERT INTO screenshots (id, app_id, r2_key, caption, width, height, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, appId, key, caption, width, height, Number(orderRow?.max_order ?? 0) + 10, nowIso())
    .run();
  await logAudit(c.env, admin.id, 'screenshot.add', 'app', appId, { screenshotId: id, size: image.size });
  const app = await getAdminApp(c.env, getPublicBaseUrl(c.env, c.req.url), appId);
  return c.json({ app }, 201);
});

adminRoutes.delete('/api/admin/screenshots/:id', async (c) => {
  const admin = c.get('admin');
  const screenshot = await c.env.DB.prepare('SELECT * FROM screenshots WHERE id = ?')
    .bind(c.req.param('id'))
    .first<ScreenshotRow>();
  if (!screenshot) throw notFound('الصورة غير موجودة.');
  await c.env.DB.prepare('DELETE FROM screenshots WHERE id = ?').bind(screenshot.id).run();
  await deleteObjectsQuietly(c.env, [screenshot.r2_key]);
  await logAudit(c.env, admin.id, 'screenshot.delete', 'app', screenshot.app_id, {
    screenshotId: screenshot.id,
  });
  return c.json({ ok: true });
});

adminRoutes.put('/api/admin/apps/:id/screenshots/order', async (c) => {
  const admin = c.get('admin');
  const appId = c.req.param('id');
  const row = await getAdminAppRow(c.env, appId);
  if (!row) throw notFound('التطبيق غير موجود.');
  const body = (await readJsonBody(c)) as { ids?: unknown };
  if (!Array.isArray(body?.ids) || !body.ids.every((id) => typeof id === 'string')) {
    throw badRequest('قائمة ترتيب الصور غير صالحة.');
  }
  const ids = body.ids as string[];
  const existing = await c.env.DB.prepare('SELECT id FROM screenshots WHERE app_id = ?')
    .bind(appId)
    .all<{ id: string }>();
  const existingIds = new Set((existing.results ?? []).map((item) => item.id));
  if (ids.length !== existingIds.size || ids.some((id) => !existingIds.has(id))) {
    throw badRequest('قائمة الصور لا تطابق صور التطبيق الحالية.');
  }
  const now = nowIso();
  await c.env.DB.batch(
    ids.map((id, index) =>
      c.env.DB.prepare('UPDATE screenshots SET sort_order = ? WHERE id = ? AND app_id = ?').bind(
        (index + 1) * 10,
        id,
        appId,
      ),
    ),
  );
  await logAudit(c.env, admin.id, 'screenshot.reorder', 'app', appId, { order: ids });
  const app = await getAdminApp(c.env, getPublicBaseUrl(c.env, c.req.url), appId);
  return c.json({ app, updatedAt: now });
});

/* -------------------------------- الإصدارات -------------------------------- */

adminRoutes.patch('/api/admin/versions/:id', async (c) => {
  const admin = c.get('admin');
  const versionId = c.req.param('id');
  const version = await c.env.DB.prepare('SELECT * FROM versions WHERE id = ?')
    .bind(versionId)
    .first<VersionRow>();
  if (!version) throw notFound('الإصدار غير موجود.');
  const body = validate(versionUpdateSchema, await readJsonBody(c));

  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  if (body.changelog !== undefined) {
    sets.push('changelog = ?');
    values.push(body.changelog);
  }
  if (body.minOs !== undefined) {
    sets.push('min_os = ?');
    const minOs = body.minOs && body.minOs.trim() ? body.minOs.trim() : null;
    values.push(minOs);
  }
  if (body.status !== undefined) {
    sets.push('status = ?');
    values.push(body.status);
    if (body.status === 'published' && !version.published_at) {
      sets.push('published_at = ?');
      values.push(nowIso());
    }
  }
  if (sets.length > 0) {
    sets.push('updated_at = ?');
    values.push(nowIso());
    values.push(versionId);
    await c.env.DB.prepare(`UPDATE versions SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...values)
      .run();
    await refreshAppLatest(c.env, version.app_id);
    await logAudit(c.env, admin.id, 'version.update', 'version', versionId, {
      appId: version.app_id,
      fields: Object.keys(body),
    });
  }

  const base = getPublicBaseUrl(c.env, c.req.url);
  const app = await getAdminApp(c.env, base, version.app_id);
  return c.json({ app });
});

adminRoutes.delete('/api/admin/versions/:id', async (c) => {
  const admin = c.get('admin');
  const versionId = c.req.param('id');
  const version = await c.env.DB.prepare('SELECT * FROM versions WHERE id = ?')
    .bind(versionId)
    .first<VersionRow>();
  if (!version) throw notFound('الإصدار غير موجود.');
  await c.env.DB.prepare('DELETE FROM versions WHERE id = ?').bind(versionId).run();
  await deleteObjectsQuietly(c.env, [version.r2_key]);
  await refreshAppLatest(c.env, version.app_id);
  await logAudit(c.env, admin.id, 'version.delete', 'version', versionId, {
    appId: version.app_id,
    version: version.version,
    build: version.build,
    sizeBytes: version.size_bytes,
  });
  const base = getPublicBaseUrl(c.env, c.req.url);
  const app = await getAdminApp(c.env, base, version.app_id);
  return c.json({ app });
});

/* -------------------------------- التصنيفات -------------------------------- */

adminRoutes.get('/api/admin/categories', async (c) => {
  return c.json({ items: await listCategories(c.env, 'admin') });
});

adminRoutes.post('/api/admin/categories', async (c) => {
  const admin = c.get('admin');
  const body = validate(categoryCreateSchema, await readJsonBody(c));
  const existing = await c.env.DB.prepare('SELECT id FROM categories WHERE slug = ?')
    .bind(body.slug)
    .first<{ id: string }>();
  if (existing) throw conflict('يوجد تصنيف بنفس المعرّف القصير.');
  const id = newId();
  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO categories (id, slug, name_ar, name_en, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, body.slug, body.nameAr, body.nameEn ?? '', body.sortOrder ?? 0, now, now)
    .run();
  await logAudit(c.env, admin.id, 'category.create', 'category', id, { slug: body.slug, nameAr: body.nameAr });
  const row = await c.env.DB.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<CategoryRow>();
  const category: CategoryDto = mapCategory(row as CategoryRow);
  return c.json({ category }, 201);
});

adminRoutes.patch('/api/admin/categories/:id', async (c) => {
  const admin = c.get('admin');
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<CategoryRow>();
  if (!row) throw notFound('التصنيف غير موجود.');
  const body = validate(categoryUpdateSchema, await readJsonBody(c));
  if (body.slug !== undefined && body.slug !== row.slug) {
    const existing = await c.env.DB.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?')
      .bind(body.slug, id)
      .first<{ id: string }>();
    if (existing) throw conflict('يوجد تصنيف بنفس المعرّف القصير.');
  }
  const sets: string[] = [];
  const values: (string | number)[] = [];
  if (body.slug !== undefined) {
    sets.push('slug = ?');
    values.push(body.slug);
  }
  if (body.nameAr !== undefined) {
    sets.push('name_ar = ?');
    values.push(body.nameAr);
  }
  if (body.nameEn !== undefined) {
    sets.push('name_en = ?');
    values.push(body.nameEn);
  }
  if (body.sortOrder !== undefined) {
    sets.push('sort_order = ?');
    values.push(body.sortOrder);
  }
  if (sets.length > 0) {
    sets.push('updated_at = ?');
    values.push(nowIso(), id);
    await c.env.DB.prepare(`UPDATE categories SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...values)
      .run();
    await logAudit(c.env, admin.id, 'category.update', 'category', id, { fields: Object.keys(body) });
  }
  const updated = await c.env.DB.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<CategoryRow>();
  return c.json({ category: mapCategory(updated as CategoryRow) });
});

adminRoutes.delete('/api/admin/categories/:id', async (c) => {
  const admin = c.get('admin');
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<CategoryRow>();
  if (!row) throw notFound('التصنيف غير موجود.');
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM apps WHERE category_id = ?')
    .bind(id)
    .first<{ count: number }>();
  if (Number(count?.count ?? 0) > 0) {
    throw conflict('لا يمكن حذف تصنيف مرتبط بتطبيقات. انقل التطبيقات إلى تصنيف آخر أولًا.');
  }
  await c.env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
  await logAudit(c.env, admin.id, 'category.delete', 'category', id, { slug: row.slug, nameAr: row.name_ar });
  return c.json({ ok: true });
});

/* ------------------------------- الإعدادات والنظام ------------------------------- */

adminRoutes.get('/api/admin/settings', async (c) => {
  return c.json(await getSettings(c.env));
});

adminRoutes.put('/api/admin/settings', async (c) => {
  const admin = c.get('admin');
  const body = validate(settingsUpdateSchema, await readJsonBody(c));
  const entries = Object.entries(body).filter(([, value]) => value !== undefined) as [string, string][];
  if (entries.length > 0) {
    const now = nowIso();
    await c.env.DB.batch(
      entries.map(([key, value]) =>
        c.env.DB.prepare(
          `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        ).bind(key, value, now),
      ),
    );
    await logAudit(c.env, admin.id, 'settings.update', 'settings', null, { fields: entries.map(([key]) => key) });
  }
  return c.json(await getSettings(c.env));
});

adminRoutes.get('/api/admin/system', async (c) => {
  const [settings, admins] = await Promise.all([
    getSettings(c.env).catch(() => null),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM admins').first<{ count: number }>().catch(() => null),
  ]);
  let database = false;
  let storage = false;
  try {
    await c.env.DB.prepare('SELECT 1 AS ok').first();
    database = true;
  } catch (error) {
    console.error('system db check failed', error);
  }
  try {
    await c.env.BUCKET.list({ limit: 1 });
    storage = true;
  } catch (error) {
    console.error('system storage check failed', error);
  }
  const system: SystemInfo = {
    workerVersion: WORKER_VERSION,
    environment: c.env.ENVIRONMENT || 'production',
    publicUrl: getPublicBaseUrl(c.env, c.req.url),
    checks: { database, storage },
    storage: {
      provider: 'Cloudflare R2',
      bucket: c.env.R2_BUCKET_NAME || 'loda-ipa',
      cdnDomain: c.env.LODA_CDN_DOMAIN?.trim() || null,
    },
    database: {
      provider: 'Cloudflare D1',
      name: c.env.D1_DATABASE_NAME || 'loda-store',
    },
    backupSchedule: 'يوميًا 03:00 UTC',
    setupComplete: Number(admins?.count ?? 0) > 0 && settings !== null,
  };
  return c.json(system);
});

/* --------------------------------- التحليلات --------------------------------- */

adminRoutes.get('/api/admin/analytics', async (c) => {
  const base = getPublicBaseUrl(c.env, c.req.url);
  const daysRaw = Number(c.req.query('days') ?? '30');
  const days = Number.isFinite(daysRaw) ? Math.min(Math.max(Math.trunc(daysRaw), 1), 365) : 30;
  const today = nowIso().slice(0, 10);
  const startDate = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);

  const [totals, dailyRows, topAppsRows, topVersionsRows, countryRows, recentRows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM apps) AS apps,
        (SELECT COUNT(*) FROM apps WHERE status = 'published') AS published_apps,
        (SELECT COUNT(*) FROM apps WHERE status = 'draft') AS draft_apps,
        (SELECT COUNT(*) FROM versions) AS versions,
        (SELECT COALESCE(SUM(download_count), 0) FROM apps) AS downloads,
        (SELECT COUNT(*) FROM downloads WHERE is_resume = 0 AND day >= ?) AS period_downloads,
        (SELECT COUNT(*) FROM downloads WHERE is_resume = 0 AND day = ?) AS downloads_today`,
    )
      .bind(startDate, today)
      .first<{
        apps: number;
        published_apps: number;
        draft_apps: number;
        versions: number;
        downloads: number;
        period_downloads: number;
        downloads_today: number;
      }>(),
    c.env.DB.prepare(
      `SELECT day, COUNT(*) AS downloads FROM downloads WHERE is_resume = 0 AND day >= ? GROUP BY day ORDER BY day ASC`,
    )
      .bind(startDate)
      .all<{ day: string; downloads: number }>(),
    c.env.DB.prepare(
      `SELECT a.id, a.name, a.slug, a.icon_key, a.download_count,
        (SELECT COUNT(*) FROM downloads d WHERE d.app_id = a.id AND d.is_resume = 0 AND d.day >= ?) AS period_downloads
       FROM apps a
       WHERE a.download_count > 0 OR EXISTS (SELECT 1 FROM downloads d WHERE d.app_id = a.id AND d.is_resume = 0 AND d.day >= ?)
       ORDER BY period_downloads DESC, a.download_count DESC LIMIT 10`,
    )
      .bind(startDate, startDate)
      .all<{
        id: string;
        name: string;
        slug: string;
        icon_key: string | null;
        download_count: number;
        period_downloads: number;
      }>(),
    c.env.DB.prepare(
      `SELECT v.id AS version_id, a.name AS app_name, v.version, v.download_count
       FROM versions v JOIN apps a ON a.id = v.app_id
       WHERE v.download_count > 0 ORDER BY v.download_count DESC LIMIT 10`,
    ).all<{ version_id: string; app_name: string; version: string; download_count: number }>(),
    c.env.DB.prepare(
      `SELECT COALESCE(country, '') AS country, COUNT(*) AS downloads
       FROM downloads WHERE is_resume = 0 AND day >= ? GROUP BY country ORDER BY downloads DESC LIMIT 8`,
    )
      .bind(startDate)
      .all<{ country: string; downloads: number }>(),
    c.env.DB.prepare(
      `SELECT d.id, COALESCE(a.name, d.slug) AS app_name, COALESCE(a.slug, d.slug) AS slug,
              d.version, d.created_at, d.country
       FROM downloads d LEFT JOIN apps a ON a.id = d.app_id
       WHERE d.is_resume = 0
       ORDER BY d.created_at DESC LIMIT 15`,
    ).all<{
      id: string;
      app_name: string;
      slug: string;
      version: string;
      created_at: string;
      country: string | null;
    }>(),
  ]);

  const dailyMap = new Map<string, number>();
  for (const row of dailyRows.results ?? []) dailyMap.set(row.day, Number(row.downloads));
  const daily: AnalyticsResponse['daily'] = [];
  const nowMs = Date.now();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(nowMs - offset * 86400000).toISOString().slice(0, 10);
    daily.push({ date, downloads: dailyMap.get(date) ?? 0 });
  }

  const response: AnalyticsResponse = {
    rangeDays: days,
    totals: {
      apps: Number(totals?.apps ?? 0),
      publishedApps: Number(totals?.published_apps ?? 0),
      draftApps: Number(totals?.draft_apps ?? 0),
      versions: Number(totals?.versions ?? 0),
      downloads: Number(totals?.downloads ?? 0),
      periodDownloads: Number(totals?.period_downloads ?? 0),
      downloadsToday: Number(totals?.downloads_today ?? 0),
    },
    daily,
    topApps: (topAppsRows.results ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      iconUrl: mediaUrl(base, row.icon_key),
      downloads: Number(row.download_count),
      periodDownloads: Number(row.period_downloads),
    })),
    topVersions: (topVersionsRows.results ?? []).map((row) => ({
      versionId: row.version_id,
      appName: row.app_name,
      version: row.version,
      downloads: Number(row.download_count),
    })),
    countries: (countryRows.results ?? []).map((row) => ({
      country: row.country || 'غير معروف',
      downloads: Number(row.downloads),
    })),
    recent: (recentRows.results ?? []).map((row) => ({
      id: row.id,
      appName: row.app_name,
      slug: row.slug,
      version: row.version,
      createdAt: row.created_at,
      country: row.country,
    })),
  };
  return c.json(response);
});

/* ------------------------------- سجل النشاط والنسخ ------------------------------- */

adminRoutes.get('/api/admin/audit', async (c) => {
  const limitRaw = Number(c.req.query('limit') ?? '80');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 200) : 80;
  const result = await c.env.DB.prepare(
    `SELECT l.id, a.email AS admin_email, l.action, l.entity_type, l.entity_id, l.details, l.created_at
     FROM audit_log l LEFT JOIN admins a ON a.id = l.admin_id
     ORDER BY l.created_at DESC LIMIT ?`,
  )
    .bind(limit)
    .all<{
      id: string;
      admin_email: string | null;
      action: string;
      entity_type: string | null;
      entity_id: string | null;
      details: string | null;
      created_at: string;
    }>();
  const items: AuditEntry[] = (result.results ?? []).map((row) => ({
    id: row.id,
    adminEmail: row.admin_email,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    details: row.details,
    createdAt: row.created_at,
  }));
  return c.json({ items });
});

adminRoutes.get('/api/admin/backups', async (c) => {
  return c.json({ items: await listBackups(c.env) });
});

adminRoutes.post('/api/admin/backups', async (c) => {
  const admin = c.get('admin');
  const backup = await createBackup(c.env, 'manual');
  await logAudit(c.env, admin.id, 'backup.create', 'backup', backup.filename, { size: backup.size });
  return c.json({ backup }, 201);
});

adminRoutes.get('/api/admin/backups/:file', async (c) => {
  const file = c.req.param('file');
  if (!isSafeBackupFilename(file)) throw badRequest('اسم ملف النسخة الاحتياطية غير صالح.');
  const object = await c.env.BUCKET.get(`backups/${file}`);
  if (!object) throw notFound('النسخة الاحتياطية غير موجودة.');
  const headers = new Headers();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Content-Disposition', contentDisposition(file, file));
  headers.set('Cache-Control', 'no-store');
  headers.set('Content-Length', String(object.size));
  return new Response(object.body, { status: 200, headers });
});

adminRoutes.delete('/api/admin/backups/:file', async (c) => {
  const admin = c.get('admin');
  const file = c.req.param('file');
  if (!isSafeBackupFilename(file)) throw badRequest('اسم ملف النسخة الاحتياطية غير صالح.');
  const key = `backups/${file}`;
  const existing = await c.env.BUCKET.head(key);
  if (!existing) throw notFound('النسخة الاحتياطية غير موجودة.');
  await c.env.BUCKET.delete(key);
  await logAudit(c.env, admin.id, 'backup.delete', 'backup', file);
  return c.json({ ok: true });
});

/* إدارة حسابات المشرفين والأدوار (للمالك فقط) */

adminRoutes.get('/api/admin/admins', async (c) => {
  if (c.get('admin').role !== 'owner') throw forbidden('قائمة المشرفين متاحة للمالك فقط.');
  const result = await c.env.DB.prepare('SELECT * FROM admins ORDER BY created_at ASC').all<AdminRow>();
  return c.json({ items: (result.results ?? []).map(toAdminUser) satisfies AdminUser[] });
});

adminRoutes.post('/api/admin/admins', async (c) => {
  const admin = c.get('admin');
  const body = validate(adminCreateSchema, await readJsonBody(c));
  const existing = await c.env.DB.prepare('SELECT id FROM admins WHERE email = ?').bind(body.email).first();
  if (existing) throw conflict('يوجد حساب مشرف بهذا البريد الإلكتروني بالفعل.');
  const password = await hashPassword(body.password, PBKDF2_ITERATIONS);
  const id = newId();
  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO admins (id, email, role, password_hash, password_salt, iterations, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, body.email, body.role, password.hash, password.salt, password.iterations, now, now)
    .run();
  await logAudit(c.env, admin.id, 'admin.create', 'admin', id, { email: body.email, role: body.role });
  const row = await c.env.DB.prepare('SELECT * FROM admins WHERE id = ?').bind(id).first<AdminRow>();
  return c.json({ admin: row ? toAdminUser(row) : { id, email: body.email, role: body.role, createdAt: now, lastLoginAt: null } }, 201);
});

adminRoutes.patch('/api/admin/admins/:id', async (c) => {
  const admin = c.get('admin');
  const body = validate(adminUpdateSchema, await readJsonBody(c));
  const target = await c.env.DB.prepare('SELECT * FROM admins WHERE id = ?').bind(c.req.param('id')).first<AdminRow>();
  if (!target) throw notFound('حساب المشرف غير موجود.');
  if (target.role === 'owner' && body.role !== 'owner') {
    const owners = await c.env.DB.prepare("SELECT COUNT(*) AS count FROM admins WHERE role = 'owner'").first<{ count: number }>();
    if (Number(owners?.count ?? 0) <= 1) throw conflict('لا يمكن إزالة صلاحية المالك الوحيد.');
  }
  await c.env.DB.prepare('UPDATE admins SET role = ?, updated_at = ? WHERE id = ?')
    .bind(body.role, nowIso(), target.id)
    .run();
  await logAudit(c.env, admin.id, 'admin.update', 'admin', target.id, { role: body.role });
  const updated = await c.env.DB.prepare('SELECT * FROM admins WHERE id = ?').bind(target.id).first<AdminRow>();
  return c.json({ admin: updated ? toAdminUser(updated) : toAdminUser(target) });
});

adminRoutes.delete('/api/admin/admins/:id', async (c) => {
  const admin = c.get('admin');
  const target = await c.env.DB.prepare('SELECT * FROM admins WHERE id = ?').bind(c.req.param('id')).first<AdminRow>();
  if (!target) throw notFound('حساب المشرف غير موجود.');
  if (target.id === admin.id) throw badRequest('لا يمكنك حذف حسابك الحالي.');
  if (target.role === 'owner') {
    const owners = await c.env.DB.prepare("SELECT COUNT(*) AS count FROM admins WHERE role = 'owner'").first<{ count: number }>();
    if (Number(owners?.count ?? 0) <= 1) throw conflict('لا يمكن حذف المالك الوحيد.');
  }
  await c.env.DB.prepare('DELETE FROM admins WHERE id = ?').bind(target.id).run();
  await logAudit(c.env, admin.id, 'admin.delete', 'admin', target.id, { email: target.email });
  return c.json({ ok: true });
});

export type { AdminAppDetail, BackupEntry, VersionRow };
