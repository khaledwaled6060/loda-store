import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bytesToBase64,
  bytesToBase64Url,
  bytesToHex,
  base64ToBytes,
  constantTimeEqual,
  constantTimeEqualString,
  hashPassword,
  randomToken,
  sha256Hex,
  verifyPassword,
} from '../src/worker/crypto';

describe('password hashing', () => {
  it('round-trips a password through PBKDF2 hash and verify', async () => {
    const hash = await hashPassword('Correct-Horse-42!', 100_000);
    assert.ok(hash.iterations >= 100_000);
    assert.ok(!hash.hash.includes('Correct-Horse-42!'));
    assert.equal(await verifyPassword('Correct-Horse-42!', hash.salt, hash.hash, hash.iterations), true);
    assert.equal(await verifyPassword('wrong-password', hash.salt, hash.hash, hash.iterations), false);
  });

  it('uses a unique salt per hash', async () => {
    const first = await hashPassword('Same-Password-123', 100_000);
    const second = await hashPassword('Same-Password-123', 100_000);
    assert.notEqual(first.salt, second.salt);
    assert.notEqual(first.hash, second.hash);
  });
});

describe('encoding helpers', () => {
  it('encodes bytes as hex and base64 round-trip', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    assert.equal(bytesToHex(bytes), '000102faff');
    assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes);
    assert.doesNotMatch(bytesToBase64Url(bytes), /[+/=]/);
  });

  it('hashes known SHA-256 vectors', async () => {
    assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    assert.equal(
      await sha256Hex(''),
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('constant-time comparisons', () => {
  it('compares byte arrays correctly', () => {
    assert.equal(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])), true);
    assert.equal(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])), false);
    assert.equal(constantTimeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])), false);
  });

  it('compares strings correctly', () => {
    assert.equal(constantTimeEqualString('setup-token', 'setup-token'), true);
    assert.equal(constantTimeEqualString('setup-token', 'setup-tokeN'), false);
    assert.equal(constantTimeEqualString('short', 'longer-token'), false);
  });
});

describe('randomToken', () => {
  it('produces URL-safe tokens of expected length', () => {
    const token = randomToken(32);
    assert.match(token, /^[A-Za-z0-9_-]+$/);
    assert.ok(token.length >= 40);
    assert.notEqual(randomToken(32), token);
  });
});
