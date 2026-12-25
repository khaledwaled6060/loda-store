import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSafeBackupFilename } from '../src/worker/backup';

describe('isSafeBackupFilename', () => {
  it('accepts generated backup filenames', () => {
    assert.equal(isSafeBackupFilename('loda-backup-20261224T030000000Z.json'), true);
    assert.equal(isSafeBackupFilename('loda-backup-abc123.json'), true);
  });

  it('rejects path traversal and arbitrary names', () => {
    assert.equal(isSafeBackupFilename('../loda-backup-abc.json'), false);
    assert.equal(isSafeBackupFilename('backups/loda-backup-abc.json'), false);
    assert.equal(isSafeBackupFilename('loda-backup-../abc.json'), false);
    assert.equal(isSafeBackupFilename('loda-backup-.json'), false);
    assert.equal(isSafeBackupFilename('loda-backup-abc.json.bak'), false);
    assert.equal(isSafeBackupFilename('other.json'), false);
    assert.equal(isSafeBackupFilename(''), false);
  });
});
