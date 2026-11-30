// PATCH /api/notifications/[id] — edit title/body (admin header required).
// DELETE /api/notifications/[id] — remove a notification (admin header required).
import { getSql, isDbConfigured, logAudit, mapNotification } from '@/lib/db';
import { fail, methodNotAllowed, ok, optStr, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const title = body.title === undefined ? undefined : optStr(body, 'title', 300);
    const notifBody = body.body === undefined ? undefined : optStr(body, 'body', 2000);
    if (title === undefined && notifBody === undefined) {
      return fail('nothing to update (title or body)', 400);
    }
    if (title === null) return fail('title must be a non-empty string', 400);
    if (notifBody === null) return fail('body must be a string', 400);
    const sql = getSql();
    const updated = await sql`UPDATE notifications SET
        title = COALESCE(${title ?? null}, title),
        body = COALESCE(${notifBody ?? null}, body)
      WHERE id = ${params.id} RETURNING *`;
    if (updated.length === 0) return fail('Notification not found', 404);
    const item = mapNotification(updated[0]);
    await logAudit('notification.updated', 'notification', params.id, item.title);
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
    const rows = await sql`DELETE FROM notifications WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Notification not found', 404);
    await logAudit('notification.deleted', 'notification', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}

export async function GET() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}

export async function POST() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}

export async function PUT() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}
