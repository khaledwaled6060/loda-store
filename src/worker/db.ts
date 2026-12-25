import type { Context } from 'hono';
import {
  DEFAULT_SETTINGS,
  FEED_PATHS,
} from '../shared/constants';
import { scoreSearchApp, tokenize } from '../shared/search';
import type {
  AdminAppDetail,
  AdminAppSummary,
  AdminScreenshotDto,
  AdminVersionDto,
  AppCategorySummary,
  AppStatus,
  CategoryDto,
  CategoryRef,
  PublicAppDetail,
  PublicAppListResponse,
  PublicAppSummary,
  PublicMeta,
  PublicVersionDto,
  ScreenshotDto,
  SiteSettings,
  VersionStatus,
} from '../shared/types';
import type { AppEnv, Env } from './env';
import { nowIso, newId } from './http';

export interface AppRow {
  id: string;
  slug: string;
  name: string;
  name_en: string;
  bundle_id: string;
  developer_name: string;
  subtitle: string;
  description: string;
  icon_key: string | null;
  tint_color: string;
  category_id: string | null;
  status: AppStatus;
  featured: number;
  featured_rank: number;
  version: string | null;
  build: string;
  min_os: string | null;
  size_bytes: number | null;
  download_count: number;
  source_url: string | null;
  license_note: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  category_slug?: string | null;
  category_name_ar?: string | null;
  category_name_en?: string | null;
  version_count?: number;
  published_version_count?: number;
  draft_version_count?: number;
}

export interface VersionRow {
  id: string;
  app_id: string;
  version: string;
  build: string;
  min_os: string | null;
  size_bytes: number;
  sha256: string;
  r2_key: string;
  file_name: string;
  changelog: string;
  status: VersionStatus;
  download_count: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface ScreenshotRow {
  id: string;
  app_id: string;
  r2_key: string;
  caption: string;
  width: number | null;
  height: number | null;
  sort_order: number;
  created_at: string;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  app_count?: number;
}

export function getPublicBaseUrl(env: Env, requestUrl: string): string {
  const configured = env.LODA_PUBLIC_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
      }
    } catch {
      // تجاهل العنوان غير الصالح واستخدم أصل الطلب.
    }
  }
  return new URL(requestUrl).origin;
}

export function baseUrlFromContext(c: Context<AppEnv>): string {
  return getPublicBaseUrl(c.env, c.req.url);
}

export function mediaUrl(base: string, key: string | null | undefined): string | null {
  if (!key) return null;
  return `${base}/media/${key.split('/').map(encodeURIComponent).join('/')}`;
}

export function versionDownloadPath(slug: string, version: string, build: string): string {
  const query = build ? `?b=${encodeURIComponent(build)}` : '';
  return `/d/${encodeURIComponent(slug)}/${encodeURIComponent(version)}${query}`;
}

export function versionDownloadUrl(base: string, slug: string, version: string, build: string): string {
  return `${base}${versionDownloadPath(slug, version, build)}`;
}

export function feedUrls(base: string): PublicMeta['feeds'] {
  return {
    altstore: `${base}${FEED_PATHS.altstore}`,
    feather: `${base}${FEED_PATHS.feather}`,
    master: `${base}${FEED_PATHS.master}`,
  };
}

export async function getSettings(
  env: Env,
): Promise<{ settings: SiteSettings; updatedAt: string | null }> {
  const result = await env.DB.prepare('SELECT key, value, updated_at FROM settings').all<{
    key: string;
    value: string;
    updated_at: string;
  }>();
  const settings: SiteSettings = { ...DEFAULT_SETTINGS };
  let updatedAt: string | null = null;
  for (const row of result.results ?? []) {
    if (row.key in settings) {
      (settings as unknown as Record<string, string>)[row.key] = row.value;
    }
    if (!updatedAt || row.updated_at > updatedAt) updatedAt = row.updated_at;
  }
  return { settings, updatedAt };
}

export function categoryRefFromAppRow(row: AppRow): CategoryRef | null {
  if (!row.category_slug) return null;
  return {
    id: row.category_id ?? row.category_slug,
    slug: row.category_slug,
    nameAr: row.category_name_ar ?? row.category_slug,
    nameEn: row.category_name_en ?? '',
  };
}

