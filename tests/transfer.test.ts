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
  it('formats speeds with Arabic unit labels and Latin digits', () => {
    assert.equal(formatSpeed(0), '—');
    assert.equal(formatSpeed(512), '512 بايت/ث');
    assert.equal(formatSpeed(1536), '1.5 كيلوبايت/ث');
    assert.equal(formatSpeed(5 * 1024 * 1024), '5 ميجابايت/ث');
  });
});

describe('formatEta', () => {
  it('formats remaining time in Arabic units', () => {
    assert.equal(formatEta(42), '42 ث');
    assert.equal(formatEta(125), '2 د 5 ث');
    assert.equal(formatEta(3725), '1 س 2 د');
  });
});

describe('formatTransferBytes', () => {
  it('formats downloaded and total sizes', () => {
    assert.equal(formatTransferBytes(512, 2048), '512 بايت / 2 كيلوبايت');
    assert.equal(formatTransferBytes(1024, 0), '1 كيلوبايت');
  });
});
