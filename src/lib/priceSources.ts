// "Compare prices" for stays — shared contract (types, allowlist, link
// builders, best-price computation) used by the API routes and the UI.
//
// SCOPE (30 Nov 2026): every major hotel booking platform, allowlist-driven
// so new sources are added by extending PRICE_SOURCE_LABELS only — never by
// hardcoding a platform into the UI or API. Current list: Brikflo Direct,
// Booking.com, MakeMyTrip, OYO, Airbnb, Brevistay, Agoda, Goibibo,
// Cleartrip, Yatra, Expedia, Trivago, Host direct.
//
// HONESTY — hard rules, do not weaken them:
// - A price is shown ONLY when it is the stay's own Brikflo Direct price
//   (derived from the stay row, never duplicated) or a partner price entered
//   by the host/admin with a source and a checked date.
// - Prices are NEVER invented, scraped or fetched live from Booking.com,
//   MakeMyTrip, Agoda, Goibibo or any other platform. Live auto-fetch
//   would need affiliate/partner API accounts (Prince's approval; not
//   applied for). Until then, a platform without a stored price is shown
//   as a clearly labelled outbound "Check price" SEARCH LINK — never as
//   a price.
// - All prices are per-night, INR.

export const PRICE_SOURCE_LABELS = [
  'Brikflo Direct',
  'Booking.com',
  'MakeMyTrip',
  'OYO',
  'Airbnb',
  'Brevistay',
  'Agoda',
  'Goibibo',
  'Cleartrip',
  'Yatra',
  'Expedia',
  'Trivago',
  'Host direct',
] as const;

export type PriceSourceLabel = (typeof PRICE_SOURCE_LABELS)[number];

/** Partner rows (everything except the stay's own Brikflo Direct price). */
export const PARTNER_LABELS: PriceSourceLabel[] = [
  'Booking.com',
  'MakeMyTrip',
  'OYO',
  'Airbnb',
  'Brevistay',
  'Agoda',
  'Goibibo',
  'Cleartrip',
  'Yatra',
  'Expedia',
  'Trivago',
  'Host direct',
];

export type PriceSource = {
  id: string;
  stayId: string;
  source: PriceSourceLabel;
  /** Per-night price in INR. null = no stored price: show a check-link. */
  price: number | null;
  currency: 'INR';
  /** Host/admin-entered booking link for this source (nullable). */
  bookingUrl: string | null;
  /** ISO date the price was last checked/entered. */
  checkedAt: string | null;
  createdBy: string | null;
};

export type StayPriceSummary = {
  /** Brikflo Direct first, then partner rows in allowlist order. */
  sources: PriceSource[];
  /** Lowest priced source. Ties go to Brikflo Direct, then Host direct. */
  bestPrice: number;
  bestSource: PriceSourceLabel;
  minPrice: number;
  /** Highest priced source; null when only one source has a price. */
  maxPrice: number | null;
};

/** Synthetic Brikflo Direct row, always derived from the stay's own price. */
export function buildDirectSource(stayId: string, directPrice: number): PriceSource {
  return {
    id: `direct-${stayId}`,
    stayId,
    source: 'Brikflo Direct',
    price: directPrice,
    currency: 'INR',
    bookingUrl: null,
    checkedAt: null,
    createdBy: null,
  };
}

const TIE_ORDER: Record<PriceSourceLabel, number> = {
  'Brikflo Direct': 0,
  'Host direct': 1,
  'Booking.com': 2,
  MakeMyTrip: 3,
  OYO: 4,
  Airbnb: 5,
  Brevistay: 6,
  Agoda: 7,
  Goibibo: 8,
  Cleartrip: 9,
  Yatra: 10,
  Expedia: 11,
  Trivago: 12,
};

export function computePriceSummary(
  stayId: string,
  directPrice: number,
  partners: PriceSource[],
): StayPriceSummary {
  const direct = buildDirectSource(stayId, directPrice);
  const sources = [direct, ...partners];
  const priced = sources.filter((s) => s.price !== null && s.price > 0) as (PriceSource & { price: number })[];
  const sorted = [...priced].sort(
    (a, b) => a.price - b.price || TIE_ORDER[a.source] - TIE_ORDER[b.source],
  );
  const best = sorted[0];
  const prices = priced.map((s) => s.price);
  return {
    sources,
    bestPrice: best.price,
    bestSource: best.source,
    minPrice: Math.min(...prices),
    maxPrice: prices.length > 1 ? Math.max(...prices) : null,
  };
}

/**
 * Outbound "Check price" search link for a platform (stay name + city).
 * Returns null for Brikflo Direct / Host direct (they have no platform
 * search page). These are plain search URLs — they carry no price data.
 *
 * VERIFY BEFORE SHIPPING: every pattern below must be checked with a real
 * page load (browser.open) to confirm it lands on that platform's search
 * results, not an error or homepage redirect. If a pattern fails, replace
 * it with that platform's hotel-search landing page and note it in
 * docs/DECISIONS.md. Never guess a pattern into production unverified.
 */
export function partnerSearchUrl(
  source: PriceSourceLabel,
  stayName: string,
  city: string,
): string | null {
  const q = encodeURIComponent(`${stayName} ${city}`.trim());
  const citySlug = encodeURIComponent(
    city.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  );
  switch (source) {
    case 'Booking.com':
      return `https://www.booking.com/searchresults.html?ss=${q}`;
    case 'MakeMyTrip':
      return `https://www.makemytrip.com/hotels/hotels-in-${citySlug}/?q=${q}`;
    case 'OYO':
      return `https://www.oyorooms.com/hotels-in-${citySlug}/`;
    case 'Airbnb':
      return `https://www.airbnb.co.in/s/${q}/homes`;
    case 'Brevistay':
      return `https://www.brevistay.com/hotels-in-${citySlug}`;
    case 'Agoda':
      return `https://www.agoda.com/search?city=${citySlug}&q=${q}`;
    case 'Goibibo':
      return `https://www.goibibo.com/hotels/hotels-in-${citySlug}/?q=${q}`;
    case 'Cleartrip':
      return `https://www.cleartrip.com/hotels/hotels-in-${citySlug}/`;
    case 'Yatra':
      return `https://www.yatra.com/hotels/hotels-in-${citySlug}`;
    case 'Expedia':
      return `https://www.expedia.co.in/Hotel-Search?destination=${q}`;
    case 'Trivago':
      return `https://www.trivago.in/en-IN/srl/hotels-${citySlug}?query=${q}`;
    default:
      return null;
  }
}

/** Short honest note shown under every Compare prices card. */
export const PRICE_NOTE =
  'Prices are per night in INR. “Brikflo Direct” is this stay’s own price on Brikflo. Partner prices are entered by the host or admin and show when they were last checked — they are not fetched live. “Check price” opens that platform’s search for this stay; Brikflo does not set or guarantee those prices.';
