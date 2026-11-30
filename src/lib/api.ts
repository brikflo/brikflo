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

export type ApiProperty = Property & { status: string; source: 'seed' | 'user'; mine?: boolean };
export type ApiProduct = Product & { status: string; source: 'seed' | 'user'; mine?: boolean };
export type ApiStay = Stay & { status: string; source: 'seed' | 'user'; available: boolean; mine?: boolean };
export type ApiBlogPost = { id: string; title: string; date: string; tag: string; excerpt: string; body: string[]; img: string | null; status: string };
export type ApiBooking = Booking & { id: string; stayId: string | null; status: string; guestName: string; guestEmail: string; guestPhone: string; checkIn: string | null; checkOut: string | null; couponCode: string | null };
export type ApiOffer = Offer & { id: string; buyerName: string | null };
export type ApiEnquiry = Enquiry & { id: string; itemId: string | null };
export type ApiReport = Report & { id: string; status: string };
export type ApiReview = Review & { id: string; createdAt?: string };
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
export type ApiSettings = { id: string; siteName: string; supportEmail: string | null; maintenanceMode: boolean; allowNewListings: boolean; platformFeePercent: number; featuredListingIds: string[]; maintenanceBanner: string | null };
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
export const getEnquiries = () => list<ApiEnquiry>('/api/enquiries');
export const getReports = () => list<ApiReport>('/api/reports');
export const getReviews = (itemId: string) => list<ApiReview>(`/api/reviews?itemId=${encodeURIComponent(itemId)}`);
/** Admin: every review in the database (no itemId filter). */
export const getAllReviews = () => list<ApiReview>('/api/reviews', { headers: adminHeaders() });
/** Admin: contact messages sent via the contact form. Read-only — there is
 *  no delete endpoint for messages. */
export const getContactMessages = () => list<ApiContactMessage>('/api/contact', { headers: adminHeaders() });
/** Admin: orders, newest first. */
export const getOrders = () => list<ApiOrder>('/api/orders', { headers: adminHeaders() });
export const getUsers = () => list<ApiUser>('/api/users', { headers: adminHeaders() });
export const getNotifications = () => list<ApiNotification>('/api/notifications');
export const getAudit = () => list<ApiAuditEntry>('/api/admin/audit?limit=100', { headers: adminHeaders() });
export const getStats = () => api<AdminStats>('/api/admin/stats', { headers: adminHeaders() });
export const getSettings = () => one<ApiSettings>('/api/admin/settings', { headers: adminHeaders() });
export const getCoupons = () => list<ApiCoupon>('/api/coupons');
export const adminSearch = (q: string) => api<AdminSearchResult>(`/api/admin/search?q=${encodeURIComponent(q)}`, { headers: adminHeaders() });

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

export async function publishProperty(p: MyProperty): Promise<{ id: string; offline: boolean }> {
  try {
    const { item } = await api<{ item: ApiProperty }>('/api/properties', {
      method: 'POST',
      body: JSON.stringify({
        title: p.title, city: p.city, locality: p.locality, price: p.price,
        bhk: p.bhk, baths: p.baths, area: p.area, type: p.type,
        furnishing: p.furnishing, img: p.img, desc: p.desc, amenities: p.amenities,
        listingType: p.listingType, rera: p.rera, postedBy: p.postedBy,
      }),
    });
    store.addMyProperty({ ...p, id: item.id });
    return { id: item.id, offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addMyProperty(p);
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

export async function publishStay(s: MyStay): Promise<{ id: string; offline: boolean }> {
  try {
    const { item } = await api<{ item: ApiStay }>('/api/stays', {
      method: 'POST',
      body: JSON.stringify({
        name: s.name, city: s.city, area: s.area, price: s.price, type: s.type,
        img: s.img, desc: s.desc, amenities: s.amenities, rooms: s.rooms,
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

export async function submitBooking(b: Booking & { stayId?: string | null; guestName?: string; guestEmail?: string; guestPhone?: string; gstin?: string | null; checkIn?: string | null; checkOut?: string | null; couponCode?: string | null }): Promise<{ code: string; offline: boolean }> {
  try {
    const { item } = await api<{ item: ApiBooking }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        code: b.code, stayId: b.stayId ?? null, stay: b.stay, city: b.city,
        room: b.room, nights: b.nights, guests: b.guests, total: b.total,
        method: b.method, guestName: b.guestName ?? '', guestEmail: b.guestEmail ?? '',
        guestPhone: b.guestPhone ?? '', gstin: b.gstin ?? null, checkIn: b.checkIn ?? null, checkOut: b.checkOut ?? null,
        date: b.date, couponCode: b.couponCode ?? null,
      }),
    });
    store.addBooking({ ...b, code: item.code });
    return { code: item.code, offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.addBooking(b);
    return { code: b.code, offline: true };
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

/** Patch an offer by API id; mirrors into the store via its productId+date key.
 *  HTTP errors throw; only a network failure mirrors offline. */
export async function patchOffer(offer: ApiOffer, patch: { status: OfferStatus; counter?: number; amount?: number }): Promise<{ offline: boolean }> {
  try {
    await api(`/api/offers/${encodeURIComponent(offer.id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.updateOffer(offer.productId, offer.date, patch);
    return { offline: true };
  }
  store.updateOffer(offer.productId, offer.date, patch);
  return { offline: false };
}

export async function deleteOfferApi(offer: ApiOffer): Promise<{ offline: boolean }> {
  try {
    await api(`/api/offers/${encodeURIComponent(offer.id)}`, { method: 'DELETE' });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    store.removeOffer(offer.productId, offer.date);
    return { offline: true };
  }
  store.removeOffer(offer.productId, offer.date);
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

export async function deleteEnquiryApi(e: ApiEnquiry): Promise<{ offline: boolean }> {
  try {
    await api(`/api/enquiries/${encodeURIComponent(e.id)}`, { method: 'DELETE' });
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

/** Seller ad price edit. NOTE: /api/marketplace/[id] PATCH currently accepts
 *  status only — a price-only PATCH returns 400 until the server accepts
 *  price (like /api/stays/[id] does). HTTP errors throw, so the dashboard
 *  shows the server's message instead of pretending the edit worked. */
export async function patchProduct(id: string, patch: { price: number }): Promise<{ offline: boolean }> {
  try {
    await api(`/api/marketplace/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
    return { offline: false };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    return { offline: true };
  }
}

export async function deleteListing(
  kind: 'property' | 'product' | 'stay',
  id: string,
): Promise<{ offline: boolean }> {
  const path =
    kind === 'property' ? `/api/properties/${encodeURIComponent(id)}`
    : kind === 'product' ? `/api/marketplace/${encodeURIComponent(id)}`
    : `/api/stays/${encodeURIComponent(id)}`;
  try {
    await api(path, { method: 'DELETE' });
    return { offline: false };
  } catch {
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
export async function patchSettings(patch: { platformFeePercent?: number; featuredListingIds?: string[]; maintenanceBanner?: string }): Promise<void> {
  await api('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(patch), headers: adminHeaders() });
}

export async function broadcastNotification(title: string, body: string): Promise<void> {
  await api('/api/notifications', { method: 'POST', body: JSON.stringify({ title, body }), headers: adminHeaders() });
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

/** Admin: permanently remove a review. There is no hide endpoint for
 *  reviews server-side — deleting is the moderation action. */
export async function deleteReview(id: string): Promise<void> {
  await api(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders() });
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
