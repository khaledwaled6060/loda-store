import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_SETTINGS, FEED_PATHS } from '../src/shared/constants';
import type { SiteSettings } from '../src/shared/types';
import {
  buildAllFeeds,
  buildAltstoreFeed,
  buildFeedBody,
  buildFeatherFeed,
  buildMasterFeed,
  FEED_CACHE_TTL_MS,
  getCachedFeed,
  invalidateFeeds,
  setCachedFeed,
  type FeedInput,
} from '../src/worker/feeds';
import type { FeedAppData } from '../src/worker/db';

const settings: SiteSettings = { ...DEFAULT_SETTINGS };

function makeVersion(overrides: Partial<FeedAppData['versions'][number]> = {}): FeedAppData['versions'][number] {
  return {
    id: 'ver-1',
    version: '1.2.0',
    build: '120',
    minOs: '16.0',
    sizeBytes: 12_000_000,
    sha256: 'a'.repeat(64),
    changelog: 'تحسينات وإصلاحات.',
    publishedAt: '2026-12-01T10:00:00.000Z',
    createdAt: '2026-12-01T09:00:00.000Z',
    downloadUrl: 'https://loda.example/d/demo/1.2.0',
    ...overrides,
  };
}

function makeApp(overrides: Partial<FeedAppData> = {}): FeedAppData {
  return {
    slug: 'demo',
    name: 'تطبيق تجريبي',
    nameEn: 'Demo App',
    bundleId: 'com.example.demo',
    developerName: 'مطوّر تجريبي',
    subtitle: 'وصف مختصر',
    description: 'وصف كامل للتطبيق التجريبي.',
    iconUrl: 'https://loda.example/media/icons/demo.png',
    tintColor: '#F5B942',
    categorySlug: 'utilities',
    categoryNameAr: 'أدوات مساعدة',
    categoryNameEn: 'Utilities',
    licenseNote: 'مفتوح المصدر برخصة MIT',
    sourceUrl: 'https://example.com/demo',
    featured: false,
    featuredRank: 0,
    downloads: 42,
    screenshots: ['https://loda.example/media/screenshots/1.png'],
    versions: [
      makeVersion(),
      makeVersion({ id: 'ver-2', version: '1.0.0', build: '100', publishedAt: '2026-11-01T10:00:00.000Z' }),
    ],
    ...overrides,
  };
}

const input = (apps: FeedAppData[]): FeedInput => ({
  baseUrl: 'https://loda.example',
  generatedAt: '2026-12-24T00:00:00.000Z',
  settings,
  apps,
});

describe('buildAltstoreFeed', () => {
  it('builds a valid source header and app entries', () => {
    const feed = buildAltstoreFeed(input([makeApp()]));
    assert.equal(feed.identifier, 'app.loda.catalog');
    assert.equal(feed.name, settings.siteName);
    assert.equal(feed.sourceURL, `https://loda.example${FEED_PATHS.altstore}`);
    assert.equal(feed.iconURL, 'https://loda.example/assets/loda-icon.png');
    assert.equal(feed.headerURL, 'https://loda.example/assets/loda-header.png');
    assert.equal(feed.nsfw, false);

    const apps = feed.apps as Record<string, unknown>[];
    assert.equal(apps.length, 1);
    assert.equal(apps[0].bundleIdentifier, 'com.example.demo');
    assert.equal(apps[0].version, '1.2.0');
    assert.equal(apps[0].category, 'utilities');
    assert.equal(apps[0].downloadURL, 'https://loda.example/d/demo/1.2.0');
    assert.equal(apps[0].versionDate, '2026-12-01');

    const versions = apps[0].versions as Record<string, unknown>[];
    assert.equal(versions.length, 2);
    assert.equal(versions[0].minOSVersion, '16.0');
    assert.equal(versions[1].version, '1.0.0');
  });

  it('maps custom category slugs to the standard "other" category', () => {
    const feed = buildAltstoreFeed(input([makeApp({ categorySlug: 'productivity' })]));
    const apps = feed.apps as Record<string, unknown>[];
    assert.equal(apps[0].category, 'other');
  });

  it('omits apps without versions and orders featured apps by rank', () => {
    const apps = [
      makeApp({ slug: 'empty', bundleId: 'com.example.empty', versions: [] }),
      makeApp({ slug: 'second', bundleId: 'com.example.second', name: 'الثاني', featured: true, featuredRank: 20 }),
      makeApp({ slug: 'first', bundleId: 'com.example.first', name: 'الأول', featured: true, featuredRank: 5 }),
      makeApp({ slug: 'plain', bundleId: 'com.example.plain', name: 'العادي' }),
    ];
    const feed = buildAltstoreFeed(input(apps));
    const list = feed.apps as Record<string, unknown>[];
    assert.equal(list.length, 3);
    assert.deepEqual(feed.featuredApps, ['com.example.first', 'com.example.second']);
  });
});

