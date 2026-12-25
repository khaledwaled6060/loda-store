import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Hono } from 'hono';
import { SESSION_COOKIE } from '../src/shared/constants';
import { canTransitionUserAppStatus, isUserAppOwner } from '../src/shared/user-apps';
import { sha256Hex } from '../src/worker/crypto';
import { ApiError } from '../src/worker/http';
import type { AppEnv } from '../src/worker/env';
import { userAppsRoutes } from '../src/worker/routes/userApps';

interface Row {
  id: string;
  user_id: string;
  app_id: string | null;
  source_url: string | null;
  status: 'pending' | 'signed' | 'installed';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const CATALOG_APP = { id: 'app-1', slug: 'demo-app', name: 'تطبيق تجريبي' };
const USER_A = { id: 'user-a', email: 'a@loda.local', role: 'owner' };
const USER_B = { id: 'user-b', email: 'b@loda.local', role: 'editor' };

async function createMockEnv(tokens: Record<string, string>) {
  const hashedTokens: Record<string, string> = {};
  for (const [token, userId] of Object.entries(tokens)) {
    hashedTokens[await sha256Hex(token)] = userId;
  }
  const rows: Row[] = [];
  const exec = (sqlRaw: string, args: unknown[]) => {
    const sql = sqlRaw.replace(/\s+/g, ' ').trim();
    const first = () => {
      if (sql.includes('FROM sessions s JOIN admins a')) {
        const [tokenHash] = args;
        for (const [tokenHash, userId] of Object.entries(hashedTokens)) {
          if (tokenHash === args[0]) {
            const user = userId === USER_A.id ? USER_A : USER_B;
            return Promise.resolve({
              session_id: 'session-1',
              expires_at: '2099-01-01T00:00:00Z',
              ...user,
              password_hash: 'x',
              password_salt: 'x',
              iterations: 100000,
              created_at: '2026-01-01T00:00:00Z',
              updated_at: '2026-01-01T00:00:00Z',
              last_login_at: null,
            });
          }
        }
      }
      if (sql.startsWith('SELECT id FROM apps WHERE id = ?')) {
        return Promise.resolve(args[0] === CATALOG_APP.id ? { id: CATALOG_APP.id } : null);
      }
      if (sql.startsWith('SELECT u.*, a.slug AS app_slug') && sql.includes('WHERE u.id = ?')) {
        const [id] = args;
        const row = rows.find((item) => item.id === id);
        return Promise.resolve(row ? withJoin(row) : null);
      }
      return Promise.resolve(null);
    };
    const all = () => {
      if (sql.startsWith('SELECT u.*, a.slug AS app_slug') && sql.includes('WHERE u.user_id = ?')) {
        const [userId] = args;
        return Promise.resolve({ results: rows.filter((r) => r.user_id === userId).map(withJoin) });
      }
      return Promise.resolve({ results: [] });
    };
    const run = () => {
      if (sql.startsWith('INSERT INTO user_apps')) {
        const [id, userId, appId, sourceUrl, notes, createdAt, updatedAt] = args;
        rows.push({
          id: String(id),
          user_id: String(userId),
          app_id: (appId as string | null) ?? null,
          source_url: (sourceUrl as string | null) ?? null,
          status: 'pending',
          notes: (notes as string | null) ?? null,
          created_at: String(createdAt),
          updated_at: String(updatedAt),
        });
      } else if (sql.startsWith('UPDATE user_apps SET')) {
        const row = rows.find((r) => r.id === args[args.length - 2] && r.user_id === args[args.length - 1]);
        if (row) {
          const setPart = sql.slice(sql.indexOf('SET') + 3, sql.indexOf('WHERE'));
          const fields = setPart.split(',').map((part) => part.trim().split('=')[0].trim());
          fields.forEach((field, index) => {
            if (field === 'status') row.status = args[index] as Row['status'];
            else if (field === 'source_url') row.source_url = (args[index] as string | null) ?? null;
            else if (field === 'notes') row.notes = (args[index] as string | null) ?? null;
            else if (field === 'updated_at') row.updated_at = String(args[index]);
          });
        }
      } else if (sql.startsWith('DELETE FROM user_apps')) {
        const index = rows.findIndex((r) => r.id === args[0] && r.user_id === args[1]);
        if (index >= 0) rows.splice(index, 1);
      }
      return Promise.resolve({ success: true, meta: { changes: 1 } });
    };
    return { first, all, run };
  };
  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => exec(sql, args),
      ...exec(sql, []),
    }),
    batch: async (statements: unknown[]) => Promise.all(statements),
  };
  return { rows, env: { DB } as unknown as AppEnv['Bindings'] };
}

