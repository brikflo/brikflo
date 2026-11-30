// GET /api/blog — list posts (?status=all for admin, ?limit=&offset=).
// POST /api/blog — create a blog post (admin header required).
//   { title, tag, excerpt, body[], img } — created posts are 'approved'
//   straight away, because only an admin can create them.
import { getSql, isDbConfigured, logAudit, mapBlogPost, newId, today } from '@/lib/db';
import { fail, firstError, ok, optStr, paged, parseBody, parsePage, reqStr, requireAdmin, resolveStatusParam, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const gate = resolveStatusParam(req, STATUSES);
    if (gate.error) return gate.error;
    const { limit, offset } = parsePage(new URL(req.url).searchParams);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM blog_posts
      WHERE (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})`;
    const rows = await sql`
      SELECT * FROM blog_posts
      WHERE (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})
      ORDER BY created_at ASC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapBlogPost), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const title = reqStr(body, 'title', 200);
    const tag = reqStr(body, 'tag', 100) || '';
    const excerpt = reqStr(body, 'excerpt', 1000) || '';
    const err = firstError([
      !title ? 'title is required' : null,
    ]);
    if (err) return fail(err, 400);
    const bodyRaw = body.body;
    const postBody = Array.isArray(bodyRaw) ? bodyRaw.map(String).slice(0, 100) : [];
    const img = optStr(body, 'img', 2000);
    const sql = getSql();
    const id = newId('b');
    const rows = await sql`INSERT INTO blog_posts
      (id, title, post_date, tag, excerpt, body, img, status)
      VALUES (${id}, ${title}, ${today()}, ${tag}, ${excerpt},
        ${JSON.stringify(postBody)}, ${img}, 'approved')
      RETURNING *`;
    const item = mapBlogPost(rows[0]);
    await logAudit('blog.created', 'blog', id, item.title);
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
