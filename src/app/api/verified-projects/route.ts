// GET /api/verified-projects — list/search verified RERA projects.
//   Filters: state / district / taluka / locality (exact match),
//   pincode (exact, 6 digits), status (exact), metro (one of the
//   METRO_DISTRICTS keys below), q (ILIKE over project_name,
//   promoter_name, rera_id, locality, district, taluka).
//   Pagination: ?page= (1-based, default 1) + ?limit= (default 20, max
//   100). Sort: ?sort=name (default, project_name ASC) | newest
//   (last_synced_at DESC). Returns the paged() envelope plus page and
//   pageCount. Read-only: there is no POST/PATCH/DELETE for this table.
//
//   HONESTY: RERA records carry NO sale prices and NO photos, so this
//   API returns neither — never invent a price for a project.
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, likePattern, ok, paged, serverError } from '@/lib/http';
import { METRO_NAMES, mapVerifiedProject, metroCaseSql } from '@/lib/verifiedProjects';

export const dynamic = 'force-dynamic';

const SORTS: Record<string, string> = {
  name: 'project_name ASC',
  newest: 'last_synced_at DESC, project_name ASC',
};

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const state = sp.get('state') || null;
    const district = sp.get('district') || null;
    const taluka = sp.get('taluka') || null;
    const locality = sp.get('locality') || null;
    const pincode = sp.get('pincode') || null;
    if (pincode !== null && !/^\d{6}$/.test(pincode)) return fail('pincode must be 6 digits', 400);
    const status = sp.get('status') || null;
    const metro = sp.get('metro') || null;
    if (metro !== null && !METRO_NAMES.includes(metro)) return fail('Unknown metro', 400);
    const sortRaw = sp.get('sort');
    if (sortRaw !== null && !(sortRaw in SORTS)) return fail('Unknown sort', 400);
    const orderBy = sortRaw ? SORTS[sortRaw] : SORTS.name;
    const rawPage = Number(sp.get('page'));
    const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
    const rawLimit = Number(sp.get('limit'));
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(100, rawLimit) : 20;
    const offset = (page - 1) * limit;
    const like = q ? likePattern(q) : null;
    const sql = getSql();
    const where = `($1::text IS NULL OR project_name ILIKE $1 ESCAPE '\\' OR promoter_name ILIKE $1 ESCAPE '\\' OR rera_id ILIKE $1 ESCAPE '\\' OR locality ILIKE $1 ESCAPE '\\' OR district ILIKE $1 ESCAPE '\\' OR taluka ILIKE $1 ESCAPE '\\')
        AND ($2::text IS NULL OR state = $2)
        AND ($3::text IS NULL OR district = $3)
        AND ($4::text IS NULL OR taluka = $4)
        AND ($5::text IS NULL OR locality = $5)
        AND ($6::text IS NULL OR pincode = $6)
        AND ($7::text IS NULL OR LOWER(status) = LOWER($7))
        AND ($8::text IS NULL OR ${metroCaseSql()} = $8)`;
    const params = [like, state, district, taluka, locality, pincode, status, metro];
    const [totalRows] = await sql.query(
      `SELECT count(*)::int AS total FROM verified_projects WHERE ${where}`,
      params,
    );
    const total = Number((totalRows as { total?: number }).total ?? 0);
    const rows = await sql.query(
      `SELECT * FROM verified_projects WHERE ${where} ORDER BY ${orderBy} LIMIT $9 OFFSET $10`,
      [...params, limit, offset],
    );
    const pageCount = Math.max(1, Math.ceil(total / limit));
    return ok({
      ...paged((rows as Record<string, unknown>[]).map(mapVerifiedProject), total, limit, offset),
      page,
      pageCount,
    });
  } catch (err) {
    return serverError(err);
  }
}
