import { MAX_BACKUP_FILES, WORKER_VERSION } from '../shared/constants';
import type { BackupEntry } from '../shared/types';
import type { Env } from './env';
import { nowIso } from './http';

const BACKUP_PREFIX = 'backups/';

export async function buildBackupSnapshot(env: Env): Promise<{ json: string; createdAt: string }> {
  const createdAt = nowIso();
  const [settings, categories, apps, versions, screenshots, downloadDaily] = await Promise.all([
    env.DB.prepare('SELECT key, value, updated_at FROM settings ORDER BY key').all(),
    env.DB.prepare('SELECT * FROM categories ORDER BY sort_order ASC, name_ar ASC').all(),
    env.DB.prepare('SELECT * FROM apps ORDER BY created_at ASC').all(),
    env.DB.prepare('SELECT * FROM versions ORDER BY created_at ASC').all(),
    env.DB.prepare('SELECT * FROM screenshots ORDER BY app_id, sort_order ASC').all(),
    env.DB.prepare(
      `SELECT day, app_id, version_id, COUNT(*) AS downloads
       FROM downloads WHERE is_resume = 0
       GROUP BY day, app_id, version_id ORDER BY day DESC LIMIT 50000`,
    ).all(),
  ]);

  const backup = {
    format: 'loda-backup',
    formatVersion: 1,
    workerVersion: WORKER_VERSION,
    createdAt,
    data: {
      settings: settings.results ?? [],
      categories: categories.results ?? [],
      apps: apps.results ?? [],
      versions: versions.results ?? [],
      screenshots: screenshots.results ?? [],
      downloadDaily: downloadDaily.results ?? [],
    },
  };
  return { json: JSON.stringify(backup, null, 2), createdAt };
}

function backupFilename(createdAt: string): string {
  const compact = createdAt.replace(/[-:.]/g, '');
  return `loda-backup-${compact}.json`;
}

export function isSafeBackupFilename(name: string): boolean {
  return /^loda-backup-[0-9A-Za-z]+\.json$/.test(name);
}

async function pruneBackups(env: Env, keep: number): Promise<void> {
  const listed = await env.BUCKET.list({ prefix: BACKUP_PREFIX, limit: 1000 });
  const objects = [...(listed.objects ?? [])].sort(
    (a, b) => new Date(b.uploaded).getTime() - new Date(a.uploaded).getTime(),
  );
  for (const object of objects.slice(keep)) {
    try {
      await env.BUCKET.delete(object.key);
    } catch (error) {
      console.error('failed to prune backup', object.key, error);
    }
  }
}

export async function createBackup(
  env: Env,
  trigger: 'manual' | 'scheduled',
): Promise<BackupEntry> {
  const { json, createdAt } = await buildBackupSnapshot(env);
  const filename = backupFilename(createdAt);
  const key = `${BACKUP_PREFIX}${filename}`;
  const bytes = new TextEncoder().encode(json);
  const object = await env.BUCKET.put(key, bytes, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { trigger, createdAt },
  });
  await pruneBackups(env, MAX_BACKUP_FILES);
  return {
    key,
    filename,
    size: bytes.byteLength,
    uploadedAt: object?.uploaded?.toISOString() ?? createdAt,
  };
}

export async function listBackups(env: Env): Promise<BackupEntry[]> {
  const listed = await env.BUCKET.list({ prefix: BACKUP_PREFIX, limit: 1000 });
  return (listed.objects ?? [])
    .map((object) => ({
      key: object.key,
      filename: object.key.slice(BACKUP_PREFIX.length),
      size: Number(object.size),
      uploadedAt: new Date(object.uploaded).toISOString(),
    }))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function runScheduledMaintenance(env: Env): Promise<void> {
  const now = nowIso();
  try {
    const backup = await createBackup(env, 'scheduled');
    await env.DB.prepare(
      `INSERT INTO audit_log (id, admin_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, NULL, 'backup.scheduled', 'backup', ?, ?, ?)`,
    )
      .bind(crypto.randomUUID(), backup.filename, JSON.stringify({ size: backup.size }), now)
      .run();
  } catch (error) {
    console.error('scheduled backup failed', error);
  }

  try {
    const { cleanupStaleUploads } = await import('./routes/uploads');
    await cleanupStaleUploads(env);
  } catch (error) {
    console.error('stale upload cleanup failed', error);
  }

  try {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const yearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM login_attempts WHERE created_at < ?').bind(weekAgo),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(weekAgo),
      env.DB.prepare('DELETE FROM downloads WHERE created_at < ?').bind(yearAgo),
    ]);
  } catch (error) {
    console.error('scheduled cleanup failed', error);
  }
}
