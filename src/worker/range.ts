export type ParsedByteRange = { start: number; end: number } | 'invalid' | null;

export function parseByteRange(header: string | null | undefined, size: number): ParsedByteRange {
  if (!header) return null;
  const value = header.trim();
  if (!value) return null;
  if (!Number.isSafeInteger(size) || size <= 0) return 'invalid';
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value);
  if (!match) return 'invalid';
  const startRaw = match[1];
  const endRaw = match[2];
  if (!startRaw && !endRaw) return 'invalid';

  if (!startRaw) {
    const suffixLength = Number(endRaw);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return 'invalid';
    const start = Math.max(0, size - suffixLength);
    return { start, end: size - 1 };
  }

  const start = Number(startRaw);
  if (!Number.isSafeInteger(start) || start < 0 || start >= size) return 'invalid';
  let end = endRaw ? Number(endRaw) : size - 1;
  if (!Number.isSafeInteger(end) || end < start) return 'invalid';
  if (end >= size) end = size - 1;
  return { start, end };
}

/**
 * يحدّد ما إذا كان طلب GET يمثّل تنزيلًا جديدًا يجب احتسابه، أم طلب استئناف Range.
 * يُحتسب الطلب الذي بلا Range أو الذي يبدأ من البايت 0 فقط؛ طلبات `bytes=N-` (N>0)
 * هي استئنافات ولا تُحتسب حتى لا تتضخم إحصاءات التنزيل.
 */
export function isInitialDownloadRequest(header: string | null | undefined, size: number): boolean {
  if (!header || !header.trim()) return true;
  const parsed = parseByteRange(header, size);
  return parsed !== 'invalid' && parsed !== null && parsed.start === 0;
}

export function contentDisposition(fileName: string, fallbackName: string): string {
  const fallback = fallbackName.replace(/[^A-Za-z0-9._-]/g, '_') || 'download.ipa';
  const safe = fileName.replace(/[\r\n"]/g, '_').slice(0, 200) || fallback;
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}
