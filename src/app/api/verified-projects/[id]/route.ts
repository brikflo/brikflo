// GET /api/verified-projects/[id] — one verified RERA project, by id
//   '<STATE>-<rera_id>'. 404 when unknown. Read-only.
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, ok, serverError } from '@/lib/http';
import { mapVerifiedProject } from '@/lib/verifiedProjects';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const rows = await sql`SELECT * FROM verified_projects WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Verified project not found', 404);
    return ok({ item: mapVerifiedProject(rows[0] as Record<string, unknown>) });
  } catch (err) {
    return serverError(err);
  }
}
