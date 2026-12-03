// Client-side API layer (Phase 1): the REST API is the source of truth.
// Every read tries the API first and falls back to the seed data /
// localStorage store when the API is unreachable, so the site keeps working
// offline exactly as before.
//
// Writes follow the error contract: an HTTP 4xx/5xx response THROWS
// ApiError (the caller must show it, never report success). Only a
// network-level failure (fetch itself throws) may fall back to the offline
// mirror and return { offline: true }. cancelBooking is stricter: any
// failure throws and the local booking is left untouched.
//
// Admin/moderation calls send the passcode (stored in sessionStorage under
// `brikflo-admin-passcode`) as the `x-admin-passcode` header; the server
// compares it against ADMIN_PASSCODE. No passcode is hardcoded here.
// Chat threads stay local-only (see store.ts) — there is no chat API yet.
import { store, type Booking, type Enquiry, type MyProperty, type MyStay, type Offer, type OfferStatus, type Report, type Review, type UserListing } from './store';
import type { Property, Product, Stay } from './data';
import type { PriceSource, PriceSourceLabel } from './priceSources';

export type ApiProperty = Property & {
  status: string; source: 'seed' | 'user'; mine?: boolean; createdAt?: string;
  // Round 4 wave 2 — optional, null when the poster did not enter them.
  deposit?: number | null; maintenanceMonthly?: number | null; brokerage?: string | null;
  availability?: string | null; possessionStatus?: string | null; possessionDate?: string | null;
  floorNo?: number | null; facing?: string | null; ageYears?: number | null;
  pgOccupancy?: string | null; pgFood?: boolean | null; pgGender?: string | null;
  commercialSeats?: number | null; commercialPreleased?: boolean | null; commercialParking?: string | null;
  landmarks?: string | null;
  // Added by the gallery/floor-plan work sharing Detail.tsx — optional here
  // so that code typechecks until the data type carries them too.
  images?: string[]; floorPlan?: string | null;
  // Coordinates (locality-level) added by the geocoding work — optional here.
  lat?: number | null; lng?: number | null;
};
export type ApiProduct = Product & { status: string; source: 'seed' | 'user'; mine?: boolean };
export type ApiStay = Stay & {
  status: string; source: 'seed' | 'user'; available: boolean; mine?: boolean; images?: string[];
  // Compare prices (detail: partner rows + summary; list: bestPrice only).
  priceSources?: PriceSource[]; bestPrice?: number; bestSource?: PriceSourceLabel;
  priceRange?: { min: number; max: number | null } | null;
};
export type ApiBlogPost = { id: string; title: string; date: string; tag: string; excerpt: string; body: string[]; img: string | null; status: string };
export type ApiBooking = Booking & { id: string; stayId: string | null; status: string; guestName: string; guestEmail: string; guestPhone: string; checkIn: string | null; checkOut: string | null; couponCode: string | null };
export type ApiOffer = Offer & { id: string; buyerName: string | null };
export type ApiEnquiry = Enquiry & { id: string; itemId: string | null };
export type ApiReport = Report & { id: string; status: string };
export type ApiReview = Review & { id: string; createdAt?: string; hidden?: boolean };
export type ApiContactMessage = { id: string; name: string; email: string; message: string; createdAt: string };
export type ApiOrderItem = { productId: string; title: string; qty: number; price: number };
export type ApiOrder = {
  id: string; code: string; buyerName: string; buyerEmail: string; buyerPhone: string;
  address: string; items: ApiOrderItem[]; subtotal: number; discount: number;
  tax: number; platformFee: number; total: number; couponCode: string | null;
  paymentMethod: string | null;
  status: 'placed' | 'cancelled'; createdAt: string;
};
export type ApiUser = { id: string; name: string; email: string | null; role: string; status: 'active' | 'blocked'; createdAt: string };
export type ApiNotification = { id: string; title: string; body: string; time: string; unread: boolean };
export type ApiCoupon = { code: string; percentOff: number; active: boolean; description: string | null; usageCount?: number };
export type ApiSettings = { id: string; siteName: string; supportEmail: string | null; maintenanceMode: boolean; allowNewListings: boolean; platformFeePercent: number; featuredListingIds: string[]; maintenanceBanner: string | null; featuredLimit?: number | null; rentomojoAffiliateTemplate: string | null };
// ---------------------------------------------------------------- ads & promotions
// (Advertisements feature — server routes by Worker A:
//   GET    /api/ads                      (admin list; admin header)
//   POST   /api/ads                      (admin)
//   PATCH  /api/ads/[id]                 (admin — incl. status pause/resume)
//   DELETE /api/ads/[id]                 (admin)
//   POST   /api/promotions               (owner: request featuring for own listing)
//   GET    /api/promotions               (owner: own requests; optional
//                                          ?listingType=&listingId= filter)
//   GET    /api/admin/promotions         (admin: full queue)
//   PATCH  /api/admin/promotions/[id]    (admin: { status: 'approved' |
//                                          'rejected' } — approve features the
//                                          listing until the end date)
//  featured_limit lives on settings (3–5, default 5) via patchSettings.
//  Response shapes are read tolerantly ({ items } or a bare array;
//  { item } or a bare object) so a small server-side shape difference
//  does not break the UI. No impressions/clicks exist anywhere — counts
//  only, never invented engagement numbers.
export type AdStatus = 'active' | 'paused' | 'expired';
export type AdType = 'hotel' | 'product' | 'banner';
export type AdPlacement = 'homepage' | 'marketplace' | 'stays' | 'properties';
export type ApiAd = {
  id: string; title: string; type: AdType | string; placement: AdPlacement | string;
  startDate: string | null; endDate: string | null;
  /** Same values as startDate/endDate (server aliases). */
  startAt?: string | null; endAt?: string | null;
  price: number | null; status: AdStatus | string;
  /** Server-side computed liveness: status='active' AND now inside
   *  [start_at, end_at]. Never trust the stored status alone. */
  isLive?: boolean;
  advertiser?: string | null; createdBy?: string | null;
  targetType?: 'property' | 'stay' | 'product' | 'none' | null; targetId?: string | null;
  imageUrl?: string | null; linkUrl?: string | null;
  createdAt?: string;
};
export type AdInput = {
  title: string; type: AdType | string; placement: AdPlacement | string;
  startDate?: string | null; endDate?: string | null; price?: number | null;
  advertiser?: string | null; imageUrl?: string | null; linkUrl?: string | null;
  targetType?: 'property' | 'stay' | 'product' | 'none' | null; targetId?: string | null;
};
export type PromotionStatus = 'pending' | 'approved' | 'rejected';
export type PromotionListingType = 'property' | 'stay' | 'product';
export type ApiPromotion = {
  id: string; listingType: PromotionListingType | string; listingId: string;
  listingTitle?: string | null; durationDays: number; note?: string | null;
  status: PromotionStatus | string; featuredUntil?: string | null;
  createdAt?: string;
};
export type PromotionInput = {
  listingType: PromotionListingType; listingId: string;
  durationDays: 7 | 14 | 30; note?: string;
};
export type ApiAuditEntry = { id: string; actor: string; action: string; entityType: string; entityId: string; detail: string | null; createdAt: string };
export type AdminStats = {
  counts: Record<string, number>;
  revenue: { bookingRevenue: number; acceptedOfferValue: number };
  topCities: { city: string; count: number }[];
  topCategories: { category: string; count: number }[];
  topStayCities: { city: string; count: number }[];
  trend: { date: string; bookings: number; revenue: number }[];
  viewsTotal: number;
  conversionPct: number;
};
export type AdminSearchResult = {
  query: string;
  properties: ApiProperty[]; products: ApiProduct[]; stays: ApiStay[];
  bookings: ApiBooking[]; users: ApiUser[]; offers: ApiOffer[];
  enquiries?: ApiEnquiry[]; reports?: ApiReport[]; blog?: ApiBlogPost[]; coupons?: ApiCoupon[];
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------- admin auth
const ADMIN_PASSCODE_KEY = 'brikflo-admin-passcode';

/** Passcode the admin entered this session ('' when not signed in as admin). */
export function getAdminPasscode(): string {
  try {
    if (typeof window === 'undefined') return '';
    return window.sessionStorage.getItem(ADMIN_PASSCODE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setAdminPasscode(passcode: string): void {
  try {
    if (typeof window !== 'undefined') window.sessionStorage.setItem(ADMIN_PASSCODE_KEY, passcode);
  } catch { /* sessionStorage unavailable — admin calls will go out unauthenticated */ }
}

export function clearAdminPasscode(): void {
  try {
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(ADMIN_PASSCODE_KEY);
  } catch { /* ignore */ }
}

/** Header the server checks against ADMIN_PASSCODE. Empty when not signed in. */
export function adminHeaders(): Record<string, string> {
  const passcode = getAdminPasscode();
  return passcode ? { 'x-admin-passcode': passcode } : {};
}

/** Owner preview claim (F-D): the browser that posted a property records
 *  its id in a cookie, so the server detail page can render the client
 *  preview shell for a pending row. The cookie names ids only — it
 *  carries NO listing data, and the client renders the preview solely
 *  from the owner's own localStorage mirror. Anyone can set the cookie
 *  for any id, but without the mirror the shell 404s client-side, so no
 *  pending-row data ever leaks to a non-owner. */
export function markOwnerPreview(id: string): void {
  try {
    const raw = document.cookie.split('; ').find((c) => c.startsWith('brikflo-owner-preview='))?.slice('brikflo-owner-preview='.length) ?? '';
    const ids = new Set(decodeURIComponent(raw).split(',').filter(Boolean));
    ids.add(id);
    document.cookie = `brikflo-owner-preview=${encodeURIComponent([...ids].slice(-20).join(','))}; path=/; max-age=${30 * 86400}; SameSite=Lax`;
  } catch { /* ignore */ }
}

/** True for the 401/503 responses that mean "admin authorisation failed". */
export function isAuthError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 503);
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

const list = async <T>(path: string, init?: RequestInit): Promise<T[]> => {
  const data = await api<{ items: T[] }>(path, init);
  return data.items ?? [];
};
const one = async <T>(path: string, init?: RequestInit): Promise<T> => (await api<{ item: T }>(path, init)).item;

// ---------------------------------------------------------------- reads
/** Detail getters. Pass `{ admin: true }` for the admin preview: the
 *  request carries `?status=all` + the admin header so pending/hidden
 *  listings resolve instead of 404ing. Detail pages read the same
 *  `?status=all&preview=1` query params. */
export const getProperties = (params = '', opts?: { admin?: boolean }) => list<ApiProperty>(`/api/properties${params}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getProperty = (id: string, opts?: { admin?: boolean }) =>
  one<ApiProperty>(`/api/properties/${encodeURIComponent(id)}${opts?.admin ? '?status=all' : ''}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getProducts = (params = '', opts?: { admin?: boolean }) => list<ApiProduct>(`/api/marketplace${params}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getProduct = (id: string, opts?: { admin?: boolean }) =>
  one<ApiProduct>(`/api/marketplace/${encodeURIComponent(id)}${opts?.admin ? '?status=all' : ''}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getStays = (params = '', opts?: { admin?: boolean }) => list<ApiStay>(`/api/stays${params}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getStay = (id: string, opts?: { admin?: boolean }) =>
  one<ApiStay>(`/api/stays/${encodeURIComponent(id)}${opts?.admin ? '?status=all' : ''}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getBlogPosts = (params = '', opts?: { admin?: boolean }) => list<ApiBlogPost>(`/api/blog${params}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getBlogPost = (id: string, opts?: { admin?: boolean }) =>
  one<ApiBlogPost>(`/api/blog/${encodeURIComponent(id)}${opts?.admin ? '?status=all' : ''}`, opts?.admin ? { headers: adminHeaders() } : undefined);
export const getBookings = () => list<ApiBooking>('/api/bookings');
export const getOffers = () => list<ApiOffer>('/api/offers');
/** Enquiries. Phone numbers are stripped for non-admin callers — the
 *  API unmasks only with the verified admin header (a previous
 *  client-asserted ?ownerOf= unmask was removed in the Round 10
 *  regression: anyone could pass any listing id and harvest phones). */
export const getEnquiries = () => list<ApiEnquiry>('/api/enquiries');
export const getReports = () => list<ApiReport>('/api/reports');
export const getReviews = (itemId: string) => list<ApiReview>(`/api/reviews?itemId=${encodeURIComponent(itemId)}`);
/** Admin: every review in the database (no itemId filter). */
export const getAllReviews = () => list<ApiReview>('/api/reviews', { headers: adminHeaders() });
/** Admin: contact messages sent via the contact form. Delete is
 *  DELETE /api/contact/[id] (admin header required). */
export const getContactMessages = () => list<ApiContactMessage>('/api/contact', { headers: adminHeaders() });
/** Admin: orders, newest first. */
export const getOrders = () => list<ApiOrder>('/api/orders', { headers: adminHeaders() });
export const getUsers = () => list<ApiUser>('/api/users', { headers: adminHeaders() });
/** Per-device id for server-side notification reads (generated once,
 *  stored in localStorage). Not a user account id. */
export function getDeviceId(): string {
  try {
    if (typeof window === 'undefined') return '';
    const KEY = 'brikflo-device-id';
    let id = window.localStorage.getItem(KEY);
    if (!id) {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      window.localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

/** Notifications with per-device unread (broadcast minus this device's
 *  server reads). Falls back to the stored `unread` column when no
 *  device id is available (e.g. server-side render). */
export const getNotifications = () => {
  const deviceId = getDeviceId();
  return list<ApiNotification>(`/api/notifications${deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : ''}`);
};

/** Record a server-side read for this device (one id, or 'all').
 *  HTTP errors throw; only a network failure returns offline (the caller
 *  keeps the localStorage fallback in that case). */
export async function markNotificationsRead(ids: string[] | 'all'): Promise<{ offline: boolean }> {
  const deviceId = getDeviceId();
  if (!deviceId) return { offline: true };
  try {
    await api('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify(ids === 'all' ? { deviceId, all: true } : { deviceId, notificationId: ids[0] }),
    });
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    return { offline: true };
  }
}
export const getAudit = () => list<ApiAuditEntry>('/api/admin/audit?limit=100', { headers: adminHeaders() });
export const getStats = () => api<AdminStats>('/api/admin/stats', { headers: adminHeaders() });
export const getSettings = () => one<ApiSettings>('/api/admin/settings', { headers: adminHeaders() });
/** Settings for public pages (F-O): /api/admin/settings is admin-gated,
 *  so calling it without a passcode 401s in the console on every public
 *  load. Only call it with admin context; everyone else gets null and
 *  keeps the default — the homepage reads maintenance state from SSR
 *  anyway, and checkouts keep a 0 fee, the same behaviour the old
 *  swallowed 401 produced. */
export const getSettingsIfAdmin = (): Promise<ApiSettings | null> =>
  (getAdminPasscode() ? getSettings() : Promise.resolve(null));
export const getCoupons = () => list<ApiCoupon>('/api/coupons');
export const adminSearch = (q: string) => api<AdminSearchResult>(`/api/admin/search?q=${encodeURIComponent(q)}`, { headers: adminHeaders() });

// ---------------------------------------------------------------- ads & promotions
/** Read a list that may arrive as { items } or as a bare array. */
function readItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  return ((data as { items?: T[] })?.items ?? []) as T[];
}

/** Read one row that may arrive as { item } or as a bare object. */
function readItem<T>(data: unknown): T {
  return (((data as { item?: T })?.item ?? data) as T);
}

/** Admin: all ads, newest first (server order). HTTP errors throw. */
export async function getAds(): Promise<ApiAd[]> {
  const data = await api<unknown>('/api/ads', { headers: adminHeaders() });
  return readItems<ApiAd>(data);
}

/** Admin: create an ad. Every ad renders on the site with an "Ad" /
 *  "Sponsored" label (slot component, Worker C) — the admin form says
 *  so, and nothing here lets an ad run unlabelled. */
export async function createAd(input: AdInput): Promise<ApiAd> {
  const data = await api<unknown>('/api/ads', {
    method: 'POST',
    body: JSON.stringify(input),
    headers: adminHeaders(),
  });
  return readItem<ApiAd>(data);
}

/** Admin: edit an ad, incl. pause/resume via { status: 'paused' | 'active' }. */
export async function patchAd(id: string, patch: Partial<AdInput> & { status?: AdStatus | string }): Promise<ApiAd> {
  const data = await api<unknown>(`/api/ads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
    headers: adminHeaders(),
  });
  return readItem<ApiAd>(data);
}

/** Admin: permanently remove an ad. HTTP errors throw. */
export async function deleteAd(id: string): Promise<void> {
  await api(`/api/ads/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders() });
}

/** Owner: request featuring for one of their own listings. FREE for now
 *  (demo) — no payment is collected and no payment UI is involved. */
export async function createPromotion(input: PromotionInput): Promise<ApiPromotion> {
  const data = await api<unknown>('/api/promotions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return readItem<ApiPromotion>(data);
}

/** Owner: their own promotion requests, optionally filtered to one
 *  listing. A 404 (route not deployed yet) returns [] so the dashboard
 *  still renders; other HTTP errors throw. */
export async function getPromotions(params?: { listingType?: string; listingId?: string }): Promise<ApiPromotion[]> {
  const qs = new URLSearchParams();
  if (params?.listingType) qs.set('listingType', params.listingType);
  if (params?.listingId) qs.set('listingId', params.listingId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  try {
    const data = await api<unknown>(`/api/promotions${suffix}`);
    return readItems<ApiPromotion>(data);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return [];
    throw err;
  }
}

/** Admin: the full promotion-request queue (pending first, server order). */
export async function getAdminPromotions(): Promise<ApiPromotion[]> {
  const data = await api<unknown>('/api/admin/promotions', { headers: adminHeaders() });
  return readItems<ApiPromotion>(data);
}

/** Admin: approve or reject a promotion request. Approving features the
 *  listing until the end date (server computes featuredUntil from the
 *  requested duration). HTTP errors throw. */
export async function reviewPromotion(id: string, status: 'approved' | 'rejected'): Promise<ApiPromotion> {
  const data = await api<unknown>(`/api/admin/promotions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
    headers: adminHeaders(),
  });
  return readItem<ApiPromotion>(data);
}

export async function validateCoupon(code: string): Promise<{ valid: boolean; percentOff: number }> {
  try {
    const data = await api<{ valid: boolean; percentOff: number }>(`/api/coupons?code=${encodeURIComponent(code.trim().toUpperCase())}`);
    return { valid: data.valid, percentOff: data.percentOff };
  } catch {
    // Offline fallback: the only coupon the seed data knows is BRIK10 (10%).
    const ok = code.trim().toUpperCase() === 'BRIK10';
    return { valid: ok, percentOff: ok ? 10 : 0 };
  }
}

// ---------------------------------------------------------------- helpers
/** Local items the API does not know about yet (posted while offline, or
 *  posted before the backend existed) go first, then API rows, deduped. */
export function mergeLocal<T extends { id: string }>(apiItems: T[], localItems: T[]): T[] {
  const apiIds = new Set(apiItems.map((x) => x.id));
  return [...localItems.filter((x) => !apiIds.has(x.id)), ...apiItems];
}

/** Like mergeLocal, but a local item is only merged when the API knows its
 *  id (i.e. it has been approved — unapproved local-mirror items must never
 *  appear on public lists). When apiItems is null the API was unreachable,
 *  so every local item is kept (offline mode). Each id appears once; the
 *  local copy wins for ids the API knows, API-only rows are appended. The
 *  two lists may carry different shapes (API rows vs local-store rows). */
export function mergeLocalApproved<T extends { id: string }, U extends { id: string }>(apiItems: T[] | null, localItems: U[]): (T | U)[] {
  if (apiItems === null) return [...localItems];
  const apiIds = new Set(apiItems.map((x) => x.id));
  const localIds = new Set(localItems.map((x) => x.id));
  return [
    ...localItems.filter((x) => apiIds.has(x.id)),
    ...apiItems.filter((x) => !localIds.has(x.id)),
  ];
}

/** Mark user-posted API rows the way the old UI expects (`mine: true`). */
export function markMine<T extends { id: string }>(items: (T & { source?: string })[]): (T & { mine?: boolean })[] {
  return items.map((x) => (x.source === 'user' ? { ...x, mine: true } : x));
}

// ---------------------------------------------------------------- writes
// Each write posts to the API, mirrors into the local store, and falls back
// to store-only when the API is unreachable (network failure only). An HTTP
// error from the API throws ApiError — the caller must surface it, never
// report success.

export async function publishProperty(p: MyProperty & {
  deposit?: number | null; maintenanceMonthly?: number | null; brokerage?: string | null;
  availability?: string | null; possessionStatus?: string | null; possessionDate?: string | null;
  floorNo?: number | null; facing?: string | null; ageYears?: number | null;
  pgOccupancy?: string | null; pgFood?: boolean | null; pgGender?: string | null;
  commercialSeats?: number | null; commercialPreleased?: boolean | null; commercialParking?: string | null;
  landmarks?: string | null;
  images?: string[]; floorPlan?: string | null;
}): Promise<{ id: string; offline: boolean }> {
  try {
    const { item } = await api<{ item: ApiProperty }>('/api/properties', {
      method: 'POST',
      body: JSON.stringify({
        title: p.title, city: p.city, locality: p.locality, price: p.price,
        bhk: p.bhk, baths: p.baths, area: p.area, type: p.type,
        furnishing: p.furnishing, img: p.img, desc: p.desc, amenities: p.amenities,
        listingType: p.listingType, rera: p.rera, postedBy: p.postedBy,
        deposit: p.deposit ?? null, maintenanceMonthly: p.maintenanceMonthly ?? null,
        brokerage: p.brokerage ?? null, availability: p.availability ?? null,
        possessionStatus: p.possessionStatus ?? null, possessionDate: p.possessionDate ?? null,
        floorNo: p.floorNo ?? null, facing: p.facing ?? null, ageYears: p.ageYears ?? null,
        pgOccupancy: p.pgOccupancy ?? null, pgFood: p.pgFood ?? null, pgGender: p.pgGender ?? null,
        commercialSeats: p.commercialSeats ?? null, commercialPreleased: p.commercialPreleased ?? null,
        commercialParking: p.commercialParking ?? null, landmarks: p.landmarks ?? null,
        images: p.images ?? [], floorPlan: p.floorPlan ?? null,
        state: p.state ?? null, pincode: p.pincode ?? null, lat: p.lat ?? null, lng: p.lng ?? null,
      }),
    });
    store.addMyProperty({ ...p, id: item.id });
    markOwnerPreview(item.id);
    return { id: item.id, offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addMyProperty(p);
    markOwnerPreview(p.id);
    return { id: p.id, offline: true };
  }
}

export async function publishProduct(l: UserListing): Promise<{ id: string; offline: boolean }> {
  try {
    const { item } = await api<{ item: ApiProduct }>('/api/marketplace', {
      method: 'POST',
      body: JSON.stringify({
        title: l.title, category: l.category, price: l.price, mrp: l.mrp,
        condition: l.condition, city: l.city, img: l.img, desc: l.desc,
        locality: l.locality ?? null, state: l.state ?? null, pincode: l.pincode ?? null,
      }),
    });
    store.addListing({ ...l, id: item.id });
    return { id: item.id, offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addListing(l);
    return { id: l.id, offline: true };
  }
}

export async function publishStay(s: MyStay, extras?: { images?: string[] }): Promise<{ id: string; offline: boolean }> {
  try {
    const { item } = await api<{ item: ApiStay }>('/api/stays', {
      method: 'POST',
      body: JSON.stringify({
        name: s.name, city: s.city, area: s.area, price: s.price, type: s.type,
        img: s.img, desc: s.desc, amenities: s.amenities, rooms: s.rooms,
        images: extras?.images ?? [],
        state: s.state ?? null, pincode: s.pincode ?? null, lat: s.lat ?? null, lng: s.lng ?? null,
      }),
    });
    store.addMyStay({ ...s, id: item.id });
    return { id: item.id, offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addMyStay(s);
    return { id: s.id, offline: true };
  }
}

export async function submitReview(r: Review): Promise<{ offline: boolean }> {
  try {
    await api('/api/reviews', { method: 'POST', body: JSON.stringify(r) });
    store.addReview(r);
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addReview(r);
    return { offline: true };
  }
}

export async function submitBooking(b: Booking & { stayId?: string | null; guestName?: string; guestEmail?: string; guestPhone?: string; gstin?: string | null; checkIn?: string | null; checkOut?: string | null; couponCode?: string | null }): Promise<{ code: string; offline: boolean; nights: number; total: number }> {
  try {
    const { item } = await api<{ item: ApiBooking }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        // No client code: the server mints BF-ST-XXXXXX. A caller that
        // passes a code (retry/dedupe) has it stored and honoured.
        code: b.code || undefined, stayId: b.stayId ?? null, stay: b.stay, city: b.city,
        room: b.room, nights: b.nights, guests: b.guests, total: b.total,
        method: b.method, guestName: b.guestName ?? '', guestEmail: b.guestEmail ?? '',
        guestPhone: b.guestPhone ?? '', gstin: b.gstin ?? null, checkIn: b.checkIn ?? null, checkOut: b.checkOut ?? null,
        date: b.date, couponCode: b.couponCode ?? null,
      }),
    });
    store.addBooking({ ...b, code: item.code });
    // Server is the source of truth for the booking: nights are derived
    // from the dates and the total is recomputed — return both so the
    // confirmation screen shows the booked nights/total, not the
    // client-computed ones.
    return { code: item.code, offline: false, nights: item.nights, total: item.total };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Offline mirror only: the server mints the real code when reachable.
    // Mint a local 6-char fallback so the on-device booking still has a
    // usable code; it is replaced by the server code on sync.
    const fallback = b.code || ('BF-ST-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join(''));
    store.addBooking({ ...b, code: fallback });
    return { code: fallback, offline: true, nights: b.nights, total: b.total };
  }
}

/** Cancel a booking. ANY failure throws ApiError (or the network error) —
 *  the local booking is NOT removed and success is NOT reported. */
export async function cancelBooking(idOrCode: string, code: string): Promise<{ offline: boolean }> {
  await api(`/api/bookings/${encodeURIComponent(idOrCode)}`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }) });
  store.removeBooking(code);
  return { offline: false };
}