export function mapPublicSummary(row: AppRow, base: string): PublicAppSummary {
  const version = row.version ?? '';
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    nameEn: row.name_en,
    bundleId: row.bundle_id,
    developerName: row.developer_name,
    subtitle: row.subtitle,
    iconUrl: mediaUrl(base, row.icon_key),
    tintColor: row.tint_color,
    category: categoryRefFromAppRow(row),
    version,
    build: row.build ?? '',
    minOs: row.min_os,
    sizeBytes: row.size_bytes ?? 0,
    featured: Boolean(row.featured),
    downloadCount: Number(row.download_count ?? 0),
    versionCount: Number(row.version_count ?? 0),
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    downloadPath: version ? versionDownloadPath(row.slug, version, row.build ?? '') : '',
  };
}

export function mapPublicVersion(row: VersionRow, slug: string): PublicVersionDto {
  return {
    id: row.id,
    version: row.version,
    build: row.build ?? '',
    minOs: row.min_os,
    sizeBytes: Number(row.size_bytes),
    sha256: row.sha256,
    changelog: row.changelog,
    downloadCount: Number(row.download_count ?? 0),
    publishedAt: row.published_at,
    createdAt: row.created_at,
    downloadPath: versionDownloadPath(slug, row.version, row.build ?? ''),
  };
}

