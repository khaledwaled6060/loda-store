import type {
  AdminAppDetail,
  AdminAppSummary,
  AdminRole,
  AdminScreenshotDto,
  AdminSessionResponse,
  AdminUploadDto,
  AdminUser,
  AdminVersionDto,
  AnalyticsResponse,
  ApiErrorBody,
  AuditEntry,
  BackupEntry,
  CategoryDto,
  CreateUploadInput,
  CreateUploadResponse,
  PublicAppDetail,
  PublicAppListResponse,
  PublicMeta,
  SetupStatus,
  SiteSettings,
  SystemInfo,
  UploadCompleteResponse,
  UserAppDto,
  UserAppStatus,
} from '../shared/types';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: string[];

  constructor(message: string, status: number, code: string, details?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type QueryValue = string | number | boolean | null | undefined;

export function qs(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const body = init.body;
  const isRaw = body instanceof FormData || body instanceof ArrayBuffer || body instanceof Blob || body instanceof URLSearchParams;
  if (body !== undefined && body !== null && !isRaw) {
    headers.set('Content-Type', 'application/json');
  }
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers,
    });
  } catch {
    throw new ApiError('Could not connect to the server. Check your internet connection and try again.', 0, 'network_error');
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errorBody = (data ?? {}) as Partial<ApiErrorBody>;
    if (response.status === 401 && path.startsWith('/api/admin')) {
      window.dispatchEvent(new Event('loda:unauthorized'));
    }
    throw new ApiError(
      errorBody.message || `Could not complete the request (status ${response.status}).`,
      response.status,
      errorBody.error || 'http_error',
      errorBody.details,
    );
  }

  return data as T;
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

export interface UploadPartResult {
  partNumber: number;
  etag: string;
  size: number;
}

