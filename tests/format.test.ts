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
  it('formats byte ranges with English units', () => {
    assert.equal(formatBytes(0), 'Not specified');
    assert.equal(formatBytes(-5), 'Not specified');
    assert.equal(formatBytes(null), 'Not specified');
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(1536), '1.5 KB');
    assert.equal(formatBytes(5 * 1024 * 1024), '5 MB');
    assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), '2.5 GB');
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
  const forms = { zero: 'None', one: 'One', two: 'Two', few: '{n} items', many: '{n} items' };
  it('selects the right English plural form', () => {
    assert.equal(arabicCount(0, forms), 'None');
    assert.equal(arabicCount(1, forms), 'One');
    assert.equal(arabicCount(5, forms), '5 items');
    assert.equal(arabicCount(15, forms), '15 items');
  });
});

describe('shortSha', () => {
  it('shortens long hashes and leaves short strings intact', () => {
    const sha = 'a'.repeat(64);
    assert.equal(shortSha(sha), `${'a'.repeat(10)}…${'a'.repeat(8)}`);
    assert.equal(shortSha('abc'), 'abc');
  });
});
