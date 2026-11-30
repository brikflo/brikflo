// GET /api/app-config — public read, returns the whole remote config as
//   one JSON object (resolved: stored rows merged over the defaults in
//   src/lib/appConfig.ts). A GET never writes: a key with no row simply
//   resolves to its default, so a fresh database answers with defaults.
// POST / PATCH /api/app-config — admin-guarded upsert (x-admin-passcode).
//   Body: { key, value } for one key, or { values: { key: value, ... } }
//   for a bulk save. Unknown keys and mistyped values are 400s naming the
//   key — never stored silently. Every write is audit-logged.
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, ok, parseBody, requireAdmin, serverError } from '@/lib/http';
import {
  isAppConfigKey,
  resolveAppConfig,
  validateAppConfigValue,
  type AppConfigKey,
} from '@/lib/appConfig';

export const dynamic = 'force-dynamic';

/** Idempotent: the table is also declared in src/lib/schema.sql; this keeps
 *  the endpoint working on a database where schema.sql has not been run yet
 *  (e.g. a fresh preview deploy). */
async function ensureTable(sql: ReturnType<typeof getSql>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
}

async function readAll(sql: ReturnType<typeof getSql>): Promise<Record<string, unknown>> {
  const rows = await sql`SELECT key, value FROM app_config`;
  const stored: Record<string, unknown> = {};
  for (const r of rows as { key: string; value: unknown }[]) stored[r.key] = r.value;
  return stored;
}

export async function GET() {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    await ensureTable(sql);
    const stored = await readAll(sql);
    return ok(resolveAppConfig(stored));
  } catch (err) {
    return serverError(err);
  }
}

async function write(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);

    // Accept { key, value } (single) or { values: {...} } (bulk save).
    const values: Record<string, unknown> = {};
    if (typeof body.key === 'string' && body.value !== undefined) {
      values[body.key] = body.value;
    } else if (body.values && typeof body.values === 'object' && !Array.isArray(body.values)) {
      Object.assign(values, body.values as Record<string, unknown>);
    } else {
      return fail('Body must be { key, value } or { values: { key: value } }', 400);
    }
    const keys = Object.keys(values);
    if (keys.length === 0) return fail('No config keys to save', 400);
    if (keys.length > 50) return fail('Too many keys in one request (max 50)', 400);

    for (const key of keys) {
      if (!isAppConfigKey(key)) return fail(`Unknown config key: ${key}`, 400);
      const err = validateAppConfigValue(key as AppConfigKey, values[key]);
      if (err) return fail(err, 400);
    }

    const sql = getSql();
    await ensureTable(sql);
    for (const key of keys) {
      const value = JSON.stringify(values[key]);
      await sql`
        INSERT INTO app_config (key, value, updated_at)
        VALUES (${key}, ${value}::jsonb, now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
    }
    await logAudit('app_config.update', 'app_config', keys.join(','), `Updated: ${keys.join(', ')}`);
    const stored = await readAll(sql);
    return ok({ config: resolveAppConfig(stored) });
  } catch (err) {
    return serverError(err);
  }
}

export const POST = write;
export const PATCH = write;
