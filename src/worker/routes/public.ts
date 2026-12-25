import { Hono, type Context } from 'hono';
import { FEED_ALIASES, WORKER_VERSION } from '../../shared/constants';
import type { AppEnv } from '../env';
import { notFound, nowIso, newId } from '../http';
import { hashClientIp } from '../auth';
import {
  getPublicApp,
  getPublicBaseUrl,
  getPublicMeta,
  getSettings,
  listPublicApps,
  listPublicCategories,
  loadFeedApps,
  type VersionRow,
} from '../db';
import { buildFeedBody, getCachedFeed, setCachedFeed } from '../feeds';
import { contentDisposition, isInitialDownloadRequest, parseByteRange } from '../range';

const SORTS = new Set(['featured', 'newest', 'name', 'downloads', 'versions']);

function mimeForKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  return 'application/octet-stream';
}

function toPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback;
}

async function trackDownload(
  c: Context<AppEnv>,
  row: VersionRow & { app_slug: string },
  isResume: boolean,
): Promise<void> {
  const ipHash = await hashClientIp(c);
  const createdAt = nowIso();
  const day = createdAt.slice(0, 10);
  const cf = (c.req.raw as unknown as { cf?: { country?: string } }).cf;
  const country = cf?.country ?? c.req.header('cf-ipcountry') ?? null;
  const referrer = (c.req.header('referer') ?? '').slice(0, 500) || null;
  const userAgent = (c.req.header('user-agent') ?? '').slice(0, 500) || null;
  const batch: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO downloads (id, app_id, version_id, slug, version, day, created_at, country, referrer, user_agent, ip_hash, is_resume)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      newId(),
      row.app_id,
      row.id,
      row.app_slug,
      row.version,
      day,
      createdAt,
      country,
      referrer,
      userAgent,
      ipHash,
      isResume ? 1 : 0,
    ),
  ];
  // تُسجَّل كل طلبات GET في السجل الخام، لكن العدّادات تُحدَّث للتنزيلات الجديدة فقط.
  if (!isResume) {
    batch.push(
      c.env.DB.prepare('UPDATE apps SET download_count = download_count + 1 WHERE id = ?').bind(row.app_id),
      c.env.DB.prepare('UPDATE versions SET download_count = download_count + 1 WHERE id = ?').bind(row.id),
    );
  }
  await c.env.DB.batch(batch);
}

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get('/api/health', async (c) => {
  let database = false;
  let storage = false;
  try {
    await c.env.DB.prepare('SELECT 1 AS ok').first();
    database = true;
  } catch (error) {
    console.error('health db failed', error);
  }
  try {
    await c.env.BUCKET.list({ limit: 1 });
    storage = true;
  } catch (error) {
    console.error('health storage failed', error);
  }
  const ok = database && storage;
  return c.json(
    {
      ok,
      checks: { database, storage },
      version: WORKER_VERSION,
      time: nowIso(),
    },
    ok ? 200 : 503,
  );
});

publicRoutes.get('/api/meta', async (c) => {
  return c.json(await getPublicMeta(c.env, c.req.url));
});

publicRoutes.get('/api/categories', async (c) => {
  return c.json({ items: await listPublicCategories(c.env) });
});

publicRoutes.get('/api/apps', async (c) => {
  const base = getPublicBaseUrl(c.env, c.req.url);
  const sortRaw = c.req.query('sort') ?? 'featured';
  const result = await listPublicApps(c.env, base, {
    q: c.req.query('q') ?? '',
    category: c.req.query('category') ?? '',
    featuredOnly: ['1', 'true', 'yes'].includes((c.req.query('featured') ?? '').toLowerCase()),
    sort: SORTS.has(sortRaw) ? sortRaw : 'featured',
    page: toPositiveInt(c.req.query('page'), 1),
    pageSize: toPositiveInt(c.req.query('limit'), 24),
  });
  return c.json(result);
});

publicRoutes.get('/api/apps/:slug', async (c) => {
  const base = getPublicBaseUrl(c.env, c.req.url);
  const app = await getPublicApp(c.env, base, c.req.param('slug'));
  if (!app) throw notFound('التطبيق المطلوب غير موجود أو غير منشور.');
  return c.json(app);
});

