// POST /api/notifications/read — record that a device has read one or
// all notifications (server-side read state; the header bell and the
// /notifications page use it, with localStorage as the offline fallback).
// Body: { deviceId, notificationId } or { deviceId, all: true }.
// deviceId is a client-generated id stored in localStorage
// (brikflo-device-id); it is not a user account id. No admin header:
// any device may mark its OWN reads.
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, ok, optStr, parseBody, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const DEVICE_RE = /^[A-Za-z0-9_-]{8,64}$/;

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const deviceId = optStr(body, 'deviceId', 64);
    const notificationId = optStr(body, 'notificationId', 100);
    const all = body.all === true;
    if (!deviceId || !DEVICE_RE.test(deviceId)) return fail('deviceId is required', 400);
    if (!all && !notificationId) return fail('notificationId is required (or all: true)', 400);
    const sql = getSql();
    if (all) {
      const rows = await sql`SELECT id FROM notifications`;
      for (const r of rows) {
        await sql`INSERT INTO notification_reads (device_id, notification_id)
          VALUES (${deviceId}, ${String(r.id)}) ON CONFLICT DO NOTHING`;
      }
      return ok({ ok: true, read: rows.map((r) => String(r.id)) });
    }
    const exists = await sql`SELECT id FROM notifications WHERE id = ${notificationId}`;
    if (exists.length === 0) return fail('Notification not found', 404);
    await sql`INSERT INTO notification_reads (device_id, notification_id)
      VALUES (${deviceId}, ${notificationId}) ON CONFLICT DO NOTHING`;
    return ok({ ok: true, read: [notificationId] });
  } catch (err) {
    return serverError(err);
  }
}
