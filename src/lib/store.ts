// Client-side persistence for the demo build: everything lives in localStorage.
// No backend, no paid service — this matches the existing saved-items pattern.
import type { Product } from './data';

export type UserListing = Product & { mine: true };
export type Booking = { code: string; stay: string; city: string; room: string; nights: number; guests: number; total: number; method: string; date: string };
export type Offer = { productId: string; title: string; amount: number; seller: string; date: string };
export type Enquiry = { kind: 'visit' | 'contact'; item: string; name: string; phone: string; date: string };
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

  getBookings: (): Booking[] => read<Booking[]>('brikflo-bookings', []),
  addBooking: (b: Booking) => { const all = store.getBookings(); all.unshift(b); write('brikflo-bookings', all); },

  getOffers: (): Offer[] => read<Offer[]>('brikflo-offers', []),
  addOffer: (o: Offer) => { const all = store.getOffers(); all.unshift(o); write('brikflo-offers', all); },

  getEnquiries: (): Enquiry[] => read<Enquiry[]>('brikflo-enquiries', []),
  addEnquiry: (e: Enquiry) => { const all = store.getEnquiries(); all.unshift(e); write('brikflo-enquiries', all); },

  getAuth: (): AuthState | null => read<AuthState | null>('brikflo-auth', null),
  setAuth: (a: AuthState) => write('brikflo-auth', a),
  clearAuth: () => { try { localStorage.removeItem('brikflo-auth'); } catch {} },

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
