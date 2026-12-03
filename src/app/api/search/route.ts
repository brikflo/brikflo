// GET /api/search?q= — public cross-type search (approved listings only).
//   q must be at least 2 characters. LIKE wildcards in q are escaped.
//   Returns { properties, products, stays, posts, counts } — at most
//   `limit` (default 10, max 50) hits per group.
import { attachRealRatings, getSql, isDbConfigured, mapBlogPost, mapProduct, mapProperty, mapStay } from '@/lib/db';
import { fail, likePattern, ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim();
    if (q.length < 2) return fail('q must be at least 2 characters', 400);
    const rawLimit = Number(sp.get('limit'));
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(50, rawLimit) : 10;
    const like = likePattern(q);
    const sql = getSql();
    const [props, prods, stays, posts] = await Promise.all([
      sql`SELECT * FROM properties
        WHERE status = 'approved'
          AND (title ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR locality ILIKE ${like} ESCAPE '\')
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM products
        WHERE status = 'approved'
          AND (title ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR category ILIKE ${like} ESCAPE '\')
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM stays
        WHERE status = 'approved'
          AND (name ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR area ILIKE ${like} ESCAPE '\')
        ORDER BY created_at DESC LIMIT ${limit}`,
      sql`SELECT * FROM blog_posts
        WHERE status = 'approved'
          AND (title ILIKE ${like} ESCAPE '\' OR tag ILIKE ${like} ESCAPE '\')
        ORDER BY created_at DESC LIMIT ${limit}`,
    ]);
    const properties = props.map(mapProperty);
    const products = prods.map(mapProduct);
    const staysList = stays.map((r) => mapStay(r));
    // Ratings come from real reviews only — never the stored seed totals.
    await attachRealRatings(properties, 'property');
    await attachRealRatings(products, 'product');
    await attachRealRatings(staysList, 'stay');
    const postsList = posts.map(mapBlogPost);
    return ok({
      properties,
      products,
      stays: staysList,
      posts: postsList,
      counts: {
        properties: properties.length,
        products: products.length,
        stays: staysList.length,
        posts: postsList.length,
        // The client reads counts.total to decide between the results
        // list and the "No results" state — without it, EVERY query
        // rendered "No results" even when items were returned (QA R6
        // probe: /search?q=Goa showed "No results" with 2 props/1 stay/
        // 1 post in the payload). This field was never sent.
        total: properties.length + products.length + staysList.length + postsList.length,
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
