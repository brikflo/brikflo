// DELETE /api/enquiries/[id] — remove an enquiry. Admin only (Round 4:
// the open flow let any anonymous caller delete any enquiry). The user
// dashboard no longer offers a delete button; the admin Offers &
// Enquiries tab sends the admin header.
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, methodNotAllowed, ok, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM enquiries WHERE id = ${params.id} RETURNING id, item`;
    if (rows.length === 0) return fail('Enquiry not found', 404);
    await logAudit('enquiry.deleted', 'enquiry', params.id, String(rows[0].item ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}

export async function GET() {
  return methodNotAllowed(['DELETE']);
}

export async function PATCH() {
  return methodNotAllowed(['DELETE']);
}

export async function POST() {
  return methodNotAllowed(['DELETE']);
}

export async function PUT() {
  return methodNotAllowed(['DELETE']);
}
