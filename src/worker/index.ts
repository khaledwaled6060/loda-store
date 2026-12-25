import { Hono } from 'hono';
import type { AppEnv, Env } from './env';
import { requireAdmin } from './auth';
import { runScheduledMaintenance } from './backup';
import { invalidateFeeds } from './feeds';
import { ApiError, isAllowedMutationOrigin } from './http';
import { publicRoutes } from './routes/public';
import { authRoutes } from './routes/auth';
import { adminRoutes } from './routes/admin';
import { uploadRoutes } from './routes/uploads';
import { userAppsRoutes } from './routes/userApps';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const app = new Hono<AppEnv>();

app.use('*', async (c, next) => {
  await next();
  const headers = c.res.headers;
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (!headers.has('Content-Security-Policy')) {
    headers.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  }
  if (new URL(c.req.url).protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
});

app.use('/api/*', async (c, next) => {
  if (!SAFE_METHODS.has(c.req.method)) {
    const origin = c.req.header('origin');
    if (!isAllowedMutationOrigin(origin, new URL(c.req.url).origin, c.env.APP_ORIGIN)) {
      return c.json(
        { error: 'origin_not_allowed', message: 'طلب من مصدر غير مسموح به.' },
        403,
      );
    }
  }
  await next();
});

app.use('/api/admin/*', requireAdmin);

app.use('/api/admin/*', async (c, next) => {
  await next();
  if (c.res.status < 400 && !SAFE_METHODS.has(c.req.method)) {
    invalidateFeeds();
  }
});

app.route('/', publicRoutes);
app.route('/', authRoutes);
app.route('/', adminRoutes);
app.route('/', uploadRoutes);
app.route('/', userAppsRoutes);

app.notFound((c) => {
  return c.json({ error: 'not_found', message: 'المسار المطلوب غير موجود.' }, 404);
});

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json(
      {
        error: error.code,
        message: error.message,
        ...(error.details?.length ? { details: error.details } : {}),
      },
      error.status as 400,
    );
  }
  console.error('unhandled worker error', error);
  return c.json(
    { error: 'internal_error', message: 'حدث خطأ غير متوقع. حاول مرة أخرى بعد قليل.' },
    500,
  );
});

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> {
    return app.fetch(request, env, ctx);
  },
  scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): void {
    ctx.waitUntil(runScheduledMaintenance(env));
  },
} satisfies ExportedHandler<Env>;
