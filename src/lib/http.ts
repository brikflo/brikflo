// Shared helpers for API route handlers: JSON responses, input parsing and
// validation. Errors never leak stack traces or env values to the client.
import { NextResponse } from 'next/server';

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

/** First validation failure message, or null when everything is fine. */
export function firstError(errors: (string | null)[]): string | null {
  for (const e of errors) if (e) return e;
  return null;
}
