import { Hono } from 'hono';
import { UPLOAD_PART_SIZE } from '../../shared/constants';
import { uploadCreateSchema } from '../../shared/schemas';
import type { AdminUploadDto, CreateUploadResponse, UploadCompleteResponse } from '../../shared/types';
import { sha256Hex } from '../crypto';
import {
  getAdminApp,
  getAdminAppRow,
  logAudit,
  mapAdminVersion,
  refreshAppLatest,
  type VersionRow,
} from '../db';
import type { AppEnv, Env } from '../env';
import {
  ApiError,
  badRequest,
  conflict,
  newId,
  notFound,
  nowIso,
  readJsonBody,
  validate,
} from '../http';
import { r2RangeReader, validateIpaStructure } from '../ipa';

interface UploadRow {
  id: string;
  admin_id: string | null;
  app_id: string | null;
  replace_version_id: string | null;
  version_id: string | null;
  r2_key: string;
  upload_id: string;
  file_name: string;
  total_size: number;
  part_size: number;
  parts_count: number;
  sha256: string;
  meta_json: string;
  status: 'uploading' | 'completed' | 'failed' | 'aborted';
  error: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

interface UploadMeta {
  publish: boolean;
  version: string;
  build: string;
  minOs: string | null;
  changelog: string;
}

interface PartRow {
  part_number: number;
  etag: string;
  size: number;
}

function normalizeMinOs(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed : null;
}

function expectedPartSize(upload: Pick<UploadRow, 'total_size' | 'part_size' | 'parts_count'>, partNumber: number): number {
  if (partNumber < upload.parts_count) return upload.part_size;
  return upload.total_size - upload.part_size * (upload.parts_count - 1);
}

function mapUpload(row: UploadRow): AdminUploadDto {
  return {
    id: row.id,
    appId: row.app_id,
    replaceVersionId: row.replace_version_id,
    versionId: row.version_id,
    fileName: row.file_name,
    totalSize: Number(row.total_size),
    partSize: Number(row.part_size),
    partsCount: Number(row.parts_count),
    sha256: row.sha256,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

async function loadUpload(env: Env, id: string): Promise<UploadRow> {
  const row = await env.DB.prepare('SELECT * FROM uploads WHERE id = ?').bind(id).first<UploadRow>();
  if (!row) throw notFound('جلسة الرفع غير موجودة.');
  return row;
}

async function markFailed(env: Env, id: string, message: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE uploads SET status = 'failed', error = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(message.slice(0, 1000), nowIso(), id)
    .run();
}

async function deleteObjectQuietly(env: Env, key: string): Promise<void> {
  try {
    await env.BUCKET.delete(key);
  } catch (error) {
    console.error('failed to delete R2 object', key, error);
  }
}

export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.get('/api/admin/uploads', async (c) => {
  const result = await c.env.DB.prepare(
    'SELECT * FROM uploads ORDER BY created_at DESC LIMIT 40',
  ).all<UploadRow>();
  return c.json({ items: (result.results ?? []).map(mapUpload) });
});

uploadRoutes.post('/api/admin/uploads', async (c) => {
  const admin = c.get('admin');
  const body = validate(uploadCreateSchema, await readJsonBody(c));

  let appId: string;
  let targetVersion: VersionRow | null = null;
  let meta: UploadMeta;

  if (body.replaceVersionId) {
    const version = await c.env.DB.prepare('SELECT * FROM versions WHERE id = ?')
      .bind(body.replaceVersionId)
      .first<VersionRow>();
    if (!version) throw notFound('الإصدار المطلوب استبداله غير موجود.');
    const app = await getAdminAppRow(c.env, version.app_id);
    if (!app) throw notFound('التطبيق المرتبط بالإصدار غير موجود.');
    const existingUpload = await c.env.DB.prepare(
      `SELECT id FROM uploads WHERE replace_version_id = ? AND status = 'uploading' LIMIT 1`,
    )
      .bind(version.id)
      .first<{ id: string }>();
    if (existingUpload) {
      throw conflict('يوجد عملية رفع جارية لهذا الإصدار. أكملها أو ألغها أولًا.');
    }
    appId = app.id;
    targetVersion = version;
    meta = {
      publish: version.status === 'published',
      version: version.version,
      build: version.build ?? '',
      minOs: version.min_os,
      changelog: version.changelog,
    };
  } else {
    if (!body.appId || !body.version) throw badRequest('التطبيق ورقم الإصدار مطلوبان.');
    const app = await getAdminAppRow(c.env, body.appId);
    if (!app) throw notFound('التطبيق غير موجود.');
    const build = body.build ?? '';
    const duplicate = await c.env.DB.prepare(
      'SELECT id FROM versions WHERE app_id = ? AND version = ? AND build = ?',
    )
      .bind(app.id, body.version, build)
      .first<{ id: string }>();
    if (duplicate) {
      throw conflict('يوجد إصدار بنفس الرقم والبناء لهذا التطبيق. استخدم «استبدال الملف» من قائمة الإصدارات.');
    }
    appId = app.id;
    meta = {
      publish: body.publish !== false,
      version: body.version,
      build,
      minOs: normalizeMinOs(body.minOs),
      changelog: (body.changelog ?? '').trim(),
    };
  }

  const app = await getAdminAppRow(c.env, appId);
  if (!app) throw notFound('التطبيق غير موجود.');

  const safeVersion = meta.version.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 40) || 'version';
  const key = `ipas/${app.slug}/${safeVersion}-${newId()}.ipa`;
  const partSize = UPLOAD_PART_SIZE;
  const partsCount = Math.ceil(body.totalSize / partSize);
  const uploadId = newId();

  const multipart = await c.env.BUCKET.createMultipartUpload(key, {
    httpMetadata: { contentType: 'application/octet-stream' },
    customMetadata: {
      appId: app.id,
      appSlug: app.slug,
      version: meta.version,
      sha256: body.sha256,
    },
  });

  const now = nowIso();
  try {
    await c.env.DB.prepare(
      `INSERT INTO uploads (id, admin_id, app_id, replace_version_id, r2_key, upload_id, file_name,
        total_size, part_size, parts_count, sha256, meta_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploading', ?, ?)`,
    )
      .bind(
        uploadId,
        admin.id,
        appId,
        targetVersion?.id ?? null,
        key,
        multipart.uploadId,
        body.fileName,
        body.totalSize,
        partSize,
        partsCount,
        body.sha256,
        JSON.stringify(meta),
        now,
        now,
      )
      .run();
  } catch (error) {
    try {
      await multipart.abort();
    } catch {
      // تجاهل فشل التنظيف.
    }
    throw error;
  }

  await logAudit(c.env, admin.id, targetVersion ? 'upload.replace_started' : 'upload.started', 'app', appId, {
    uploadId,
    fileName: body.fileName,
    totalSize: body.totalSize,
    replaceVersionId: targetVersion?.id ?? null,
  });

  const response: CreateUploadResponse = {
    id: uploadId,
    partSize,
    totalSize: body.totalSize,
    partsCount,
  };
  return c.json(response, 201);
});

uploadRoutes.put('/api/admin/uploads/:id/parts/:partNumber', async (c) => {
  const upload = await loadUpload(c.env, c.req.param('id'));
  if (upload.status !== 'uploading') {
    throw conflict('جلسة الرفع لم تعد نشطة.');
  }
  const partNumber = Number(c.req.param('partNumber'));
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > upload.parts_count) {
    throw badRequest('رقم جزء الرفع غير صالح.');
  }
  const expected = expectedPartSize(upload, partNumber);
  const declaredLength = Number(c.req.header('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > upload.part_size) {
    throw badRequest('حجم الجزء المرسل أكبر من المسموح.');
  }
  const buffer = await c.req.arrayBuffer();
  if (buffer.byteLength !== expected) {
    throw badRequest(`حجم الجزء ${partNumber} غير متوقع (المتوقع ${expected} بايت).`);
  }

  const multipart = c.env.BUCKET.resumeMultipartUpload(upload.r2_key, upload.upload_id);
  let uploaded: R2UploadedPart;
  try {
    uploaded = await multipart.uploadPart(partNumber, buffer);
  } catch (error) {
    console.error('part upload failed', error);
    throw new ApiError(502, 'storage_error', 'فشل رفع الجزء إلى التخزين. حاول إعادة المحاولة.');
  }

  const now = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO upload_parts (upload_session_id, part_number, etag, size, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (upload_session_id, part_number)
       DO UPDATE SET etag = excluded.etag, size = excluded.size, created_at = excluded.created_at`,
    ).bind(upload.id, partNumber, uploaded.etag, buffer.byteLength, now),
    c.env.DB.prepare('UPDATE uploads SET updated_at = ? WHERE id = ?').bind(now, upload.id),
  ]);

  return c.json({ partNumber, etag: uploaded.etag, size: buffer.byteLength });
});

uploadRoutes.post('/api/admin/uploads/:id/complete', async (c) => {
  const admin = c.get('admin');
  const upload = await loadUpload(c.env, c.req.param('id'));
  if (upload.status === 'completed') {
    throw conflict('تم إكمال جلسة الرفع مسبقًا.');
  }
  if (upload.status !== 'uploading') {
    throw conflict('جلسة الرفع منتهية أو ملغاة.');
  }

  const partsResult = await c.env.DB.prepare(
    'SELECT part_number, etag, size FROM upload_parts WHERE upload_session_id = ? ORDER BY part_number ASC',
  )
    .bind(upload.id)
    .all<PartRow>();
  const parts = partsResult.results ?? [];
  if (parts.length !== upload.parts_count) {
    throw badRequest(`لم تُرفع جميع أجزاء الملف بعد (${parts.length} من ${upload.parts_count}).`);
  }
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (part.part_number !== index + 1) {
      throw badRequest('أجزاء الرفع غير مكتملة أو غير مرتبة.');
    }
    if (Number(part.size) !== expectedPartSize(upload, part.part_number)) {
      throw badRequest(`حجم الجزء ${part.part_number} غير متوقع.`);
    }
  }

  const multipart = c.env.BUCKET.resumeMultipartUpload(upload.r2_key, upload.upload_id);
  let object: R2Object;
  try {
    object = await multipart.complete(
      parts.map((part) => ({ partNumber: part.part_number, etag: part.etag })),
    );
  } catch (error) {
    console.error('multipart complete failed', error);
    await markFailed(c.env, upload.id, 'فشل إكمال رفع الملف إلى التخزين.');
    throw new ApiError(502, 'storage_error', 'فشل إكمال رفع الملف إلى التخزين. أعد المحاولة.');
  }

  const failUpload = async (message: string, code = 'invalid_ipa', status = 422): Promise<never> => {
    await deleteObjectQuietly(c.env, upload.r2_key);
    await markFailed(c.env, upload.id, message);
    await logAudit(c.env, admin.id, 'upload.failed', 'app', upload.app_id, { uploadId: upload.id, message });
    throw new ApiError(status, code, message);
  };

  if (Number(object.size) !== Number(upload.total_size)) {
    await failUpload('حجم الملف المرفوع لا يطابق الحجم المعلن.');
  }

  if (Number(object.size) <= 16 * 1024 * 1024) {
    const stored = await c.env.BUCKET.get(upload.r2_key);
    if (!stored) await failUpload('تعذّر العثور على الملف بعد اكتمال الرفع.');
    else {
      const bytes = new Uint8Array(await stored.arrayBuffer());
      const digest = await sha256Hex(bytes);
      if (digest !== upload.sha256) {
        await failUpload('بصمة SHA-256 للملف لا تطابق البصمة المحسوبة عند الرفع.');
      }
    }
  }

  let appId = upload.app_id;
  let existingVersion: VersionRow | null = null;
  if (upload.replace_version_id) {
    existingVersion = await c.env.DB.prepare('SELECT * FROM versions WHERE id = ?')
      .bind(upload.replace_version_id)
      .first<VersionRow>();
    if (!existingVersion) {
      return failUpload('الإصدار المطلوب استبداله لم يعد موجودًا.', 'not_found', 404);
    }
    appId = existingVersion.app_id;
  }
  if (!appId) return failUpload('التطبيق المرتبط بالرفع غير موجود.', 'not_found', 404);
  const app = await getAdminAppRow(c.env, appId);
  if (!app) return failUpload('التطبيق المرتبط بالرفع غير موجود.', 'not_found', 404);

  const validation = await validateIpaStructure(
    r2RangeReader(c.env.BUCKET, upload.r2_key, Number(object.size)),
    { bundleId: app.bundle_id },
  );
  if (!validation.ok) {
    return failUpload(`ملف IPA لم يجتز التحقق: ${validation.error}`);
  }

  let meta: UploadMeta;
  try {
    meta = JSON.parse(upload.meta_json) as UploadMeta;
  } catch {
    meta = { publish: true, version: existingVersion?.version ?? '', build: existingVersion?.build ?? '', minOs: existingVersion?.min_os ?? null, changelog: existingVersion?.changelog ?? '' };
  }

  const now = nowIso();
  let versionId = '';
  let oldKeyToDelete: string | null = null;

  try {
    if (existingVersion) {
      versionId = existingVersion.id;
      oldKeyToDelete = existingVersion.r2_key !== upload.r2_key ? existingVersion.r2_key : null;
      await c.env.DB.batch([
        c.env.DB.prepare(
          `UPDATE versions SET r2_key = ?, file_name = ?, size_bytes = ?, sha256 = ?, updated_at = ? WHERE id = ?`,
        ).bind(upload.r2_key, upload.file_name, object.size, upload.sha256, now, versionId),
        c.env.DB.prepare(
          `UPDATE uploads SET status = 'completed', version_id = ?, completed_at = ?, updated_at = ?, error = NULL WHERE id = ?`,
        ).bind(versionId, now, now, upload.id),
      ]);
    } else {
      versionId = newId();
      const status = meta.publish ? 'published' : 'draft';
      await c.env.DB.batch([
        c.env.DB.prepare(
          `INSERT INTO versions (id, app_id, version, build, min_os, size_bytes, sha256, r2_key, file_name,
            changelog, status, created_at, updated_at, published_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          versionId,
          appId,
          meta.version,
          meta.build ?? '',
          normalizeMinOs(meta.minOs),
          object.size,
          upload.sha256,
          upload.r2_key,
          upload.file_name,
          meta.changelog ?? '',
          status,
          now,
          now,
          status === 'published' ? now : null,
        ),
        c.env.DB.prepare(
          `UPDATE uploads SET status = 'completed', version_id = ?, completed_at = ?, updated_at = ?, error = NULL WHERE id = ?`,
        ).bind(versionId, now, now, upload.id),
      ]);
    }
  } catch (error) {
    console.error('saving version failed', error);
    return failUpload('فشل حفظ بيانات الإصدار. تأكد من عدم وجود إصدار مكرر.', 'conflict', 409);
  }

