import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateIpaStructure, type ByteRangeReader } from '../src/worker/ipa';

interface ZipEntry {
  name: string;
  data: Uint8Array;
  flags?: number;
}

function u16(value: number): Uint8Array {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff]);
}

function u32(value: number): Uint8Array {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]);
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** يبني أرشيف ZIP بسيط بطريقة التخزين (بدون ضغط) لاختبار فحص ملفات IPA. */
function buildStoredZip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const flags = entry.flags ?? 0;
    localChunks.push(
      new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
      u16(20),
      u16(flags),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(entry.data.length),
      u32(entry.data.length),
      u16(name.length),
      u16(0),
      name,
      entry.data,
    );
    centralChunks.push(
      new Uint8Array([0x50, 0x4b, 0x01, 0x02]),
      u16(20),
      u16(20),
      u16(flags),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(entry.data.length),
      u32(entry.data.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(localOffset),
      name,
    );
    localOffset += 30 + name.length + entry.data.length;
  }

  const central = concat(centralChunks);
  const eocd = concat([
    new Uint8Array([0x50, 0x4b, 0x05, 0x06]),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(central.length),
    u32(localOffset),
    u16(0),
  ]);

  return concat([concat(localChunks), central, eocd]);
}

function reader(bytes: Uint8Array): ByteRangeReader {
  return {
    size: bytes.length,
    async read(offset: number, length: number): Promise<Uint8Array> {
      return bytes.slice(offset, offset + length);
    },
  };
}

const encoder = new TextEncoder();

function plist(bundleId: string, version = '1.0.0'): Uint8Array {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${bundleId}</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
</dict></plist>`;
  return encoder.encode(xml);
}

function ipa(extra: ZipEntry[] = []): Uint8Array {
  return buildStoredZip([
    { name: 'Payload/Demo.app/Info.plist', data: plist('com.example.demo') },
    { name: 'Payload/Demo.app/Demo', data: encoder.encode('binary') },
    ...extra,
  ]);
}

describe('validateIpaStructure', () => {
  it('accepts a valid IPA and extracts bundle metadata', async () => {
    const result = await validateIpaStructure(reader(ipa()), { bundleId: 'com.example.demo' });
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.appName, 'Demo');
      assert.equal(result.bundleId, 'com.example.demo');
      assert.equal(result.shortVersion, '1.0.0');
      assert.equal(result.entryCount, 2);
    }
  });

  it('rejects when the Info.plist bundle id differs from the app bundle id', async () => {
    const result = await validateIpaStructure(reader(ipa()), { bundleId: 'com.example.other' });
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.error.includes('com.example.demo'));
  });

  it('rejects archives without Payload/*.app/Info.plist', async () => {
    const bytes = buildStoredZip([{ name: 'Payload/readme.txt', data: encoder.encode('hello') }]);
    const result = await validateIpaStructure(reader(bytes));
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.error.includes('Info.plist'));
  });

  it('rejects archives with multiple main apps', async () => {
    const bytes = buildStoredZip([
      { name: 'Payload/A.app/Info.plist', data: plist('com.example.a') },
      { name: 'Payload/B.app/Info.plist', data: plist('com.example.b') },
    ]);
    const result = await validateIpaStructure(reader(bytes));
    assert.equal(result.ok, false);
  });

  it('rejects path traversal entries', async () => {
    const bytes = ipa([{ name: '../evil.txt', data: encoder.encode('bad') }]);
    const result = await validateIpaStructure(reader(bytes));
    assert.equal(result.ok, false);
  });

  it('rejects absolute paths and backslashes', async () => {
    const absolute = ipa([{ name: '/etc/passwd', data: encoder.encode('x') }]);
    assert.equal((await validateIpaStructure(reader(absolute))).ok, false);

    const windows = ipa([{ name: 'Payload\\Demo.app\\Info.plist', data: encoder.encode('x') }]);
    assert.equal((await validateIpaStructure(reader(windows))).ok, false);
  });

  it('rejects encrypted entries', async () => {
    const bytes = buildStoredZip([
      { name: 'Payload/Demo.app/Info.plist', data: plist('com.example.demo'), flags: 0x0001 },
    ]);
    const result = await validateIpaStructure(reader(bytes));
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.error.includes('المشفّرة'));
  });

  it('rejects files that are not ZIP archives', async () => {
    const bytes = encoder.encode('this is definitely not a zip file at all');
    const result = await validateIpaStructure(reader(bytes));
    assert.equal(result.ok, false);
  });

  it('rejects files that are too small', async () => {
    const result = await validateIpaStructure(reader(new Uint8Array(5)));
    assert.equal(result.ok, false);
  });

  it('returns null bundle fields when Info.plist is valid XML without keys', async () => {
    const bytes = buildStoredZip([
      {
        name: 'Payload/Demo.app/Info.plist',
        data: encoder.encode('<?xml version="1.0"?><plist version="1.0"><dict></dict></plist>'),
      },
    ]);
    const result = await validateIpaStructure(reader(bytes));
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.bundleId, null);
      assert.equal(result.shortVersion, null);
    }
  });
});
