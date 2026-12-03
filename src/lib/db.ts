// Neon Postgres access for Brikflo (Phase 1).
// Uses @neondatabase/serverless (HTTP driver — no TCP, no extra service).
// Connection string: prefer the UNPOOLED url. The pooled DATABASE_URL
// hangs from this sandbox (verified 30 Nov 2026: pooled endpoint stalls
// on first query, unpooled answers in ~1s); Vercel injects both vars, so
// this preference is safe in production too. Never log the URL.
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import {
  PRICE_SOURCE_LABELS,
  computePriceSummary,
  type PriceSource,
  type PriceSourceLabel,
} from './priceSources';

export function getConnectionString(): string {
  const url =
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    '';
  return url;
}

let _sql: NeonQueryFunction<false, false> | null = null;

export function getSql(): NeonQueryFunction<false, false> {
  if (_sql) return _sql;
  const url = getConnectionString();
  if (!url) throw new Error('Database is not configured');
  // fetchOptions.cache 'no-store': Next.js patches global fetch and caches
  // responses on disk (.next/cache/fetch-cache) by default. The Neon driver
  // issues its queries through fetch, so without this every identical query
  // (stats, audit log, settings…) returns the first response it ever got —
  // stale forever across restarts. Found 30 Nov 2026: /api/admin/stats
  // returned bookings_total 0 and /api/admin/audit?limit=100 returned []
  // while the live table held rows; .next/cache/fetch-cache held Neon
  // responses dated hours earlier. 'no-store' keeps every query live.
  _sql = neon(url, { fetchOptions: { cache: 'no-store' } });
  return _sql;
}

/** True when a connection string is present (route handlers use this to
 *  return a clean 500 instead of leaking driver errors). */
export function isDbConfigured(): boolean {
  return getConnectionString().length > 0;
}

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export const today = () => new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------- types
// API shapes use the same camelCase field names the frontend already uses
// (src/lib/data.ts), plus `status` (listing/moderation state) and `source`
// ('seed' | 'user'). DB columns are snake_case; mappers below convert.

export type ListingStatus = 'pending' | 'approved' | 'rejected' | 'hidden';

export interface ApiProperty {
  id: string; title: string; city: string; locality: string; price: number;
  priceLabel: string; bhk: number; baths: number; area: number; type: string;
  furnishing: string; postedBy: string; rera: boolean; img: string;
  images: string[]; floorPlan: string | null;
  amenities: string[]; desc: string; rating: number; views: number;
  listingType: string; lat: number | null; lng: number | null; state: string | null; pincode: string | null;
  status: ListingStatus; source: 'seed' | 'user';
  createdAt: string;
  // Round 4 wave 2 — all optional, null when the poster did not enter them.
  deposit: number | null; maintenanceMonthly: number | null; brokerage: string | null;
  availability: string | null; possessionStatus: string | null; possessionDate: string | null;
  floorNo: number | null; facing: string | null; ageYears: number | null;
  pgOccupancy: string | null; pgFood: boolean | null; pgGender: string | null;
  commercialSeats: number | null; commercialPreleased: boolean | null; commercialParking: string | null;
  landmarks: string | null;
}

export interface ApiProduct {
  id: string; title: string; category: string; price: number; mrp: number;
  condition: string; city: string; locality: string | null; state: string | null; pincode: string | null; seller: string; verified: boolean;
  img: string; desc: string; rating: number;
  status: ListingStatus; source: 'seed' | 'user'; createdAt: string;
}

export interface ApiRoom { id: string; name: string; price: number; sleeps: number }

export interface ApiStay {
  id: string; name: string; city: string; area: string; price: number;
  rating: number; reviews: number; type: string; img: string; images: string[]; desc: string;
  amenities: string[]; rooms: ApiRoom[]; available: boolean;
  lat: number | null; lng: number | null; state: string | null; pincode: string | null;
  status: ListingStatus; source: 'seed' | 'user'; createdAt: string;
  // Compare prices — partner rows only on detail; bestPrice on list too.
  priceSources?: PriceSource[]; bestPrice?: number; bestSource?: PriceSourceLabel;
  priceRange?: { min: number; max: number | null } | null;
}

