export interface ByteRangeReader {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export type IpaValidationResult =
  | {
      ok: true;
      appName: string;
      bundleId: string | null;
      shortVersion: string | null;
      entryCount: number;
      infoPlistSize: number;
    }
  | { ok: false; error: string };

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const MAX_CENTRAL_DIR_SIZE = 32 * 1024 * 1024;
const MAX_ENTRIES = 200_000;
const MAX_INFO_PLIST_COMPRESSED = 5 * 1024 * 1024;
const MAX_INFO_PLIST_UNCOMPRESSED = 10 * 1024 * 1024;

function u16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function u32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

async function readExact(reader: ByteRangeReader, offset: number, length: number): Promise<Uint8Array> {
  const boundedOffset = Math.max(0, Math.min(offset, reader.size));
  const boundedLength = Math.max(0, Math.min(length, reader.size - boundedOffset));
  if (boundedLength === 0) return new Uint8Array(0);
  const data = await reader.read(boundedOffset, boundedLength);
  if (data.length !== boundedLength) {
    throw new Error('قراءة غير مكتملة من ملف IPA.');
  }
  return data;
}

function findEocd(tail: Uint8Array): number {
  const min = Math.max(0, tail.length - 65557);
  for (let index = tail.length - 22; index >= min; index -= 1) {
    if (
      tail[index] === 0x50 &&
      tail[index + 1] === 0x4b &&
      tail[index + 2] === 0x05 &&
      tail[index + 3] === 0x06
    ) {
      const commentLength = u16(tail, index + 20);
      if (index + 22 + commentLength === tail.length) return index;
    }
  }
  // بعض الأدوات تضيف بيانات بعد سجل EOCD؛ نقبل أول سجل صالح باتجاه النهاية.
  for (let index = tail.length - 22; index >= min; index -= 1) {
    if (
      tail[index] === 0x50 &&
      tail[index + 1] === 0x4b &&
      tail[index + 2] === 0x05 &&
      tail[index + 3] === 0x06
    ) {
      const commentLength = u16(tail, index + 20);
      if (index + 22 + commentLength <= tail.length) return index;
    }
  }
  return -1;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as unknown as ArrayBuffer])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

function unsafeEntryName(name: string): boolean {
  if (!name || name.length > 1024) return true;
  if (/[\u0000-\u001f\\]/.test(name)) return true;
  if (name.startsWith('/')) return true;
  let segments = name.split('/');
  if (segments[segments.length - 1] === '') segments = segments.slice(0, -1);
  return segments.some((segment) => segment === '' || segment === '.' || segment === '..');
}

