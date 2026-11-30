// PATCH /api/stays/[id]/price-sources/[sourceId] — host-manageable partial
//   update (same convention as POST: no admin header). Same validation as
//   POST; after the merge at least one of price / bookingUrl must remain.
// DELETE /api/stays/[id]/price-sources/[sourceId] — ADMIN ONLY via
//   requireAdmin (matches Round 4's admin-locked deletes).
import { computePriceSummary, validatePriceSourceInput } from '@/lib/priceSources';
import { getPartnerPriceSources, getSql, isDbConfigured, logAudit, mapPriceSource } from '@/lib/db';
import { fail, firstError, ok, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

async function loadRow(stayId: string, sourceId: string) {
  const sql = getSql();
  const rows = await sql`SELECT * FROM stay_price_sources WHERE id = ${sourceId} AND stay_id = ${stayId}`;
  return rows.length === 0 ? null : rows[0];
}

function summaryFor(stayPrice: number, stayId: string, partners: ReturnType<typeof mapPriceSource>[]) {
  const summary = computePriceSummary(stayId, stayPrice, partners);
  return {
    sources: summary.sources,
    bestPrice: summary.bestPrice,
    bestSource: summary.bestSource,
    priceRange: { min: summary.minPrice, max: summary.maxPrice },
  };
}

export async function PATCH(req: Request, { params }: { params: { id: string; sourceId: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const sql = getSql();
    const stayRows = await sql`SELECT * FROM stays WHERE id = ${params.id}`;
    if (stayRows.length === 0) return fail('Stay not found', 404);
    const existing = await loadRow(params.id, params.sourceId);
    if (!existing) return fail('Price source not found', 404);
    const { error, value } = validatePriceSourceInput(body, { partial: true });
    if (error) return fail(error, 400);
    const err = firstError([
      value.source === undefined && value.price === undefined && value.bookingUrl === undefined
        && value.checkedAt === undefined && value.createdBy === undefined
        ? 'nothing to update' : null,
    ]);
    if (err) return fail(err, 400);
    const current = mapPriceSource(existing as Record<string, unknown>);
    const mergedPrice = value.price !== undefined ? value.price : current.price;
    const mergedUrl = value.bookingUrl !== undefined ? value.bookingUrl : current.bookingUrl;
    if (mergedPrice == null && mergedUrl == null) {
      return fail('at least one of price or bookingUrl is required', 400);
    }
    const updated = await sql.query(
      `UPDATE stay_price_sources SET
         source = COALESCE($1, source),
         price = $2,
         booking_url = $3,
         checked_at = COALESCE($4, checked_at),
         created_by = COALESCE($5, created_by),
         updated_at = now()
       WHERE id = $6 AND stay_id = $7
       RETURNING *`,
      [
        value.source ?? null,
        mergedPrice,
        mergedUrl,
        value.checkedAt ?? null,
        value.createdBy ?? null,
        params.sourceId,
        params.id,
      ],
    ).catch((e: unknown) => {
      // Unique (stay_id, source) — changing source onto one that exists.
      if (e instanceof Error && /duplicate key|unique/i.test(e.message)) return null;
      throw e;
    });
    if (!updated || updated.length === 0) {
      return fail('a price source for that platform already exists for this stay', 409);
    }
    const item = mapPriceSource(updated[0] as Record<string, unknown>);
    await logAudit('stay.price_source_updated', 'stay_price_source', item.id, `${String(stayRows[0].name ?? '')} · ${item.source} · ${item.price ?? 'no price'}`, 'host');
    const partners = (await getPartnerPriceSources([params.id])).get(params.id) ?? [];
    return ok({ item, ...summaryFor(Number(stayRows[0].price), params.id, partners) });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string; sourceId: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM stay_price_sources WHERE id = ${params.sourceId} AND stay_id = ${params.id} RETURNING id, source, stay_id`;
    if (rows.length === 0) return fail('Price source not found', 404);
    await logAudit('stay.price_source_deleted', 'stay_price_source', params.sourceId, `${String(rows[0].source ?? '')} for stay ${params.id}`);
    return ok({ ok: true, id: params.sourceId });
  } catch (err) {
    return serverError(err);
  }
}
