import { z } from 'zod';
import { MAX_IPA_SIZE } from './constants';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,63}$/;
const BUILD_RE = /^[0-9A-Za-z._+-]{0,63}$/;
const OS_RE = /^\d+(?:\.\d+){0,2}$/;
const BUNDLE_RE = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IPA_FILE_RE = /^[^/\\\u0000-\u001f]{1,240}\.ipa$/i;

export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

const requiredText = (max: number) => z.string().trim().min(1, 'هذا الحقل مطلوب').max(max, 'النص أطول من المسموح');
const optionalText = (max: number) => z.string().trim().max(max, 'النص أطول من المسموح');

const slugSchema = z
  .string()
  .trim()
  .min(2, 'المعرّف القصير يجب أن يتكون من حرفين على الأقل')
  .max(60, 'المعرّف القصير طويل جدًا')
  .regex(SLUG_RE, 'استخدم أحرفًا لاتينية صغيرة وأرقامًا وشرطات فقط، مثل loda-notes');

export const versionSchema = z
  .string()
  .trim()
  .min(1, 'رقم الإصدار مطلوب')
  .max(64, 'رقم الإصدار طويل جدًا')
  .regex(VERSION_RE, 'رقم إصدار غير صالح (مثال: 1.2.0)');

export const buildSchema = z
  .string()
  .trim()
  .max(64, 'رقم البناء طويل جدًا')
  .regex(BUILD_RE, 'رقم البناء يحتوي رموزًا غير مسموحة');

export const osVersionSchema = z
  .string()
  .trim()
  .regex(OS_RE, 'رقم نظام تشغيل غير صالح (مثال: 16.0)');

export const bundleIdSchema = z
  .string()
  .trim()
  .min(3, 'معرّف الحزمة مطلوب')
  .max(160, 'معرّف الحزمة طويل جدًا')
  .regex(BUNDLE_RE, 'معرّف حزمة غير صالح (مثال: com.example.app)');

export const sha256Schema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(SHA256_RE, 'بصمة SHA-256 يجب أن تتكون من 64 حرفًا ست عشريًا');

const httpsUrlField = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'الرابط طويل جدًا')
    .refine((value) => value === '' || isHttpsUrl(value), 'يجب أن يكون الرابط عنوان HTTPS صالحًا');

export const appCreateSchema = z.object({
  slug: slugSchema,
  name: requiredText(120),
  nameEn: optionalText(120).optional().default(''),
  bundleId: bundleIdSchema,
  developerName: requiredText(120),
  subtitle: optionalText(220).optional().default(''),
  description: optionalText(12000).optional().default(''),
  categoryId: z.string().trim().max(64).nullable().optional(),
  tintColor: z.string().trim().regex(HEX_COLOR_RE, 'اللون يجب أن يكون بصيغة #RRGGBB').optional().default('#F5B942'),
  sourceUrl: httpsUrlField(2048).optional().default(''),
  licenseNote: optionalText(2000).optional().default(''),
  featured: z.boolean().optional().default(false),
  featuredRank: z.number().int().min(0).max(9999).optional().default(0),
});

export const appUpdateSchema = z.object({
  slug: slugSchema.optional(),
  name: requiredText(120).optional(),
  nameEn: optionalText(120).optional(),
  bundleId: bundleIdSchema.optional(),
  developerName: requiredText(120).optional(),
  subtitle: optionalText(220).optional(),
  description: optionalText(12000).optional(),
  categoryId: z.string().trim().max(64).nullable().optional(),
  tintColor: z.string().trim().regex(HEX_COLOR_RE, 'اللون يجب أن يكون بصيغة #RRGGBB').optional(),
  sourceUrl: httpsUrlField(2048).optional(),
  licenseNote: optionalText(2000).optional(),
  featured: z.boolean().optional(),
  featuredRank: z.number().int().min(0).max(9999).optional(),
});

export const appStatusSchema = z.object({
  status: z.enum(['draft', 'published', 'archived'], { message: 'حالة غير صالحة' }),
});

export const versionUpdateSchema = z.object({
  changelog: optionalText(6000).optional(),
  minOs: z.union([osVersionSchema, z.literal(''), z.null()]).optional(),
  status: z.enum(['draft', 'published', 'archived'], { message: 'حالة غير صالحة' }).optional(),
});