export async function submitOffer(o: Offer): Promise<{ offline: boolean }> {
  try {
    await api('/api/offers', { method: 'POST', body: JSON.stringify(o) });
    store.addOffer(o);
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addOffer(o);
    return { offline: true };
  }
}

/** Patch an offer by API id; mirrors into the store by offer id (not
 *  productId+date — two offers can share those and the old key updated
 *  both rows). HTTP errors throw; only a network failure mirrors offline. */
export async function patchOffer(offer: ApiOffer, patch: { status: OfferStatus; counter?: number; amount?: number }): Promise<{ offline: boolean }> {
  const mirror = () => {
    if (offer.id) store.updateOfferById(offer.id, patch);
    else store.updateOffer(offer.productId, offer.date, patch);
  };
  try {
    await api(`/api/offers/${encodeURIComponent(offer.id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    mirror();
    return { offline: true };
  }
  mirror();
  return { offline: false };
}

/** Admin only: DELETE /api/offers/[id] requires the admin header (Round 4).
 *  HTTP errors throw; only a network failure mirrors offline. */
export async function deleteOfferApi(offer: ApiOffer): Promise<{ offline: boolean }> {
  try {
    await api(`/api/offers/${encodeURIComponent(offer.id)}`, { method: 'DELETE', headers: adminHeaders() });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (offer.id) store.removeOfferById(offer.id);
    else store.removeOffer(offer.productId, offer.date);
    return { offline: true };
  }
  if (offer.id) store.removeOfferById(offer.id);
  else store.removeOffer(offer.productId, offer.date);
  return { offline: false };
}

export async function submitEnquiry(e: Enquiry): Promise<{ offline: boolean }> {
  try {
    await api('/api/enquiries', { method: 'POST', body: JSON.stringify(e) });
    store.addEnquiry(e);
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addEnquiry(e);
    return { offline: true };
  }
}

/** Admin only: DELETE /api/enquiries/[id] requires the admin header (Round 4).
 *  HTTP errors throw; only a network failure mirrors offline. */
export async function deleteEnquiryApi(e: ApiEnquiry): Promise<{ offline: boolean }> {
  try {
    await api(`/api/enquiries/${encodeURIComponent(e.id)}`, { method: 'DELETE', headers: adminHeaders() });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.removeEnquiry(e.item, e.date);
    return { offline: true };
  }
  store.removeEnquiry(e.item, e.date);
  return { offline: false };
}

export async function submitReport(r: Report): Promise<{ offline: boolean }> {
  try {
    await api('/api/reports', { method: 'POST', body: JSON.stringify(r) });
    store.addReport(r);
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addReport(r);
    return { offline: true };
  }
}

export async function deleteReportApi(r: ApiReport): Promise<{ offline: boolean }> {
  try {
    await api(`/api/reports/${encodeURIComponent(r.id)}`, { method: 'DELETE', headers: adminHeaders() });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.removeReport(r.productId, r.date);
    return { offline: true };
  }
  store.removeReport(r.productId, r.date);
  return { offline: false };
}

export async function patchListingStatus(
  kind: 'property' | 'product' | 'stay' | 'blog',
  id: string,
  status: string,
): Promise<{ offline: boolean }> {
  const path =
    kind === 'property' ? `/api/properties/${encodeURIComponent(id)}`
    : kind === 'product' ? `/api/marketplace/${encodeURIComponent(id)}`
    : kind === 'stay' ? `/api/stays/${encodeURIComponent(id)}`
    : `/api/blog/${encodeURIComponent(id)}`;
  try {
    await api(path, { method: 'PATCH', body: JSON.stringify({ status }), headers: adminHeaders() });
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (status === 'hidden') store.hideItem(kind, id);
    else store.unhideItem(kind, id);
    return { offline: true };
  }
}

/** Seller ad price edit. /api/marketplace/[id] PATCH accepts price/mrp
 *  owner-edits (no admin header) as well as status — price-only PATCHes
 *  work; the server recomputes nothing here, the price is stored as sent.
 *  HTTP errors throw, so the dashboard shows the server's message
 *  instead of pretending the edit worked. */
export async function patchProduct(id: string, patch: { price: number }): Promise<{ offline: boolean }> {
  try {
    await api(`/api/marketplace/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    return { offline: true };
  }
}

/** Property price edit (owner). /api/properties/[id] PATCH accepts a
 *  price-only change with no admin header; the server recomputes the
 *  price label. HTTP errors throw; only a network failure returns offline. */
export async function patchPropertyPrice(id: string, price: number): Promise<{ offline: boolean }> {
  try {
    await api(`/api/properties/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ price }) });
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    return { offline: true };
  }
}

/** Admin only: DELETE /api/properties|marketplace|stays/[id] requires the
 *  admin header (Round 4). HTTP errors (incl. 401) throw — a failed
 *  delete is never silently mirrored as a local removal. Only a network
 *  failure falls back to the local mirror and returns { offline: true }. */
export async function deleteListing(
  kind: 'property' | 'product' | 'stay',
  id: string,
): Promise<{ offline: boolean }> {
  const path =
    kind === 'property' ? `/api/properties/${encodeURIComponent(id)}`
    : kind === 'product' ? `/api/marketplace/${encodeURIComponent(id)}`
    : `/api/stays/${encodeURIComponent(id)}`;
  try {
    await api(path, { method: 'DELETE', headers: adminHeaders() });
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (kind === 'property') store.removeMyProperty(id);
    if (kind === 'product') store.removeListing(id);
    if (kind === 'stay') store.removeMyStay(id);
    return { offline: true };
  }
}

export async function patchStay(id: string, patch: { price?: number; available?: boolean }): Promise<{ offline: boolean }> {
  try {
    await api(`/api/stays/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.updateMyStay(id, patch);
    return { offline: true };
  }
  store.updateMyStay(id, patch);
  return { offline: false };
}

// ---------------------------------------------------------------- admin writes
export async function patchUserStatus(id: string, status: 'active' | 'blocked'): Promise<void> {
  await api(`/api/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }), headers: adminHeaders() });
}

/** Only the settings the site actually enforces: platform fee, featured
 *  listings and the maintenance banner. (siteName, supportEmail,
 *  maintenanceMode and allowNewListings were saved but never enforced
 *  anywhere, so they are no longer sent from the Settings form.) */
export async function patchSettings(patch: { platformFeePercent?: number; featuredListingIds?: string[]; maintenanceBanner?: string; featuredLimit?: number; rentomojoAffiliateTemplate?: string | null }): Promise<void> {
  await api('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(patch), headers: adminHeaders() });
}

export async function broadcastNotification(title: string, body: string): Promise<void> {
  await api('/api/notifications', { method: 'POST', body: JSON.stringify({ title, body }), headers: adminHeaders() });
}

// ---------------------------------------------------------------- push (FCM)
// Admin push sends. The send endpoint answers 503 with a dry-run payload
// while FCM_SERVER_KEY is unset — that is a valid result (not an error),
// so it is returned instead of thrown; every other failure throws ApiError.
export type PushTarget = { type: 'all' } | { type: 'listing'; kind: 'property' | 'product' | 'stay'; id: string };

export type PushSendResult = {
  ok: boolean; configured: boolean; dryRun: boolean;
  wouldReceive?: number; sent?: number; failed?: number; total?: number;
  invalidTokensRemoved?: number; title: string; body: string; url: string | null;
  message?: string;
};

export async function sendPushNotification(input: { title: string; body: string; target: PushTarget }): Promise<PushSendResult> {
  const res = await fetch('/api/admin/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) return data as unknown as PushSendResult;
  if (res.status === 503 && data.dryRun === true) return data as unknown as PushSendResult;
  throw new ApiError(res.status, typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
}

/** Admin: how many devices are registered for push (GET /api/push-tokens). */
export async function getPushTokenCount(): Promise<number> {
  const data = await api<{ total: number }>('/api/push-tokens', { headers: adminHeaders() });
  return data.total;
}

export async function createCoupon(code: string, percentOff: number, description?: string): Promise<void> {
  await api('/api/coupons', { method: 'POST', body: JSON.stringify({ code, percentOff, description: description || undefined }), headers: adminHeaders() });
}

export async function patchCoupon(code: string, patch: { active?: boolean; percentOff?: number; description?: string }): Promise<void> {
  await api(`/api/coupons/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify(patch), headers: adminHeaders() });
}

export async function patchReport(id: string, status: 'open' | 'dismissed' | 'actioned'): Promise<void> {
  await api(`/api/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }), headers: adminHeaders() });
}

/** Admin: permanently remove a review. Hiding is PATCH (see
 *  patchReviewHidden) — deleting is the permanent moderation action. */
export async function deleteReview(id: string): Promise<void> {
  await api(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders() });
}

/** Admin: hide/show a review (hidden reviews never render publicly). */
export async function patchReviewHidden(id: string, hidden: boolean): Promise<void> {
  await api(`/api/reviews/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ hidden }), headers: adminHeaders() });
}

