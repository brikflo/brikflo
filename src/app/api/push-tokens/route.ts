// POST /api/push-tokens — register (or refresh) an FCM device token.
//   Public: the Capacitor app calls this on launch after FCM registration.
//   Body: { token, platform?: 'android' | 'ios' | 'web' }.
//   Re-registering the same token only refreshes `last_seen` (upsert).
//   The token itself is an FCM registration token — it identifies an app
//   install, not a user account, and is never echoed back or logged.
// GET /api/push-tokens — admin-only token count (for the admin push
//   composer to show how many devices a send would reach).
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, ok, parseBody, rateLimit, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const TOKEN_RE = /^[A-Za-z0-9:_\-]{50,1000}$/;
const PLATFORMS = ['android', 'ios', 'web'] as const;

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const limited = rateLimit(req);
    if (limited) return limited;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!TOKEN_RE.test(token)) return fail('token is invalid', 400);
    const platform =
      typeof body.platform === 'string' && (PLATFORMS as readonly string[]).includes(body.platform)
        ? body.platform
        : 'android';
    const sql = getSql();
    const rows = await sql`
      INSERT INTO push_tokens (token, platform)
      VALUES (${token}, ${platform})
      ON CONFLICT (token) DO UPDATE SET platform = EXCLUDED.platform, last_seen = now()
      RETURNING (xmax = 0) AS inserted`;
    return ok({ registered: true, platform, firstSeen: Boolean(rows[0]?.inserted) }, 201);
  } catch (err) {
    return serverError(err);
  }
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`
      SELECT platform, count(*)::int AS count FROM push_tokens GROUP BY platform ORDER BY platform ASC`;
    const byPlatform: { platform: string; count: number }[] = rows.map((r) => ({
      platform: String(r.platform),
      count: Number(r.count),
    }));
    const total = byPlatform.reduce((sum, p) => sum + p.count, 0);
    return ok({ total, byPlatform });
  } catch (err) {
    return serverError(err);
  }
}
