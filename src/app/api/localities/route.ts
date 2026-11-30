// GET /api/localities — distinct localities from APPROVED listings only,
// for autocomplete in the properties search box. Brikflo's own localities
// only; no external gazetteer. Optional ?q= filters by prefix/substring,
// ?city= narrows to one city. Returns [{ locality, city, count }].
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, likePattern, ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const city = sp.get('city') || null;
    const like = q ? likePattern(q) : null;
    const sql = getSql();
    const rows = await sql`
      SELECT locality, city, count(*)::int AS count FROM properties
      WHERE status = 'approved' AND locality <> ''
        AND (${like}::text IS NULL OR locality ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
      GROUP BY locality, city
      ORDER BY count DESC, locality ASC
      LIMIT 50`;
    return ok({ items: rows });
  } catch (err) {
    return serverError(err);
  }
}
