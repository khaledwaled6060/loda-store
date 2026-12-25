#!/usr/bin/env node
/**
 * مستورد الكتالوج القانوني لمتجر لودا.
 *
 * لا ينشئ تطبيقات وهمية: يقرأ ملفات IPA حقيقية وبياناتها من ملف manifest،
 * ويتحقق محليًا من بنية ZIP وInfo.plist ومطابقة CFBundleIdentifier وSHA-256،
 * ثم يرفعها إلى R2 عبر واجهة الإدارة وينشرها.
 *
 * الاستخدام:
 *   node --import tsx scripts/import-catalog.mjs catalog/manifest.json
 *
 * بيانات الدخول تُقرأ من ~/.config/loda/admin-credentials.txt ولا تُطبع.
 * مثال بنية manifest (بدون تطبيقات وهمية — ضع بياناتك القانونية فقط):
 * {
 *   "apps": [{
 *     "slug": "my-open-source-app",
 *     "name": "اسم التطبيق",
 *     "bundleId": "com.example.myapp",
 *     "developerName": "المطوّر أو الجهة المصرّحة",
 *     "description": "وصف...",
 *     "categorySlug": "utilities",
 *     "sourceUrl": "https://...",
 *     "licenseNote": "مفتوح المصدر برخصة MIT / إذن صريح من المطوّر",
 *     "icon": "catalog/my-app/icon.png",
 *     "screenshots": ["catalog/my-app/shot1.png"],
 *     "versions": [{ "ipa": "catalog/my-app/1.0.0.ipa", "version": "1.0.0", "build": "1", "minOs": "16.0" }]
 *   }]
 * }
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { validateIpaStructure } from '../src/worker/ipa.ts';

const root = process.cwd();
const manifestPath = path.resolve(root, process.argv[2] ?? 'catalog/manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error(`ملف الكتالوج غير موجود: ${manifestPath}`);
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(manifest.apps) || manifest.apps.length === 0) {
  console.error('لا توجد تطبيقات في manifest.');
  process.exit(1);
}

function readCredentials() {
  const file = path.join(process.env.HOME || '', '.config', 'loda', 'admin-credentials.txt');
  const text = fs.readFileSync(file, 'utf8');
  const get = (key) => (text.match(new RegExp(`^${key}=(.*)$`, 'm')) || [])[1] ?? '';
  return { email: get('ADMIN_EMAIL'), password: get('ADMIN_PASSWORD') };
}

const baseUrl = (process.env.LODA_PUBLIC_URL || 'https://loda.loda-store.workers.dev').replace(/\/+$/, '');
const base = new URL(baseUrl);
let sessionCookie = '';

function request(method, pathname, { body, contentType, raw } = {}) {
  return new Promise((resolve, reject) => {
    const payload = raw ?? (body === undefined ? undefined : Buffer.from(JSON.stringify(body)));
    const headers = {};
    if (payload) {
      headers['Content-Type'] = contentType ?? 'application/json';
      headers['Content-Length'] = String(payload.length);
    }
    if (sessionCookie) headers.Cookie = sessionCookie;
    const req = https.request(
      {
        hostname: base.hostname,
        port: 443,
        method,
        path: pathname,
        headers,
        timeout: 300_000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const setCookie = res.headers['set-cookie'];
          if (setCookie) sessionCookie = setCookie.map((c) => c.split(';')[0]).join('; ');
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            // raw response
          }
          if (res.statusCode >= 400) {
            reject(new Error(`${method} ${pathname} -> ${res.statusCode}: ${text.slice(0, 400)}`));
            return;
          }
          resolve(json);
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error(`timeout: ${method} ${pathname}`)));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function buildMultipart(fieldName, filePath) {
  const boundary = `----loda${crypto.randomBytes(10).toString('hex')}`;
  const data = fs.readFileSync(filePath);
  const name = path.basename(filePath);
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { body: Buffer.concat([head, data, tail]), contentType: `multipart/form-data; boundary=${boundary}` };
}

function localReader(bytes) {
  return {
    size: bytes.length,
    async read(offset, length) {
      return bytes.subarray(offset, offset + length);
    },
  };
}

async function login() {
  const creds = readCredentials();
  await request('POST', '/api/auth/login', { body: { email: creds.email, password: creds.password } });
}

async function main() {
  await login();
  const categories = (await request('GET', '/api/admin/categories')).items;
  const existingApps = (await request('GET', '/api/admin/apps')).items;
  let published = 0;

  for (const entry of manifest.apps) {
    const ipaEntries = [];
    for (const version of entry.versions ?? []) {
      const ipaPath = path.resolve(path.dirname(manifestPath), version.ipa);
      const bytes = fs.readFileSync(ipaPath);
      const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
      const validation = await validateIpaStructure(localReader(bytes), { bundleId: entry.bundleId });
      if (!validation.ok) {
        throw new Error(`${entry.slug} / ${version.version}: فشل فحص IPA — ${validation.error}`);
      }
      ipaEntries.push({ version, fileName: path.basename(ipaPath), bytes, sha256 });
    }
    if (ipaEntries.length === 0) {
      throw new Error(`${entry.slug}: لا توجد إصدارات IPA للرفع.`);
    }

    const category = categories.find((item) => item.slug === entry.categorySlug);
    const payload = {
      slug: entry.slug,
      name: entry.name,
      nameEn: entry.nameEn ?? '',
      bundleId: entry.bundleId,
      developerName: entry.developerName,
      subtitle: entry.subtitle ?? '',
      description: entry.description ?? '',
      categoryId: category?.id ?? null,
      tintColor: entry.tintColor ?? '#F5B942',
      sourceUrl: entry.sourceUrl ?? '',
      licenseNote: entry.licenseNote ?? '',
      featured: Boolean(entry.featured),
      featuredRank: Number(entry.featuredRank ?? 0),
    };
    const found = existingApps.find((item) => item.slug === entry.slug);
    const appId = found
      ? (await request('PATCH', `/api/admin/apps/${encodeURIComponent(found.id)}`, { body: payload })).app.id
      : (await request('POST', '/api/admin/apps', { body: payload })).app.id;

    if (entry.icon) {
      const multipart = buildMultipart('file', path.resolve(path.dirname(manifestPath), entry.icon));
      await request('POST', `/api/admin/apps/${encodeURIComponent(appId)}/icon`, {
        body: multipart.body,
        contentType: multipart.contentType,
      });
    }
    for (const shot of entry.screenshots ?? []) {
      const multipart = buildMultipart('file', path.resolve(path.dirname(manifestPath), shot));
      await request('POST', `/api/admin/apps/${encodeURIComponent(appId)}/screenshots`, {
        body: multipart.body,
        contentType: multipart.contentType,
      });
    }

    for (const { version, fileName, bytes, sha256 } of ipaEntries) {
      const session = await request('POST', '/api/admin/uploads', {
        body: {
          appId,
          version: version.version,
          build: version.build ?? '',
          minOs: version.minOs ?? null,
          changelog: version.changelog ?? '',
          publish: true,
          fileName,
          totalSize: bytes.length,
          sha256,
        },
      });
      for (let part = 1; part <= session.partsCount; part += 1) {
        const start = (part - 1) * session.partSize;
        const slice = bytes.subarray(start, Math.min(bytes.length, start + session.partSize));
        await request('PUT', `/api/admin/uploads/${encodeURIComponent(session.id)}/parts/${part}`, {
          body: slice,
          contentType: 'application/octet-stream',
        });
      }
      await request('POST', `/api/admin/uploads/${encodeURIComponent(session.id)}/complete`, { body: {} });
      console.log(`✓ ${entry.slug} ${version.version} (${bytes.length} bytes, SHA-256 verified)`);
    }

    await request('POST', `/api/admin/apps/${encodeURIComponent(appId)}/status`, { body: { status: 'published' } });
    published += 1;
  }
  console.log(`تم نشر ${published} تطبيق/تطبيقات بنجاح.`);
}

await main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
