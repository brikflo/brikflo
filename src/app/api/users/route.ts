// GET /api/users — list users (?status=active|blocked).
import { getSql, isDbConfigured, mapUser } from '@/lib/db';
import { fail, ok, parseLimit, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    if (status && !['active', 'blocked'].includes(status)) return fail('Unknown user status', 400);
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM users
      WHERE (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at ASC
      LIMIT ${parseLimit(sp)}`;
    return ok({ items: rows.map(mapUser), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}
