// Shared helpers for API route handlers: JSON responses, input parsing and
// validation. Errors never leak stack traces or env values to the client.
import { NextResponse } from 'next/server';
import { randomBytes, timingSafeEqual } from 'node:crypto';

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

export function serverError(err: unknown): NextResponse {
  // Log server-side only; the client gets a generic message.
  console.error('[api]', err instanceof Error ? err.message : 'unknown error');
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}

/** JSON {error} 405 for methods a route does not implement. */
export function methodNotAllowed(allowed: string[]): NextResponse {
  return NextResponse.json(
    { error: `Method not allowed. Allowed: ${allowed.join(', ')}` },
    { status: 405, headers: { Allow: allowed.join(', ') } },
  );
}

export async function parseBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

const asStr = (v: unknown): string | null => (typeof v === 'string' ? v.trim() : null);

/** Required non-empty string field, or null when missing/invalid. */
export function reqStr(body: Record<string, unknown>, key: string, maxLen = 500): string | null {
  const v = asStr(body[key]);
  if (!v || v.length > maxLen) return null;
  return v;
}

/** Optional string field (null when absent). */
export function optStr(body: Record<string, unknown>, key: string, maxLen = 2000): string | null {
  if (body[key] === undefined || body[key] === null) return null;
  const v = asStr(body[key]);
  if (v === null || v.length > maxLen) return null;
  return v;
}