export const api = {
  /* ------------------------------ عام ------------------------------ */
  meta: () => request<PublicMeta>('/api/meta'),
  apps: (params: { q?: string; category?: string; sort?: string; featured?: boolean; page?: number; limit?: number }) =>
    request<PublicAppListResponse>(`/api/apps${qs({ ...params, featured: params.featured ? 1 : undefined })}`),
  app: (slug: string) => request<PublicAppDetail>(`/api/apps/${encodeURIComponent(slug)}`),
  health: () => request<{ ok: boolean; version: string; checks: { database: boolean; storage: boolean } }>('/api/health'),

  /* ------------------------------ المصادقة ------------------------------ */
  setupStatus: () => request<SetupStatus>('/api/setup/status'),
  setup: (body: { email: string; password: string; setupToken: string }) =>
    request<AdminSessionResponse>('/api/setup', { method: 'POST', body: jsonBody(body) }),
  login: (body: { email: string; password: string }) =>
    request<AdminSessionResponse>('/api/auth/login', { method: 'POST', body: jsonBody(body) }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<AdminSessionResponse>('/api/auth/me'),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/password', { method: 'POST', body: jsonBody(body) }),

  /* ------------------------------ التطبيقات ------------------------------ */
  adminApps: () => request<{ items: AdminAppSummary[] }>('/api/admin/apps'),
  adminApp: (id: string) => request<{ app: AdminAppDetail }>(`/api/admin/apps/${encodeURIComponent(id)}`),
  createApp: (body: Record<string, unknown>) =>
    request<{ app: AdminAppDetail }>('/api/admin/apps', { method: 'POST', body: jsonBody(body) }),
  updateApp: (id: string, body: Record<string, unknown>) =>
    request<{ app: AdminAppDetail }>(`/api/admin/apps/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: jsonBody(body),
    }),
  setAppStatus: (id: string, status: 'draft' | 'published' | 'archived') =>
    request<{ app: AdminAppDetail }>(`/api/admin/apps/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      body: jsonBody({ status }),
    }),
  deleteApp: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/apps/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* ------------------------------ الأصول ------------------------------ */
  uploadIcon: (appId: string, file: File) => {
    const form = new FormData();
    form.set('file', file);
    return request<{ app: AdminAppDetail }>(`/api/admin/apps/${encodeURIComponent(appId)}/icon`, {
      method: 'POST',
      body: form,
    });
  },
  deleteIcon: (appId: string) =>
    request<{ app: AdminAppDetail }>(`/api/admin/apps/${encodeURIComponent(appId)}/icon`, { method: 'DELETE' }),
  uploadScreenshot: (appId: string, file: File, caption: string, width: number | null, height: number | null) => {
    const form = new FormData();
    form.set('file', file);
    form.set('caption', caption);
    if (width) form.set('width', String(width));
    if (height) form.set('height', String(height));
    return request<{ app: AdminAppDetail }>(`/api/admin/apps/${encodeURIComponent(appId)}/screenshots`, {
      method: 'POST',
      body: form,
    });
  },
  deleteScreenshot: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/screenshots/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  reorderScreenshots: (appId: string, ids: string[]) =>
    request<{ app: AdminAppDetail }>(`/api/admin/apps/${encodeURIComponent(appId)}/screenshots/order`, {
      method: 'PUT',
      body: jsonBody({ ids }),
    }),

  /* ------------------------------ الإصدارات ------------------------------ */
  updateVersion: (id: string, body: { changelog?: string; minOs?: string | null; status?: 'draft' | 'published' | 'archived' }) =>
    request<{ app: AdminAppDetail }>(`/api/admin/versions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: jsonBody(body),
    }),
  deleteVersion: (id: string) =>
    request<{ app: AdminAppDetail }>(`/api/admin/versions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* ------------------------------ الرفع المجزّأ ------------------------------ */
  uploads: () => request<{ items: AdminUploadDto[] }>('/api/admin/uploads'),
  createUpload: (body: CreateUploadInput) =>
    request<CreateUploadResponse>('/api/admin/uploads', { method: 'POST', body: jsonBody(body) }),
  uploadPart: (uploadId: string, partNumber: number, chunk: ArrayBuffer) =>
    request<UploadPartResult>(`/api/admin/uploads/${encodeURIComponent(uploadId)}/parts/${partNumber}`, {
      method: 'PUT',
      body: chunk,
      headers: { 'Content-Type': 'application/octet-stream' },
    }),
  completeUpload: (uploadId: string) =>
    request<UploadCompleteResponse>(`/api/admin/uploads/${encodeURIComponent(uploadId)}/complete`, { method: 'POST' }),
  abortUpload: (uploadId: string) =>
    request<{ ok: boolean }>(`/api/admin/uploads/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }),

  /* ------------------------------ التصنيفات ------------------------------ */
  adminCategories: () => request<{ items: CategoryDto[] }>('/api/admin/categories'),
  createCategory: (body: { slug: string; nameAr: string; nameEn?: string; sortOrder?: number }) =>
    request<{ category: CategoryDto }>('/api/admin/categories', { method: 'POST', body: jsonBody(body) }),
  updateCategory: (id: string, body: { slug?: string; nameAr?: string; nameEn?: string; sortOrder?: number }) =>
    request<{ category: CategoryDto }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: jsonBody(body),
    }),
  deleteCategory: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* ------------------------------ الإعدادات والنظام ------------------------------ */
  getSettings: () => request<{ settings: SiteSettings; updatedAt: string | null }>('/api/admin/settings'),
  updateSettings: (body: Partial<SiteSettings>) =>
    request<{ settings: SiteSettings; updatedAt: string | null }>('/api/admin/settings', {
      method: 'PUT',
      body: jsonBody(body),
    }),
  system: () => request<SystemInfo>('/api/admin/system'),

  /* ------------------------------ التحليلات ------------------------------ */
  analytics: (days: number) => request<AnalyticsResponse>(`/api/admin/analytics${qs({ days })}`),

  /* ------------------------------ السجل والنسخ ------------------------------ */
  audit: (limit = 80) => request<{ items: AuditEntry[] }>(`/api/admin/audit${qs({ limit })}`),
  backups: () => request<{ items: BackupEntry[] }>('/api/admin/backups'),
  createBackup: () => request<{ backup: BackupEntry }>('/api/admin/backups', { method: 'POST' }),
  deleteBackup: (filename: string) =>
    request<{ ok: boolean }>(`/api/admin/backups/${encodeURIComponent(filename)}`, { method: 'DELETE' }),
  backupDownloadUrl: (filename: string) => `/api/admin/backups/${encodeURIComponent(filename)}`,

  /* ------------------------------ المستخدمون والأدوار ------------------------------ */
  adminUsers: () => request<{ items: AdminUser[] }>('/api/admin/admins'),
  createAdminUser: (body: { email: string; password: string; role: AdminRole }) =>
    request<{ admin: AdminUser }>('/api/admin/admins', { method: 'POST', body: jsonBody(body) }),
  updateAdminRole: (id: string, role: AdminRole) =>
    request<{ admin: AdminUser }>(`/api/admin/admins/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: jsonBody({ role }),
    }),
  deleteAdminUser: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/admins/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* ------------------------------ تطبيقات المستخدم ------------------------------ */
  userApps: () => request<{ items: UserAppDto[] }>('/api/user-apps'),
  createUserApp: (body: { appId?: string | null; sourceUrl?: string | null; notes?: string | null }) =>
    request<{ item: UserAppDto }>('/api/user-apps', { method: 'POST', body: jsonBody(body) }),
  updateUserApp: (
    id: string,
    body: { status?: UserAppStatus; sourceUrl?: string | null; notes?: string | null },
  ) =>
    request<{ item: UserAppDto }>(`/api/user-apps/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: jsonBody(body),
    }),
  deleteUserApp: (id: string) =>
    request<{ ok: boolean }>(`/api/user-apps/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export type AdminUserType = AdminUser;
export type AdminVersionType = AdminVersionDto;
export type AdminScreenshotType = AdminScreenshotDto;
