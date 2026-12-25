const NUMBER_LOCALE = 'ar-u-nu-latn';

export function formatNumber(value: number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat(NUMBER_LOCALE).format(n);
}

export function formatBytes(bytes: number | null | undefined): string {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return 'غير محدد';
  const units = ['بايت', 'كيلوبايت', 'ميجابايت', 'جيجابايت'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const formatter = new Intl.NumberFormat(NUMBER_LOCALE, {
    maximumFractionDigits: unit === 0 ? 0 : 1,
  });
  return `${formatter.format(size)} ${units[unit]}`;
}

export function toDateOnly(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().slice(0, 10);
}

export function formatArabicDate(value: string | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'غير محدد';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const date = new Date(dateOnly ? `${raw}T00:00:00Z` : raw);
  if (Number.isNaN(date.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat(NUMBER_LOCALE, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(dateOnly ? { timeZone: 'UTC' } : {}),
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatDateTime(value: string | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'غير محدد';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat(NUMBER_LOCALE, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return raw;
  }
}

export function arabicCount(count: number, forms: Record<'zero' | 'one' | 'two' | 'few' | 'many', string>): string {
  const n = Math.max(0, Math.trunc(Number(count) || 0));
  if (n === 0) return forms.zero;
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n >= 3 && n <= 10) return forms.few.replace('{n}', String(n));
  return forms.many.replace('{n}', String(n));
}

export function relativeTime(value: string | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  try {
    const rtf = new Intl.RelativeTimeFormat('ar-u-nu-latn', { numeric: 'auto' });
    if (abs < 60) return rtf.format(diffSeconds, 'second');
    if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour');
    if (abs < 86400 * 30) return rtf.format(Math.round(diffSeconds / 86400), 'day');
    if (abs < 86400 * 365) return rtf.format(Math.round(diffSeconds / (86400 * 30)), 'month');
    return rtf.format(Math.round(diffSeconds / (86400 * 365)), 'year');
  } catch {
    return formatArabicDate(raw);
  }
}

export function shortSha(sha: string): string {
  if (sha.length <= 16) return sha;
  return `${sha.slice(0, 10)}…${sha.slice(-8)}`;
}
