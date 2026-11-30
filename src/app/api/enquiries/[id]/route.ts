// DELETE /api/enquiries/[id] — remove an enquiry (owner/admin remove; no
// admin header — the dashboard and admin both call it without one).
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, methodNotAllowed, ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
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