export interface ApiBooking {
  id: string; code: string; stayId: string | null; stay: string; city: string;
  room: string; nights: number; guests: number; total: number; method: string;
  guestName: string; guestEmail: string; guestPhone: string; gstin: string | null;
  checkIn: string | null; checkOut: string | null; couponCode: string | null;
  status: 'confirmed' | 'cancelled'; date: string; createdAt: string;
}

export interface ApiOffer {
  id: string; productId: string; title: string; amount: number; seller: string;
  buyerName: string | null; status: 'Sent' | 'Accepted' | 'Declined' | 'Countered';
  counter: number | null; date: string; createdAt: string;
}

export interface ApiEnquiry {
  id: string; kind: 'visit' | 'contact'; item: string; itemId: string | null;
  name: string; phone: string; date: string; createdAt: string;
}

export interface ApiReview {
  id: string; itemId: string; itemType: 'stay' | 'property' | 'product' | 'locality';
  name: string; rating: number; text: string; date: string; createdAt: string;
  hidden: boolean;
}

export interface ApiReport {
  id: string; productId: string; itemType: 'product' | 'property' | 'stay';
  title: string; reason: string;
  date: string; status: 'open' | 'dismissed' | 'actioned'; createdAt: string;
}

export interface ApiUser {
  id: string; name: string; email: string | null; role: string;
  status: 'active' | 'blocked'; createdAt: string;
}

export interface ApiCoupon {
  code: string; percentOff: number; active: boolean; description: string | null;
  usageCount?: number;
}

export interface ApiSettings {
  id: string; siteName: string; supportEmail: string | null;
  maintenanceMode: boolean; allowNewListings: boolean;
  platformFeePercent: number; featuredListingIds: string[];
  featuredLimit: number;
  maintenanceBanner: string | null; updatedAt: string;
  rentomojoAffiliateTemplate: string | null;
}

export type AdType = 'hotel' | 'product' | 'banner';
export type AdPlacement = 'homepage' | 'marketplace' | 'stays' | 'properties';
export type AdStatus = 'active' | 'paused' | 'expired';

export interface ApiAdvertisement {
  id: string; title: string; type: AdType;
  targetType: 'property' | 'stay' | 'product' | 'none' | null;
  targetId: string | null; imageUrl: string | null; linkUrl: string | null;
  placement: AdPlacement; startAt: string | null; endAt: string | null;
  status: AdStatus; createdBy: string | null; price: number;
  createdAt: string;
  /** Server-side computed liveness: status='active' AND now is inside
   *  [start_at, end_at]. Never trust the stored status alone. */
  isLive: boolean;
  // Aliases for the admin client (src/lib/api.ts ApiAd): the admin form
  // sends/reads startDate/endDate + advertiser; they are the same values
  // as startAt/endAt + createdBy, not separate fields.
  startDate: string | null; endDate: string | null; advertiser: string | null;
}

export type PromotionListingType = 'property' | 'stay' | 'product';
export type PromotionStatus = 'pending' | 'approved' | 'rejected';

export interface ApiPromotionRequest {
  id: string; listingType: PromotionListingType; listingId: string;
  ownerId: string | null; durationDays: 7 | 14 | 30; note: string | null;
  status: PromotionStatus; featuredUntil: string | null;
  reviewedBy: string | null; createdAt: string; updatedAt: string;
}

export interface ApiAuditEntry {
  id: string; actor: string; action: string; entityType: string;
  entityId: string; detail: string | null; createdAt: string;
}

export interface ApiNotification {
  id: string; title: string; body: string; time: string; unread: boolean;
  userId: string | null; createdAt: string;
}

export interface ApiBlogPost {
  id: string; title: string; date: string; tag: string; excerpt: string;
  body: string[]; img: string | null; status: ListingStatus; createdAt: string;
}

export interface ApiOrderItem { productId: string; title: string; qty: number; price: number }

export interface ApiOrder {
  id: string; code: string; buyerName: string; buyerEmail: string; buyerPhone: string;
  address: string; items: ApiOrderItem[]; subtotal: number; discount: number;
  tax: number; platformFee: number; total: number; couponCode: string | null;
  paymentMethod: string | null;
  status: 'placed' | 'cancelled'; createdAt: string;
}

