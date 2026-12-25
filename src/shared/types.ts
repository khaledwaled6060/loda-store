export type AppStatus = 'draft' | 'published' | 'archived';
export type VersionStatus = 'draft' | 'published' | 'archived';

export const ALTSTORE_CATEGORIES = [
  'developer',
  'entertainment',
  'games',
  'lifestyle',
  'other',
  'photo-video',
  'social',
  'utilities',
] as const;

export type AltstoreCategory = (typeof ALTSTORE_CATEGORIES)[number];

export interface CategoryRef {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
}

export interface CategoryDto extends CategoryRef {
  sortOrder: number;
  appCount?: number;
  createdAt?: string;
}

export interface ScreenshotDto {
  id: string;
  url: string;
  caption: string;
  width: number | null;
  height: number | null;
  sortOrder: number;
}

export interface PublicVersionDto {
  id: string;
  version: string;
  build: string;
  minOs: string | null;
  sizeBytes: number;
  sha256: string;
  changelog: string;
  downloadCount: number;
  publishedAt: string | null;
  createdAt: string;
  downloadPath: string;
}

export interface PublicAppSummary {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  bundleId: string;
  developerName: string;
  subtitle: string;
  iconUrl: string | null;
  tintColor: string;
  category: CategoryRef | null;
  version: string;
  build: string;
  minOs: string | null;
  sizeBytes: number;
  featured: boolean;
  downloadCount: number;
  versionCount: number;
  updatedAt: string;
  publishedAt: string | null;
  downloadPath: string;
}

export interface PublicAppDetail extends PublicAppSummary {
  description: string;
  sourceUrl: string | null;
  licenseNote: string;
  createdAt: string;
  screenshots: ScreenshotDto[];
  versions: PublicVersionDto[];
}

export interface PublicAppListResponse {
  items: PublicAppSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AppCategorySummary {
  slug: string;
  nameAr: string;
  nameEn: string;
  count: number;
}

export interface SiteSettings {
  siteName: string;
  siteNameEn: string;
  tagline: string;
  description: string;
  heroEyebrow: string;
  legalNotice: string;
  compatibilityNotice: string;
  sourcePolicy: string;
  contactUrl: string;
}

export interface FeedUrls {
  altstore: string;
  feather: string;
  master: string;
}

export interface PublicMeta extends SiteSettings {
  publicUrl: string;
  updatedAt: string | null;
  stats: {
    apps: number;
    versions: number;
    downloads: number;
  };
  categories: AppCategorySummary[];
  feeds: FeedUrls;
}

export type AdminRole = 'owner' | 'editor' | 'viewer';

export type UserAppStatus = 'pending' | 'signed' | 'installed';

export interface UserAppDto {
  id: string;
  userId: string;
  appId: string | null;
  appSlug: string | null;
  appName: string | null;
  sourceUrl: string | null;
  status: UserAppStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser {
  id: string;
  email: string;
  role: AdminRole;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface SetupStatus {
  needsSetup: boolean;
  setupEnabled: boolean;
}

export interface AdminSessionResponse {
  admin: AdminUser;
}

export interface AdminVersionDto extends PublicVersionDto {
  appId: string;
  status: VersionStatus;
  updatedAt: string;
  fileName: string;
}

export interface AdminScreenshotDto extends ScreenshotDto {
  appId: string;
  r2Key: string;
}

export interface AdminAppSummary {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  bundleId: string;
  developerName: string;
  subtitle: string;
  description: string;
  iconUrl: string | null;
  iconKey: string | null;
  tintColor: string;
  categoryId: string | null;
  category: CategoryRef | null;
  status: AppStatus;
  featured: boolean;
  featuredRank: number;
  version: string;
  build: string;
  minOs: string | null;
  sizeBytes: number;
  downloadCount: number;
  versionCount: number;
  publishedVersionCount: number;
  draftVersionCount: number;
  sourceUrl: string | null;
  licenseNote: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface AdminAppDetail extends AdminAppSummary {
  versions: AdminVersionDto[];
  screenshots: AdminScreenshotDto[];
}

export interface AdminUploadDto {
  id: string;
  appId: string | null;
  replaceVersionId: string | null;
  versionId: string | null;
  fileName: string;
  totalSize: number;
  partSize: number;
  partsCount: number;
  sha256: string;
  status: 'uploading' | 'completed' | 'failed' | 'aborted';
  error: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface CreateUploadInput {
  appId?: string;
  replaceVersionId?: string;
  version?: string;
  build?: string;
  minOs?: string | null;
  changelog?: string;
  fileName: string;
  totalSize: number;
  sha256: string;
  publish?: boolean;
}

export interface CreateUploadResponse {
  id: string;
  partSize: number;
  totalSize: number;
  partsCount: number;
}

export interface UploadCompleteResponse {
  version: AdminVersionDto;
  appId: string;
}

export interface AnalyticsResponse {
  rangeDays: number;
  totals: {
    apps: number;
    publishedApps: number;
    draftApps: number;
    versions: number;
    downloads: number;
    periodDownloads: number;
    downloadsToday: number;
  };
  daily: { date: string; downloads: number }[];
  topApps: {
    id: string;
    name: string;
    slug: string;
    iconUrl: string | null;
    downloads: number;
    periodDownloads: number;
  }[];
  topVersions: {
    versionId: string;
    appName: string;
    version: string;
    downloads: number;
  }[];
  countries: { country: string; downloads: number }[];
  recent: {
    id: string;
    appName: string;
    slug: string;
    version: string;
    createdAt: string;
    country: string | null;
  }[];
}

export interface SystemInfo {
  workerVersion: string;
  environment: string;
  publicUrl: string;
  checks: {
    database: boolean;
    storage: boolean;
  };
  storage: {
    provider: string;
    bucket: string;
    cdnDomain: string | null;
  };
  database: {
    provider: string;
    name: string;
  };
  backupSchedule: string;
  setupComplete: boolean;
}

export interface BackupEntry {
  key: string;
  filename: string;
  size: number;
  uploadedAt: string;
}

export interface AuditEntry {
  id: string;
  adminEmail: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  details: string | null;
  createdAt: string;
}

export interface ApiErrorBody {
  error: string;
  message: string;
  details?: string[];
}
