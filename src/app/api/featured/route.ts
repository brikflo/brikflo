// GET /api/featured — public. The effective featured ids for the
// homepage rail: settings.featuredListingIds UNION live approved
// promotions, HARD-CAPPED at featured_limit (3–5, default 5) by
// getFeaturedListingIds() in src/lib/db.ts.
//
// Public (no admin header) because the homepage is a client component
// and GET /api/admin/settings is admin-gated: anonymous visitors got
// 401 there, so the featured rail never rendered for real visitors and
// approved promotions never surfaced. This endpoint exposes only the
// capped id list + the limit — no other settings.
import { clampFeaturedLimit, FEATURED_LIMIT_DEFAULT, getFeaturedListingIds, getSql, isDbConfigured } from '@/lib/db';
import { fail, ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const ids = await getFeaturedListingIds(sql);
    const rows = await sql`SELECT featured_limit FROM settings WHERE id = 'default'`;
    const limit = rows.length > 0 ? clampFeaturedLimit(rows[0].featured_limit) : FEATURED_LIMIT_DEFAULT;
    return ok({ ids, limit });
  } catch (err) {
    return serverError(err);
  }
}
