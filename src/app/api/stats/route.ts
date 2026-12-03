// GET /api/stats — public live counts for the homepage stats band.
// Read-only aggregate counts, no PII. Numbers come from the live DB;
// the homepage falls back to hiding a stat until this answers.
import { getSql, isDbConfigured } from '@/lib/db';
import { ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!isDbConfigured()) return ok({ verifiedProjects: 0, localities: 0, properties: 0 });
    const sql = getSql();
    const [rows] = await sql`
      SELECT
        (SELECT count(*)::int FROM verified_projects) AS verified_projects,
        (SELECT count(*)::int FROM india_localities) AS localities,
        (SELECT count(*)::int FROM properties WHERE status = 'approved') AS properties`;
    return ok({
      verifiedProjects: Number(rows.verified_projects ?? 0),
      localities: Number(rows.localities ?? 0),
      properties: Number(rows.properties ?? 0),
    });
  } catch (err) {
    return serverError(err);
  }
}
