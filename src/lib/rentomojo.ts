/** Rentomojo rental listings — types + helpers.
 *
 * Contract shared with the data layer (Worker A): the API serves
 * GET /api/rentomojo?category=&city= -> { items, total } and
 * GET /api/rentomojo/[slug] -> { item }.
 *
 * All rents are INDICATIVE — the final price is always confirmed on
 * Rentomojo. No scraped Rentomojo content is stored or shown here.
 */

export type RentomojoCategory = 'furniture' | 'appliances' | 'packages';

export interface RentomojoListing {
  id: string;
  slug: string;
  title: string;
  category: RentomojoCategory;
  subcategory: string;
  description: string;
  /** Lowest indicative monthly rent across tenures. */
  monthly_rent_from: number;
  /** Indicative monthly rent per tenure in months, e.g. { "3": 999, "12": 499 }. */
  rent_by_tenure: Record<string, number>;
  /** Deposit in months of rent (Rentomojo: ~1 month, 100% refundable). */
  deposit_months: number;
  cities: string[];
  /** NULL in seed rows — the UI falls back to a category placeholder image
   * (see src/components/rentomojo/fallbackImages.ts) until a real
   * Unsplash URL is supplied. Never a scraped Rentomojo photo. */
  image_url: string | null;
  rentomojo_url: string;
  is_active: boolean;
  /** Display order within a category (lower first). */
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
}

/** Tenures Rentomojo offers, in months (minimum 3, maximum 36). */
export const TENURES = [3, 6, 12, 24, 36] as const;
export type Tenure = (typeof TENURES)[number];

/** Monthly rent for a tenure, falling back to the listing's "from" rent.
 * This is the "best" (contract) rent for the requested tenure: the ladder
 * is non-increasing, so a longer tenure never costs more per month. */
export function bestRentForTenure(listing: RentomojoListing, tenure: number): number {
  const byTenure = listing.rent_by_tenure?.[String(tenure)];
  return typeof byTenure === 'number' && byTenure > 0 ? byTenure : listing.monthly_rent_from;
}

/** The "from" rent and the tenure it applies to — the SINGLE source of
 *  truth for every "from ₹X/mo" label (public card, admin table, detail
 *  page). The "from" rent is the lowest monthly rent across tenures
 *  (longest tenure wins the lowest rent); when no tenure rents are stored
 *  it is monthly_rent_from. Always label the tenure next to the price so
 *  a 12-month price next to it never looks contradictory. */
export function fromRent(listing: RentomojoListing): { rent: number; tenure: number | null } {
  const entries = Object.entries(listing.rent_by_tenure ?? {})
    .map(([t, v]) => ({ tenure: Number(t), rent: v }))
    .filter((e) => Number.isFinite(e.tenure) && typeof e.rent === 'number' && e.rent > 0);
  if (entries.length === 0) return { rent: listing.monthly_rent_from, tenure: null };
  const best = entries.reduce((a, b) => (b.rent < a.rent ? b : a));
  return { rent: best.rent, tenure: best.tenure };
}

/** Monthly rent for a tenure, falling back to the listing's "from" rent. */
export function rentForTenure(listing: RentomojoListing, tenure: number): number {
  return bestRentForTenure(listing, tenure);
}

/** Refundable deposit for a tenure (deposit_months x that tenure's rent). */
export function depositForTenure(listing: RentomojoListing, tenure: number): number {
  const months = typeof listing.deposit_months === 'number' && listing.deposit_months > 0 ? listing.deposit_months : 1;
  return Math.round(rentForTenure(listing, tenure) * months);
}

/** Env var holding the affiliate URL template (optional). The template
 * contains {slug} and optionally {id}; placeholders are replaced per
 * listing. NEVER hardcode a fake affiliate ID here — when the env var is
 * unset, plain rentomojo.com links are used. */
export const RENTOMOJO_AFFILIATE_ENV_VAR = 'RENTOMOJO_AFFILIATE_URL_TEMPLATE';

/** Settings key the admin UI stores the same template under (reserved for
 * the admin worker — the settings table is a single fixed-column row, so
 * there is no key/value store for it yet; the admin UI passes the stored
 * value in as `settingsTemplate`). */
export const RENTOMOJO_AFFILIATE_SETTINGS_KEY = 'rentomojo_affiliate_template';

/** Note shown wherever an indicative rent is displayed. */
export const RENTOMOJO_INDICATIVE_NOTE =
  'Indicative rent — confirm the live price on Rentomojo before ordering.';

/** Outbound link to rent this item on Rentomojo (new tab). Priority:
 *  1. RENTOMOJO_AFFILIATE_URL_TEMPLATE env var ({slug}/{id} replaced),
 *  2. settings template passed in by the caller (same placeholders),
 *  3. the listing's own rentomojo_url,
 *  4. the Rentomojo homepage.
 * A template without placeholders is used as-is. */
export function getRentomojoUrl(listing: RentomojoListing, settingsTemplate?: string | null): string {
  const applyTemplate = (template: string): string =>
    template.replaceAll('{slug}', listing.slug).replaceAll('{id}', listing.id);
  const envTemplate =
    typeof process !== 'undefined'
      ? process.env?.[RENTOMOJO_AFFILIATE_ENV_VAR]?.trim() || ''
      : '';
  if (envTemplate) return applyTemplate(envTemplate);
  const settings = (settingsTemplate ?? '').trim();
  if (settings) return applyTemplate(settings);
  return listing.rentomojo_url && listing.rentomojo_url.trim() !== ''
    ? listing.rentomojo_url
    : 'https://www.rentomojo.com';
}

