// GET /api/users — list users (?status=active|blocked, ?limit=&offset=).
import { getSql, isDbConfigured, mapUser } from '@/lib/db';
import { fail, ok, paged, parsePage, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    // Demo emails live here — admin only.
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    if (status && !['active', 'blocked'].includes(status)) return fail('Unknown user status', 400);
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM users
      WHERE (${status}::text IS NULL OR status = ${status})`;
    const rows = await sql`
      SELECT * FROM users
      WHERE (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at ASC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapUser), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}