describe('buildFeatherFeed', () => {
  it('uses the latest version for each app and includes Arabic notes', () => {
    const feed = buildFeatherFeed(input([makeApp(), makeApp({ slug: 'empty', versions: [] })]));
    assert.equal(feed.format, 'loda-feather-esign');
    assert.equal(feed.updatedAt, '2026-12-24T00:00:00.000Z');
    assert.equal(feed.sourceURL, `https://loda.example${FEED_PATHS.feather}`);
    assert.equal(feed.signingNotesAr, undefined);
    const apps = feed.apps as Record<string, unknown>[];
    assert.equal(apps.length, 1);
    assert.equal(apps[0].bundleID, 'com.example.demo');
    assert.equal(apps[0].version, '1.2.0');
    assert.equal(apps[0].categoryAr, 'أدوات مساعدة');
    assert.equal(apps[0].signingNotesAr, settings.compatibilityNotice);
    assert.equal(apps[0].downloadURL, 'https://loda.example/d/demo/1.2.0');
  });
});

describe('buildMasterFeed', () => {
  it('aggregates catalog stats and feed links without touching unpublished data', () => {
    const feed = buildMasterFeed(
      input([
        makeApp(),
        makeApp({ slug: 'second', bundleId: 'com.example.second', downloads: 8, versions: [makeVersion({ id: 'v3' })] }),
        makeApp({ slug: 'empty', bundleId: 'com.example.empty', versions: [] }),
      ]),
    );
    assert.equal(feed.schemaVersion, '2.0.0');
    assert.equal(feed.generatedAt, '2026-12-24T00:00:00.000Z');

    const meta = feed.meta as Record<string, unknown>;
    assert.equal(meta.locale, 'ar');
    assert.equal(meta.dir, 'rtl');
    assert.equal(meta.sourcePolicyAr, settings.sourcePolicy);
    assert.deepEqual(meta.stats, { apps: 3, versions: 3, downloads: 92 });
    assert.deepEqual(feed.feeds, {
      altstore: `https://loda.example${FEED_PATHS.altstore}`,
      feather: `https://loda.example${FEED_PATHS.feather}`,
      master: `https://loda.example${FEED_PATHS.master}`,
    });

    const apps = feed.apps as Record<string, unknown>[];
    assert.equal(apps.length, 2);
    assert.equal(apps[0].licenseNote, 'مفتوح المصدر برخصة MIT');
    assert.equal(apps[0].versionCount, 2);
    assert.equal(apps[0].downloadCount, 42);
    const versions = apps[0].versions as Record<string, unknown>[];
    assert.equal(versions[0].version, '1.2.0');
    assert.equal(versions[0].buildVersion, '120');
    assert.equal(versions[0].minOSVersion, '16.0');
  });
});

describe('buildAllFeeds', () => {
  it('returns the three feeds for an empty catalog without throwing', () => {
    const feeds = buildAllFeeds(input([]));
    assert.deepEqual(Object.keys(feeds).sort(), ['altstore', 'feather', 'master']);
    assert.equal((feeds.altstore.apps as unknown[]).length, 0);
    assert.equal((feeds.feather.apps as unknown[]).length, 0);
    assert.equal((feeds.master.apps as unknown[]).length, 0);
    assert.deepEqual((feeds.master.meta as { stats: unknown }).stats, { apps: 0, versions: 0, downloads: 0 });
  });
});

describe('feed cache', () => {
  it('serves cached entries until TTL and expires them', () => {
    const key = 'https://cache.example|altstore';
    const now = 1_000_000;
    setCachedFeed(key, { body: '{"apps":[]}', generatedAt: 't1', expiresAt: 0 }, now);
    assert.equal(getCachedFeed(key, now + 1000)?.body, '{"apps":[]}');
    assert.equal(getCachedFeed(key, now + FEED_CACHE_TTL_MS - 1)?.body, '{"apps":[]}');
    assert.equal(getCachedFeed(key, now + FEED_CACHE_TTL_MS), null);
    invalidateFeeds();
  });

  it('invalidates entries by prefix and fully', () => {
    const a = 'https://cache.example|altstore';
    const b = 'https://cache.example|master';
    const c = 'https://other.example|altstore';
    setCachedFeed(a, { body: 'a', generatedAt: 't', expiresAt: 0 });
    setCachedFeed(b, { body: 'b', generatedAt: 't', expiresAt: 0 });
    setCachedFeed(c, { body: 'c', generatedAt: 't', expiresAt: 0 });
    invalidateFeeds('https://cache.example|');
    assert.equal(getCachedFeed(a), null);
    assert.equal(getCachedFeed(b), null);
    assert.equal(getCachedFeed(c)?.body, 'c');
    invalidateFeeds();
    assert.equal(getCachedFeed(c), null);
  });

  it('builds only the requested feed body', () => {
    const built = buildFeedBody('feather', input([makeApp()]));
    const parsed = JSON.parse(built.body) as Record<string, unknown>;
    assert.equal(parsed.format, 'loda-feather-esign');
    assert.equal(built.generatedAt, '2026-12-24T00:00:00.000Z');
    assert.equal((parsed.apps as unknown[]).length, 1);
  });
});
