// Client-side API layer (Phase 1): the REST API is the source of truth.
// Every read tries the API first and falls back to the seed data /
// localStorage store when the API is unreachable, so the site keeps working
// offline exactly as before. Writes try the API first and mirror into the
// local store as well, so pages that still read the store stay in sync;
// when the API is down the write lands in the store only and the caller is
// told it was saved offline ({ offline: true }).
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
export type ApiReview = Review;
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
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

const list = async <T>(path: string): Promise<T[]> => {
  const data = await api<{ items: T[] }>(path);
  return data.items ?? [];
};
const one = async <T>(path: string): Promise<T> => (await api<{ item: T }>(path)).item;

// ---------------------------------------------------------------- reads
export const getProperties = (params = '') => list<ApiProperty>(`/api/properties${params}`);
export const getProperty = (id: string) => one<ApiProperty>(`/api/properties/${encodeURIComponent(id)}`);
export const getProducts = (params = '') => list<ApiProduct>(`/api/marketplace${params}`);
export const getProduct = (id: string) => one<ApiProduct>(`/api/marketplace/${encodeURIComponent(id)}`);
export const getStays = (params = '') => list<ApiStay>(`/api/stays${params}`);
export const getStay = (id: string) => one<ApiStay>(`/api/stays/${encodeURIComponent(id)}`);
export const getBlogPosts = (params = '') => list<ApiBlogPost>(`/api/blog${params}`);
export const getBlogPost = (id: string) => one<ApiBlogPost>(`/api/blog/${encodeURIComponent(id)}`);
export const getBookings = () => list<ApiBooking>('/api/bookings');
export const getOffers = () => list<ApiOffer>('/api/offers');
export const getEnquiries = () => list<ApiEnquiry>('/api/enquiries');
export const getReports = () => list<ApiReport>('/api/reports');
export const getReviews = (itemId: string) => list<ApiReview>(`/api/reviews?itemId=${encodeURIComponent(itemId)}`);
export const getUsers = () => list<ApiUser>('/api/users');
export const getNotifications = () => list<ApiNotification>('/api/notifications');
export const getAudit = () => list<{ id: string; actor: string; action: string; entityType: string; entityId: string; detail: string | null; createdAt: string }>('/api/admin/audit?limit=100');
export const getStats = () => api<AdminStats>('/api/admin/stats');
export const getSettings = () => one<ApiSettings>('/api/admin/settings');
export const getCoupons = () => list<ApiCoupon>('/api/coupons');
export const adminSearch = (q: string) => api<AdminSearchResult>(`/api/admin/search?q=${encodeURIComponent(q)}`);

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

/** Mark user-posted API rows the way the old UI expects (`mine: true`). */
export function markMine<T extends { id: string }>(items: (T & { source?: string })[]): (T & { mine?: boolean })[] {
  return items.map((x) => (x.source === 'user' ? { ...x, mine: true } : x));
}

// ---------------------------------------------------------------- writes
// Each write posts to the API, mirrors into the local store, and falls back
// to store-only when the API is unreachable.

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
  } catch {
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
  } catch {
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
  } catch {
    store.addMyStay(s);
    return { id: s.id, offline: true };
  }
}

export async function submitReview(r: Review): Promise<{ offline: boolean }> {
  try {
    await api('/api/reviews', { method: 'POST', body: JSON.stringify(r) });
    store.addReview(r);
    return { offline: false };
  } catch {
    store.addReview(r);
    return { offline: true };
  }
}

export async function submitBooking(b: Booking & { stayId?: string | null; guestName?: string; guestEmail?: string; guestPhone?: string; checkIn?: string | null; checkOut?: string | null; couponCode?: string | null }): Promise<{ code: string; offline: boolean }> {
  try {
    const { item } = await api<{ item: ApiBooking }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        code: b.code, stayId: b.stayId ?? null, stay: b.stay, city: b.city,
        room: b.room, nights: b.nights, guests: b.guests, total: b.total,
        method: b.method, guestName: b.guestName ?? '', guestEmail: b.guestEmail ?? '',
        guestPhone: b.guestPhone ?? '', checkIn: b.checkIn ?? null, checkOut: b.checkOut ?? null,
        date: b.date, couponCode: b.couponCode ?? null,
      }),
    });
    store.addBooking({ ...b, code: item.code });
    return { code: item.code, offline: false };
  } catch {
    store.addBooking(b);
    return { code: b.code, offline: true };
  }
}

