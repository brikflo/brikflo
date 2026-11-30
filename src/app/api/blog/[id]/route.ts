// GET /api/blog/[id] — one post.
// PATCH — admin: change status (pending/approved/rejected/hidden).
// DELETE — admin: remove a post permanently.
import { getSql, isDbConfigured, logAudit, mapBlogPost } from '@/lib/db';
import { fail, methodNotAllowed, ok, parseBody, requireAdmin, resolveDetailStatus, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const gate = resolveDetailStatus(req);
    if (gate.error) return gate.error;
    const sql = getSql();
    const rows = await sql`SELECT * FROM blog_posts WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Post not found', 404);
    const item = mapBlogPost(rows[0]);
    if (!gate.includeAll && item.status !== 'approved') {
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
    const auth = requireAdmin(req);
    if (auth) return auth;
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

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM blog_posts WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Post not found', 404);
    await logAudit('blog.deleted', 'blog', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}

export async function PUT() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}
