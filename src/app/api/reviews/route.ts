// GET /api/reviews — list (?itemId=, ?itemType=stay|property|product|locality).
//   With an itemId this is the public per-item list: hidden reviews are
//   never returned. WITHOUT an itemId it is the admin moderation list
//   (admin header required) and includes hidden reviews.
// POST /api/reviews — leave a review (rating 1–5). The reviewed item must
// exist AND be approved — reviews against pending/hidden/rejected
// listings are rejected (404 when missing, 400 when not approved).
//   For itemType 'locality', itemId is `locality:<city>:<locality>` and the
//   check is that at least one approved property exists in that locality.
import { getSql, isDbConfigured, logAudit, mapReview, newId, today } from '@/lib/db';
import { fail, firstError, ok, paged, parseBody, parsePage, rateLimit, reqInt, reqStr, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const ITEM_TYPES = ['stay', 'property', 'product', 'locality'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const itemId = sp.get('itemId') || null;
    const itemType = sp.get('itemType') || null;
    if (itemType && !ITEM_TYPES.includes(itemType)) return fail('Unknown item type', 400);
    // No itemId = whole-table moderation list: admin only.
    if (!itemId) {
      const auth = requireAdmin(req);
      if (auth) return auth;
    }
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM reviews
      WHERE (${itemId}::text IS NULL OR item_id = ${itemId})
        AND (${itemType}::text IS NULL OR item_type = ${itemType})
        AND (${itemId}::text IS NULL OR hidden = false)`;
    const rows = await sql`
      SELECT * FROM reviews
      WHERE (${itemId}::text IS NULL OR item_id = ${itemId})
        AND (${itemType}::text IS NULL OR item_type = ${itemType})
        AND (${itemId}::text IS NULL OR hidden = false)
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapReview), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const limited = rateLimit(req);
    if (limited) return limited;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const itemId = reqStr(body, 'itemId', 100);
    const itemType = reqStr(body, 'itemType', 20);
    const name = reqStr(body, 'name', 200);
    const rating = reqInt(body, 'rating');
    const text = reqStr(body, 'text', 5000);
    const err = firstError([
      !itemId ? 'itemId is required' : null,
      !itemType || !ITEM_TYPES.includes(itemType) ? 'itemType must be stay, property, product or locality' : null,
      !name ? 'name is required' : null,
      rating === null || rating < 1 || rating > 5 ? 'rating must be an integer 1–5' : null,
      !text ? 'text is required' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    // The reviewed item must exist and be approved.
    if (itemType === 'locality') {
      // itemId is `locality:<city>:<locality>` — at least one approved
      // property must exist in that locality.
      const parts = String(itemId).split(':');
      const locCity = parts.length >= 3 ? parts[1] : '';
      const locName = parts.length >= 3 ? parts.slice(2).join(':') : '';
      if (!locCity || !locName) return fail('Locality review needs a valid locality', 400);
      const found = await sql`SELECT id FROM properties
        WHERE status = 'approved' AND city = ${locCity} AND locality = ${locName} LIMIT 1`;
      if (found.length === 0) return fail('Locality not found', 404);
    } else {
      const table = itemType === 'stay' ? 'stays' : itemType === 'property' ? 'properties' : 'products';
      const exists = await sql.query(`SELECT id, status FROM ${table} WHERE id = $1`, [itemId]);
      if (exists.length === 0) return fail('Reviewed item not found', 404);
      if (String(exists[0].status) !== 'approved') {
        return fail('This listing is not available for reviews', 400);
      }
    }
    const id = newId('rv');
    const rows = await sql`INSERT INTO reviews
      (id, item_id, item_type, name, rating, text_content, review_date)
      VALUES (${id}, ${itemId}, ${itemType}, ${name}, ${rating}, ${text}, ${today()})
      RETURNING *`;
    const item = mapReview(rows[0]);
    await logAudit('review.created', 'review', id, `${item.itemType} ${item.itemId} · ${item.rating}/5`, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