export function mapScreenshot(row: ScreenshotRow, base: string): ScreenshotDto {
  return {
    id: row.id,
    url: mediaUrl(base, row.r2_key) ?? '',
    caption: row.caption,
    width: row.width,
    height: row.height,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

export function mapAdminVersion(row: VersionRow, slug: string): AdminVersionDto {
  return {
    ...mapPublicVersion(row, slug),
    appId: row.app_id,
    status: row.status,
    updatedAt: row.updated_at,
    fileName: row.file_name,
  };
}

export function mapAdminScreenshot(row: ScreenshotRow, base: string): AdminScreenshotDto {
  return {
    ...mapScreenshot(row, base),
    appId: row.app_id,
    r2Key: row.r2_key,
  };
}

export function mapAdminSummary(row: AppRow, base: string): AdminAppSummary {
  return {
    ...mapPublicSummary(row, base),
    description: row.description,
    iconKey: row.icon_key,
    categoryId: row.category_id,
    status: row.status,
    featuredRank: Number(row.featured_rank ?? 0),
    publishedVersionCount: Number(row.published_version_count ?? 0),
    draftVersionCount: Number(row.draft_version_count ?? 0),
    sourceUrl: row.source_url,
    licenseNote: row.license_note,
    createdAt: row.created_at,
  };
}

export function mapCategory(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    slug: row.slug,
    nameAr: row.name_ar,
    nameEn: row.name_en,
    sortOrder: Number(row.sort_order ?? 0),
    appCount: row.app_count !== undefined ? Number(row.app_count) : undefined,
    createdAt: row.created_at,
  };
}

const ADMIN_APP_SELECT = `
  SELECT a.*, c.slug AS category_slug, c.name_ar AS category_name_ar, c.name_en AS category_name_en,
    (SELECT COUNT(*) FROM versions v WHERE v.app_id = a.id) AS version_count,
    (SELECT COUNT(*) FROM versions v WHERE v.app_id = a.id AND v.status = 'published') AS published_version_count,
    (SELECT COUNT(*) FROM versions v WHERE v.app_id = a.id AND v.status = 'draft') AS draft_version_count
  FROM apps a LEFT JOIN categories c ON c.id = a.category_id
`;

const PUBLIC_APP_SELECT = `
  SELECT a.*, c.slug AS category_slug, c.name_ar AS category_name_ar, c.name_en AS category_name_en,
    (SELECT COUNT(*) FROM versions v WHERE v.app_id = a.id AND v.status = 'published') AS version_count
  FROM apps a LEFT JOIN categories c ON c.id = a.category_id
  WHERE a.status = 'published' AND a.version IS NOT NULL
`;

export interface PublicListOptions {
  q?: string;
  category?: string;
  featuredOnly?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
}

function compareDateDesc(a: string | null | undefined, b: string | null | undefined): number {
  return String(b ?? '').localeCompare(String(a ?? ''));
}

function sortPublicEntries(
  entries: { row: AppRow; item: PublicAppSummary; score: number }[],
  sort: string,
): void {
  entries.sort((left, right) => {
    if (left.score !== right.score) return right.score - left.score;
    let comparison = 0;
    switch (sort) {
      case 'newest':
        comparison = compareDateDesc(left.item.publishedAt ?? left.item.updatedAt, right.item.publishedAt ?? right.item.updatedAt);
        break;
      case 'name':
        comparison = left.item.name.localeCompare(right.item.name, 'ar');
        break;
      case 'downloads':
        comparison = right.item.downloadCount - left.item.downloadCount;
        break;
      case 'versions':
        comparison = right.item.versionCount - left.item.versionCount;
        break;
      default:
        comparison =
          Number(right.item.featured) - Number(left.item.featured) ||
          Number(left.row.featured_rank ?? 0) - Number(right.row.featured_rank ?? 0) ||
          compareDateDesc(left.item.publishedAt ?? left.item.updatedAt, right.item.publishedAt ?? right.item.updatedAt);
    }
    if (comparison !== 0) return comparison;
    return left.item.name.localeCompare(right.item.name, 'ar');
  });
}

export async function listPublicApps(
  env: Env,
  base: string,
  options: PublicListOptions = {},
): Promise<PublicAppListResponse> {
  const result = await env.DB.prepare(PUBLIC_APP_SELECT).all<AppRow>();
  const tokens = tokenize(options.q ?? '');
  const categoryFilter = (options.category ?? '').trim();
  let entries: { row: AppRow; item: PublicAppSummary; score: number }[] = [];

  for (const row of result.results ?? []) {
    if (categoryFilter && categoryFilter !== 'all' && row.category_slug !== categoryFilter) continue;
    if (options.featuredOnly && !row.featured) continue;
    let score = 0;
    if (tokens.length > 0) {
      score = scoreSearchApp(
        {
          name: row.name,
          nameEn: row.name_en,
          developerName: row.developer_name,
          subtitle: row.subtitle,
          description: row.description,
          bundleId: row.bundle_id,
          categoryNameAr: row.category_name_ar,
          categoryNameEn: row.category_name_en,
        },
        tokens,
      );
      if (score === 0) continue;
    }
    entries.push({ row, item: mapPublicSummary(row, base), score });
  }

  sortPublicEntries(entries, options.sort ?? (tokens.length > 0 ? 'featured' : 'featured'));

  const pageSize = Math.min(Math.max(Math.trunc(options.pageSize ?? 24) || 24, 1), 48);
  const page = Math.max(Math.trunc(options.page ?? 1) || 1, 1);
  const total = entries.length;
  const totalPages = Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  return {
    items: entries.slice(start, start + pageSize).map((entry) => entry.item),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getPublicApp(
  env: Env,
  base: string,
  slug: string,
): Promise<PublicAppDetail | null> {
  const row = await env.DB.prepare(
    `${PUBLIC_APP_SELECT} AND a.slug = ?`,
  )
    .bind(slug)
    .first<AppRow>();
  if (!row) return null;

  const versionResult = await env.DB.prepare(
    `SELECT * FROM versions WHERE app_id = ? AND status = 'published'
     ORDER BY published_at DESC, created_at DESC`,
  )
    .bind(row.id)
    .all<VersionRow>();
  const versionRows = versionResult.results ?? [];
  if (versionRows.length === 0) return null;

  const latest = versionRows[0];
  const summary = mapPublicSummary(
    {
      ...row,
      version: latest.version,
      build: latest.build,
      min_os: latest.min_os,
      size_bytes: latest.size_bytes,
      version_count: versionRows.length,
    },
    base,
  );

  const shotsResult = await env.DB.prepare(
    'SELECT * FROM screenshots WHERE app_id = ? ORDER BY sort_order ASC, created_at ASC',
  )
    .bind(row.id)
    .all<ScreenshotRow>();

  return {
    ...summary,
    description: row.description,
    sourceUrl: row.source_url,
    licenseNote: row.license_note,
    createdAt: row.created_at,
    screenshots: (shotsResult.results ?? []).map((shot) => mapScreenshot(shot, base)),
    versions: versionRows.map((version) => mapPublicVersion(version, row.slug)),
  };
}

export async function listCategories(
  env: Env,
  mode: 'public' | 'admin' = 'public',
): Promise<CategoryDto[]> {
  const publicFilter = mode === 'public' ? "AND a.status = 'published' AND a.version IS NOT NULL" : '';
  const result = await env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM apps a WHERE a.category_id = c.id ${publicFilter}) AS app_count
     FROM categories c ORDER BY c.sort_order ASC, c.name_ar ASC`,
  ).all<CategoryRow>();
  return (result.results ?? []).map(mapCategory);
}

export async function listPublicCategories(env: Env): Promise<AppCategorySummary[]> {
  const categories = await listCategories(env, 'public');
  return categories
    .filter((category) => (category.appCount ?? 0) > 0)
    .map((category) => ({
      slug: category.slug,
      nameAr: category.nameAr,
      nameEn: category.nameEn,
      count: category.appCount ?? 0,
    }));
}

export async function getPublicMeta(env: Env, requestUrl: string): Promise<PublicMeta> {
  const base = getPublicBaseUrl(env, requestUrl);
  const [{ settings, updatedAt }, categories, statsResult] = await Promise.all([
    getSettings(env),
    listPublicCategories(env),
    env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM apps WHERE status = 'published' AND version IS NOT NULL) AS apps,
        (SELECT COUNT(*) FROM versions v JOIN apps a ON a.id = v.app_id WHERE v.status = 'published' AND a.status = 'published' AND a.version IS NOT NULL) AS versions,
        (SELECT COALESCE(SUM(download_count), 0) FROM apps) AS downloads`,
    ).first<{ apps: number; versions: number; downloads: number }>(),
  ]);
  return {
    ...settings,
    publicUrl: base,
    updatedAt,
    stats: {
      apps: Number(statsResult?.apps ?? 0),
      versions: Number(statsResult?.versions ?? 0),
      downloads: Number(statsResult?.downloads ?? 0),
    },
    categories,
    feeds: feedUrls(base),
  };
}