function extractXmlPlistString(text: string, key: string): string | null {
  const pattern = new RegExp(`<key>\\s*${key}\\s*</key>\\s*<string>([^<]*)</string>`);
  const match = pattern.exec(text);
  if (!match) return null;
  return match[1]
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

interface InfoPlistEntry {
  name: string;
  compSize: number;
  uncompSize: number;
  method: number;
  localOffset: number;
  bundleName: string;
}

export async function validateIpaStructure(
  reader: ByteRangeReader,
  expected?: { bundleId?: string | null },
): Promise<IpaValidationResult> {
  if (reader.size < 22) {
    return { ok: false, error: 'الملف صغير جدًا ليكون أرشيف IPA صالحًا.' };
  }

  try {
    const tailLength = Math.min(reader.size, 65557);
    const tailOffset = reader.size - tailLength;
    const tail = await readExact(reader, tailOffset, tailLength);
    const eocdIndex = findEocd(tail);
    if (eocdIndex < 0) {
      return { ok: false, error: 'بنية ZIP غير صالحة: لم يتم العثور على سجل نهاية الدليل المركزي.' };
    }
    const eocdAbs = tailOffset + eocdIndex;

    const diskNumber = u16(tail, eocdIndex + 4);
    const centralDisk = u16(tail, eocdIndex + 6);
    const entriesOnDisk = u16(tail, eocdIndex + 8);
    const totalEntries = u16(tail, eocdIndex + 10);
    const centralSize = u32(tail, eocdIndex + 12);
    const centralOffset = u32(tail, eocdIndex + 16);

    if (diskNumber !== 0 || centralDisk !== 0 || entriesOnDisk !== totalEntries) {
      return { ok: false, error: 'أرشيفات ZIP متعددة الأجزاء غير مدعومة.' };
    }
    if (totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
      return { ok: false, error: 'أرشيفات ZIP64 غير مدعومة حاليًا.' };
    }
    if (totalEntries === 0) {
      return { ok: false, error: 'ملف IPA لا يحتوي على أي ملفات.' };
    }
    if (totalEntries > MAX_ENTRIES) {
      return { ok: false, error: 'عدد ملفات الأرشيف أكبر من الحد المسموح.' };
    }
    if (centralSize === 0 || centralSize > MAX_CENTRAL_DIR_SIZE) {
      return { ok: false, error: 'حجم الفهرس المركزي لملف ZIP غير صالح.' };
    }
    if (centralOffset + centralSize > eocdAbs) {
      return { ok: false, error: 'بنية ZIP غير صالحة: الفهرس المركزي يتجاوز حدود الملف.' };
    }

    const central = await readExact(reader, centralOffset, centralSize);
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const bundleNames = new Set<string>();
    const infoPlists: InfoPlistEntry[] = [];

    let position = 0;
    let parsedEntries = 0;
    while (position < central.length) {
      if (position + 46 > central.length) {
        return { ok: false, error: 'بنية ZIP غير صالحة: سجل الفهرس المركزي مقطوع.' };
      }
      if (u32(central, position) !== CENTRAL_SIG) {
        return { ok: false, error: 'بنية ZIP غير صالحة: توقيع الفهرس المركزي غير متوقع.' };
      }
      const flags = u16(central, position + 8);
      const method = u16(central, position + 10);
      const compSize = u32(central, position + 20);
      const uncompSize = u32(central, position + 24);
      const nameLength = u16(central, position + 28);
      const extraLength = u16(central, position + 30);
      const commentLength = u16(central, position + 32);
      const diskStart = u16(central, position + 34);
      const localOffset = u32(central, position + 42);

      if (position + 46 + nameLength + extraLength + commentLength > central.length) {
        return { ok: false, error: 'بنية ZIP غير صالحة: امتداد اسم ملف غير صالح.' };
      }
      if (flags & 0x0001) {
        return { ok: false, error: 'ملفات IPA المشفّرة غير مدعومة.' };
      }
      if (diskStart !== 0) {
        return { ok: false, error: 'أرشيفات ZIP متعددة الأقراص غير مدعومة.' };
      }
      if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOffset === 0xffffffff) {
        return { ok: false, error: 'أرشيفات ZIP64 غير مدعومة حاليًا.' };
      }

      const nameBytes = central.subarray(position + 46, position + 46 + nameLength);
      const name = decoder.decode(nameBytes);
      if (unsafeEntryName(name)) {
        return { ok: false, error: 'بنية ZIP غير آمنة: يحتوي الأرشيف على مسار غير مسموح.' };
      }

      const plistMatch = /^Payload\/([^/]+)\.app\/Info\.plist$/.exec(name);
      if (plistMatch) {
        const bundleName = plistMatch[1];
        bundleNames.add(bundleName);
        infoPlists.push({ name, compSize, uncompSize, method, localOffset, bundleName });
      }

      position += 46 + nameLength + extraLength + commentLength;
      parsedEntries += 1;
    }

    if (parsedEntries !== totalEntries) {
      return { ok: false, error: 'بنية ZIP غير صالحة: عدد الملفات لا يطابق الفهرس.' };
    }
    if (bundleNames.size === 0) {
      return { ok: false, error: 'بنية IPA غير صالحة: لم يتم العثور على Payload/*.app/Info.plist.' };
    }
    if (bundleNames.size > 1) {
      return { ok: false, error: 'ملف IPA يحتوي على أكثر من تطبيق رئيسي داخل Payload.' };
    }

    const info = infoPlists[0];
    if (info.method !== 0 && info.method !== 8) {
      return { ok: false, error: 'طريقة ضغط Info.plist غير مدعومة.' };
    }
    if (info.compSize > MAX_INFO_PLIST_COMPRESSED || info.uncompSize > MAX_INFO_PLIST_UNCOMPRESSED) {
      return { ok: false, error: 'حجم Info.plist أكبر من الحد المسموح.' };
    }
    if (info.localOffset + 30 > reader.size) {
      return { ok: false, error: 'بنية ZIP غير صالحة: موقع ترويسة Info.plist خارج الملف.' };
    }

    const localHeader = await readExact(reader, info.localOffset, 30);
    if (u32(localHeader, 0) !== LOCAL_SIG) {
      return { ok: false, error: 'بنية ZIP غير صالحة: ترويسة Info.plist غير متوقعة.' };
    }
    const localNameLength = u16(localHeader, 26);
    const localExtraLength = u16(localHeader, 28);
    const dataOffset = info.localOffset + 30 + localNameLength + localExtraLength;
    if (dataOffset + info.compSize > reader.size) {
      return { ok: false, error: 'بنية ZIP غير صالحة: بيانات Info.plist خارج الملف.' };
    }

    const compressed = await readExact(reader, dataOffset, info.compSize);
    let raw: Uint8Array;
    if (info.method === 0) {
      raw = compressed;
    } else {
      try {
        raw = await inflateRaw(compressed);
      } catch {
        return { ok: false, error: 'تعذّر فك ضغط Info.plist داخل ملف IPA.' };
      }
    }
    if (raw.length !== info.uncompSize) {
      return { ok: false, error: 'بنية Info.plist غير متطابقة مع الفهرس.' };
    }

    let bundleId: string | null = null;
    let shortVersion: string | null = null;

    const isBinary =
      raw.length >= 8 &&
      raw[0] === 0x62 &&
      raw[1] === 0x70 &&
      raw[2] === 0x6c &&
      raw[3] === 0x69 &&
      raw[4] === 0x73 &&
      raw[5] === 0x74 &&
      raw[6] === 0x30 &&
      raw[7] === 0x30;
    if (!isBinary) {
      const text = decoder.decode(raw);
      const trimmed = text.trimStart();
      if (!trimmed.startsWith('<?xml') && !/<plist[\s>]/.test(text)) {
        return { ok: false, error: 'ملف Info.plist ليس بصيغة plist صالحة.' };
      }
      bundleId = extractXmlPlistString(text, 'CFBundleIdentifier');
      shortVersion = extractXmlPlistString(text, 'CFBundleShortVersionString');
      if (expected?.bundleId && bundleId && bundleId !== expected.bundleId) {
        return {
          ok: false,
          error: `معرّف الحزمة داخل Info.plist (${bundleId}) لا يطابق معرّف التطبيق (${expected.bundleId}).`,
        };
      }
    }

    return {
      ok: true,
      appName: info.bundleName,
      bundleId,
      shortVersion,
      entryCount: parsedEntries,
      infoPlistSize: raw.length,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'تعذّر قراءة بنية ملف IPA.',
    };
  }
}

export function r2RangeReader(bucket: R2Bucket, key: string, size: number): ByteRangeReader {
  return {
    size,
    async read(offset: number, length: number): Promise<Uint8Array> {
      const boundedOffset = Math.max(0, Math.min(offset, size));
      const boundedLength = Math.max(0, Math.min(length, size - boundedOffset));
      if (boundedLength === 0) return new Uint8Array(0);
      const object = await bucket.get(key, {
        range: { offset: boundedOffset, length: boundedLength },
      });
      if (!object) throw new Error('تعذّر قراءة ملف IPA من التخزين.');
      return new Uint8Array(await object.arrayBuffer());
    },
  };
}