export const categoryCreateSchema = z.object({
  slug: slugSchema,
  nameAr: requiredText(60),
  nameEn: optionalText(60).optional().default(''),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
});

export const categoryUpdateSchema = categoryCreateSchema.partial();

export const settingsUpdateSchema = z
  .object({
    siteName: requiredText(120),
    siteNameEn: optionalText(120),
    tagline: optionalText(240),
    description: optionalText(4000),
    heroEyebrow: optionalText(160),
    legalNotice: optionalText(6000),
    compatibilityNotice: optionalText(4000),
    sourcePolicy: optionalText(4000),
    contactUrl: httpsUrlField(2048),
  })
  .partial();

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).regex(EMAIL_RE, 'البريد الإلكتروني غير صالح'),
  password: z.string().min(1, 'كلمة المرور مطلوبة').max(200),
});

const strongPasswordSchema = z
  .string()
  .min(12, 'كلمة المرور يجب أن تتكون من 12 حرفًا على الأقل')
  .max(200, 'كلمة المرور طويلة جدًا')
  .refine((value) => /[A-Za-z\u0600-\u06FF]/.test(value) && /[0-9]/.test(value), {
    message: 'كلمة المرور يجب أن تحتوي على حرف ورقم على الأقل',
  });

export const setupSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).regex(EMAIL_RE, 'البريد الإلكتروني غير صالح'),
  password: strongPasswordSchema,
  setupToken: z.string().min(1, 'رمز الإعداد مطلوب').max(500),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'كلمة المرور الحالية مطلوبة').max(200),
  newPassword: strongPasswordSchema,
});

export const adminRoleSchema = z.enum(['owner', 'editor', 'viewer'], { message: 'دور غير صالح' });

export const adminCreateSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).regex(EMAIL_RE, 'البريد الإلكتروني غير صالح'),
  password: strongPasswordSchema,
  role: adminRoleSchema.optional().default('editor'),
});

export const adminUpdateSchema = z.object({
  role: adminRoleSchema,
});

export const userAppStatusSchema = z.enum(['pending', 'signed', 'installed'], {
  message: 'حالة غير صالحة',
});

export const userAppCreateSchema = z
  .object({
    appId: z.string().trim().min(1).max(64).nullable().optional(),
    sourceUrl: httpsUrlField(2048).nullable().optional(),
    notes: optionalText(2000).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const hasManual = Boolean(value.sourceUrl?.trim() || value.notes?.trim());
    if (!value.appId && !hasManual) {
      ctx.addIssue({
        code: 'custom',
        path: ['appId'],
        message: 'اختر تطبيقًا من الكتالوج أو أدخل رابط مصدر/ملاحظات.',
      });
    }
  });

export const userAppUpdateSchema = z.object({
  status: userAppStatusSchema.optional(),
  sourceUrl: httpsUrlField(2048).nullable().optional(),
  notes: optionalText(2000).nullable().optional(),
});

export const uploadCreateSchema = z
  .object({
    appId: z.string().trim().min(1).max(64).optional(),
    replaceVersionId: z.string().trim().min(1).max(64).optional(),
    version: versionSchema.optional(),
    build: buildSchema.optional(),
    minOs: z.union([osVersionSchema, z.literal(''), z.null()]).optional(),
    changelog: optionalText(6000).optional(),
    fileName: z.string().trim().regex(IPA_FILE_RE, 'اسم الملف يجب أن ينتهي بـ .ipa وألا يحتوي مسارات'),
    totalSize: z
      .number()
      .int('حجم الملف غير صالح')
      .positive('حجم الملف غير صالح')
      .max(MAX_IPA_SIZE, 'حجم الملف يتجاوز الحد الأقصى (4 غيغابايت)'),
    sha256: sha256Schema,
    publish: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.replaceVersionId) return;
    if (!value.appId) {
      ctx.addIssue({ code: 'custom', path: ['appId'], message: 'التطبيق مطلوب' });
    }
    if (!value.version) {
      ctx.addIssue({ code: 'custom', path: ['version'], message: 'رقم الإصدار مطلوب' });
    }
  });

export type AppCreateInput = z.infer<typeof appCreateSchema>;
export type AppUpdateInput = z.infer<typeof appUpdateSchema>;
export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
export type UploadCreateValidated = z.infer<typeof uploadCreateSchema>;
export type VersionUpdateInput = z.infer<typeof versionUpdateSchema>;