publicRoutes.on(['GET', 'HEAD'], '/d/:slug/:version', async (c) => {
  const slug = c.req.param('slug');
  const versionParam = c.req.param('version');
  const buildParam = c.req.query('b');
  let sql = `SELECT v.*, a.slug AS app_slug, a.name AS app_name
             FROM versions v JOIN apps a ON a.id = v.app_id
             WHERE a.slug = ? AND a.status = 'published' AND v.status = 'published'
               AND (v.version = ? OR v.id = ?)`;
  const bindings: unknown[] = [slug, versionParam, versionParam];
  if (buildParam !== undefined) {
    sql += ' AND v.build = ?';
    bindings.push(buildParam);
  }
  sql += ' ORDER BY CASE WHEN v.version = ? THEN 0 ELSE 1 END, v.published_at DESC, v.created_at DESC LIMIT 1';
  bindings.push(versionParam);

  const row = await c.env.DB.prepare(sql)
    .bind(...bindings)
    .first<VersionRow & { app_slug: string; app_name: string }>();
  if (!row) throw notFound('الإصدار المطلوب غير موجود.');

  const parsedRange = parseByteRange(c.req.header('range'), row.size_bytes);
  if (parsedRange === 'invalid') {
    const headers = new Headers();
    headers.set('Content-Range', `bytes */${row.size_bytes}`);
    headers.set('Accept-Ranges', 'bytes');
    return new Response(
      JSON.stringify({ error: 'range_not_satisfiable', message: 'نطاق البايت المطلوب غير صالح.' }),
      { status: 416, headers: { ...Object.fromEntries(headers), 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
  const isResume = !isInitialDownloadRequest(c.req.header('range'), row.size_bytes);
  const track = () => {
    if (c.req.method !== 'GET') return;
    const task = trackDownload(c, row, isResume);
    try {
      c.executionCtx.waitUntil(task);
    } catch {
      void task.catch((error) => console.error('download tracking failed', error));
    }
  };

  const cdnDomain = c.env.LODA_CDN_DOMAIN?.trim();
  if (cdnDomain) {
    const object = await c.env.BUCKET.head(row.r2_key);
    if (!object) throw notFound('ملف الإصدار غير موجود في التخزين.');
    track();
    const host = cdnDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const location = `https://${host}/${row.r2_key.split('/').map(encodeURIComponent).join('/')}`;
    c.header('Cache-Control', 'no-store');
    return c.redirect(location, 302);
  }

  const object = parsedRange
    ? await c.env.BUCKET.get(row.r2_key, {
        range: { offset: parsedRange.start, length: parsedRange.end - parsedRange.start + 1 },
      })
    : await c.env.BUCKET.get(row.r2_key);
  if (!object) throw notFound('ملف الإصدار غير موجود في التخزين.');
  track();

  const headers = new Headers();
  headers.set('Content-Type', 'application/octet-stream');
  headers.set(
    'Content-Disposition',
    contentDisposition(row.file_name, `${row.app_slug}-${row.version}.ipa`),
  );
  headers.set('Accept-Ranges', 'bytes');
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', 'private, max-age=0, must-revalidate');
  const length = parsedRange ? parsedRange.end - parsedRange.start + 1 : object.size;
  headers.set('Content-Length', String(length));
  if (parsedRange) {
    headers.set('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${row.size_bytes}`);
  }
  const status = parsedRange ? 206 : 200;
  if (c.req.method === 'HEAD') return new Response(null, { status, headers });
  return new Response(object.body, { status, headers });
});

publicRoutes.on(['GET', 'HEAD'], '/media/*', async (c) => {
  const raw = c.req.path.slice('/media/'.length);
  let key: string;
  try {
    key = decodeURIComponent(raw);
  } catch {
    throw notFound('الملف غير موجود.');
  }
  if (
    !/^assets\/[A-Za-z0-9._/-]+$/.test(key) ||
    key.includes('..') ||
    key.includes('//') ||
    key.endsWith('/')
  ) {
    throw notFound('الملف غير موجود.');
  }
  const object = await c.env.BUCKET.get(key);
  if (!object) throw notFound('الملف غير موجود.');
  const headers = new Headers();
  headers.set('Content-Type', object.httpMetadata?.contentType || mimeForKey(key));
  headers.set('Content-Length', String(object.size));
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Access-Control-Allow-Origin', '*');
  if (c.req.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(object.body, { status: 200, headers });
});

publicRoutes.on(['GET', 'HEAD'], '/feeds/:name', async (c) => {
  const name = c.req.param('name');
  const kind = FEED_ALIASES[name];
  if (!kind) throw notFound('المغذّى المطلوب غير موجود.');
  const base = getPublicBaseUrl(c.env, c.req.url);
  const cacheKey = `${base}|${kind}`;
  let feed = getCachedFeed(cacheKey);

  if (!feed) {
    const [{ settings }, apps] = await Promise.all([getSettings(c.env), loadFeedApps(c.env, base)]);
    const generatedAt = nowIso();
    const built = buildFeedBody(kind, { baseUrl: base, generatedAt, settings, apps });
    feed = { body: built.body, generatedAt, expiresAt: 0 };
    setCachedFeed(cacheKey, feed);
  }

  const body = feed.body;
  c.header('Content-Type', 'application/json; charset=utf-8');
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  c.header('Access-Control-Allow-Origin', '*');
  if (c.req.method === 'HEAD') {
    c.header('Content-Length', String(new TextEncoder().encode(body).byteLength));
    return c.body(null);
  }
  return c.body(body);
});
