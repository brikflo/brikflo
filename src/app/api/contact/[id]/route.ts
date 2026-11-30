// DELETE /api/contact/[id] — remove a contact-form message (admin header
// required). The admin Messages tab sends the admin header.
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, methodNotAllowed, ok, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM contact_messages WHERE id = ${params.id} RETURNING id, name, email`;
    if (rows.length === 0) return fail('Message not found', 404);
    await logAudit('contact.deleted', 'contact', params.id, `${String(rows[0].name ?? '')} · ${String(rows[0].email ?? '')}`);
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
