// GET /api/verified-projects/counts — browse counts for the verified
//   RERA projects section: total, byState, byDistrict, byStatus and
//   byMetro (metro grouping lives in @/lib/verifiedProjects: METRO_DISTRICTS +
//   metroCaseSql). District names are matched exactly as imported — a
//   district spelling the importer did not use simply lands in no metro
//   (byState/byDistrict still count it, so nothing is lost).
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, ok, serverError } from '@/lib/http';
import { metroCaseSql } from '@/lib/verifiedProjects';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const [totalRows, byState, byDistrict, byStatus, byMetro] = await Promise.all([
      sql`SELECT count(*)::int AS total FROM verified_projects`,
      sql`SELECT state, count(*)::int AS count FROM verified_projects GROUP BY state ORDER BY count DESC, state ASC`,
      sql`SELECT state, district, count(*)::int AS count FROM verified_projects WHERE district <> '' GROUP BY state, district ORDER BY count DESC, district ASC`,
      sql`SELECT LOWER(status) AS status, count(*)::int AS count FROM verified_projects WHERE status <> '' GROUP BY LOWER(status) ORDER BY count DESC, status ASC`,
      sql.query(
        `SELECT metro, count(*)::int AS count FROM (SELECT ${metroCaseSql()} AS metro FROM verified_projects) t WHERE metro IS NOT NULL GROUP BY metro ORDER BY count DESC, metro ASC`,
      ),
    ]);
    return ok({
      total: Number((totalRows[0] as { total?: number }).total ?? 0),
      byState,
      byDistrict,
      byStatus,
      byMetro,
    });
  } catch (err) {
    return serverError(err);
  }
}
