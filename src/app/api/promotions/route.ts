// POST /api/promotions — an owner requests featuring for a listing.
//   Public (no real auth on the platform): owner_id is a plain owner
//   label string. duration_days must be 7, 14 or 30. The listing must
//   exist in the matching table (properties / stays / products).
//   No payment (demo/free for now). New requests start 'pending';
//   an admin approves/rejects them at /api/admin/promotions/[id].
import { getSql, isDbConfigured, logAudit, mapPromotionRequest, newId } from '@/lib/db';
import { fail, firstError, ok, optStr, parseBody, parsePage, paged, reqInt, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const LISTING_TABLES: Record<string, string> = {
  property: 'properties',
  stay: 'stays',
  product: 'products',
};

// GET /api/promotions — an owner's own promotion requests (the dashboard
//   reads this via getPromotions in src/lib/api.ts). Public, filtered by
//   ?listingType= and/or ?listingId= (unknown listingType is a 400);
//   no filter returns all requests, newest first. There is no real auth
//   on the platform, so this is a filter, not an ownership proof.
export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const listingType = sp.get('listingType');
    const listingId = sp.get('listingId');
    const ownerId = sp.get('ownerId');
    if (listingType !== null && !Object.keys(LISTING_TABLES).includes(listingType)) {
      return fail('Unknown listingType', 400);
    }
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM promotion_requests
      WHERE (${listingType}::text IS NULL OR listing_type = ${listingType})
        AND (${listingId}::text IS NULL OR listing_id = ${listingId})
        AND (${ownerId}::text IS NULL OR owner_id = ${ownerId})`;
    const rows = await sql`
      SELECT * FROM promotion_requests
      WHERE (${listingType}::text IS NULL OR listing_type = ${listingType})
        AND (${listingId}::text IS NULL OR listing_id = ${listingId})
        AND (${ownerId}::text IS NULL OR owner_id = ${ownerId})
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    const items = rows.map(mapPromotionRequest);
    return ok(paged(items, Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const listingType = reqStr(body, 'listingType', 20);
    const listingId = reqStr(body, 'listingId', 200);
    const durationDays = reqInt(body, 'durationDays');
    const ownerId = optStr(body, 'ownerId', 200);
    const note = optStr(body, 'note', 2000);
    const err = firstError([
      !listingType ? 'listingType is required' : null,
      listingType !== null && !Object.keys(LISTING_TABLES).includes(listingType)
        ? 'listingType must be property, stay or product' : null,
      !listingId ? 'listingId is required' : null,
      durationDays === null ? 'durationDays must be an integer' : null,
      durationDays !== null && ![7, 14, 30].includes(durationDays)
        ? 'durationDays must be 7, 14 or 30' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    // The listing must exist (any status — approval is a separate admin
    // decision; a pending listing can still request featuring).
    const table = LISTING_TABLES[listingType as string];
    const found = await sql.query(
      `SELECT id FROM ${table} WHERE id = $1`,
      [listingId as string],
    );
    if (found.length === 0) {
      return fail(`listingId does not exist in ${table}`, 400);
    }
    const id = newId('pr');
    const rows = await sql`
      INSERT INTO promotion_requests
        (id, listing_type, listing_id, owner_id, duration_days, note, status)
      VALUES (${id}, ${listingType as string}, ${listingId as string},
        ${ownerId ?? null}, ${durationDays as number}, ${note ?? null}, 'pending')
      RETURNING *`;
    const item = mapPromotionRequest(rows[0]);
    await logAudit('promotion.requested', 'promotion_request', id,
      `${listingType as string} ${listingId as string} · ${durationDays} days`, ownerId ?? 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
