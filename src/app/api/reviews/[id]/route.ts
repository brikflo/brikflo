// DELETE /api/reviews/[id] — remove a review (admin header required).
// PATCH /api/reviews/[id] — hide/show a review (admin header required):
//   { "hidden": true } pulls it from public lists without deleting it.
import { getSql, isDbConfigured, logAudit, mapReview } from '@/lib/db';
import { fail, methodNotAllowed, ok, optBool, parseBody, requireAdmin, serverError } from '@/lib/http';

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

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const hidden = optBool(body, 'hidden');
    if (hidden === undefined) return fail('hidden must be a boolean', 400);
    const sql = getSql();
    const updated = await sql`UPDATE reviews SET hidden = ${hidden}
      WHERE id = ${params.id} RETURNING *`;
    if (updated.length === 0) return fail('Review not found', 404);
    const item = mapReview(updated[0]);
    await logAudit(hidden ? 'review.hidden' : 'review.shown', 'review', params.id, `${item.itemType} ${item.itemId} · ${item.name}`);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function GET() {
  return methodNotAllowed(['DELETE', 'PATCH']);
}

export async function POST() {
  return methodNotAllowed(['DELETE', 'PATCH']);
}

export async function PUT() {
  return methodNotAllowed(['DELETE', 'PATCH']);
}