function withJoin(row: Row) {
  return {
    ...row,
    app_slug: row.app_id === CATALOG_APP.id ? CATALOG_APP.slug : null,
    app_name: row.app_id === CATALOG_APP.id ? CATALOG_APP.name : null,
  };
}

function makeApp(env: AppEnv['Bindings']) {
  const app = new Hono<AppEnv>();
  app.onError((error, c) =>
    error instanceof ApiError
      ? c.json({ error: error.code, message: error.message }, error.status as 400)
      : c.json({ error: 'internal_error', message: error.message }, 500),
  );
  app.route('/', userAppsRoutes);
  return (path: string, init: RequestInit = {}, token?: string) =>
    app.request(
      path,
      {
        ...init,
        headers: {
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Cookie: `${SESSION_COOKIE}=${token}` } : {}),
          ...init.headers,
        },
      },
      env,
    );
}

describe('user app status transitions and ownership', () => {
  it('allows forward progress and re-signing, blocks invalid jumps', () => {
    assert.equal(canTransitionUserAppStatus('pending', 'signed'), true);
    assert.equal(canTransitionUserAppStatus('signed', 'installed'), true);
    assert.equal(canTransitionUserAppStatus('installed', 'signed'), true);
    assert.equal(canTransitionUserAppStatus('pending', 'installed'), false);
    assert.equal(canTransitionUserAppStatus('installed', 'pending'), false);
  });

  it('matches ownership strictly', () => {
    assert.equal(isUserAppOwner('user-a', 'user-a'), true);
    assert.equal(isUserAppOwner('user-a', 'user-b'), false);
    assert.equal(isUserAppOwner('', 'user-a'), false);
  });
});

describe('user-apps routes', () => {
  it('requires authentication', async () => {
    const { env } = await createMockEnv({});
    const req = makeApp(env);
    const res = await req('/api/user-apps');
    assert.equal(res.status, 401);
  });

  it('scopes listing, updates and deletion to the active user only', async () => {
    const tokenA = 'token-a';
    const tokenB = 'token-b';
    const { env, rows } = await createMockEnv({ [tokenA]: USER_A.id, [tokenB]: USER_B.id });
    const req = makeApp(env);

    const created = await req(
      '/api/user-apps',
      { method: 'POST', body: JSON.stringify({ appId: CATALOG_APP.id, notes: 'تجربة' }) },
      tokenA,
    );
    assert.equal(created.status, 201);
    const body = (await created.json()) as { item: { id: string; status: string; appSlug: string } };
    assert.equal(body.item.status, 'pending');
    assert.equal(body.item.appSlug, CATALOG_APP.slug);
    assert.equal(rows.length, 1);

    const listA = await req('/api/user-apps', {}, tokenA);
    const listB = await req('/api/user-apps', {}, tokenB);
    assert.equal(((await listA.json()) as { items: unknown[] }).items.length, 1);
    assert.equal(((await listB.json()) as { items: unknown[] }).items.length, 0);

    const foreignPatch = await req(
      `/api/user-apps/${body.item.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'signed' }) },
      tokenB,
    );
    assert.equal(foreignPatch.status, 404);

    const foreignDelete = await req(`/api/user-apps/${body.item.id}`, { method: 'DELETE' }, tokenB);
    assert.equal(foreignDelete.status, 404);
    assert.equal(rows.length, 1);

    const invalid = await req(
      `/api/user-apps/${body.item.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'installed' }) },
      tokenA,
    );
    assert.equal(invalid.status, 400);

    const signed = await req(
      `/api/user-apps/${body.item.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'signed' }) },
      tokenA,
    );
    assert.equal(signed.status, 200);
    const installed = await req(
      `/api/user-apps/${body.item.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'installed' }) },
      tokenA,
    );
    assert.equal(installed.status, 200);

    const deleted = await req(`/api/user-apps/${body.item.id}`, { method: 'DELETE' }, tokenA);
    assert.equal(deleted.status, 200);
    assert.equal(rows.length, 0);
  });

  it('accepts manual metadata without a catalog app', async () => {
    const token = 'token-a';
    const { env } = await createMockEnv({ [token]: USER_A.id });
    const res = await makeApp(env)(
      '/api/user-apps',
      { method: 'POST', body: JSON.stringify({ sourceUrl: 'https://example.com/app.ipa', notes: 'يدوي' }) },
      token,
    );
    assert.equal(res.status, 201);
    const body = (await res.json()) as { item: { appId: string | null; sourceUrl: string } };
    assert.equal(body.item.appId, null);
    assert.equal(body.item.sourceUrl, 'https://example.com/app.ipa');
  });
});