/** Admin: cancel a marketplace order (sets status 'cancelled'). */
export async function cancelOrder(id: string): Promise<void> {
  await api(`/api/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }), headers: adminHeaders() });
}

/** Admin: create a blog post (created 'approved' straight away). */
export async function createBlogPost(post: { title: string; tag: string; excerpt: string; body: string[] }): Promise<void> {
  await api('/api/blog', { method: 'POST', body: JSON.stringify(post), headers: adminHeaders() });
}

/** Admin: permanently remove a blog post. */
export async function deleteBlogPost(id: string): Promise<void> {
  await api(`/api/blog/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders() });
}

/** Admin: permanently remove a coupon. */
export async function deleteCoupon(code: string): Promise<void> {
  await api(`/api/coupons/${encodeURIComponent(code)}`, { method: 'DELETE', headers: adminHeaders() });
}

/** Admin: permanently remove a contact-form message. */
export async function deleteContactMessage(id: string): Promise<void> {
  await api(`/api/contact/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders() });
}

export async function bulkAdmin(
  kind: 'property' | 'product' | 'stay',
  ids: string[],
  action: 'hide' | 'show' | 'approve' | 'reject' | 'delete',
): Promise<{ affected: number }> {
  return api<{ ok: boolean; affected: number }>('/api/admin/bulk', {
    method: 'POST',
    body: JSON.stringify({ kind, ids, action }),
    headers: adminHeaders(),
  });
}
