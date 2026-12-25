import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatEta, formatSpeed, formatTransferBytes, transferPercent } from '../src/client/lib/format-transfer';

describe('transferPercent', () => {
  it('clamps progress between 0 and 100', () => {
    assert.equal(transferPercent(0, 1000), 0);
    assert.equal(transferPercent(250, 1000), 25);
    assert.equal(transferPercent(2000, 1000), 100);
    assert.equal(transferPercent(100, 0), 0);
    assert.equal(transferPercent(-5, 100), 0);
  });
});

describe('formatSpeed', () => {
  it('formats speeds with English unit labels', () => {
    assert.equal(formatSpeed(0), '—');
    assert.equal(formatSpeed(512), '512 B/s');
    assert.equal(formatSpeed(1536), '1.5 KB/s');
    assert.equal(formatSpeed(5 * 1024 * 1024), '5 MB/s');
  });
});

describe('formatEta', () => {
  it('formats remaining time in English units', () => {
    assert.equal(formatEta(42), '42s');
    assert.equal(formatEta(125), '2m 5s');
    assert.equal(formatEta(3725), '1h 2m');
  });
});

describe('formatTransferBytes', () => {
  it('formats downloaded and total sizes', () => {
    assert.equal(formatTransferBytes(512, 2048), '512 B / 2 KB');
    assert.equal(formatTransferBytes(1024, 0), '1 KB');
  });
});
