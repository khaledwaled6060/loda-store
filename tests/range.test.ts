import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { contentDisposition, isInitialDownloadRequest, parseByteRange } from '../src/worker/range';

describe('parseByteRange', () => {
  const size = 1000;

  it('returns null when no Range header is present', () => {
    assert.equal(parseByteRange(undefined, size), null);
    assert.equal(parseByteRange(null, size), null);
    assert.equal(parseByteRange('   ', size), null);
  });

  it('parses a closed range', () => {
    assert.deepEqual(parseByteRange('bytes=0-499', size), { start: 0, end: 499 });
    assert.deepEqual(parseByteRange('bytes=500-999', size), { start: 500, end: 999 });
  });

  it('parses an open-ended range', () => {
    assert.deepEqual(parseByteRange('bytes=500-', size), { start: 500, end: 999 });
  });

  it('parses a suffix range', () => {
    assert.deepEqual(parseByteRange('bytes=-200', size), { start: 800, end: 999 });
    assert.deepEqual(parseByteRange('bytes=-5000', size), { start: 0, end: 999 });
  });

  it('clamps an end beyond the file size', () => {
    assert.deepEqual(parseByteRange('bytes=900-5000', size), { start: 900, end: 999 });
  });

  it('rejects malformed or unsatisfiable ranges', () => {
    assert.equal(parseByteRange('bytes=1000-', size), 'invalid');
    assert.equal(parseByteRange('bytes=500-100', size), 'invalid');
    assert.equal(parseByteRange('bytes=-0', size), 'invalid');
    assert.equal(parseByteRange('bytes=-', size), 'invalid');
    assert.equal(parseByteRange('items=0-10', size), 'invalid');
    assert.equal(parseByteRange('bytes=0-10, 20-30', size), 'invalid');
    assert.equal(parseByteRange('bytes=abc-def', size), 'invalid');
    assert.equal(parseByteRange('bytes=0-10', 0), 'invalid');
  });

  it('is case-insensitive for the unit', () => {
    assert.deepEqual(parseByteRange('BYTES=0-9', size), { start: 0, end: 9 });
  });
});

describe('isInitialDownloadRequest', () => {
  const size = 1000;

  it('counts full GET requests without a Range header', () => {
    assert.equal(isInitialDownloadRequest(undefined, size), true);
    assert.equal(isInitialDownloadRequest(null, size), true);
    assert.equal(isInitialDownloadRequest('   ', size), true);
  });

  it('counts a Range request starting at byte 0', () => {
    assert.equal(isInitialDownloadRequest('bytes=0-', size), true);
    assert.equal(isInitialDownloadRequest('bytes=0-499', size), true);
  });

  it('does not count resumed Range requests', () => {
    assert.equal(isInitialDownloadRequest('bytes=500-', size), false);
    assert.equal(isInitialDownloadRequest('bytes=-200', size), false);
    assert.equal(isInitialDownloadRequest('bytes=1-499', size), false);
  });

  it('does not count invalid ranges', () => {
    assert.equal(isInitialDownloadRequest('bytes=abc-def', size), false);
    assert.equal(isInitialDownloadRequest('items=0-10', size), false);
  });
});

describe('contentDisposition', () => {
  it('produces an ASCII fallback plus UTF-8 filename', () => {
    const value = contentDisposition('تطبيق لودا.ipa', 'app.ipa');
    assert.ok(value.includes('filename="app.ipa"'));
    assert.ok(value.includes("filename*=UTF-8''"));
    assert.ok(!value.includes('\n'));
  });

  it('sanitizes quotes and newlines in both filenames', () => {
    const value = contentDisposition('bad"name\n.ipa', 'weird name"\r\n.ipa');
    assert.doesNotMatch(value, /[\r\n]/);
    assert.ok(value.includes('filename="weird_name___.ipa"'));
    assert.ok(value.includes("filename*=UTF-8''bad_name_.ipa"));
  });
});