export const RENTOMOJO_CATEGORY_LABELS: Record<RentomojoCategory, string> = {
  furniture: 'Furniture',
  appliances: 'Appliances',
  packages: 'Packages & Combos',
};

/** Categories in display order. */
export const RENTOMOJO_CATEGORIES: RentomojoCategory[] = ['furniture', 'appliances', 'packages'];

export function isRentomojoCategory(v: unknown): v is RentomojoCategory {
  return v === 'furniture' || v === 'appliances' || v === 'packages';
}

/** Cities Rentomojo serves, verified 30 Nov 2026 from rentomojo.com's own
 * copy: "We offer speedy delivery in major Indian cities, namely
 * Bangalore, Mumbai, Delhi, Chennai, Pune, Hyderabad, Gurgaon, and Noida."
 * Rentomojo also reports ~29 cities total; only these 8 are used here
 * because they are the ones its own site names. */
export const RENTOMOJO_CITIES: string[] = [
  'Bangalore',
  'Mumbai',
  'Delhi',
  'Chennai',
  'Pune',
  'Hyderabad',
  'Gurgaon',
  'Noida',
];

/** Suggested subcategories per category (free text in the DB; these are
 * the seed values, not a closed list). */
export const RENTOMOJO_SUBCATEGORIES: Record<RentomojoCategory, string[]> = {
  furniture: ['Beds', 'Sofas', 'Wardrobes', 'Tables', 'Dining Sets', 'Mattresses'],
  appliances: ['Refrigerators', 'Washing Machines', 'Televisions', 'Microwaves', 'Water Purifiers', 'Air Conditioners'],
  packages: ['1 BHK', '2 BHK', 'Home Essentials', 'Appliance Packs', 'Work From Home'],
};

/** Category landing pages on rentomojo.com, verified 200 on 30 Nov 2026
 * (browser.open, crawled <1 min before). Rentomojo's catalogue is
 * city-scoped — the generic paths /furniture-rental, /appliances-rental
 * and /packages all 404, so the Bangalore city pages are used instead. */
export const RENTOMOJO_CATEGORY_URLS: Record<RentomojoCategory, string> = {
  furniture: 'https://www.rentomojo.com/bangalore/furniture/bedroom-furniture-on-rent',
  appliances: 'https://www.rentomojo.com/bangalore/appliances-on-rent',
  packages: 'https://www.rentomojo.com/bangalore/packages/2-bhk-furniture-on-rent',
};

/** Validate a rent_by_tenure ladder. Returns an error message or null.
 * Rules: plain object, keys only from TENURES, values positive integers,
 * and non-increasing with tenure (longer tenure = lower or equal rent). */
export function validateRentByTenure(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    return 'rent_by_tenure must be an object like {"3": 999, "12": 499}';
  }
  const entries = Object.entries(value as Record<string, unknown>);
  for (const [k, v] of entries) {
    if (!TENURES.map(String).includes(k as string)) {
      return `rent_by_tenure key "${k}" is not a valid tenure (3, 6, 12, 24, 36)`;
    }
    if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) {
      return `rent_by_tenure["${k}"] must be a positive integer`;
    }
  }
  const sorted = entries
    .map(([k, v]) => [Number(k), v as number] as const)
    .sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i][1] > sorted[i - 1][1]) {
      return 'rent_by_tenure must not increase with tenure (longer tenure = lower or equal rent)';
    }
  }
  return null;
}

// ---------------------------------------------------------------- row mapper
// DB columns are snake_case (see src/lib/rentomojo-schema.sql); the API
// shape keeps the same names the UI worker already consumes.

type Row = Record<string, unknown>;
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const bool = (v: unknown): boolean => v === true;
const arr = (v: unknown): string[] => (Array.isArray(v) ? (v as unknown[]).map(String) : []);
const isoStr = (v: unknown): string => {
  if (v instanceof Date) return v.toISOString();
  return str(v);
};

function parseRentByTenure(v: unknown): Record<string, number> {
  let obj: Record<string, unknown> = {};
  if (typeof v === 'string') {
    try {
      const parsed: unknown = JSON.parse(v);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      obj = {};
    }
  } else if (v && typeof v === 'object' && !Array.isArray(v)) {
    obj = v as Record<string, unknown>;
  }
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(obj)) {
    if (typeof val === 'number' && Number.isFinite(val)) out[k] = val;
  }
  return out;
}

export function mapRentomojoListing(r: Row): RentomojoListing {
  return {
    id: str(r.id),
    slug: str(r.slug),
    title: str(r.title),
    category: (isRentomojoCategory(r.category) ? r.category : 'furniture'),
    subcategory: str(r.subcategory),
    description: str(r.description),
    monthly_rent_from: num(r.monthly_rent_from),
    rent_by_tenure: parseRentByTenure(r.rent_by_tenure),
    deposit_months: num(r.deposit_months, 1),
    cities: arr(r.cities),
    image_url: (r.image_url as string | null) ?? null,
    rentomojo_url: str(r.rentomojo_url),
    is_active: bool(r.is_active),
    sort_order: r.sort_order == null ? undefined : num(r.sort_order),
    created_at: r.created_at == null ? undefined : isoStr(r.created_at),
    updated_at: r.updated_at == null ? undefined : isoStr(r.updated_at),
  };
}
