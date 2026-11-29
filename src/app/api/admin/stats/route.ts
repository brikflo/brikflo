// GET /api/admin/stats — counts + revenue + top cities/categories,
// all computed from real DB rows.
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const [counts] = await sql`
      SELECT
        (SELECT count(*)::int FROM properties) AS properties_total,
        (SELECT count(*)::int FROM properties WHERE status NOT IN ('hidden','rejected')) AS properties_live,
        (SELECT count(*)::int FROM properties WHERE status = 'pending') AS properties_pending,
        (SELECT count(*)::int FROM products) AS products_total,
        (SELECT count(*)::int FROM products WHERE status NOT IN ('hidden','rejected')) AS products_live,
        (SELECT count(*)::int FROM products WHERE status = 'pending') AS products_pending,
        (SELECT count(*)::int FROM stays) AS stays_total,
        (SELECT count(*)::int FROM stays WHERE status NOT IN ('hidden','rejected')) AS stays_live,
        (SELECT count(*)::int FROM stays WHERE status = 'pending') AS stays_pending,
        (SELECT count(*)::int FROM blog_posts) AS blog_total,
        (SELECT count(*)::int FROM blog_posts WHERE status NOT IN ('hidden','rejected')) AS blog_live,
        (SELECT count(*)::int FROM bookings) AS bookings_total,
        (SELECT count(*)::int FROM bookings WHERE status = 'confirmed') AS bookings_confirmed,
        (SELECT count(*)::int FROM bookings WHERE status = 'cancelled') AS bookings_cancelled,
        (SELECT count(*)::int FROM offers) AS offers_total,
        (SELECT count(*)::int FROM offers WHERE status = 'Accepted') AS offers_accepted,
        (SELECT count(*)::int FROM enquiries) AS enquiries_total,
        (SELECT count(*)::int FROM reports WHERE status = 'open') AS reports_open,
        (SELECT count(*)::int FROM users) AS users_total,
        (SELECT count(*)::int FROM users WHERE status = 'blocked') AS users_blocked,
        (SELECT COALESCE(sum(total), 0)::bigint FROM bookings WHERE status = 'confirmed') AS booking_revenue,
        (SELECT COALESCE(sum(amount), 0)::bigint FROM offers WHERE status = 'Accepted') AS accepted_offer_value,
        (SELECT COALESCE(sum(views), 0)::bigint FROM properties) AS views_total`;
    const topCities = await sql`
      SELECT city, count(*)::int AS count FROM properties
      GROUP BY city ORDER BY count DESC, city ASC LIMIT 5`;
    const topCategories = await sql`
      SELECT category, count(*)::int AS count FROM products
      GROUP BY category ORDER BY count DESC, category ASC LIMIT 5`;
    const stayCities = await sql`
      SELECT city, count(*)::int AS count FROM stays
      GROUP BY city ORDER BY count DESC, city ASC LIMIT 5`;
    // Bookings + revenue per day, last 14 days (confirmed only). Days with
    // no bookings still appear with zeroes so the chart is continuous.
    const trendRows = await sql`
      SELECT booking_date::text AS day, count(*)::int AS bookings,
        COALESCE(sum(total), 0)::bigint AS revenue
      FROM bookings
      WHERE status = 'confirmed' AND booking_date >= CURRENT_DATE - INTERVAL '13 days'
      GROUP BY booking_date ORDER BY booking_date ASC`;
    const trendMap = new Map<string, { bookings: number; revenue: number }>();
    for (const r of trendRows) {
      trendMap.set(String(r.day), { bookings: Number(r.bookings), revenue: Number(r.revenue) });
    }
    const trend: { date: string; bookings: number; revenue: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      const v = trendMap.get(d) ?? { bookings: 0, revenue: 0 };
      trend.push({ date: d, bookings: v.bookings, revenue: v.revenue });
    }
    const viewsTotal = Number(counts.views_total ?? 0);
    const confirmed = Number(counts.bookings_confirmed ?? 0);
    return ok({
      counts,
      revenue: {
        bookingRevenue: Number(counts.booking_revenue ?? 0),
        acceptedOfferValue: Number(counts.accepted_offer_value ?? 0),
      },
      topCities: topCities.map((r) => ({ city: String(r.city), count: Number(r.count) })),
      topCategories: topCategories.map((r) => ({ category: String(r.category), count: Number(r.count) })),
      topStayCities: stayCities.map((r) => ({ city: String(r.city), count: Number(r.count) })),
      trend,
      viewsTotal,
      // Conversion: confirmed stay bookings per 100 property-listing views.
      // Views are the recorded property view counts; bookings are real DB
      // rows, so this is a computed ratio, not an invented figure.
      conversionPct: viewsTotal > 0 ? Math.round((confirmed / viewsTotal) * 10000) / 100 : 0,
    });
  } catch (err) {
    return serverError(err);
  }
}
