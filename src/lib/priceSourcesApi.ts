// Client helpers for stay price sources ("Compare prices").
//
// Routes (backend worker, contract in src/lib/priceSources.ts):
//   GET    /api/stays/[id]/price-sources
//   POST   /api/stays/[id]/price-sources          (host-manageable)
//   PATCH  /api/stays/[id]/price-sources/[sourceId] (host-manageable)
//   DELETE /api/stays/[id]/price-sources/[sourceId] (admin-only)
//
// NOTE: src/lib/api.ts keeps its `api` fetcher module-private (not
// exported), and this file must not edit api.ts — so the small fetch
// wrapper below mirrors that fetcher's error contract exactly (HTTP
// 4xx/5xx throws ApiError with the server's message; only a network
// failure throws the raw fetch error). Reuses ApiError + adminHeaders
// from @/lib/api.
//
// HONESTY: nothing here invents, scrapes or prefills a partner price.
// Every price stored through these helpers was typed in by a host or
// an admin, with the date it was checked.
import { ApiError, adminHeaders } from '@/lib/api';
import { PARTNER_LABELS, type PriceSource, type PriceSourceLabel } from './priceSources';

export type { PriceSource, PriceSourceLabel };

/** What the host/admin forms send. price/bookingUrl are optional, but
 *  at least one of them is required (server rule, mirrored client-side). */
export type PriceSourceInput = {
  source: PriceSourceLabel;
  price?: number | null;
  bookingUrl?: string | null;
  /** YYYY-MM-DD the price was last checked. Defaults to today. */
  checkedAt?: string | null;
};

/** Today's date as YYYY-MM-DD (local time), the default checked date. */
export function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** True for an http(s) URL (the server rejects anything else). */
export function isValidBookingUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Client-side validation mirroring the server rules. Returns a human
 * error message, or null when the row is valid. A row with neither a
 * price nor a link is "blank" (returns 'blank') — callers drop blank
 * rows silently instead of showing an error for a row the user never
 * meant to add.
 */
export function validatePriceSourceInput(input: PriceSourceInput): string | null {
  if (!PARTNER_LABELS.includes(input.source)) {
    return 'Choose a platform from the list — Brikflo Direct is your stay price, not a compare row.';
  }
  const hasPrice = input.price !== undefined && input.price !== null && String(input.price).trim() !== '';
  const hasUrl = !!input.bookingUrl && input.bookingUrl.trim() !== '';
  if (!hasPrice && !hasUrl) return 'blank';
  if (hasPrice) {
    const n = Number(input.price);
    if (!Number.isInteger(n) || n <= 0) return 'Price must be a whole number of rupees above ₹0.';
  }
  if (hasUrl && !isValidBookingUrl(input.bookingUrl as string)) {
    return 'Booking link must start with http:// or https://.';
  }
  if (input.checkedAt && !/^\d{4}-\d{2}-\d{2}$/.test(input.checkedAt)) {
    return 'Checked date must be a calendar date.';
  }
  return null;
}

async function priceApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data as { error?: string }).error || `Request failed (${res.status})`,
    );
  }
  return data as T;
}

function readSources(data: unknown): PriceSource[] {
  if (Array.isArray(data)) return data as PriceSource[];
  const d = data as { items?: PriceSource[]; sources?: PriceSource[] };
  return d.items ?? d.sources ?? [];
}

function readSource(data: unknown): PriceSource {
  const d = data as { item?: PriceSource };
  return (d.item ?? data) as PriceSource;
}

function cleanBody(input: PriceSourceInput): Record<string, unknown> {
  const price =
    input.price === undefined || input.price === null || String(input.price).trim() === ''
      ? null
      : Number(input.price);
  const bookingUrl =
    input.bookingUrl === undefined || input.bookingUrl === null || input.bookingUrl.trim() === ''
      ? null
      : input.bookingUrl.trim();
  return {
    source: input.source,
    price,
    bookingUrl,
    checkedAt: input.checkedAt || todayIso(),
  };
}

/** All partner price sources stored for a stay (Brikflo Direct is
 *  derived from the stay row, never stored or returned here). */
export async function getPriceSources(stayId: string): Promise<PriceSource[]> {
  const data = await priceApi<unknown>(`/api/stays/${encodeURIComponent(stayId)}/price-sources`);
  return readSources(data);
}

/** Add one partner price row. Host-manageable; pass { admin: true }
 *  from the admin panel so the call carries the admin header. */
export async function createPriceSource(
  stayId: string,
  input: PriceSourceInput,
  opts?: { admin?: boolean },
): Promise<PriceSource> {
  const data = await priceApi<unknown>(`/api/stays/${encodeURIComponent(stayId)}/price-sources`, {
    method: 'POST',
    body: JSON.stringify(cleanBody(input)),
    headers: opts?.admin ? adminHeaders() : undefined,
  });
  return readSource(data);
}

/** Edit price / booking link / checked date of one row. */
export async function updatePriceSource(
  stayId: string,
  sourceId: string,
  patch: { price?: number | null; bookingUrl?: string | null; checkedAt?: string | null },
  opts?: { admin?: boolean },
): Promise<PriceSource> {
  const data = await priceApi<unknown>(
    `/api/stays/${encodeURIComponent(stayId)}/price-sources/${encodeURIComponent(sourceId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        ...(patch.price !== undefined ? { price: patch.price } : {}),
        ...(patch.bookingUrl !== undefined ? { bookingUrl: patch.bookingUrl } : {}),
        ...(patch.checkedAt !== undefined ? { checkedAt: patch.checkedAt } : {}),
      }),
      headers: opts?.admin ? adminHeaders() : undefined,
    },
  );
  return readSource(data);
}

/** Delete one row. Admin-only: the server requires the
 *  x-admin-passcode header, so this always sends it. */
export async function deletePriceSource(stayId: string, sourceId: string): Promise<void> {
  await priceApi(
    `/api/stays/${encodeURIComponent(stayId)}/price-sources/${encodeURIComponent(sourceId)}`,
    { method: 'DELETE', headers: adminHeaders() },
  );
}
