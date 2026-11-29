// GET /api/blog — list posts (?status=all for admin).
import { getSql, isDbConfigured, mapBlogPost } from '@/lib/db';
import { fail, ok, parseLimit, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const includeAll = sp.get('status') === 'all';
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM blog_posts
      WHERE (${includeAll}::boolean OR status NOT IN ('hidden', 'rejected'))
      ORDER BY created_at ASC
      LIMIT ${parseLimit(sp)}`;
    return ok({ items: rows.map(mapBlogPost), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}
