// GET /api/admin/search?q= — global admin search across listings,
// bookings, users, offers, enquiries, reports, blog posts and coupons. Returns grouped matches (max 10 per group),
// all from real DB rows. Admin header required. Stays carry their real
// rooms (same as the stays list route). Booking results never carry guest
// email/phone — name and city only.
import { getSql, isDbConfigured, mapBlogPost, mapBooking, mapCoupon, mapEnquiry, mapOffer, mapProduct, mapProperty, mapReport, mapRoom, mapStay, mapUser, stripBookingPII } from '@/lib/db';
import { fail, likePattern, ok, parseLimit, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim();
    if (q.length < 2) return fail('q must be at least 2 characters', 400);
    const limit = Math.min(10, parseLimit(sp, 10));
    const like = likePattern(q);
    const sql = getSql();
    const [props, prods, stays, bookings, users, offers, enqs, reps, posts, coupons] = await Promise.all([
      sql`SELECT * FROM properties
        WHERE title ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR locality ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM products
        WHERE title ILIKE ${like} ESCAPE '\' OR category ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR seller ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM stays
        WHERE name ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR area ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM bookings
        WHERE code ILIKE ${like} ESCAPE '\' OR stay_name ILIKE ${like} ESCAPE '\' OR guest_name ILIKE ${like} ESCAPE '\'
          OR city ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM users
        WHERE name ILIKE ${like} ESCAPE '\' OR email ILIKE ${like} ESCAPE '\' OR role ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM offers
        WHERE title ILIKE ${like} ESCAPE '\' OR buyer_name ILIKE ${like} ESCAPE '\' OR seller ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM enquiries
        WHERE item ILIKE ${like} ESCAPE '\' OR name ILIKE ${like} ESCAPE '\' OR phone ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM reports
        WHERE title ILIKE ${like} ESCAPE '\' OR reason ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM blog_posts
        WHERE title ILIKE ${like} ESCAPE '\' OR excerpt ILIKE ${like} ESCAPE '\' OR tag ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM coupons
        WHERE code ILIKE ${like} ESCAPE '\' OR description ILIKE ${like} ESCAPE '\'
        ORDER BY created_at DESC LIMIT ${limit}`,
    ]);
    // Real rooms for the matched stays.
    const stayIds = stays.map((r) => String(r.id));
    const roomRows = stayIds.length > 0
      ? await sql.query(
          'SELECT * FROM rooms WHERE stay_id = ANY($1::text[]) ORDER BY id ASC',
          [stayIds],
        )
      : [];
    const roomsByStay = new Map<string, ReturnType<typeof mapRoom>[]>();
    for (const r of roomRows) {
      const room = mapRoom(r);
      const list = roomsByStay.get(String(r.stay_id)) ?? [];
      list.push(room);
      roomsByStay.set(String(r.stay_id), list);
    }
    return ok({
      query: q,
      properties: props.map(mapProperty),
      products: prods.map(mapProduct),
      stays: stays.map((r) => mapStay(r, roomsByStay.get(String(r.id)) ?? [])),
      // Guest email is never searched on and never returned here.
      bookings: bookings.map((r) => stripBookingPII(mapBooking(r))),
      users: users.map(mapUser),
      offers: offers.map(mapOffer),
      enquiries: enqs.map(mapEnquiry),
      reports: reps.map(mapReport),
      blog: posts.map(mapBlogPost),
      coupons: coupons.map(mapCoupon),
    });
  } catch (err) {
    return serverError(err);
  }
}