export interface ApiContactMessage {
  id: string; name: string; email: string; message: string; createdAt: string;
}

// ---------------------------------------------------------------- mappers
type Row = Record<string, unknown>;
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const bool = (v: unknown): boolean => v === true;
const arr = (v: unknown): string[] => (Array.isArray(v) ? (v as unknown[]).map(String) : []);
const dateStr = (v: unknown): string => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return str(v);
};
const isoStr = (v: unknown): string => {
  if (v instanceof Date) return v.toISOString();
  return str(v);
};

export function mapProperty(r: Row): ApiProperty {
  return {
    id: str(r.id), title: str(r.title), city: str(r.city), locality: str(r.locality),
    price: num(r.price), priceLabel: str(r.price_label), bhk: num(r.bhk),
    baths: num(r.baths), area: num(r.area), type: str(r.type),
    furnishing: str(r.furnishing), postedBy: str(r.posted_by), rera: bool(r.rera),
    img: str(r.img), images: arr(r.images),
    floorPlan: (r.floor_plan as string | null) ?? null,
    amenities: arr(r.amenities), desc: str(r.description),
    rating: num(r.rating), views: num(r.views), listingType: str(r.listing_type),
    lat: r.lat == null ? null : num(r.lat),
    lng: r.lng == null ? null : num(r.lng),
    state: (r.state as string | null) ?? null,
    pincode: (r.pincode as string | null) ?? null,
    status: (str(r.status, 'approved') as ListingStatus),
    source: (str(r.source, 'seed') as 'seed' | 'user'),
    createdAt: isoStr(r.created_at),
    deposit: r.deposit == null ? null : num(r.deposit),
    maintenanceMonthly: r.maintenance_monthly == null ? null : num(r.maintenance_monthly),
    brokerage: (r.brokerage as string | null) ?? null,
    availability: (r.availability as string | null) ?? null,
    possessionStatus: (r.possession_status as string | null) ?? null,
    possessionDate: r.possession_date ? dateStr(r.possession_date) : null,
    floorNo: r.floor_no == null ? null : num(r.floor_no),
    facing: (r.facing as string | null) ?? null,
    ageYears: r.age_years == null ? null : num(r.age_years),
    pgOccupancy: (r.pg_occupancy as string | null) ?? null,
    pgFood: r.pg_food == null ? null : bool(r.pg_food),
    pgGender: (r.pg_gender as string | null) ?? null,
    commercialSeats: r.commercial_seats == null ? null : num(r.commercial_seats),
    commercialPreleased: r.commercial_preleased == null ? null : bool(r.commercial_preleased),
    commercialParking: (r.commercial_parking as string | null) ?? null,
    landmarks: (r.landmarks as string | null) ?? null,
  };
}

export function mapProduct(r: Row): ApiProduct {
  return {
    id: str(r.id), title: str(r.title), category: str(r.category),
    price: num(r.price), mrp: num(r.mrp), condition: str(r.condition),
    city: str(r.city), locality: (r.locality as string | null) ?? null, state: (r.state as string | null) ?? null, pincode: (r.pincode as string | null) ?? null, seller: str(r.seller), verified: bool(r.verified),
    img: str(r.img), desc: str(r.description), rating: num(r.rating),
    status: (str(r.status, 'approved') as ListingStatus),
    source: (str(r.source, 'seed') as 'seed' | 'user'),
    createdAt: isoStr(r.created_at),
  };
}

export function mapRoom(r: Row): ApiRoom {
  return { id: str(r.id), name: str(r.name), price: num(r.price), sleeps: num(r.sleeps, 2) };
}

export function mapStay(r: Row, rooms: ApiRoom[] = []): ApiStay {
  return {
    id: str(r.id), name: str(r.name), city: str(r.city), area: str(r.area),
    price: num(r.price), rating: num(r.rating), reviews: num(r.reviews),
    type: str(r.type), img: str(r.img), images: arr(r.images), desc: str(r.description),
    amenities: arr(r.amenities), rooms, available: bool(r.available),
    lat: r.lat == null ? null : num(r.lat),
    lng: r.lng == null ? null : num(r.lng),
    state: (r.state as string | null) ?? null,
    pincode: (r.pincode as string | null) ?? null,
    status: (str(r.status, 'approved') as ListingStatus),
    source: (str(r.source, 'seed') as 'seed' | 'user'),
    createdAt: isoStr(r.created_at),
  };
}

