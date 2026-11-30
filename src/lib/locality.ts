// Locality page helpers (Round 4 wave 2). Locality pages are built only
// from Brikflo's own live listings + Brikflo reviews — no external data.
export function localityHref(city: string, locality: string): string {
  return `/localities/${encodeURIComponent(city)}/${encodeURIComponent(locality)}`;
}

/** Reviews for a locality are stored in the reviews table with
 *  itemType 'locality' and this itemId. */
export function localityReviewId(city: string, locality: string): string {
  return `locality:${city}:${locality}`;
}

/** Median of a list of numbers; null when empty. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}
