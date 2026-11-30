// GET /api/stays/[id]/price-sources — public. Partner rows + price summary.
//   The stay itself must be visible (approved, or ?status=all with admin).
// POST /api/stays/[id]/price-sources — host-manageable (same convention as
//   PATCH /api/stays/[id]: no admin header). Server-validated; upserts on
//   (stay_id, source) so posting the same source twice updates, never
//   duplicates. 'Brikflo Direct' is rejected: it is derived, never stored.
//   No prices are invented, scraped or fetched live — a row exists only
//   when a host/admin entered it.
import { computePriceSummary, validatePriceSourceInput } from '@/lib/priceSources';
import { getPartnerPriceSources, getSql, isDbConfigured, logAudit, mapPriceSource, newId } from '@/lib/db';
import { fail, ok, parseBody, resolveDetailStatus, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

async function loadStay(stayId: string) {
  const sql = getSql();
  const rows = await sql`SELECT * FROM stays WHERE id = ${stayId}`;
  return rows.length === 0 ? null : rows[0];
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const gate = resolveDetailStatus(req);
    if (gate.error) return gate.error;
    const stay = await loadStay(params.id);
    if (!stay) return fail('Stay not found', 404);
    if (!gate.includeAll && String(stay.status) !== 'approved') {
      return fail('Stay not found', 404);
    }
    const partners = (await getPartnerPriceSources([params.id])).get(params.id) ?? [];
    const summary = computePriceSummary(params.id, Number(stay.price), partners);
    return ok({
      items: partners,
      sources: summary.sources,
      bestPrice: summary.bestPrice,
      bestSource: summary.bestSource,
      priceRange: { min: summary.minPrice, max: summary.maxPrice },
    });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const stay = await loadStay(params.id);
    if (!stay) return fail('Stay not found', 404);
    const { error, value } = validatePriceSourceInput(body, { partial: false });
    if (error) return fail(error, 400);
    if (value.price == null && value.bookingUrl == null) {
      return fail('at least one of price or bookingUrl is required', 400);
    }
    const sql = getSql();
    const checkedAt = value.checkedAt ?? new Date().toISOString();
    // Upsert on (stay_id, source): same source twice updates, never duplicates.
    const rows = await sql.query(
      `INSERT INTO stay_price_sources
         (id, stay_id, source, price, currency, booking_url, checked_at, created_by)
       VALUES ($1, $2, $3, $4, 'INR', $5, $6, $7)
       ON CONFLICT (stay_id, source) DO UPDATE SET
         price = EXCLUDED.price,
         booking_url = EXCLUDED.booking_url,
         checked_at = EXCLUDED.checked_at,
         created_by = COALESCE(EXCLUDED.created_by, stay_price_sources.created_by),
         updated_at = now()
       RETURNING *`,
      [newId('ps'), params.id, value.source, value.price ?? null, value.bookingUrl ?? null, checkedAt, value.createdBy ?? null],
    );
    const item = mapPriceSource(rows[0] as Record<string, unknown>);
    await logAudit('stay.price_source_upserted', 'stay_price_source', item.id, `${String(stay.name ?? '')} · ${item.source} · ${item.price ?? 'no price'}`, 'host');
    const partners = (await getPartnerPriceSources([params.id])).get(params.id) ?? [];
    const summary = computePriceSummary(params.id, Number(stay.price), partners);
    return ok({
      item,
      sources: summary.sources,
      bestPrice: summary.bestPrice,
      bestSource: summary.bestSource,
      priceRange: { min: summary.minPrice, max: summary.maxPrice },
    }, 201);
  } catch (err) {
    return serverError(err);
  }
}
