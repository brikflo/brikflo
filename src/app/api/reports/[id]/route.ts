// PATCH /api/reports/[id] — admin: set status (open/dismissed/actioned).
// DELETE /api/reports/[id] — remove the report (admin).
import { getSql, isDbConfigured, logAudit, mapReport } from '@/lib/db';
import { fail, methodNotAllowed, ok, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['open', 'dismissed', 'actioned'];

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const status = typeof body.status === 'string' ? body.status : null;
    if (!status || !STATUSES.includes(status)) {
      return fail('status must be open, dismissed or actioned', 400);
    }
    const sql = getSql();
    const updated = await sql`UPDATE reports SET status = ${status}
      WHERE id = ${params.id} RETURNING *`;
    if (updated.length === 0) return fail('Report not found', 404);
    const item = mapReport(updated[0]);
    await logAudit(`report.${status}`, 'report', params.id, item.title);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM reports WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Report not found', 404);
    await logAudit('report.deleted', 'report', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}

export async function GET() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}

export async function POST() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}

export async function PUT() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}