export async function refreshAppLatest(env: Env, appId: string): Promise<void> {
  const app = await env.DB.prepare('SELECT status FROM apps WHERE id = ?')
    .bind(appId)
    .first<{ status: AppStatus }>();
  if (!app) return;
  const latest = await env.DB.prepare(
    `SELECT * FROM versions WHERE app_id = ? AND status = 'published'
     ORDER BY published_at DESC, created_at DESC LIMIT 1`,
  )
    .bind(appId)
    .first<VersionRow>();
  const now = nowIso();
  if (latest) {
    await env.DB.prepare(
      `UPDATE apps SET version = ?, build = ?, min_os = ?, size_bytes = ?, updated_at = ? WHERE id = ?`,
    )
      .bind(latest.version, latest.build, latest.min_os, latest.size_bytes, now, appId)
      .run();
  } else {
    const status = app.status === 'published' ? 'draft' : app.status;
    await env.DB.prepare(
      `UPDATE apps SET version = NULL, build = '', min_os = NULL, size_bytes = NULL, status = ?, updated_at = ? WHERE id = ?`,
    )
      .bind(status, now, appId)
      .run();
  }
}

export async function getAdminApp(
  env: Env,
  base: string,
  appId: string,
): Promise<AdminAppDetail | null> {
  const row = await env.DB.prepare(`${ADMIN_APP_SELECT} WHERE a.id = ?`)
    .bind(appId)
    .first<AppRow>();
  if (!row) return null;
  const [versionsResult, shotsResult] = await Promise.all([
    env.DB.prepare('SELECT * FROM versions WHERE app_id = ? ORDER BY created_at DESC').bind(appId).all<VersionRow>(),
    env.DB.prepare('SELECT * FROM screenshots WHERE app_id = ? ORDER BY sort_order ASC, created_at ASC').bind(appId).all<ScreenshotRow>(),
  ]);
  return {
    ...mapAdminSummary(row, base),
    versions: (versionsResult.results ?? []).map((version) => mapAdminVersion(version, row.slug)),
    screenshots: (shotsResult.results ?? []).map((shot) => mapAdminScreenshot(shot, base)),
  };
}

export async function listAdminApps(env: Env, base: string): Promise<AdminAppSummary[]> {
  const result = await env.DB.prepare(`${ADMIN_APP_SELECT} ORDER BY a.updated_at DESC, a.name ASC`).all<AppRow>();
  return (result.results ?? []).map((row) => mapAdminSummary(row, base));
}

export async function getAdminAppRow(env: Env, appId: string): Promise<AppRow | null> {
  return env.DB.prepare(`${ADMIN_APP_SELECT} WHERE a.id = ?`).bind(appId).first<AppRow>();
}