/**
 * Real review totals for a page of items, from the reviews table.
 * The rating/reviews columns on properties/stays/products still hold the
 * original seed values (e.g. ★4.7 / 842 reviews on every stay) — those are
 * NOT real guest feedback. The reviews table is the only source of real
 * reviews (currently empty), so every public API that returns a rating
 * must run its items through this first. Items with no real reviews get
 * rating 0 / reviews 0, which the cards render as "New".
 */
export async function attachRealRatings<T extends { id: string; rating: number; reviews?: number }>(
  items: T[],
  itemType: 'property' | 'stay' | 'product',
): Promise<T[]> {
  if (items.length === 0 || !isDbConfigured()) return items;
  const sql = getSql();
  const ids = items.map((i) => i.id);
  const rows = (await sql.query(
    `SELECT item_id, COUNT(*)::int AS rc, COALESCE(AVG(rating), 0)::float8 AS ra
     FROM reviews WHERE item_type = $1 AND item_id = ANY($2::text[]) GROUP BY item_id`,
    [itemType, ids],
  )) as { item_id: string; rc: number; ra: number }[];
  const byId = new Map<string, { rc: number; ra: number }>();
  for (const r of rows) byId.set(String(r.item_id), { rc: Number(r.rc), ra: Number(r.ra) });
  for (const item of items) {
    const agg = byId.get(item.id);
    item.rating = agg ? Math.round(agg.ra * 10) / 10 : 0;
    if ('reviews' in item) item.reviews = agg ? agg.rc : 0;
  }
  return items;
}

export function mapBooking(r: Row): ApiBooking {
  return {
    id: str(r.id), code: str(r.code), stayId: (r.stay_id as string | null) ?? null,
    stay: str(r.stay_name), city: str(r.city), room: str(r.room),
    nights: num(r.nights), guests: num(r.guests), total: num(r.total),
    method: str(r.method), guestName: str(r.guest_name), guestEmail: str(r.guest_email),
    guestPhone: str(r.guest_phone), gstin: (r.gstin as string | null) ?? null,
    checkIn: r.check_in ? dateStr(r.check_in) : null,
    checkOut: r.check_out ? dateStr(r.check_out) : null,
    couponCode: (r.coupon_code as string | null) ?? null,
    status: (str(r.status, 'confirmed') as 'confirmed' | 'cancelled'),
    date: dateStr(r.booking_date), createdAt: isoStr(r.created_at),
  };
}

export function mapOffer(r: Row): ApiOffer {
  return {
    id: str(r.id), productId: str(r.product_id), title: str(r.title),
    amount: num(r.amount), seller: str(r.seller),
    buyerName: (r.buyer_name as string | null) ?? null,
    status: (str(r.status, 'Sent') as ApiOffer['status']),
    counter: r.counter_amount == null ? null : num(r.counter_amount),
    date: dateStr(r.offer_date), createdAt: isoStr(r.created_at),
  };
}

export function mapEnquiry(r: Row): ApiEnquiry {
  return {
    id: str(r.id), kind: (str(r.kind, 'visit') as 'visit' | 'contact'),
    item: str(r.item), itemId: (r.item_id as string | null) ?? null,
    name: str(r.name), phone: str(r.phone), date: dateStr(r.enquiry_date),
    createdAt: isoStr(r.created_at),
  };
}

export function mapReview(r: Row): ApiReview {
  return {
    id: str(r.id), itemId: str(r.item_id),
    itemType: (str(r.item_type) as ApiReview['itemType']),
    name: str(r.name), rating: num(r.rating), text: str(r.text_content),
    date: dateStr(r.review_date), createdAt: isoStr(r.created_at),
    hidden: bool(r.hidden),
  };
}

export function mapReport(r: Row): ApiReport {
  return {
    id: str(r.id), productId: str(r.product_id),
    itemType: (['product', 'property', 'stay'].includes(str(r.item_type)) ? str(r.item_type) : 'product') as ApiReport['itemType'],
    title: str(r.title),
    reason: str(r.reason), date: dateStr(r.report_date),
    status: (str(r.status, 'open') as ApiReport['status']),
    createdAt: isoStr(r.created_at),
  };
}

