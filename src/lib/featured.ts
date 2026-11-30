// Featured-listings cap — UI side (feature/advertisements — Worker C).
//
// Server source of truth is getFeaturedListingIds() in src/lib/db.ts
// (Worker A): settings.featuredListingIds UNION live approved
// promotions, capped at featured_limit (3–5, default 5). That helper
// is server-only (it takes a Neon sql client), and the homepage is a
// client component, so the UI enforces the same cap here from the
// settings value: no public surface may render more than
// featured_limit featured items even if more ids are stored.
//
// Pure functions, no imports — safe to use from client components.
// Keep the constants in sync with src/lib/db.ts
// (FEATURED_LIMIT_MIN/MAX/DEFAULT) and the settings CHECK constraint.
export const FEATURED_LIMIT_MIN = 3;
export const FEATURED_LIMIT_MAX = 5;
export const FEATURED_LIMIT_DEFAULT = 5;

/** Clamp any value to the allowed 3–5 range; anything unparseable is 5. */
export function clampFeaturedLimit(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return FEATURED_LIMIT_DEFAULT;
  return Math.min(FEATURED_LIMIT_MAX, Math.max(FEATURED_LIMIT_MIN, Math.floor(n)));
}

/**
 * Effective featured limit from a settings object. Accepts the
 * camelCase field (ApiSettings.featuredLimit) and the snake_case
 * spelling, so a server-side rename does not silently uncap the UI.
 * Missing / null / unparseable means the default 5.
 */
export function resolveFeaturedLimit(
  settings: { featuredLimit?: unknown; featured_limit?: unknown } | null | undefined,
): number {
  if (!settings) return FEATURED_LIMIT_DEFAULT;
  const raw = settings.featuredLimit ?? settings.featured_limit;
  return raw === undefined || raw === null ? FEATURED_LIMIT_DEFAULT : clampFeaturedLimit(raw);
}

/**
 * Cap a featured-id list to the limit (settings object or a raw
 * number). Never returns more than 5 ids, even when the stored list
 * is longer. Order is preserved (settings order first).
 */
export function capFeaturedIds(
  ids: string[],
  limitOrSettings:
    | number
    | { featuredLimit?: unknown; featured_limit?: unknown }
    | null
    | undefined,
): string[] {
  const limit =
    typeof limitOrSettings === 'number'
      ? clampFeaturedLimit(limitOrSettings)
      : resolveFeaturedLimit(limitOrSettings);
  return ids.slice(0, limit);
}

/**
 * Public fetch of the effective featured ids (GET /api/featured):
 * settings ids UNION live approved promotions, already server-capped
 * at featured_limit. Never throws — returns an empty list + default
 * limit on any failure, so the homepage rail simply hides instead of
 * breaking the page.
 */
export async function fetchFeatured(): Promise<{ ids: string[]; limit: number }> {
  try {
    const res = await fetch('/api/featured', { cache: 'no-store' });
    if (!res.ok) return { ids: [], limit: FEATURED_LIMIT_DEFAULT };
    const data: unknown = await res.json();
    const obj = (data ?? {}) as { ids?: unknown; limit?: unknown };
    const ids = Array.isArray(obj.ids) ? obj.ids.filter((x): x is string => typeof x === 'string') : [];
    return { ids, limit: clampFeaturedLimit(obj.limit) };
  } catch {
    return { ids: [], limit: FEATURED_LIMIT_DEFAULT };
  }
}