export async function cancelBooking(idOrCode: string, code: string): Promise<{ offline: boolean }> {
  try {
    await api(`/api/bookings/${encodeURIComponent(idOrCode)}`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }) });
  } catch {
    // Fall through to the local mirror either way.
  }
  store.removeBooking(code);
  return { offline: false };
}

export async function submitOffer(o: Offer): Promise<{ offline: boolean }> {
  try {
    await api('/api/offers', { method: 'POST', body: JSON.stringify(o) });
    store.addOffer(o);
    return { offline: false };
  } catch {
    store.addOffer(o);
    return { offline: true };
  }
}

/** Patch an offer by API id; mirrors into the store via its productId+date key. */
export async function patchOffer(offer: ApiOffer, patch: { status: OfferStatus; counter?: number; amount?: number }): Promise<void> {
  try {
    await api(`/api/offers/${encodeURIComponent(offer.id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
  } catch {
    // Mirror below still applies so the UI stays consistent offline.
  }
  store.updateOffer(offer.productId, offer.date, patch);
}

export async function deleteOfferApi(offer: ApiOffer): Promise<void> {
  try { await api(`/api/offers/${encodeURIComponent(offer.id)}`, { method: 'DELETE' }); } catch { /* mirror below */ }
  store.removeOffer(offer.productId, offer.date);
}

export async function submitEnquiry(e: Enquiry): Promise<{ offline: boolean }> {
  try {
    await api('/api/enquiries', { method: 'POST', body: JSON.stringify(e) });
    store.addEnquiry(e);
    return { offline: false };
  } catch {
    store.addEnquiry(e);
    return { offline: true };
  }
}

export async function deleteEnquiryApi(e: ApiEnquiry): Promise<void> {
  try { await api(`/api/enquiries/${encodeURIComponent(e.id)}`, { method: 'DELETE' }); } catch { /* mirror below */ }
  store.removeEnquiry(e.item, e.date);
}

export async function submitReport(r: Report): Promise<{ offline: boolean }> {
  try {
    await api('/api/reports', { method: 'POST', body: JSON.stringify(r) });
    store.addReport(r);
    return { offline: false };
  } catch {
    store.addReport(r);
    return { offline: true };
  }
}

export async function deleteReportApi(r: ApiReport): Promise<void> {
  try { await api(`/api/reports/${encodeURIComponent(r.id)}`, { method: 'DELETE' }); } catch { /* mirror below */ }
  store.removeReport(r.productId, r.date);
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
    await api(path, { method: 'PATCH', body: JSON.stringify({ status }) });
    return { offline: false };
  } catch {
    if (status === 'hidden') store.hideItem(kind, id);
    else store.unhideItem(kind, id);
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
  } catch {
    // Mirror below still applies.
  }
  store.updateMyStay(id, patch);
  return { offline: false };
}

export async function patchUserStatus(id: string, status: 'active' | 'blocked'): Promise<void> {
  await api(`/api/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
}

export async function patchSettings(patch: { siteName?: string; supportEmail?: string; maintenanceMode?: boolean; allowNewListings?: boolean; platformFeePercent?: number; featuredListingIds?: string[]; maintenanceBanner?: string }): Promise<void> {
  await api('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function broadcastNotification(title: string, body: string): Promise<void> {
  await api('/api/notifications', { method: 'POST', body: JSON.stringify({ title, body }) });
}

export async function createCoupon(code: string, percentOff: number, description?: string): Promise<void> {
  await api('/api/coupons', { method: 'POST', body: JSON.stringify({ code, percentOff, description: description || undefined }) });
}

export async function patchCoupon(code: string, patch: { active?: boolean; percentOff?: number; description?: string }): Promise<void> {
  await api(`/api/coupons/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function patchReport(id: string, status: 'open' | 'dismissed' | 'actioned'): Promise<void> {
  await api(`/api/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
}

export async function bulkAdmin(
  kind: 'property' | 'product' | 'stay',
  ids: string[],
  action: 'hide' | 'show' | 'approve' | 'reject' | 'delete',
): Promise<{ affected: number }> {
  return api<{ ok: boolean; affected: number }>('/api/admin/bulk', {
    method: 'POST',
    body: JSON.stringify({ kind, ids, action }),
  });
}
