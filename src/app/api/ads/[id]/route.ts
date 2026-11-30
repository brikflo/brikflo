// PATCH /api/ads/[id] — admin only. Partial update; present-but-invalid
//   fields are 400s (same allowlists as POST). end_at must stay after
//   start_at against the merged window, not just the supplied fields.
// DELETE /api/ads/[id] — admin only. Removes the ad. 404 when unknown.
import { getSql, isDbConfigured, logAudit, mapAdvertisement } from '@/lib/db';
import { validateAdInput } from '@/lib/ads';
import { fail, ok, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

async function loadAd(id: string) {
  const sql = getSql();
  const rows = await sql`SELECT * FROM advertisements WHERE id = ${id}`;
  return rows.length === 0 ? null : rows[0];
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const existing = await loadAd(params.id);
    if (!existing) return fail('Ad not found', 404);
    const { error, value } = validateAdInput(body, { partial: true });
    if (error) return fail(error, 400);
    // Merged window check: a PATCH that only moves start_at past the
    // stored end_at (or vice versa) must fail, not store an inverted ad.
    const startAt = value.startAt !== undefined ? value.startAt : (existing.start_at ? new Date(String(existing.start_at)).toISOString() : null);
    const endAt = value.endAt !== undefined ? value.endAt : (existing.end_at ? new Date(String(existing.end_at)).toISOString() : null);
    if (startAt && endAt && new Date(endAt).getTime() <= new Date(startAt).getTime()) {
      return fail('end_at must be after start_at', 400);
    }
    if (Object.keys(value).length === 0) return fail('nothing to update', 400);
    const sql = getSql();
    const rows = await sql`
      UPDATE advertisements SET
        title = COALESCE(${value.title ?? null}, title),
        type = COALESCE(${value.type ?? null}, type),
        target_type = ${value.targetType !== undefined ? value.targetType : (existing.target_type as string | null)},
        target_id = ${value.targetId !== undefined ? value.targetId : (existing.target_id as string | null)},
        image_url = ${value.imageUrl !== undefined ? value.imageUrl : (existing.image_url as string | null)},
        link_url = ${value.linkUrl !== undefined ? value.linkUrl : (existing.link_url as string | null)},
        placement = COALESCE(${value.placement ?? null}, placement),
        start_at = ${value.startAt !== undefined ? value.startAt : (existing.start_at ? new Date(String(existing.start_at)).toISOString() : null)},
        end_at = ${value.endAt !== undefined ? value.endAt : (existing.end_at ? new Date(String(existing.end_at)).toISOString() : null)},
        status = COALESCE(${value.status ?? null}, status),
        created_by = COALESCE(${value.createdBy ?? null}, created_by),
        price = COALESCE(${value.price ?? null}, price)
      WHERE id = ${params.id}
      RETURNING *`;
    const item = mapAdvertisement(rows[0]);
    await logAudit('ad.updated', 'advertisement', params.id, item.title);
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
    const existing = await loadAd(params.id);
    if (!existing) return fail('Ad not found', 404);
    const sql = getSql();
    await sql`DELETE FROM advertisements WHERE id = ${params.id}`;
    await logAudit('ad.deleted', 'advertisement', params.id, String(existing.title ?? ''));
    return ok({ deleted: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
