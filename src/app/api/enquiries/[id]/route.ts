// DELETE /api/enquiries/[id] — remove an enquiry (admin).
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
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
