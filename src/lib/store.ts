// Client-side persistence: the OFFLINE FALLBACK for the API (Phase 1).
// Reads go to /api/* first; when the API is unreachable the pages fall back
// to the seed data plus what is stored here, and writes land here only.
// Chat threads and saved items stay local-only (no API for them yet).
import type { Product, Property, Stay } from './data';

export type UserListing = Product & { mine: true };
export type MyProperty = Property & { mine: true };
export type MyStay = Stay & { mine: true; available: boolean };
export type OfferStatus = 'Sent' | 'Accepted' | 'Declined' | 'Countered';
export type Review = { itemId: string; itemType: 'stay' | 'property' | 'product'; name: string; rating: number; text: string; date: string };
export type Booking = { code: string; stay: string; city: string; room: string; nights: number; guests: number; total: number; method: string; date: string };
export type Offer = { productId: string; title: string; amount: number; seller: string; date: string; status?: OfferStatus; counter?: number };
export type Enquiry = { kind: 'visit' | 'contact'; item: string; name: string; phone: string; date: string };
export type Report = { productId: string; title: string; reason: string; date: string };
export type AuthState = { role: string; method: 'phone' | 'email' | 'google'; kycFile?: string };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export const store = {
  getListings: (): UserListing[] => read<UserListing[]>('brikflo-my-listings', []),
  addListing: (l: UserListing) => { const all = store.getListings(); all.unshift(l); write('brikflo-my-listings', all); },
  removeListing: (id: string) => write('brikflo-my-listings', store.getListings().filter((l) => l.id !== id)),

  getMyProperties: (): MyProperty[] => read<MyProperty[]>('brikflo-my-properties', []),
  addMyProperty: (p: MyProperty) => { const all = store.getMyProperties(); all.unshift(p); write('brikflo-my-properties', all); },
  removeMyProperty: (id: string) => write('brikflo-my-properties', store.getMyProperties().filter((p) => p.id !== id)),

  getMyStays: (): MyStay[] => read<MyStay[]>('brikflo-my-stays', []),
  addMyStay: (s: MyStay) => { const all = store.getMyStays(); all.unshift(s); write('brikflo-my-stays', all); },
  removeMyStay: (id: string) => write('brikflo-my-stays', store.getMyStays().filter((s) => s.id !== id)),
  updateMyStay: (id: string, patch: Partial<MyStay>) => write('brikflo-my-stays', store.getMyStays().map((s) => (s.id === id ? { ...s, ...patch } : s))),

  getReviews: (itemId: string): Review[] => read<Review[]>('brikflo-reviews', []).filter((r) => r.itemId === itemId),
  addReview: (r: Review) => { const all = read<Review[]>('brikflo-reviews', []); all.unshift(r); write('brikflo-reviews', all); },

  getBookings: (): Booking[] => read<Booking[]>('brikflo-bookings', []),
  addBooking: (b: Booking) => { const all = store.getBookings(); all.unshift(b); write('brikflo-bookings', all); },
  removeBooking: (code: string) => write('brikflo-bookings', store.getBookings().filter((b) => b.code !== code)),

  getOffers: (): Offer[] => read<Offer[]>('brikflo-offers', []),
  addOffer: (o: Offer) => { const all = store.getOffers(); all.unshift({ ...o, status: 'Sent' }); write('brikflo-offers', all); },
  removeOffer: (productId: string, date: string) => write('brikflo-offers', store.getOffers().filter((o) => !(o.productId === productId && o.date === date))),
  updateOffer: (productId: string, date: string, patch: Partial<Offer>) => write('brikflo-offers', store.getOffers().map((o) => (o.productId === productId && o.date === date ? { ...o, ...patch } : o))),

  getEnquiries: (): Enquiry[] => read<Enquiry[]>('brikflo-enquiries', []),
  addEnquiry: (e: Enquiry) => { const all = store.getEnquiries(); all.unshift(e); write('brikflo-enquiries', all); },
  removeEnquiry: (item: string, date: string) => write('brikflo-enquiries', store.getEnquiries().filter((e) => !(e.item === item && e.date === date))),

  getReports: (): Report[] => read<Report[]>('brikflo-reports', []),
  addReport: (r: Report) => { const all = store.getReports(); all.unshift(r); write('brikflo-reports', all); },
  removeReport: (productId: string, date: string) => write('brikflo-reports', store.getReports().filter((r) => !(r.productId === productId && r.date === date))),

  getTrip: (): { checkIn: string; checkOut: string; guests: number } | null => read<{ checkIn: string; checkOut: string; guests: number } | null>('brikflo-trip', null),
  setTrip: (t: { checkIn: string; checkOut: string; guests: number }) => write('brikflo-trip', t),

  // Admin: hidden listings (offline fallback — the API stores status now).
  // Hidden items disappear from every public page in this browser.
  getHidden: (kind: string): string[] => read<string[]>(`brikflo-hidden-${kind}`, []),
  isHidden: (kind: string, id: string) => store.getHidden(kind).includes(id),
  hideItem: (kind: string, id: string) => { const all = store.getHidden(kind); if (!all.includes(id)) write(`brikflo-hidden-${kind}`, [...all, id]); },
  unhideItem: (kind: string, id: string) => write(`brikflo-hidden-${kind}`, store.getHidden(kind).filter((x) => x !== id)),

  // Admin session (demo passcode gate — this only guards the panel in this browser).
  isAdmin: (): boolean => read<boolean>('brikflo-admin', false),
  setAdmin: (v: boolean) => write('brikflo-admin', v),

  getAuth: (): AuthState | null => read<AuthState | null>('brikflo-auth', null),
  setAuth: (a: AuthState) => write('brikflo-auth', a),
  clearAuth: () => { try { localStorage.removeItem('brikflo-auth'); } catch {} },

  // Chat threads stay local-only for now (Phase 1): there is no chat API
  // yet, so messages live only in this browser's localStorage.
  getChat: (id: string): { from: string; text: string }[] => read(`brikflo-chat-${id}`, [] as { from: string; text: string }[]),
  setChat: (id: string, msgs: { from: string; text: string }[]) => write(`brikflo-chat-${id}`, msgs),

  getSavedSearches: (): { label: string; href: string }[] => read('brikflo-saved-searches', [] as { label: string; href: string }[]),
  addSavedSearch: (s: { label: string; href: string }) => {
    const all = store.getSavedSearches().filter((x) => x.href !== s.href);
    all.unshift(s); write('brikflo-saved-searches', all.slice(0, 6));
  },
  removeSavedSearch: (href: string) => write('brikflo-saved-searches', store.getSavedSearches().filter((x) => x.href !== href)),

  getReadNotifications: (): string[] => read<string[]>('brikflo-read-notifs', []),
  markAllNotificationsRead: (ids: string[]) => write('brikflo-read-notifs', ids),
};