export function mapUser(r: Row): ApiUser {
  return {
    id: str(r.id), name: str(r.name), email: (r.email as string | null) ?? null,
    role: str(r.role), status: (str(r.status, 'active') as 'active' | 'blocked'),
    createdAt: isoStr(r.created_at),
  };
}

export function mapCoupon(r: Row): ApiCoupon {
  return {
    code: str(r.code), percentOff: num(r.percent_off), active: bool(r.active),
    description: (r.description as string | null) ?? null,
    usageCount: r.usage_count == null ? undefined : num(r.usage_count),
  };
}

export function mapSettings(r: Row): ApiSettings {
  return {
    id: str(r.id), siteName: str(r.site_name), supportEmail: (r.support_email as string | null) ?? null,
    maintenanceMode: bool(r.maintenance_mode), allowNewListings: bool(r.allow_new_listings),
    platformFeePercent: num(r.platform_fee_percent),
    featuredListingIds: arr(r.featured_listing_ids),
    // Column added by the advertisements migration; rows read before it
    // was applied (or a settings row predating it) fall back to 5.
    featuredLimit: r.featured_limit == null ? 5 : num(r.featured_limit, 5),
    maintenanceBanner: (r.maintenance_banner as string | null) ?? null,
    // Column added Phase 1 (3 Dec 2026) for the Rentomojo affiliate
    // template; NULL = no affiliate ID yet.
    rentomojoAffiliateTemplate: (r.rentomojo_affiliate_template as string | null) ?? null,
    updatedAt: isoStr(r.updated_at),
  };
}

// ---------------------------------------------------------------- advertisements + promotions
// Feature/advertisements (Worker A). isLive is computed server-side from
// status + window; an ad whose end_at has passed is never live even if
// its stored status still says 'active'.

export const AD_TYPES: AdType[] = ['hotel', 'product', 'banner'];
export const AD_PLACEMENTS: AdPlacement[] = ['homepage', 'marketplace', 'stays', 'properties'];
export const AD_TARGET_TYPES = ['property', 'stay', 'product', 'none'] as const;
export const PROMOTION_DURATIONS = [7, 14, 30] as const;

export function computeAdIsLive(r: {
  status: string; start_at: unknown; end_at: unknown;
}, now = new Date()): boolean {
  if (r.status !== 'active') return false;
  const start = r.start_at instanceof Date ? r.start_at.getTime()
    : typeof r.start_at === 'string' ? Date.parse(r.start_at) : NaN;
  const end = r.end_at instanceof Date ? r.end_at.getTime()
    : typeof r.end_at === 'string' ? Date.parse(r.end_at) : NaN;
  if (!Number.isNaN(start) && now.getTime() < start) return false;
  if (!Number.isNaN(end) && now.getTime() > end) return false;
  return true;
}

export function mapAdvertisement(r: Row): ApiAdvertisement {
  const startAt = r.start_at ? isoStr(r.start_at) : null;
  const endAt = r.end_at ? isoStr(r.end_at) : null;
  return {
    id: str(r.id), title: str(r.title),
    type: (AD_TYPES.includes(r.type as AdType) ? r.type : 'banner') as AdType,
    targetType: (r.target_type as ApiAdvertisement['targetType']) ?? null,
    targetId: (r.target_id as string | null) ?? null,
    imageUrl: (r.image_url as string | null) ?? null,
    linkUrl: (r.link_url as string | null) ?? null,
    placement: (AD_PLACEMENTS.includes(r.placement as AdPlacement) ? r.placement : 'homepage') as AdPlacement,
    startAt,
    endAt,
    status: (str(r.status, 'active') as AdStatus),
    createdBy: (r.created_by as string | null) ?? null,
    price: num(r.price),
    createdAt: isoStr(r.created_at),
    isLive: computeAdIsLive({
      status: str(r.status, 'active'),
      start_at: r.start_at,
      end_at: r.end_at,
    }),
    // Admin-client aliases (see ApiAdvertisement): same values.
    startDate: startAt,
    endDate: endAt,
    advertiser: (r.created_by as string | null) ?? null,
  };
}

