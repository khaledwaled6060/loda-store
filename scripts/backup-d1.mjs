#!/usr/bin/env node
/**
 * تصدير نسخة SQL من قاعدة بيانات D1.
 *
 * الاستخدام:
 *   node scripts/backup-d1.mjs --remote
 *   node scripts/backup-d1.mjs --local
 *   node scripts/backup-d1.mjs --remote --output backups/manual.sql
 *
 * تقرأ بيانات الاعتماد من CLOUDFLARE_API_TOKEN و CLOUDFLARE_ACCOUNT_ID
 * أو من ~/.config/loda/cloudflare.env عند النشر عن بُعد.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const remote = args.includes('--remote');
const local = args.includes('--local');
const outputIndex = args.indexOf('--output');
const stamp = new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15) + 'Z';
const output = path.resolve(root, outputIndex >= 0 ? args[outputIndex + 1] : `backups/d1-${stamp}.sql`);

if (remote === local) {
  console.error('حدّد أحد الخيارين: --remote أو --local');
  process.exit(1);
}

fs.mkdirSync(path.dirname(output), { recursive: true });

if (local) {
  execFileSync('npx', ['wrangler', 'd1', 'export', 'loda-store', '--local', '--output', output, '--skip-confirmation'], {
    cwd: root,
    stdio: 'inherit',
  });
  console.log(`Exported local D1 to ${output}`);
  process.exit(0);
}

function readEnv() {
  const merged = { ...process.env };
  const envPath = path.join(process.env.HOME || '', '.config', 'loda', 'cloudflare.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const index = trimmed.indexOf('=');
      if (index > 0 && !(trimmed.slice(0, index) in merged)) {
        merged[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1);
      }
    }
  }
  return merged;
}

const env = readEnv();
const accountId = env.CLOUDFLARE_ACCOUNT_ID;
const databaseId = env.CLOUDFLARE_D1_DATABASE_ID;
const token = env.CLOUDFLARE_API_TOKEN;
if (!accountId || !databaseId || !token) {
  console.error('CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_D1_DATABASE_ID و CLOUDFLARE_API_TOKEN مطلوبة.');
  process.exit(1);
}

const api = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/export`;
let bookmark;
let finalResponse;
for (let attempt = 0; attempt < 60; attempt += 1) {
  const res = await fetch(api, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ output_format: 'polling', dump_options: {}, current_bookmark: bookmark }),
  });
  const payload = await res.json();
  const json = payload.result ?? payload;
  if (payload.success === false || json.success === false) {
    throw new Error(payload.errors?.map((e) => e.message).join('; ') || json.error || 'D1 export failed');
  }
  for (const message of json.messages ?? []) console.log(message);
  if (json.status === 'complete') {
    finalResponse = json;
    break;
  }
  if (json.status === 'error') throw new Error(json.error || 'D1 export error');
  bookmark = json.at_bookmark;
  if (!bookmark) throw new Error('D1 export did not return a bookmark');
}
if (!finalResponse?.result?.signed_url) throw new Error('D1 export did not return a signed URL');

const sql = await fetch(finalResponse.result.signed_url);
if (!sql.ok) throw new Error(`Failed to download export (${sql.status})`);
fs.writeFileSync(output, Buffer.from(await sql.arrayBuffer()));
console.log(`Exported remote D1 to ${output}`);
