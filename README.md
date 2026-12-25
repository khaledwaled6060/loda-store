# Loda Store

An English-first platform for distributing **authorized iOS apps**, built on Cloudflare Workers + D1 + R2, with an admin dashboard and ready-made feeds for AltStore, SideStore, Feather, and ESign.

> **Legal policy:** Loda Store does not host pirated, cracked, or modified apps without permission. Only apps you are licensed to redistribute or have explicit developer authorization for may be uploaded. The catalog stays empty until legally distributable IPAs are supplied — no fake apps or placeholder links.

## Features

- **Discovery:** Arabic-normalized instant search with suggestions, category filters, sorting (featured, newest, most downloaded, name, versions), favorites, trending/popular sections, and related apps.
- **Download manager:** real byte progress, speed/ETA, `Range` pause/resume, automatic retry, SHA-256 verification, and local download history (IndexedDB). Downloading never claims installation.
  - **Verification boundary:** SHA-256 is computed in the browser only for files **≤ 128 MiB** (buffered temporarily, saved only after digest match). Larger files are handed off to the browser's native download manager without client-side verification; server-side validation still runs at upload time.
- **PWA / iPhone:** English `manifest.webmanifest` (`dir: "ltr"`, standalone), 180×180 `apple-touch-icon`, 192/512 icons.
- **Admin:** role-based access (`owner`, `editor`, `viewer`), user management, validated multipart IPA uploads (ZIP + `Info.plist` + `bundleId` + SHA-256), categories, settings, analytics, audit log, backups, system health.
- **Feeds:** generated dynamically from D1 with short-lived isolate caching (60s) and invalidation on admin mutations.

## Live

- Store: https://loda.loda-store.workers.dev
- Admin: `/admin` · My Apps: `/my-apps` · Downloads: `/downloads`
- Feeds: `/feeds/altstore.json`, `/feeds/feather-esign.json`, `/feeds/master.json`
- Health: `/api/health`

## Architecture

| Layer | Technology |
| --- | --- |
| Client | React + Vite + TypeScript, custom CSS, English RTL-free LTR layout |
| Worker | Hono on Cloudflare Workers with static assets |
| Database | Cloudflare D1 (`loda-store`) |
| Storage | Cloudflare R2 (`loda-ipa`) for IPAs, images, and JSON backups |
| Downloads | `/d/:slug/:version` with `Range` support; `GET` counting excludes resume ranges (`is_resume` raw rows kept) |
| Schedule | Cron `0 3 * * *` for cleanup |

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars   # set a long random SETUP_TOKEN
npm run db:migrate:local
npm run dev:all                  # Wrangler on 8787 + Vite on 5173
```

Checks:
```bash
npm run typecheck
npm test          # 65 unit + route integration tests
npm run build
```

## Deployment

Standard Wrangler (used by GitHub Actions on push to `main`):

```bash
source ~/.config/loda/cloudflare.env   # CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID
npm run db:migrate:remote
npm run deploy
```

Fallback REST deploy when Wrangler is blocked: `npm run deploy:api`.

GitHub Actions (`.github/workflows/deploy.yml`) runs typecheck, tests, client build, D1 migrations, and deploy when `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets are present.

### Variables & secrets

| Name | Type | Description |
| --- | --- | --- |
| `SETUP_TOKEN` | secret | One-time token for creating the first admin; delete after setup |
| `LODA_PUBLIC_URL` | var | Public base URL used in feeds (defaults to request origin) |
| `LODA_CDN_DOMAIN` | var | Optional R2/CDN domain; `/d/` redirects there after tracking |
| `APP_ORIGIN` | var | Extra allowed origin for admin mutations in local development |

Credentials live outside the repo in `~/.config/loda/cloudflare.env` and `~/.config/loda/admin-credentials.txt` (mode `600`).

## Importing an authorized catalog

Put legally distributable IPAs and assets under `catalog/` and create `catalog/manifest.json` (schema documented in the header of `scripts/import-catalog.mjs`), then:

```bash
npm run catalog:import -- catalog/manifest.json
```

The importer validates ZIP/`Info.plist`/`bundleId`/SHA-256 locally before uploading and publishing via the admin API. For a safe dry-run, point `LODA_PUBLIC_URL` at a staging Worker with separate D1/R2 bindings.

## Backups & restore

- Admin dashboard creates JSON snapshots in R2 `backups/` (last 30 retained).
- SQL export: `node scripts/backup-d1.mjs --remote` or `--local` → `backups/d1-*.sql`.
- Restore via `wrangler d1 execute loda-store --remote --file=backups/d1-....sql`.

## License

MIT — subject to the legal/source policy above.