export function mapPromotionRequest(r: Row): ApiPromotionRequest {
  return {
    id: str(r.id),
    listingType: (str(r.listing_type) as PromotionListingType),
    listingId: str(r.listing_id),
    ownerId: (r.owner_id as string | null) ?? null,
    durationDays: (num(r.duration_days) as 7 | 14 | 30),
    note: (r.note as string | null) ?? null,
    status: (str(r.status, 'pending') as PromotionStatus),
    featuredUntil: r.featured_until ? isoStr(r.featured_until) : null,
    reviewedBy: (r.reviewed_by as string | null) ?? null,
    createdAt: isoStr(r.created_at),
    updatedAt: isoStr(r.updated_at),
  };
}

// ---------------------------------------------------------------- featured cap
// HARD RULE (server-side): the effective featured set is
//   settings.featuredListingIds UNION approved promotions whose
//   featured_until is in the future, capped at featured_limit
//   (allowed 3–5, default 5). Deterministic order: settings ids first
//   (stored order), then promotions by created_at ASC; duplicates drop.
//   Expired promotions never appear. This helper is what the homepage
//   and other surfaces use (Worker C wires the UI; this is the source
//   of truth). The limit itself is enforced here by slicing, and at
//   write time by PATCH /api/admin/settings (3–5 only, else 400).

export const FEATURED_LIMIT_MIN = 3;
export const FEATURED_LIMIT_MAX = 5;
export const FEATURED_LIMIT_DEFAULT = 5;

export function clampFeaturedLimit(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return FEATURED_LIMIT_DEFAULT;
  return Math.min(FEATURED_LIMIT_MAX, Math.max(FEATURED_LIMIT_MIN, Math.floor(n)));
}

export async function getFeaturedListingIds(
  sql: NeonQueryFunction<false, false>,
): Promise<string[]> {
  const settingRows = await sql`SELECT featured_listing_ids, featured_limit FROM settings WHERE id = 'default'`;
  const settingsIds = settingRows.length > 0 ? arr(settingRows[0].featured_listing_ids) : [];
  const limit = settingRows.length > 0
    ? clampFeaturedLimit(settingRows[0].featured_limit)
    : FEATURED_LIMIT_DEFAULT;
  const promoRows = await sql`
    SELECT listing_id FROM promotion_requests
    WHERE status = 'approved'
      AND featured_until IS NOT NULL
      AND featured_until > now()
    ORDER BY created_at ASC`;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of [...settingsIds, ...promoRows.map((r) => String(r.listing_id))]) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.slice(0, limit);
}

export function mapAudit(r: Row): ApiAuditEntry {
  return {
    id: str(r.id), actor: str(r.actor), action: str(r.action),
    entityType: str(r.entity_type), entityId: str(r.entity_id),
    detail: (r.detail as string | null) ?? null, createdAt: isoStr(r.created_at),
  };
}

export function mapNotification(r: Row): ApiNotification {
  return {
    id: str(r.id), title: str(r.title), body: str(r.body),
    time: str(r.time_label), unread: bool(r.unread),
    userId: (r.user_id as string | null) ?? null, createdAt: isoStr(r.created_at),
  };
}

export function mapBlogPost(r: Row): ApiBlogPost {
  return {
    id: str(r.id), title: str(r.title), date: str(r.post_date), tag: str(r.tag),
    excerpt: str(r.excerpt), body: arr(r.body), img: (r.img as string | null) ?? null,
    status: (str(r.status, 'approved') as ListingStatus),
    createdAt: isoStr(r.created_at),
  };
}

export function mapOrder(r: Row): ApiOrder {
  const itemsRaw = r.items;
  const items: ApiOrderItem[] = Array.isArray(itemsRaw)
    ? (itemsRaw as Record<string, unknown>[]).map((it) => ({
        productId: str(it.productId), title: str(it.title),
        qty: num(it.qty), price: num(it.price),
      }))
    : [];
  return {
    id: str(r.id), code: str(r.code), buyerName: str(r.buyer_name),
    buyerEmail: str(r.buyer_email), buyerPhone: str(r.buyer_phone),
    address: str(r.address), items, subtotal: num(r.subtotal),
    discount: num(r.discount), tax: num(r.tax), platformFee: num(r.platform_fee),
    total: num(r.total), couponCode: (r.coupon_code as string | null) ?? null,
    paymentMethod: (r.payment_method as string | null) ?? null,
    status: (str(r.status, 'placed') as ApiOrder['status']),
    createdAt: isoStr(r.created_at),
  };
}