/** Required finite number field, or null. */
export function reqNum(body: Record<string, unknown>, key: string): number | null {
  const v = body[key];
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * Required integer field, or null when missing, non-numeric or not an
 * integer. Floats are rejected (400 at the call site), never rounded and
 * never allowed to reach the DB as a 500.
 */
export function reqInt(body: Record<string, unknown>, key: string): number | null {
  const v = body[key];
  if (typeof v === 'number') return Number.isInteger(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isInteger(n) ? n : null;
  }
  return null;
}

/**
 * Optional integer field: undefined when absent, null when present but not
 * a valid integer. Lets callers tell "not provided" apart from "invalid".
 */
export function optInt(body: Record<string, unknown>, key: string): number | null | undefined {
  if (body[key] === undefined || body[key] === null) return undefined;
  return reqInt(body, key);
}

/** Optional boolean field (undefined when absent). */
export function optBool(body: Record<string, unknown>, key: string): boolean | undefined {
  if (body[key] === undefined || body[key] === null) return undefined;
  return body[key] === true;
}

/** `?limit=` capped at 500, default 200. */
export function parseLimit(sp: URLSearchParams, fallback = 200): number {
  const n = Number(sp.get('limit'));
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(500, Math.floor(n));
}

/**
 * Pagination contract: `?limit=` + `?offset=`. No `limit` param means
 * unbounded (return all) — the old parseLimit default-200 cap no longer
 * applies to paged list endpoints. Invalid values fall back silently
 * (limit: all, offset: 0) so a bad query string never 500s.
 */
export function parsePage(sp: URLSearchParams): { limit: number | null; offset: number } {
  const rawLimit = sp.get('limit');
  const rawOffset = sp.get('offset');
  let limit: number | null = null;
  if (rawLimit !== null && rawLimit !== '') {
    const n = Number(rawLimit);
    if (Number.isInteger(n) && n > 0) limit = Math.min(500, n);
  }
  let offset = 0;
  if (rawOffset !== null && rawOffset !== '') {
    const n = Number(rawOffset);
    if (Number.isInteger(n) && n >= 0) offset = n;
  }
  return { limit, offset };
}

/**
 * Paged list envelope. `count` is the page size (kept for compat with
 * existing callers); `total` is the matching-row total; `limit`/`offset`
 * echo the request (limit null = unbounded).
 */
export function paged<T>(items: T[], total: number, limit: number | null, offset: number) {
  return { items, count: items.length, total, limit, offset };
}

/** First validation failure message, or null when everything is fine. */
export function firstError(errors: (string | null)[]): string | null {
  for (const e of errors) if (e) return e;
  return null;
}

/** Escape LIKE/ILIKE wildcards (%, _, \) in user search text. Use with `ESCAPE '\'` in SQL. */
export function escapeLike(q: string): string {
  return q.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/** Build a `%...%` ILIKE pattern from raw user text (escapes wildcards first). */
export function likePattern(q: string): string {
  return `%${escapeLike(q)}%`;
}

// ---------------------------------------------------------------- admin auth
// Server-side admin gate. The admin passcode lives ONLY in the
// ADMIN_PASSCODE env var (Vercel env + .env.local, both gitignored /
// dashboard-only). The client-side constant in src/app/admin/page.tsx is
// the value the browser sends; it is never compared anywhere except here,
// against the env var. When the env var is unset, admin endpoints answer
// 503 `admin not configured` instead of silently letting anyone in.

function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** True only when ADMIN_PASSCODE is set and the request header matches it. */
export function isAdmin(req: Request): boolean {
  const configured = process.env.ADMIN_PASSCODE;
  if (!configured) return false;
  const given = req.headers.get('x-admin-passcode');
  if (!given) return false;
  return constantTimeEqual(given, configured);
}

/**
 * Admin gate for a handler: returns a 503/401 response to return early,
 * or null when the caller is an admin. Use as:
 *   const auth = requireAdmin(req); if (auth) return auth;
 */
export function requireAdmin(req: Request): NextResponse | null {
  if (!process.env.ADMIN_PASSCODE) return fail('admin not configured', 503);
  if (!isAdmin(req)) return fail('admin required', 401);
  return null;
}

export type StatusGate = {
  includeAll: boolean;
  statusFilter: string | null;
  error: NextResponse | null;
};

/**
 * Shared `?status=` rule for public list endpoints. `?status=all` and any
 * single-status filter are admin-only (401 without the header, 503 when
 * the passcode is not configured); any other value is a 400. With no
 * `status` param the caller sees approved rows only.
 * SQL use: `AND (${g.includeAll}::boolean OR status = ${g.statusFilter ?? 'approved'})`.
 */
export function resolveStatusParam(req: Request, allowed: string[]): StatusGate {
  const raw = new URL(req.url).searchParams.get('status');
  if (raw === null) return { includeAll: false, statusFilter: null, error: null };
  if (raw === 'all') {
    const auth = requireAdmin(req);
    if (auth) return { includeAll: false, statusFilter: null, error: auth };
    return { includeAll: true, statusFilter: null, error: null };
  }
  if (allowed.includes(raw)) {
    const auth = requireAdmin(req);
    if (auth) return { includeAll: false, statusFilter: null, error: auth };
    return { includeAll: false, statusFilter: raw, error: null };
  }
  return { includeAll: false, statusFilter: null, error: fail('Unknown status', 400) };
}

/**
 * Shared `?status=` rule for public detail endpoints: `?status=all`
 * bypasses the approved-only visibility check and is admin-only; any
 * other `status` value is a 400. Returns { includeAll, error }.
 */
export function resolveDetailStatus(req: Request): { includeAll: boolean; error: NextResponse | null } {
  const raw = new URL(req.url).searchParams.get('status');
  if (raw === null) return { includeAll: false, error: null };
  if (raw === 'all') {
    const auth = requireAdmin(req);
    if (auth) return { includeAll: false, error: auth };
    return { includeAll: true, error: null };
  }
  return { includeAll: false, error: fail('Unknown status', 400) };
}

// ---------------------------------------------------------------- rate limit
// Demo-grade, in-memory per-IP rate limit for public POST endpoints.
// Single-instance only (Vercel may run several instances; each enforces
// its own budget). Not a substitute for real abuse protection.

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Returns a 429 response when this IP has exceeded `limit` POSTs in the
 * window, otherwise null. Call at the top of a public POST handler.
 */
export function rateLimit(req: Request, limit = 60, windowMs = 60_000): NextResponse | null {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return null;
  }
  if (bucket.count >= limit) {
    return fail('Too many requests, please try again shortly', 429);
  }
  bucket.count += 1;
  return null;
}

// ---------------------------------------------------------------- misc

/** `PREFIX-` + 6 random alphanumerics (crypto-backed, ~2B combinations). */
export function randomCode(prefix: string): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let suffix = '';
  for (const b of bytes) suffix += alphabet[b % alphabet.length];
  return `${prefix}${suffix}`;
}

/**
 * Server-side price label. Single rule used by the API and (by contract)
 * by the frontend post form: >= ₹99.5L shows Cr with 2 decimals, otherwise
 * whole Lakhs. NOTE: this rule has no monthly variant — a Rent/PG listing
 * priced at e.g. ₹32,000 shows "₹0 L". If monthly labels are wanted for
 * Rent/PG, the rule needs a listingType branch (frontend + API together).
 */
export function computePriceLabel(price: number, listingType?: string): string {
  // Rent/PG are monthly prices — a Cr/L label would read "₹0 L".
  if (listingType === 'Rent' || listingType === 'PG') return `₹${price.toLocaleString('en-IN')}/mo`;
  if (price >= 9_950_000) return `₹${(price / 1e7).toFixed(2)} Cr`;
  return `₹${Math.round(price / 1e5)} L`;
}
