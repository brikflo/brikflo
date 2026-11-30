// GET /api/notifications — list (?unread=true).
// POST /api/notifications — broadcast a notification (userId null = everyone).
//   Admin header required.
import { getSql, isDbConfigured, logAudit, mapNotification, newId } from '@/lib/db';
import { fail, ok, optStr, paged, parseBody, parsePage, reqStr, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const unreadOnly = sp.get('unread') === 'true';
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM notifications
      WHERE (${unreadOnly}::boolean IS FALSE OR unread = true)`;
    const rows = await sql`
      SELECT * FROM notifications
      WHERE (${unreadOnly}::boolean IS FALSE OR unread = true)
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapNotification), Number(totalRows.total ?? 0), limit, offset));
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
    const title = reqStr(body, 'title', 300);
    if (!title) return fail('title is required', 400);
    const notifBody = optStr(body, 'body', 2000) || '';
    const userId = optStr(body, 'userId', 100);
    const sql = getSql();
    const timeLabel = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    const rows = await sql`INSERT INTO notifications (id, title, body, time_label, unread, user_id)
      VALUES (${newId('n')}, ${title}, ${notifBody}, ${timeLabel}, true, ${userId})
      RETURNING *`;
    await logAudit('notification.broadcast', 'notification', String(rows[0].id), title);
    return ok({ item: mapNotification(rows[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