export function mapContactMessage(r: Row): ApiContactMessage {
  return {
    id: str(r.id), name: str(r.name), email: str(r.email),
    message: str(r.message), createdAt: isoStr(r.created_at),
  };
}

// ---------------------------------------------------------------- price sources
// Compare prices: partner rows stored in stay_price_sources. Brikflo Direct
// is never stored — it is derived from the stay price in computePriceSummary.

export function mapPriceSource(r: Row): PriceSource {
  const source = str(r.source);
  return {
    id: str(r.id),
    stayId: str(r.stay_id),
    source: (PRICE_SOURCE_LABELS.includes(source as PriceSourceLabel) ? source : 'Host direct') as PriceSourceLabel,
    price: r.price == null ? null : num(r.price),
    currency: 'INR',
    bookingUrl: (r.booking_url as string | null) ?? null,
    checkedAt: r.checked_at ? isoStr(r.checked_at) : null,
    createdBy: (r.created_by as string | null) ?? null,
  };
}

/** Partner rows for a set of stay ids, one query, grouped by stay id and
 *  ordered by allowlist order within each stay. */
export async function getPartnerPriceSources(
  stayIds: string[],
): Promise<Map<string, PriceSource[]>> {
  const byStay = new Map<string, PriceSource[]>();
  if (stayIds.length === 0) return byStay;
  const sql = getSql();
  const rows = await sql.query(
    'SELECT * FROM stay_price_sources WHERE stay_id = ANY($1::text[]) ORDER BY stay_id, created_at ASC',
    [stayIds],
  );
  const order = new Map(PRICE_SOURCE_LABELS.map((l, i) => [l, i]));
  for (const r of rows as Row[]) {
    const ps = mapPriceSource(r);
    const list = byStay.get(ps.stayId) ?? [];
    list.push(ps);
    byStay.set(ps.stayId, list);
  }
  for (const list of byStay.values()) {
    list.sort((a, b) => (order.get(a.source) ?? 99) - (order.get(b.source) ?? 99));
  }
  return byStay;
}

/** Enrich a stay with its price summary. Detail: full partner rows +
 *  best price/source + range. List: bestPrice only (cheap — one query
 *  for the whole page via getPartnerPriceSources). */
export function attachPriceSummary(
  stay: ApiStay,
  partners: PriceSource[],
  full: boolean,
): ApiStay {
  const summary = computePriceSummary(stay.id, stay.price, partners);
  return {
    ...stay,
    ...(full ? { priceSources: summary.sources.slice(1) } : {}),
    bestPrice: summary.bestPrice,
    bestSource: summary.bestSource,
    priceRange: { min: summary.minPrice, max: summary.maxPrice },
  };
}

/**
 * Guest PII stripping. Public booking/enquiry responses must not carry
 * guest email/phone — only an admin (x-admin-passcode) sees them.
 * Callers map the row first, then strip unless isAdmin(req).
 */
export function stripBookingPII(b: ApiBooking): ApiBooking {
  return { ...b, guestEmail: '', guestPhone: '' };
}

export function stripEnquiryPII(e: ApiEnquiry): ApiEnquiry {
  return { ...e, phone: '' };
}

/** Insert one audit row. Best-effort: never fail the caller's request. */
export async function logAudit(
  action: string,
  entityType: string,
  entityId: string,
  detail?: string,
  actor = 'admin',
): Promise<void> {
  try {
    const sql = getSql();
    await sql`INSERT INTO audit_log (id, actor, action, entity_type, entity_id, detail)
      VALUES (${newId('al')}, ${actor}, ${action}, ${entityType}, ${entityId}, ${detail ?? null})`;
  } catch (err) {
    // Audit must never break the request it records — but a failing audit
    // trail must not fail silently either, so it is logged server-side.
    console.error('[audit] failed to record', action, entityType, entityId,
      err instanceof Error ? err.message : 'unknown error');
  }
}
