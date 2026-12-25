#!/usr/bin/env node
/**
 * نشر متجر لودا عبر Cloudflare Workers REST API مباشرة (بديل احتياطي عند تعذّر Wrangler).
 *
 * المتطلبات:
 *   - CLOUDFLARE_API_TOKEN و CLOUDFLARE_ACCOUNT_ID في البيئة أو في ~/.config/loda/cloudflare.env
 *   - بناء الواجهة أولًا: npm run build
 *   - حزمة العامل: npm run build:worker
 *   - اختياري عند أول نشر: SETUP_TOKEN لتفعيل الإعداد الأولي
 *
 * الاستخدام: node scripts/deploy-api.mjs
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blake3 } from '@noble/hashes/blake3';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvFile() {
  const envPath = path.join(process.env.HOME || '', '.config', 'loda', 'cloudflare.env');
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index <= 0) continue;
    out[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1);
  }
  return out;
}

const fileEnv = loadEnvFile();
const envValue = (key) => process.env[key] ?? fileEnv[key] ?? '';
const accountId = envValue('CLOUDFLARE_ACCOUNT_ID');
const apiToken = envValue('CLOUDFLARE_API_TOKEN');
if (!accountId || !apiToken) {
  console.error('CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_API_TOKEN مطلوبان.');
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'));
const scriptName = config.name;
const assetsDir = path.join(root, config.assets?.directory ?? 'dist/client');
const workerBundle = path.join(root, 'dist/worker/index.js');
if (!fs.existsSync(path.join(assetsDir, 'index.html'))) {
  console.error('الواجهة غير مبنية. شغّل npm run build أولًا.');
  process.exit(1);
}
if (!fs.existsSync(workerBundle)) {
  console.error('حزمة العامل غير مبنية. شغّل npm run build:worker أولًا.');
  process.exit(1);
}

function apiRequest(method, apiPath, { token = apiToken, body, contentType, binary, extraHeaders = {} } = {}) {
  return new Promise((resolve, reject) => {
    const payload = binary ? body : body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...extraHeaders,
    };
    if (payload) {
      headers['Content-Type'] = contentType ?? 'application/json';
      headers['Content-Length'] = String(payload.length);
    }
    const req = https.request(
      {
        hostname: 'api.cloudflare.com',
        port: 443,
        path: `/client/v4${apiPath}`,
        method,
        headers,
        timeout: 180_000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            // keep raw text
          }
          if (res.statusCode && res.statusCode >= 400) {
            const detail = json?.errors?.map((item) => `${item.code}: ${item.message}`).join('; ') || text.slice(0, 300);
            reject(new Error(`${method} ${apiPath} -> HTTP ${res.statusCode}: ${detail}`));
            return;
          }
          if (json && json.success === false) {
            const detail = json.errors?.map((item) => `${item.code}: ${item.message}`).join('; ') || 'unknown error';
            reject(new Error(`${method} ${apiPath} -> ${detail}`));
            return;
          }
          resolve(json?.result ?? json);
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error(`Request timeout: ${method} ${apiPath}`)));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function buildMultipart(parts) {
  const boundary = `----loda${crypto.randomBytes(12).toString('hex')}`;
  const chunks = [];
  for (const part of parts) {
    let disposition = `Content-Disposition: form-data; name="${part.name}"`;
    if (part.filename) disposition += `; filename="${part.filename}"`;
    let header = `--${boundary}\r\n${disposition}\r\n`;
    if (part.contentType) header += `Content-Type: ${part.contentType}\r\n`;
    header += '\r\n';
    chunks.push(Buffer.from(header, 'utf8'), part.data, Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

const MIME_TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  webmanifest: 'application/manifest+json',
};

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  return MIME_TYPES[ext] ?? 'application/octet-stream';
}

function listAssetFiles(dir, prefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.name === '_headers' || entry.name === '_redirects' || entry.name === '.assetsignore') continue;
    if (entry.isDirectory()) results.push(...listAssetFiles(path.join(dir, entry.name), relative));
    else if (entry.isFile()) results.push(relative);
  }
  return results;
}

async function uploadAssets() {
  const files = listAssetFiles(assetsDir);
  const manifest = {};
  const byHash = new Map();
  const encoder = new TextEncoder();
  for (const relative of files) {
    const filePath = path.join(assetsDir, relative);
    const data = fs.readFileSync(filePath);
    const base64 = data.toString('base64');
    const ext = path.extname(filePath).slice(1);
    const hash = Buffer.from(blake3(encoder.encode(base64 + ext))).toString('hex').slice(0, 32);
    manifest[`/${relative}`] = { hash, size: data.length };
    byHash.set(hash, { relative, base64, contentType: contentTypeFor(filePath) });
  }
  console.log(`Assets: ${files.length} files, manifest ready.`);
  const session = await apiRequest(
    'POST',
    `/accounts/${accountId}/workers/scripts/${scriptName}/assets-upload-session`,
    { body: { manifest } },
  );
  const buckets = session?.buckets ?? [];
  let completionJwt = session?.jwt;
  if (!completionJwt) throw new Error('Missing assets session JWT.');
  let uploaded = 0;
  for (const bucket of buckets) {
    const parts = bucket.map((hash) => {
      const entry = byHash.get(hash);
      if (!entry) throw new Error(`Asset hash ${hash} missing from local manifest.`);
      uploaded += 1;
      return {
        name: hash,
        filename: hash,
        contentType: entry.contentType,
        data: Buffer.from(entry.base64, 'utf8'),
      };
    });
    const multipart = buildMultipart(parts);
    const result = await apiRequest('POST', `/accounts/${accountId}/workers/assets/upload?base64=true`, {
      token: completionJwt,
      body: multipart.body,
      contentType: multipart.contentType,
      binary: true,
    });
    if (result?.jwt) completionJwt = result.jwt;
  }
  console.log(`Assets uploaded: ${uploaded}/${files.length} (JWT issued).`);
  return completionJwt;
}

function collectBindings() {
  const bindings = [];
  for (const db of config.d1_databases ?? []) {
    bindings.push({ type: 'd1', name: db.binding, database_id: db.database_id });
  }
  for (const bucket of config.r2_buckets ?? []) {
    bindings.push({ type: 'r2_bucket', name: bucket.binding, bucket_name: bucket.bucket_name });
  }
  if (config.assets?.binding) bindings.push({ type: 'assets', name: config.assets.binding });
  for (const [name, value] of Object.entries(config.vars ?? {})) {
    bindings.push({ type: 'plain_text', name, text: String(value) });
  }
  if (process.env.LODA_CDN_DOMAIN) {
    bindings.push({ type: 'plain_text', name: 'LODA_CDN_DOMAIN', text: process.env.LODA_CDN_DOMAIN });
  }
  const setupToken = process.env.SETUP_TOKEN ?? '';
  if (setupToken) bindings.push({ type: 'secret_text', name: 'SETUP_TOKEN', text: setupToken });
  return bindings;
}

async function deployWorker(assetsJwt) {
  const assetConfig = {
    not_found_handling: config.assets?.not_found_handling,
    run_worker_first: config.assets?.run_worker_first,
  };
  for (const key of ['html_handling', 'base_path']) {
    if (config.assets?.[key] !== undefined) assetConfig[key] = config.assets[key];
  }
  for (const file of ['_headers', '_redirects']) {
    const full = path.join(assetsDir, file);
    if (fs.existsSync(full)) assetConfig[file] = fs.readFileSync(full, 'utf8');
  }
  const metadata = {
    main_module: 'index.js',
    compatibility_date: config.compatibility_date,
    bindings: collectBindings(),
    assets: { jwt: assetsJwt, config: assetConfig },
    ...(config.observability?.enabled ? { observability: { enabled: true } } : {}),
  };
  const moduleData = fs.readFileSync(workerBundle);
  const multipart = buildMultipart([
    { name: 'metadata', data: Buffer.from(JSON.stringify(metadata), 'utf8'), contentType: 'application/json' },
    { name: 'index.js', filename: 'index.js', contentType: 'application/javascript+module', data: moduleData },
  ]);
  const result = await apiRequest('PUT', `/accounts/${accountId}/workers/scripts/${scriptName}`, {
    body: multipart.body,
    contentType: multipart.contentType,
    binary: true,
  });
  console.log(`Worker deployed: ${scriptName} (${result?.id ?? 'ok'}).`);
  await apiRequest('POST', `/accounts/${accountId}/workers/scripts/${scriptName}/subdomain`, {
    body: { enabled: true, previews_enabled: false },
    extraHeaders: { 'Cloudflare-Workers-Script-Api-Date': '2025-08-01' },
  });
  const crons = config.triggers?.crons ?? [];
  if (crons.length > 0) {
    await apiRequest('PUT', `/accounts/${accountId}/workers/scripts/${scriptName}/schedules`, {
      body: crons.map((cron) => ({ cron })),
    });
  }
}

await uploadAssets()
  .then((jwt) => deployWorker(jwt))
  .then(() => {
    const publicUrl = config.vars?.LODA_PUBLIC_URL || `https://${scriptName}.workers.dev`;
    console.log(`Public URL: ${publicUrl}`);
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
