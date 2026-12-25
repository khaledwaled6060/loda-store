import type { ZodType } from 'zod';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: string[];

  constructor(status: number, code: string, message: string, details?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: string[]): ApiError {
  return new ApiError(400, 'validation_error', message, details);
}

export function unauthorized(message = 'يجب تسجيل الدخول للمتابعة.'): ApiError {
  return new ApiError(401, 'unauthorized', message);
}

export function forbidden(message = 'ليس لديك صلاحية لهذا الإجراء.'): ApiError {
  return new ApiError(403, 'forbidden', message);
}

export function notFound(message = 'العنصر المطلوب غير موجود.'): ApiError {
  return new ApiError(404, 'not_found', message);
}

export function conflict(message: string): ApiError {
  return new ApiError(409, 'conflict', message);
}

export function validate<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'الحقل';
      return `${path}: ${issue.message}`;
    });
    throw badRequest('تحقق من الحقول المدخلة.', details);
  }
  return result.data;
}

export async function readJsonBody(c: { req: { json: () => Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw badRequest('تعذّر قراءة بيانات الطلب بصيغة JSON صالحة.');
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(): string {
  return crypto.randomUUID();
}

/** يتحقق من مصدر طلبات الإدارة غير الآمنة: نفس الأصل، أو APP_ORIGIN، أو أصل محلي أثناء التطوير. */
export function isAllowedMutationOrigin(
  origin: string | undefined | null,
  requestOrigin: string,
  appOrigin?: string | null,
): boolean {
  if (!origin) return true;
  const clean = origin.trim().replace(/\/+$/, '');
  const self = requestOrigin.replace(/\/+$/, '');
  if (clean === self) return true;
  if (appOrigin && clean === appOrigin.replace(/\/+$/, '')) return true;
  try {
    const originUrl = new URL(clean);
    const requestUrl = new URL(self);
    const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
    return localHosts.has(originUrl.hostname) && localHosts.has(requestUrl.hostname);
  } catch {
    return false;
  }
}
