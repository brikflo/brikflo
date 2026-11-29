// GET /api/admin/search?q= — global admin search across listings,
// bookings, users and offers. Returns grouped matches (max 10 per group),
// all from real DB rows.
import { getSql, isDbConfigured, mapBooking, mapOffer, mapProduct, mapProperty, mapStay, mapUser } from '@/lib/db';
import { fail, ok, parseLimit, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim();
    if (q.length < 2) return fail('q must be at least 2 characters', 400);
    const limit = Math.min(10, parseLimit(sp, 10));
    const like = `%${q}%`;
    const sql = getSql();
    const [props, prods, stays, bookings, users, offers] = await Promise.all([
      sql`SELECT * FROM properties
        WHERE title ILIKE ${like} OR city ILIKE ${like} OR locality ILIKE ${like}
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM products
        WHERE title ILIKE ${like} OR category ILIKE ${like} OR city ILIKE ${like} OR seller ILIKE ${like}
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM stays
        WHERE name ILIKE ${like} OR city ILIKE ${like} OR area ILIKE ${like}
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM bookings
        WHERE code ILIKE ${like} OR stay_name ILIKE ${like} OR guest_name ILIKE ${like}
          OR guest_email ILIKE ${like} OR city ILIKE ${like}
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM users
        WHERE name ILIKE ${like} OR email ILIKE ${like} OR role ILIKE ${like}
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM offers
        WHERE title ILIKE ${like} OR buyer_name ILIKE ${like} OR seller ILIKE ${like}
        ORDER BY created_at DESC LIMIT ${limit}`,
    ]);
    return ok({
      query: q,
      properties: props.map(mapProperty),
      products: prods.map(mapProduct),
      stays: stays.map((r) => mapStay(r)),
      bookings: bookings.map(mapBooking),
      users: users.map(mapUser),
      offers: offers.map(mapOffer),
    });
  } catch (err) {
    return serverError(err);
  }
}