export async function logAudit(
  env: Env,
  adminId: string | null,
  action: string,
  entityType?: string | null,
  entityId?: string | null,
  details?: unknown,
): Promise<void> {
  try {
    await env.DB.prepare(
      `INSERT INTO audit_log (id, admin_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        newId(),
        adminId,
        action,
        entityType ?? null,
        entityId ?? null,
        details === undefined ? null : typeof details === 'string' ? details : JSON.stringify(details),
        nowIso(),
      )
      .run();
  } catch (error) {
    console.error('audit log failed', error);
  }
}

export interface FeedVersionData {
  id: string;
  version: string;
  build: string;
  minOs: string | null;
  sizeBytes: number;
  sha256: string;
  changelog: string;
  publishedAt: string | null;
  createdAt: string;
  downloadUrl: string;
}

export interface FeedAppData {
  slug: string;
  name: string;
  nameEn: string;
  bundleId: string;
  developerName: string;
  subtitle: string;
  description: string;
  iconUrl: string;
  tintColor: string;
  categorySlug: string;
  categoryNameAr: string;
  categoryNameEn: string;
  licenseNote: string;
  sourceUrl: string | null;
  featured: boolean;
  featuredRank: number;
  downloads: number;
  screenshots: string[];
  versions: FeedVersionData[];
}

export async function loadFeedApps(env: Env, base: string): Promise<FeedAppData[]> {
  const appsResult = await env.DB.prepare(`${PUBLIC_APP_SELECT} ORDER BY a.featured DESC, a.featured_rank ASC, a.name ASC`).all<AppRow>();
  const appRows = appsResult.results ?? [];
  if (appRows.length === 0) return [];

  const [versionsResult, shotsResult] = await Promise.all([
    env.DB.prepare(
      `SELECT v.* FROM versions v JOIN apps a ON a.id = v.app_id
       WHERE v.status = 'published' AND a.status = 'published' AND a.version IS NOT NULL
       ORDER BY v.published_at DESC, v.created_at DESC`,
    ).all<VersionRow>(),
    env.DB.prepare(
      `SELECT s.* FROM screenshots s JOIN apps a ON a.id = s.app_id
       WHERE a.status = 'published' AND a.version IS NOT NULL
       ORDER BY s.app_id, s.sort_order ASC, s.created_at ASC`,
    ).all<ScreenshotRow>(),
  ]);

  const versionsByApp = new Map<string, VersionRow[]>();
  for (const version of versionsResult.results ?? []) {
    const list = versionsByApp.get(version.app_id) ?? [];
    list.push(version);
    versionsByApp.set(version.app_id, list);
  }
  const shotsByApp = new Map<string, string[]>();
  for (const shot of shotsResult.results ?? []) {
    if (!shot.r2_key) continue;
    const list = shotsByApp.get(shot.app_id) ?? [];
    list.push(mediaUrl(base, shot.r2_key) ?? '');
    shotsByApp.set(shot.app_id, list);
  }

  const feedApps: FeedAppData[] = [];
  for (const app of appRows) {
    const versionRows = versionsByApp.get(app.id) ?? [];
    if (versionRows.length === 0) continue;
    feedApps.push({
      slug: app.slug,
      name: app.name,
      nameEn: app.name_en,
      bundleId: app.bundle_id,
      developerName: app.developer_name || 'غير محدد',
      subtitle: app.subtitle,
      description: app.description,
      iconUrl: mediaUrl(base, app.icon_key) ?? `${base}/assets/loda-icon.png`,
      tintColor: app.tint_color || '#F5B942',
      categorySlug: app.category_slug ?? 'other',
      categoryNameAr: app.category_name_ar ?? 'أخرى',
      categoryNameEn: app.category_name_en ?? 'Other',
      licenseNote: app.license_note,
      sourceUrl: app.source_url,
      featured: Boolean(app.featured),
      featuredRank: Number(app.featured_rank ?? 0),
      downloads: Number(app.download_count ?? 0),
      screenshots: shotsByApp.get(app.id) ?? [],
      versions: versionRows.map((version) => ({
        id: version.id,
        version: version.version,
        build: version.build ?? '',
        minOs: version.min_os,
        sizeBytes: Number(version.size_bytes),
        sha256: version.sha256,
        changelog: version.changelog,
        publishedAt: version.published_at,
        createdAt: version.created_at,
        downloadUrl: versionDownloadUrl(base, app.slug, version.version, version.build ?? ''),
      })),
    });
  }
  return feedApps;
}