  await refreshAppLatest(c.env, appId);
  if (oldKeyToDelete) {
    await deleteObjectQuietly(c.env, oldKeyToDelete);
  }
  await logAudit(
    c.env,
    admin.id,
    existingVersion ? 'version.replace' : 'version.create',
    'version',
    versionId,
    {
      appId,
      version: meta.version,
      build: meta.build ?? '',
      sizeBytes: object.size,
      sha256: upload.sha256,
      fileName: upload.file_name,
      ipaBundleName: validation.ok ? validation.appName : null,
      ipaBundleId: validation.ok ? validation.bundleId : null,
    },
  );

  const versionRow = await c.env.DB.prepare('SELECT * FROM versions WHERE id = ?')
    .bind(versionId)
    .first<VersionRow>();
  if (!versionRow) throw notFound('تعذّر تحميل الإصدار بعد الحفظ.');
  const response: UploadCompleteResponse = {
    version: mapAdminVersion(versionRow, app.slug),
    appId,
  };
  return c.json(response, 201);
});

uploadRoutes.delete('/api/admin/uploads/:id', async (c) => {
  const admin = c.get('admin');
  const upload = await loadUpload(c.env, c.req.param('id'));
  if (upload.status === 'completed') {
    throw conflict('لا يمكن إلغاء جلسة رفع مكتملة.');
  }
  if (upload.status === 'uploading') {
    try {
      await c.env.BUCKET.resumeMultipartUpload(upload.r2_key, upload.upload_id).abort();
    } catch (error) {
      console.error('multipart abort failed', error);
    }
  }
  const now = nowIso();
  await c.env.DB.prepare(
    `UPDATE uploads SET status = 'aborted', error = 'أُلغي الرفع بواسطة المشرف.', updated_at = ? WHERE id = ?`,
  )
    .bind(now, upload.id)
    .run();
  await logAudit(c.env, admin.id, 'upload.aborted', 'app', upload.app_id, { uploadId: upload.id });
  return c.json({ ok: true });
});

export async function cleanupStaleUploads(env: Env): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const stale = await env.DB.prepare(
    `SELECT * FROM uploads WHERE status = 'uploading' AND updated_at < ? LIMIT 50`,
  )
    .bind(cutoff)
    .all<UploadRow>();
  for (const upload of stale.results ?? []) {
    try {
      await env.BUCKET.resumeMultipartUpload(upload.r2_key, upload.upload_id).abort();
    } catch (error) {
      console.error('stale multipart abort failed', upload.id, error);
    }
    await env.DB.prepare(
      `UPDATE uploads SET status = 'aborted', error = 'انتهت صلاحية جلسة الرفع.', updated_at = ? WHERE id = ?`,
    )
      .bind(nowIso(), upload.id)
      .run();
  }
}

export { getAdminApp };
