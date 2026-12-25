import { FEED_PATHS } from '../shared/constants';
import { ALTSTORE_CATEGORIES } from '../shared/types';
import { toDateOnly } from '../shared/format';
import type { SiteSettings } from '../shared/types';
import type { FeedAppData } from './db';

const STANDARD_CATEGORIES = new Set<string>(ALTSTORE_CATEGORIES);

export interface FeedInput {
  baseUrl: string;
  generatedAt: string;
  settings: SiteSettings;
  apps: FeedAppData[];
}

function standardCategory(slug: string): string {
  return STANDARD_CATEGORIES.has(slug) ? slug : 'other';
}

export function buildAltstoreFeed(input: FeedInput): Record<string, unknown> {
  const { baseUrl, settings, apps } = input;
  const feedUrl = `${baseUrl}${FEED_PATHS.altstore}`;
  const featured = apps
    .filter((app) => app.featured && app.versions.length > 0)
    .sort((a, b) => a.featuredRank - b.featuredRank || a.name.localeCompare(b.name, 'ar'))
    .map((app) => app.bundleId);

  return {
    name: settings.siteName,
    subtitle: settings.tagline || settings.siteName,
    description: settings.description || settings.tagline || settings.siteName,
    identifier: 'app.loda.catalog',
    sourceURL: feedUrl,
    website: `${baseUrl}/`,
    iconURL: `${baseUrl}/assets/loda-icon.png`,
    headerURL: `${baseUrl}/assets/loda-header.png`,
    tintColor: '#F5B942',
    nsfw: false,
    featuredApps: featured,
    apps: apps
      .filter((app) => app.versions.length > 0)
      .map((app) => {
        const latest = app.versions[0];
        return {
          name: app.name,
          bundleIdentifier: app.bundleId,
          developerName: app.developerName,
          subtitle: app.subtitle || app.nameEn || app.name,
          localizedDescription: app.description || app.subtitle || app.name,
          iconURL: app.iconUrl,
          tintColor: app.tintColor,
          category: standardCategory(app.categorySlug),
          version: latest.version,
          versionDate: toDateOnly(latest.publishedAt ?? latest.createdAt),
          downloadURL: latest.downloadUrl,
          size: latest.sizeBytes,
          sha256: latest.sha256,
          versions: app.versions.map((version) => {
            const entry: Record<string, unknown> = {
              version: version.version,
              buildVersion: version.build || version.version,
              date: toDateOnly(version.publishedAt ?? version.createdAt),
              localizedDescription: version.changelog || 'إصدار جديد.',
              downloadURL: version.downloadUrl,
              size: version.sizeBytes,
              sha256: version.sha256,
            };
            if (version.minOs) entry.minOSVersion = version.minOs;
            return entry;
          }),
          appPermissions: { entitlements: [], privacy: {} },
        };
      }),
    news: [],
  };
}

export function buildFeatherFeed(input: FeedInput): Record<string, unknown> {
  const { baseUrl, generatedAt, settings, apps } = input;
  return {
    format: 'loda-feather-esign',
    formatVersion: '1.0.0',
    repoName: settings.siteName,
    repoIdentifier: 'app.loda.catalog',
    updatedAt: generatedAt,
    sourceURL: `${baseUrl}${FEED_PATHS.feather}`,
    website: `${baseUrl}/`,
    iconURL: `${baseUrl}/assets/loda-icon.png`,
    apps: apps
      .filter((app) => app.versions.length > 0)
      .map((app) => {
        const latest = app.versions[0];
        return {
          name: app.name,
          bundleID: app.bundleId,
          version: latest.version,
          category: app.categorySlug,
          categoryAr: app.categoryNameAr,
          sizeBytes: latest.sizeBytes,
          sha256: latest.sha256,
          downloadURL: latest.downloadUrl,
          iconURL: app.iconUrl,
          changelogAr: latest.changelog || 'إصدار جديد.',
          signingNotesAr: settings.compatibilityNotice,
        };
      }),
  };
}

export function buildMasterFeed(input: FeedInput): Record<string, unknown> {
  const { baseUrl, generatedAt, settings, apps } = input;
  const totalVersions = apps.reduce((sum, app) => sum + app.versions.length, 0);
  const totalDownloads = apps.reduce((sum, app) => sum + app.downloads, 0);

  return {
    schemaVersion: '2.0.0',
    generatedAt,
    meta: {
      name: settings.siteName,
      nameEn: settings.siteNameEn,
      identifier: 'app.loda.catalog',
      subtitle: settings.tagline,
      description: settings.description,
      baseUrl,
      locale: 'ar',
      dir: 'rtl',
      tintColor: '#F5B942',
      iconUrl: `${baseUrl}/assets/loda-icon.png`,
      headerUrl: `${baseUrl}/assets/loda-header.png`,
      website: `${baseUrl}/`,
      updatedAt: generatedAt,
      certificateNoticeAr: settings.compatibilityNotice,
      disclaimerAr: settings.legalNotice,
      sourcePolicyAr: settings.sourcePolicy,
      stats: {
        apps: apps.length,
        versions: totalVersions,
        downloads: totalDownloads,
      },
    },
    feeds: {
      altstore: `${baseUrl}${FEED_PATHS.altstore}`,
      feather: `${baseUrl}${FEED_PATHS.feather}`,
      master: `${baseUrl}${FEED_PATHS.master}`,
    },
    apps: apps
      .filter((app) => app.versions.length > 0)
      .map((app) => {
        const latest = app.versions[0];
        return {
          slug: app.slug,
          name: app.name,
          nameEn: app.nameEn,
          bundleIdentifier: app.bundleId,
          developerName: app.developerName,
          subtitle: app.subtitle,
          localizedDescription: app.description,
          iconURL: app.iconUrl,
          tintColor: app.tintColor,
          category: app.categorySlug,
          categoryNameAr: app.categoryNameAr,
          categoryNameEn: app.categoryNameEn,
          featured: app.featured,
          screenshots: app.screenshots,
          version: latest.version,
          buildVersion: latest.build || latest.version,
          versionDate: toDateOnly(latest.publishedAt ?? latest.createdAt),
          size: latest.sizeBytes,
          sha256: latest.sha256,
          downloadURL: latest.downloadUrl,
          minOSVersion: latest.minOs,
          versionCount: app.versions.length,
          downloadCount: app.downloads,
          sourceUrl: app.sourceUrl,
          licenseNote: app.licenseNote,
          versions: app.versions.map((version) => ({
            id: version.id,
            version: version.version,
            buildVersion: version.build || version.version,
            date: toDateOnly(version.publishedAt ?? version.createdAt),
            localizedDescription: version.changelog,
            downloadURL: version.downloadUrl,
            size: version.sizeBytes,
            sha256: version.sha256,
            minOSVersion: version.minOs,
          })),
        };
      }),
  };
}

export function buildAllFeeds(input: FeedInput): {
  altstore: Record<string, unknown>;
  feather: Record<string, unknown>;
  master: Record<string, unknown>;
} {
  return {
    altstore: buildAltstoreFeed(input),
    feather: buildFeatherFeed(input),
    master: buildMasterFeed(input),
  };
}
