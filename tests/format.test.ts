import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { arabicCount, formatBytes, formatNumber, shortSha, toDateOnly } from '../src/shared/format';

describe('formatNumber', () => {
  it('formats with Latin digits and thousands separators', () => {
    assert.equal(formatNumber(1234567), '1,234,567');
    assert.equal(formatNumber(0), '0');
    assert.equal(formatNumber(Number.NaN), '0');
    assert.equal(formatNumber(Number.POSITIVE_INFINITY), '0');
  });
});

describe('formatBytes', () => {
  it('formats byte ranges with Arabic units', () => {
    assert.equal(formatBytes(0), 'غير محدد');
    assert.equal(formatBytes(-5), 'غير محدد');
    assert.equal(formatBytes(null), 'غير محدد');
    assert.equal(formatBytes(512), '512 بايت');
    assert.equal(formatBytes(1536), '1.5 كيلوبايت');
    assert.equal(formatBytes(5 * 1024 * 1024), '5 ميجابايت');
    assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), '2.5 جيجابايت');
  });
});

describe('toDateOnly', () => {
  it('extracts the UTC date portion', () => {
    assert.equal(toDateOnly('2026-12-24T23:59:59.000Z'), '2026-12-24');
    assert.equal(toDateOnly('2026-01-02'), '2026-01-02');
    assert.equal(toDateOnly(''), '');
    assert.equal(toDateOnly(null), '');
  });
});

describe('arabicCount', () => {
  const forms = { zero: 'لا شيء', one: 'واحد', two: 'اثنان', few: '{n} قليل', many: '{n} كثير' };
  it('selects the right Arabic plural form', () => {
    assert.equal(arabicCount(0, forms), 'لا شيء');
    assert.equal(arabicCount(1, forms), 'واحد');
    assert.equal(arabicCount(2, forms), 'اثنان');
    assert.equal(arabicCount(5, forms), '5 قليل');
    assert.equal(arabicCount(15, forms), '15 كثير');
  });
});

describe('shortSha', () => {
  it('shortens long hashes and leaves short strings intact', () => {
    const sha = 'a'.repeat(64);
    assert.equal(shortSha(sha), `${'a'.repeat(10)}…${'a'.repeat(8)}`);
    assert.equal(shortSha('abc'), 'abc');
  });
});
