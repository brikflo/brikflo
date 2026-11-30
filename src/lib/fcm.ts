// Server-side FCM dispatch (legacy HTTP API) for Brikflo push notifications.
// The FCM server key lives ONLY in the FCM_SERVER_KEY env var (Vercel env +
// .env.local, both gitignored / dashboard-only). It is never committed, never
// logged, and never returned to any client. When the key is absent the send
// endpoint answers "FCM not configured" in dry-run mode instead of failing.
//
// NOTE: this uses the legacy FCM endpoint, which takes a server key — the
// credential Prince supplies per docs/PUSH_SETUP.md. If Google ever stops
// issuing server keys for new Firebase projects, the replacement is the
// HTTP v1 API with a service-account credential (see PUSH_SETUP.md); the
// route contract (title/body/url + dry-run) stays the same.
const FCM_URL = 'https://fcm.googleapis.com/fcm/send';
const BATCH_SIZE = 1000;

/** True only when an FCM server key is configured. */
export function isFcmConfigured(): boolean {
  return Boolean(process.env.FCM_SERVER_KEY);
}

export interface FcmSendResult {
  /** Messages FCM accepted. */
  sent: number;
  /** Messages FCM rejected (bad token, unavailable, …). */
  failed: number;
  /** Tokens FCM says are dead (NotRegistered / InvalidRegistration) — the
   *  caller deletes these from push_tokens so they stop being retried. */
  invalidTokens: string[];
}

/**
 * Send one notification to a batch of FCM registration tokens.
 * Throws on a transport / FCM-service error (the caller turns it into a
 * 500 without leaking anything). The key is read from the env var at call
 * time and is never logged.
 */
export async function sendFcm(
  tokens: string[],
  title: string,
  body: string,
  url: string | null,
): Promise<FcmSendResult> {
  const key = process.env.FCM_SERVER_KEY;
  if (!key) throw new Error('FCM is not configured');
  const result: FcmSendResult = { sent: 0, failed: 0, invalidTokens: [] };
  for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
    const batch = tokens.slice(i, i + BATCH_SIZE);
    const res = await fetch(FCM_URL, {
      method: 'POST',
      headers: {
        // The key goes in the Authorization header only — never in the URL,
        // the body, or any log line.
        Authorization: `key=${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        registration_ids: batch,
        notification: { title, body },
        data: { url: url ?? '/' },
        priority: 'high',
      }),
    });
    if (!res.ok) {
      // FCM service error — report the HTTP status only, never the body
      // (it can echo request details).
      throw new Error(`FCM request failed (${res.status})`);
    }
    const data = (await res.json().catch(() => ({}))) as {
      success?: number;
      failure?: number;
      results?: { message_id?: string; error?: string }[];
    };
    result.sent += Number(data.success ?? 0);
    result.failed += Number(data.failure ?? 0);
    (data.results ?? []).forEach((r, idx) => {
      if (r.error === 'NotRegistered' || r.error === 'InvalidRegistration') {
        result.invalidTokens.push(batch[idx]);
      }
    });
  }
  return result;
}
