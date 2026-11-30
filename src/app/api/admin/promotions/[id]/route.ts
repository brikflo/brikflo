// PATCH /api/admin/promotions/[id] — admin only. Reviews a pending
//   request. Body: { status: 'approved' } or { status: 'rejected' }
//   (an `action: 'approve' | 'reject'` alias is accepted too).
//   Approve → status 'approved' + featured_until = now() + duration_days,
//   which is what puts the listing into the effective featured set
//   (getFeaturedListingIds in src/lib/db.ts, capped at featured_limit).
//   Reject → status 'rejected', featured_until stays NULL. Only a
//   'pending' request can be reviewed; re-reviewing a decided request
//   is a 400.
import { getSql, isDbConfigured, logAudit, mapPromotionRequest } from '@/lib/db';
import { fail, ok, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const rawStatus = typeof body.status === 'string' ? body.status : null;
    const rawAction = typeof body.action === 'string' ? body.action : null;
    const decision = rawStatus === 'approved' || rawAction === 'approve' ? 'approved'
      : rawStatus === 'rejected' || rawAction === 'reject' ? 'rejected'
      : null;
    if (!decision) {
      return fail("status must be 'approved' or 'rejected' (or action 'approve'/'reject')", 400);
    }
    const sql = getSql();
    const rows = await sql`SELECT * FROM promotion_requests WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Promotion request not found', 404);
    const existing = rows[0];
    if (String(existing.status) !== 'pending') {
      return fail(`only a pending request can be reviewed (current status: ${String(existing.status)})`, 400);
    }
    const reviewedBy = typeof body.reviewedBy === 'string' && body.reviewedBy.trim()
      ? body.reviewedBy.trim() : 'admin';
    const updated = decision === 'approved'
      ? await sql`
          UPDATE promotion_requests SET
            status = 'approved',
            featured_until = now() + (duration_days || ' days')::interval,
            reviewed_by = ${reviewedBy},
            updated_at = now()
          WHERE id = ${params.id}
          RETURNING *`
      : await sql`
          UPDATE promotion_requests SET
            status = 'rejected',
            featured_until = NULL,
            reviewed_by = ${reviewedBy},
            updated_at = now()
          WHERE id = ${params.id}
          RETURNING *`;
    const item = mapPromotionRequest(updated[0]);
    await logAudit(
      decision === 'approved' ? 'promotion.approved' : 'promotion.rejected',
      'promotion_request', params.id,
      `${String(existing.listing_type)} ${String(existing.listing_id)} · ${String(existing.duration_days)} days`,
    );
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}
