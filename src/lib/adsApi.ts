// Public ads fetch helper (feature/advertisements — Worker C, UI side).
//
// Reads ONLY the public endpoint Worker A owns:
//   GET /api/ads?placement=homepage|marketplace|stays|properties
// which returns { items: ApiAdvertisement[], count } containing only
// live ads (status='active' AND now inside [start_at, end_at]).
//
// This file must NOT touch src/lib/api.ts (Worker B owns that file).
// It mirrors the tolerant-read pattern api.ts uses ({ items } or a bare
// array) and never throws: any HTTP error, network failure, or a route
// that is not deployed yet resolves to [] so an <AdSlot> renders
// nothing instead of breaking the page it sits on.
//
// HONESTY: only Brikflo house seed ads exist — no third-party
// advertisers or brands are invented anywhere here. Every ad rendered
// through this helper carries an "Ad" / "Sponsored" label (see
// src/components/AdSlot.tsx); nothing here lets an ad run unlabelled.
import type { AdPlacement, ApiAdvertisement } from '@/lib/db';

export type { AdPlacement, ApiAdvertisement };

export const AD_PLACEMENTS: AdPlacement[] = ['homepage', 'marketplace', 'stays', 'properties'];

/** Read a list that may arrive as { items } or as a bare array. */
function readAds(data: unknown): ApiAdvertisement[] {
  if (Array.isArray(data)) return data as ApiAdvertisement[];
  const items = (data as { items?: unknown })?.items;
  return Array.isArray(items) ? (items as ApiAdvertisement[]) : [];
}

/** True for a link the slot may follow: http(s), or a root-relative
 *  in-site path (the house ads link to /properties, /marketplace,
 *  /stays). Anything else (javascript:, data:, //evil) is dropped. */
export function isSafeAdLink(url: string | null | undefined): boolean {
  if (!url) return false;
  const u = url.trim();
  if (u.startsWith('/')) return !u.startsWith('//');
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Live ads for one placement, first-live first (server order), capped
 * to `limit` (default 1 — one ad at a time per placement on a page).
 * Rows whose server-computed isLive is false are dropped again here
 * as a belt-and-braces check. Never throws — [] on any failure.
 */
export async function getLiveAds(
  placement: AdPlacement,
  limit = 1,
): Promise<ApiAdvertisement[]> {
  try {
    const res = await fetch(`/api/ads?placement=${encodeURIComponent(placement)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data: unknown = await res.json().catch(() => ({}));
    return readAds(data)
      .filter((a) => a && typeof a.id === 'string' && typeof a.title === 'string' && a.isLive !== false)
      .slice(0, Math.max(0, limit));
  } catch {
    return [];
  }
}

/** The single ad a slot renders, or null when no live ad exists. */
export async function getFirstLiveAd(placement: AdPlacement): Promise<ApiAdvertisement | null> {
  const ads = await getLiveAds(placement, 1);
  return ads[0] ?? null;
}
