// DELETE /api/reviews/[id] — remove a review (admin header required).
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, methodNotAllowed, ok, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM reviews WHERE id = ${params.id} RETURNING id, item_id, name`;
    if (rows.length === 0) return fail('Review not found', 404);
    await logAudit('review.deleted', 'review', params.id, `${String(rows[0].item_id ?? '')} · ${String(rows[0].name ?? '')}`);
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
