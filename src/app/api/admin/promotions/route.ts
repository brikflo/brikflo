// GET /api/admin/promotions — admin only. Lists promotion requests,
//   newest first. ?status=pending|approved|rejected filters; an unknown
//   status is a 400.
import { getSql, isDbConfigured, mapPromotionRequest } from '@/lib/db';
import { fail, ok, parsePage, paged, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    if (status !== null && !STATUSES.includes(status)) {
      return fail('Unknown status', 400);
    }
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM promotion_requests
      WHERE (${status}::text IS NULL OR status = ${status})`;
    const rows = await sql`
      SELECT * FROM promotion_requests
      WHERE (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    const items = rows.map(mapPromotionRequest);
    return ok(paged(items, Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}
