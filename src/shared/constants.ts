import type { SiteSettings } from './types';

export const WORKER_VERSION = '2.0.0';
export const SESSION_COOKIE = 'loda_session';
export const SESSION_DAYS = 7;
export const PBKDF2_ITERATIONS = 100_000;
export const UPLOAD_PART_SIZE = 8 * 1024 * 1024;
export const MAX_IPA_SIZE = 4 * 1024 * 1024 * 1024;
export const MAX_ICON_SIZE = 3 * 1024 * 1024;
export const MAX_SCREENSHOT_SIZE = 10 * 1024 * 1024;
export const MAX_SCREENSHOTS_PER_APP = 8;
export const MAX_BACKUP_FILES = 30;

export const FEED_PATHS = {
  altstore: '/feeds/altstore.json',
  feather: '/feeds/feather-esign.json',
  master: '/feeds/master.json',
} as const;

export const FEED_ALIASES: Record<string, keyof typeof FEED_PATHS> = {
  'altstore.json': 'altstore',
  'loda-altstore.json': 'altstore',
  'feather-esign.json': 'feather',
  'feather.json': 'feather',
  'loda-feather-esign.json': 'feather',
  'master.json': 'master',
  'loda-master.json': 'master',
};

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'Loda Store',
  siteNameEn: 'Loda',
  tagline: 'Authorized iOS apps, all in one refined place.',
  description:
    'Loda Store is a clean, English-first catalog for discovering and downloading authorized iOS apps, with ready-made sources for AltStore, SideStore, Feather, and ESign.',
  heroEyebrow: 'A curated home for authorized iOS apps',
  legalNotice:
    'Only apps with redistribution permission or explicit authorization from the rights holder are published on Loda Store. All app names and logos belong to their respective developers, and all rights are reserved by their owners.',
  compatibilityNotice:
    'Compatibility depends on your iOS version, signing certificate, and sideloading tool. Check the minimum OS requirement listed on each release; IPAs are signed locally on your device.',
  sourcePolicy:
    'Loda Store does not host pirated, cracked, or modified apps without permission and does not generate links to unauthorized sources. Any IPA that fails structural validation or infringes copyright is rejected. To report content or request removal, contact the store administrator.',
  contactUrl: '',
};

export const DEFAULT_CATEGORIES: {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
}[] = [
  { id: 'lifestyle', slug: 'lifestyle', nameAr: 'أسلوب حياة', nameEn: 'Lifestyle', sortOrder: 10 },
  { id: 'utilities', slug: 'utilities', nameAr: 'أدوات مساعدة', nameEn: 'Utilities', sortOrder: 20 },
  { id: 'photo-video', slug: 'photo-video', nameAr: 'صور وفيديو', nameEn: 'Photo & Video', sortOrder: 30 },
  { id: 'games', slug: 'games', nameAr: 'ألعاب', nameEn: 'Games', sortOrder: 40 },
  { id: 'social', slug: 'social', nameAr: 'تواصل اجتماعي', nameEn: 'Social', sortOrder: 50 },
  { id: 'developer', slug: 'developer', nameAr: 'أدوات المطوّرين', nameEn: 'Developer', sortOrder: 60 },
  { id: 'entertainment', slug: 'entertainment', nameAr: 'ترفيه', nameEn: 'Entertainment', sortOrder: 70 },
  { id: 'other', slug: 'other', nameAr: 'أخرى', nameEn: 'Other', sortOrder: 80 },
];

export const CATEGORY_COLORS: Record<string, string> = {
  lifestyle: '#3ccbb5',
  utilities: '#f5b942',
  'photo-video': '#ff8a6b',
  games: '#93d56b',
  social: '#b39cff',
  developer: '#7db5ff',
  entertainment: '#ff9db5',
  other: '#a8b3c3',
};

export function categoryColor(slug: string | undefined | null): string {
  if (!slug) return CATEGORY_COLORS.other;
  return CATEGORY_COLORS[slug] ?? '#d8b25c';
}
