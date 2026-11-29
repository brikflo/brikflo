// GET /api/reviews — list (?itemId=, ?itemType=stay|property|product).
// POST /api/reviews — leave a review (rating 1–5).
import { getSql, isDbConfigured, mapReview, newId, today } from '@/lib/db';
import { fail, firstError, ok, parseBody, parseLimit, reqNum, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const ITEM_TYPES = ['stay', 'property', 'product'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const itemId = sp.get('itemId') || null;
    const itemType = sp.get('itemType') || null;
    if (itemType && !ITEM_TYPES.includes(itemType)) return fail('Unknown item type', 400);
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM reviews
      WHERE (${itemId}::text IS NULL OR item_id = ${itemId})
        AND (${itemType}::text IS NULL OR item_type = ${itemType})
      ORDER BY created_at DESC
      LIMIT ${parseLimit(sp)}`;
    return ok({ items: rows.map(mapReview), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const itemId = reqStr(body, 'itemId', 100);
    const itemType = reqStr(body, 'itemType', 20);
    const name = reqStr(body, 'name', 200);
    const rating = reqNum(body, 'rating');
    const text = reqStr(body, 'text', 5000);
    const err = firstError([
      !itemId ? 'itemId is required' : null,
      !itemType || !ITEM_TYPES.includes(itemType) ? 'itemType must be stay, property or product' : null,
      !name ? 'name is required' : null,
      rating === null || !Number.isInteger(rating) || rating < 1 || rating > 5 ? 'rating must be 1–5' : null,
      !text ? 'text is required' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    // The reviewed item must exist.
    const table = itemType === 'stay' ? 'stays' : itemType === 'property' ? 'properties' : 'products';
    const exists = await sql.query(`SELECT id FROM ${table} WHERE id = $1`, [itemId]);
    if (exists.length === 0) return fail('Reviewed item not found', 404);
    const rows = await sql`INSERT INTO reviews
      (id, item_id, item_type, name, rating, text_content, review_date)
      VALUES (${newId('rv')}, ${itemId}, ${itemType}, ${name}, ${rating}, ${text}, ${today()})
      RETURNING *`;
    return ok({ item: mapReview(rows[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
