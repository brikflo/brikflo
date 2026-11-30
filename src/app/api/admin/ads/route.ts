// GET /api/admin/ads — admin only. Lists ALL ads, including paused
//   and expired ones the public GET never returns. ?status=active|paused|
//   expired and ?placement= filter; unknown values are 400s.
//   (Public live-only listing lives at GET /api/ads.)
import { AD_PLACEMENTS, getSql, isDbConfigured, mapAdvertisement } from '@/lib/db';
import { fail, ok, parsePage, paged, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['active', 'paused', 'expired'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    const placement = sp.get('placement');
    if (status !== null && !STATUSES.includes(status)) return fail('Unknown status', 400);
    if (placement !== null && !AD_PLACEMENTS.includes(placement as (typeof AD_PLACEMENTS)[number])) {
      return fail('Unknown placement', 400);
    }
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM advertisements
      WHERE (${status}::text IS NULL OR status = ${status})
        AND (${placement}::text IS NULL OR placement = ${placement})`;
    const rows = await sql`
      SELECT * FROM advertisements
      WHERE (${status}::text IS NULL OR status = ${status})
        AND (${placement}::text IS NULL OR placement = ${placement})
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    const items = rows.map(mapAdvertisement);
    return ok(paged(items, Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}
