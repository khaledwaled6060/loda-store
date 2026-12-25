/** دوال مساعدة خالصة لعرض سرعة التنزيل والوقت المتبقي والتقدّم. */

export function transferPercent(downloaded: number, total: number | null | undefined): number {
  if (!Number.isFinite(downloaded) || downloaded <= 0) return 0;
  if (!total || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((downloaded / total) * 100)));
}

export function formatSpeed(bytesPerSecond: number): string {
  const speed = Number(bytesPerSecond);
  if (!Number.isFinite(speed) || speed <= 0) return '—';
  const units = ['بايت/ث', 'كيلوبايت/ث', 'ميجابايت/ث', 'جيجابايت/ث'];
  let value = speed;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const formatter = new Intl.NumberFormat('ar-u-nu-latn', { maximumFractionDigits: value < 10 ? 1 : 0 });
  return `${formatter.format(value)} ${units[unit]}`;
}

export function formatEta(seconds: number): string {
  const remaining = Math.ceil(Number(seconds));
  if (!Number.isFinite(remaining) || remaining < 0) return '—';
  if (remaining < 60) return `${remaining} ث`;
  const minutes = Math.floor(remaining / 60);
  const secs = remaining % 60;
  if (minutes < 60) return `${minutes} د ${secs} ث`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours} س ${mins} د`;
}

export function formatTransferBytes(bytes: number, total: number | null | undefined): string {
  const format = (value: number) => {
    const units = ['بايت', 'كيلوبايت', 'ميجابايت', 'جيجابايت'];
    let n = value;
    let unit = 0;
    while (n >= 1024 && unit < units.length - 1) {
      n /= 1024;
      unit += 1;
    }
    return `${new Intl.NumberFormat('ar-u-nu-latn', { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(n)} ${units[unit]}`;
  };
  const done = format(Math.max(0, bytes));
  return total && total > 0 ? `${done} / ${format(total)}` : done;
}
