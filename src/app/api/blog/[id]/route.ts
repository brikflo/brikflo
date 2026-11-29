// GET /api/blog/[id] — one post.
// PATCH — admin: change status (pending/approved/rejected/hidden).
import { getSql, isDbConfigured, logAudit, mapBlogPost } from '@/lib/db';
import { fail, ok, parseBody, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const includeAll = new URL(req.url).searchParams.get('status') === 'all';
    const sql = getSql();
    const rows = await sql`SELECT * FROM blog_posts WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Post not found', 404);
    const item = mapBlogPost(rows[0]);
    if (!includeAll && (item.status === 'hidden' || item.status === 'rejected')) {
      return fail('Post not found', 404);
    }
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const status = typeof body.status === 'string' ? body.status : null;
    if (!status || !STATUSES.includes(status)) {
      return fail('status must be pending, approved, rejected or hidden', 400);
    }
    const sql = getSql();
    const updated = await sql`UPDATE blog_posts SET status = ${status}
      WHERE id = ${params.id} RETURNING *`;
    if (updated.length === 0) return fail('Post not found', 404);
    const item = mapBlogPost(updated[0]);
    await logAudit(`blog.${status}`, 'blog', params.id, item.title);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}
