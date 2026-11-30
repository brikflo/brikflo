// POST /api/admin/push/send — dispatch a push notification via FCM.
//   Admin header required (x-admin-passcode vs ADMIN_PASSCODE).
//   Body: { title, body?, target: { type: 'all' } |
//           { type: 'listing', kind: 'property' | 'product' | 'stay', id } }
//   `target` is the page the notification opens on tap — every registered
//   device receives the notification either way; a listing target only
//   changes where the tap lands. The listing must exist (any status).
//   Dry-run mode: when FCM_SERVER_KEY is not set, the request is fully
//   validated and the response reports how many tokens WOULD receive it
//   (503 `FCM not configured`, dryRun: true) — nothing is sent and the
//   admin composer shows the dry-run count instead of failing silently.
//   On a live send, dead tokens (NotRegistered / InvalidRegistration) are
//   pruned from push_tokens so they stop being retried.
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { isFcmConfigured, sendFcm } from '@/lib/fcm';
import { fail, ok, optStr, parseBody, reqStr, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const LISTING_KINDS = ['property', 'product', 'stay'] as const;
type ListingKind = (typeof LISTING_KINDS)[number];
const KIND_TABLE: Record<ListingKind, string> = {
  property: 'properties',
  product: 'products',
  stay: 'stays',
};
const KIND_PATH: Record<ListingKind, string> = {
  property: 'properties',
  product: 'marketplace',
  stay: 'stays',
};
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const title = reqStr(body, 'title', 200);
    if (!title) return fail('title is required', 400);
    const notifBody = optStr(body, 'body', 2000) ?? '';
    const target = body.target as { type?: unknown; kind?: unknown; id?: unknown } | undefined;
    if (!target || typeof target !== 'object') return fail('target is required', 400);
    let url: string | null = null;
    if (target.type === 'all') {
      url = null;
    } else if (target.type === 'listing') {
      const kind = typeof target.kind === 'string' ? target.kind : '';
      const id = typeof target.id === 'string' ? target.id.trim() : '';
      if (!(LISTING_KINDS as readonly string[]).includes(kind)) {
        return fail('target.kind must be property, product or stay', 400);
      }
      if (!ID_RE.test(id)) return fail('target.id is invalid', 400);
      const sql = getSql();
      const table = KIND_TABLE[kind as ListingKind];
      // Table name comes from the allowlist above, never from the request.
      const found = await sql.query(`SELECT 1 FROM ${table} WHERE id = $1 LIMIT 1`, [id]);
      if (found.length === 0) return fail('target listing not found', 400);
      url = `/${KIND_PATH[kind as ListingKind]}/${id}`;
    } else {
      return fail("target.type must be 'all' or 'listing'", 400);
    }

    const sql = getSql();
    const tokenRows = await sql`SELECT token FROM push_tokens ORDER BY last_seen DESC`;
    const tokens = tokenRows.map((r) => String(r.token));

    // Dry-run: FCM not configured. Request already validated; report how
    // many devices would have received it. Nothing is sent.
    if (!isFcmConfigured()) {
      return ok(
        {
          ok: false,
          configured: false,
          dryRun: true,
          error: 'FCM not configured',
          message:
            'FCM is not configured yet — no notification was sent. Set FCM_SERVER_KEY (see docs/PUSH_SETUP.md) and send again.',
          wouldReceive: tokens.length,
          title,
          body: notifBody,
          url,
        },
        503,
      );
    }

    if (tokens.length === 0) {
      return ok({
        ok: true,
        configured: true,
        dryRun: false,
        sent: 0,
        failed: 0,
        total: 0,
        invalidTokensRemoved: 0,
        title,
        body: notifBody,
        url,
        message: 'No devices are registered for push yet — nothing was sent.',
      });
    }
    const result = await sendFcm(tokens, title, notifBody, url);
    if (result.invalidTokens.length > 0) {
      await sql`DELETE FROM push_tokens WHERE token = ANY(${result.invalidTokens}::text[])`;
    }
    await logAudit(
      'push.send',
      'push_notification',
      url ?? 'all',
      `${title} — ${result.sent} sent, ${result.failed} failed, ${tokens.length} devices`,
    );
    return ok({
      ok: true,
      configured: true,
      dryRun: false,
      sent: result.sent,
      failed: result.failed,
      total: tokens.length,
      invalidTokensRemoved: result.invalidTokens.length,
      title,
      body: notifBody,
      url,
    });
  } catch (err) {
    return serverError(err);
  }
}
