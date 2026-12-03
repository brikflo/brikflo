'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PROPERTIES, PRODUCTS, STAYS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import { useSaved } from '@/lib/saved';
import {
  getBookings, getOffers, getEnquiries, getProperties, getProducts, getStays,
  getUsers, getReports, getNotifications,
  cancelBooking, patchOffer, patchStay, patchListingStatus, patchProduct,
  patchPropertyPrice, mergeLocalApproved, createPromotion, getPromotions,
  getAdminPasscode, markOwnerPreview,
  type ApiBooking, type ApiOffer, type ApiEnquiry, type ApiProduct, type ApiStay,
  type ApiProperty, type ApiUser, type ApiReport, type ApiNotification,
  type ApiPromotion, type PromotionListingType,
} from '@/lib/api';

const ROLE_TITLE: Record<string, string> = {
  user: 'My Dashboard',
  seller: 'Seller / Agent Dashboard',
  host: 'Hotel Host Dashboard',
  builder: 'Builder Dashboard',
  admin: 'Admin Dashboard',
};

const ROLE_LABEL: Record<string, string> = { user: 'User', seller: 'Seller/Agent', host: 'Hotel Host', builder: 'Builder', admin: 'Admin' };

const ROLE_DASHBOARD: Record<string, string> = {
  user: '/dashboard/user',
  seller: '/dashboard/seller',
  host: '/dashboard/host',
  builder: '/dashboard/builder',
  admin: '/dashboard/admin',
};

/** Area chart fed with real daily counts (bookings + enquiries). */
function AreaChart({ data }: { data: { label: string; bookings: number; enquiries: number }[] }) {
  const W = 560, H = 200, P = 28;
  const max = Math.max(1, ...data.map((d) => Math.max(d.bookings, d.enquiries)));
  const x = (i: number) => P + (i * (W - 2 * P)) / (data.length - 1);
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const line = (key: 'bookings' | 'enquiries') => data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(d[key])}`).join(' ');
  const area = (key: 'bookings' | 'enquiries') => `${line(key)} L${x(data.length - 1)},${H - P} L${x(0)},${H - P} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" role="img" aria-label="Bookings and enquiries chart, last 7 days">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={P} x2={W - P} y1={H - P - f * (H - 2 * P)} y2={H - P - f * (H - 2 * P)} stroke="#E7E7EA" strokeWidth="1" />
      ))}
      <path d={area('bookings')} fill="#D92323" opacity="0.12" />
      <path d={line('bookings')} fill="none" stroke="#D92323" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <path d={area('enquiries')} fill="#111111" opacity="0.08" />
      <path d={line('enquiries')} fill="none" stroke="#111111" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => (
        <text key={d.label} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#8E8E99">{d.label}</text>
      ))}
      {data.map((d, i) => (<circle key={i} cx={x(i)} cy={y(d.bookings)} r="3.5" fill="#D92323" stroke="#fff" strokeWidth="1.5" />))}
    </svg>
  );
}

function BarChart({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return (
    <div className="space-y-3">
      {data.map(([label, v]) => (
        <div key={label} className="flex items-center gap-3">
          <span className="w-24 shrink-0 text-xs text-faint">{label}</span>
          <div className="h-6 flex-1 overflow-hidden rounded bg-surface2"><div className="h-full rounded bg-coral" style={{ width: `${Math.round((v / max) * 100)}%` }} /></div>
          <span className="w-10 text-right text-sm font-semibold text-text">{v}</span>
        </div>
      ))}
    </div>
  );
}

/** Daily counts for the last 7 days, from real rows dated YYYY-MM-DD. */
function last7Days(bookings: { date: string }[], enquiries: { date: string }[]): { label: string; bookings: number; enquiries: number }[] {
  const days: { label: string; bookings: number; enquiries: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    days.push({
      label: iso.slice(5),
      bookings: bookings.filter((b) => b.date === iso).length,
      enquiries: enquiries.filter((e) => e.date === iso).length,
    });
  }
  return days;
}

/** "Promote this listing" — owner asks an admin to feature one of their
 *  own listings for 7 / 14 / 30 days. FREE for now (demo): no payment is
 *  collected and no payment UI exists. The status shown always comes
 *  from the server's promotion requests, never from local state alone;
 *  while the promotions route is unreachable no status is shown rather
 *  than a guessed one. */
function PromoteListing({ listingType, listingId }: { listingType: PromotionListingType; listingId: string }) {
  const [promo, setPromo] = useState<ApiPromotion | null>(null);
  const [promoUnknown, setPromoUnknown] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [duration, setDuration] = useState<7 | 14 | 30>(7);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const loadPromo = async () => {
    try {
      const rows = await getPromotions({ listingType, listingId });
      // Latest request for this listing wins.
      const sorted = [...rows].sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
      setPromo(sorted[0] ?? null);
      setPromoUnknown(false);
    } catch {
      // Promotions route unreachable — show nothing, not a guessed status.
      setPromoUnknown(true);
    }
  };
  useEffect(() => { loadPromo(); }, [listingType, listingId]);

  const submit = async () => {
    setBusy(true);
    setMsg('');
    try {
      await createPromotion({ listingType, listingId, durationDays: duration, note: note.trim() || undefined });
      setNote('');
      setFormOpen(false);
      await loadPromo();
      setMsg('Promotion requested — an admin will review it.');
    } catch (err) {
      setMsg(err instanceof Error ? `Failed: ${err.message}` : 'Failed: something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const approved = promo?.status === 'approved';
  const featuredUntil = promo?.featuredUntil ?? null;
  const ended = approved && featuredUntil ? featuredUntil < new Date().toISOString().slice(0, 10) : false;

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {promo && promo.status === 'pending' && (
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Promotion pending</span>
      )}
      {approved && (
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ended ? 'bg-surface2 text-dim' : 'bg-green-100 text-green-800'}`}>
          {ended ? `Featured until ${featuredUntil} (ended)` : `Featured until ${featuredUntil ?? '—'}`}
        </span>
      )}
      {promo && promo.status === 'rejected' && (
        <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">Promotion rejected</span>
      )}
      {(!promo || promo.status === 'rejected') && !formOpen && (
        <button onClick={() => setFormOpen(true)} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">
          {promo ? 'Request promotion again' : 'Promote this listing'}
        </button>
      )}
      {formOpen && (
        <span className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
          <label className="text-xs text-faint">Feature for
            <select value={duration} onChange={(e) => setDuration(+e.target.value as 7 | 14 | 30)} className="ml-1 rounded border border-line bg-white px-2 py-1 text-sm text-text" aria-label="Promotion duration">
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
          </label>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the admin (optional)" maxLength={200} className="w-44 rounded border border-line bg-white px-2 py-1 text-sm text-text" aria-label="Note for the admin" />
          <button onClick={submit} disabled={busy} className="rounded-full bg-coral px-3 py-1 text-xs font-bold text-white hover:bg-coral-dark disabled:opacity-50">{busy ? 'Sending…' : 'Send request'}</button>
          <button onClick={() => setFormOpen(false)} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text">Cancel</button>
          <span className="text-xs font-semibold text-coral">Free — demo, no payment</span>
        </span>
      )}
      {msg && <span className="text-xs font-semibold text-dim">{msg}</span>}
      {promoUnknown && <span className="text-xs text-faint">Promotion status unavailable right now.</span>}
    </span>
  );
}

export default function DashboardPage({ params }: { params: { role: string } }) {
  const title = ROLE_TITLE[params.role];
  const router = useRouter();
  // Unknown roles (e.g. /dashboard/owner, /dashboard/buyer) redirect to
  // the user dashboard instead of a bare 404 — there is no owner/buyer
  // dashboard in this app.
  useEffect(() => {
    if (!title) router.replace('/dashboard/user');
  }, [title, router]);
  const { count: savedCount } = useSaved();
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [noticeError, setNoticeError] = useState(false);
  const [bookings, setBookings] = useState<ReturnType<typeof store.getBookings>>([]);
  const [offers, setOffers] = useState<ReturnType<typeof store.getOffers>>([]);
  const [enquiries, setEnquiries] = useState<(ReturnType<typeof store.getEnquiries>[number] & { id?: string })[]>([]);
  const [myListings, setMyListings] = useState<ReturnType<typeof store.getListings>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [pendingListings, setPendingListings] = useState<ReturnType<typeof store.getListings>>([]);
  const [pendingStays, setPendingStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [pendingProps, setPendingProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  // API rows (null = API unreachable): the status badge for a merged item
  // always comes from its API row, never from the local copy.
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const [apiStays, setApiStays] = useState<ApiStay[] | null>(null);
  const [apiUsers, setApiUsers] = useState<ApiUser[] | null>(null);
  const [apiReports, setApiReports] = useState<ApiReport[] | null>(null);
  const [hasUnread, setHasUnread] = useState(false);
  const [stayPrices, setStayPrices] = useState<Record<string, string>>({});
  const [adPrices, setAdPrices] = useState<Record<string, string>>({});
  const [propPrices, setPropPrices] = useState<Record<string, string>>({});
  const [dashSearch, setDashSearch] = useState('');
  const [cancelMsg, setCancelMsg] = useState('');
  // Admin gate (F-H): the admin dashboard renders only for a signed-in
  // admin (passcode in sessionStorage — the same signal /admin uses).
  // False until the mount effect reads it; the loading skeleton covers
  // the first paint so nobody sees admin content flash.
  const [isAdmin, setIsAdmin] = useState(false);
  // (f) Signed-in identity: the demo sign-in keeps a role but no name,
  // so the top bar shows the signed-in role — never the hardcoded
  // "Prince M." that used to render for every user.
  const [signedInRole, setSignedInRole] = useState<string | null>(null);
  // API ids for rows shown, so actions can hit the API (store rows have none).
  const [apiOfferByKey, setApiOfferByKey] = useState<Record<string, ApiOffer>>({});
  const [apiEnquiryByKey, setApiEnquiryByKey] = useState<Record<string, ApiEnquiry>>({});
  const [apiBookingIdByCode, setApiBookingIdByCode] = useState<Record<string, string>>({});
  // API is the source of truth; the local store is the offline fallback.
  const loadData = async () => {
    // F-J: dashboard lists are scoped to the signed-in user. This app
    // has no server-side user identity (demo auth), so "own" is proven
    // client-side: the local mirror holds what this browser posted (its
    // listings) and what it sent (its offers/enquiries). Enquiry phone
    // numbers stay stripped for non-admins (Round 10: a client-asserted
    // ?ownerOf= unmask was removed — anyone could pass any listing id
    // and harvest phones; owner contact by phone needs server-side
    // owner identity first).
    const localListings = store.getListings();
    const localStays = store.getMyStays();
    const localProps = store.getMyProperties();
    const localOffers = store.getOffers();
    const localEnquiries = store.getEnquiries();
    const [b, o, e, props, prods, stays, usr, rep, nts] = await Promise.allSettled([
      getBookings(), getOffers(), getEnquiries(), getProperties(), getProducts(), getStays(),
      // /api/users is admin-gated: calling it without a passcode 401s in
      // the console on every dashboard load (F-O). Only call it with
      // admin context; otherwise the existing rejected branch runs.
      getAdminPasscode() ? getUsers() : Promise.reject(new Error('admin only')),
      getReports(), getNotifications(),
    ]);
    // Owned listings = API rows with source 'user' plus the local mirror
    // (a listing posted from another browser has no mirror here, but its
    // API row still counts when the API is reachable).
    const sellerIds = new Set<string>([
      ...(prods.status === 'fulfilled' ? prods.value.filter((x: ApiProduct) => x.source === 'user').map((x) => x.id) : []),
      ...localListings.map((l) => l.id),
    ]);
    const builderIds = new Set<string>([
      ...(props.status === 'fulfilled' ? props.value.filter((x: ApiProperty) => x.source === 'user').map((x) => x.id) : []),
      ...localProps.map((p) => p.id),
    ]);
    const hostIds = new Set<string>([
      ...(stays.status === 'fulfilled' ? stays.value.filter((x: ApiStay) => x.source === 'user').map((x) => x.id) : []),
      ...localStays.map((s) => s.id),
    ]);
    const role = params.role;
    // Buyer rows are the mirror rows (or API rows matching them by id, or
    // by product+date+amount for legacy id-less mirror rows). Seller /
    // builder / host rows are the ones on their own listings. Admins see
    // everything (passcode-gated route).
    const mirrorOfferIds = new Set(localOffers.map((x) => x.id).filter((x): x is string => Boolean(x)));
    const mirrorOfferKeys = new Set(localOffers.map((x) => `${x.productId}|${x.date}|${x.amount}`));
    const scopeOffers = (rows: ApiOffer[]): ApiOffer[] => {
      if (role === 'admin') return rows;
      if (role === 'user') return rows.filter((x) => mirrorOfferIds.has(x.id) || mirrorOfferKeys.has(`${x.productId}|${x.date}|${x.amount}`));
      if (role === 'seller') return rows.filter((x) => sellerIds.has(x.productId));
      return [];
    };
    const mirrorEnquiryKeys = new Set(localEnquiries.map((x) => `${x.item}|${x.date}|${x.name}|${x.kind}`));
    const scopeEnquiries = (rows: ApiEnquiry[]): ApiEnquiry[] => {
      if (role === 'admin') return rows;
      if (role === 'user') return rows.filter((x) => mirrorEnquiryKeys.has(`${x.item}|${x.date}|${x.name}|${x.kind}`));
      // Seller = Seller/Owner or Agent/Broker: they own marketplace ads
      // (sellerIds) AND properties (builderIds). An agent-posted
      // property's enquiries used to be dropped here because the seller
      // filter only checked product ids — the F-I section stayed empty
      // for the very persona it was built for. (Offers stay product-only:
      // offers exist only on marketplace products.)
      if (role === 'seller') return rows.filter((x) => x.itemId != null && (sellerIds.has(x.itemId) || builderIds.has(x.itemId)));
      if (role === 'builder') return rows.filter((x) => x.itemId != null && builderIds.has(x.itemId));
      if (role === 'host') return rows.filter((x) => x.itemId != null && hostIds.has(x.itemId));
      return rows;
    };
    if (b.status === 'fulfilled') {
      const map: Record<string, string> = {};
      setBookings(b.value.map((x: ApiBooking) => {
        map[x.code] = x.id;
        return { code: x.code, stay: x.stay, city: x.city, room: x.room, nights: x.nights, guests: x.guests, total: x.total, method: x.method, date: x.date };
      }));
      setApiBookingIdByCode(map);
    } else setBookings(store.getBookings());
    if (o.status === 'fulfilled') {
      // Keyed by API offer id, and deduped by it (F-B/F-K): two offers can
      // share a product + date, and the old productId+date key made the
      // last row win while the counter input id collided with the first.
      const map: Record<string, ApiOffer> = {};
      const seen = new Set<string>();
      const scoped = scopeOffers(o.value);
      setOffers(scoped.filter((x: ApiOffer) => {
        if (!x.id) return true;
        if (seen.has(x.id)) return false;
        seen.add(x.id);
        return true;
      }).map((x: ApiOffer) => {
        map[x.id] = x;
        return { id: x.id, productId: x.productId, title: x.title, amount: x.amount, seller: x.seller, date: x.date, status: x.status, counter: x.counter ?? undefined, buyerName: x.buyerName ?? undefined };
      }));
      setApiOfferByKey(map);
    } else {
      // Offline: the mirror is this browser's own rows by construction.
      const scoped = scopeOffers(localOffers.map((x) => ({ ...x, id: x.id ?? '', buyerName: x.buyerName ?? null } as ApiOffer)));
      setOffers(scoped.map((x) => ({ id: x.id || undefined, productId: x.productId, title: x.title, amount: x.amount, seller: x.seller, date: x.date, status: x.status, counter: x.counter ?? undefined, buyerName: x.buyerName ?? undefined })));
      setApiOfferByKey({});
    }
    if (e.status === 'fulfilled') {
      // Keyed + deduped by API enquiry id (same collision class as offers:
      // two enquiries can share an item + date).
      const map: Record<string, ApiEnquiry> = {};
      const seen = new Set<string>();
      const scoped = scopeEnquiries(e.value);
      setEnquiries(scoped.filter((x) => {
        if (!x.id) return true;
        if (seen.has(x.id)) return false;
        seen.add(x.id);
        return true;
      }).map((x) => {
        map[x.id] = x;
        return { id: x.id, kind: x.kind, item: x.item, name: x.name, phone: x.phone, date: x.date };
      }));
      setApiEnquiryByKey(map);
    } else {
      const scoped = scopeEnquiries(localEnquiries.map((x) => ({ ...x, id: '', itemId: null } as ApiEnquiry)));
      setEnquiries(scoped.map((x) => ({ kind: x.kind, item: x.item, name: x.name, phone: x.phone, date: x.date })));
      setApiEnquiryByKey({});
    }
    if (props.status === 'fulfilled') {
      setApiProps(props.value);
      const mine = props.value.filter((x: ApiProperty) => x.source === 'user');
      setMyProps(mergeLocalApproved(mine.map((x: ApiProperty) => ({ ...x, mine: true as const })), localProps));
      setPendingProps(localProps.filter((l) => !mine.some((x) => x.id === l.id)));
    } else {
      setApiProps(null);
      setMyProps(localProps);
      setPendingProps([]);
    }
    if (prods.status === 'fulfilled') {
      setApiProds(prods.value);
      const mine = prods.value.filter((x: ApiProduct) => x.source === 'user');
      setMyListings(mergeLocalApproved(mine.map((x: ApiProduct) => ({
        id: x.id, title: x.title, category: x.category, price: x.price, mrp: x.mrp,
        condition: x.condition as 'New' | 'Used — Like New' | 'Used — Good', city: x.city,
        seller: x.seller, verified: x.verified, img: x.img, desc: x.desc, rating: x.rating, mine: true as const,
      })), localListings));
      setPendingListings(localListings.filter((l) => !mine.some((x) => x.id === l.id)));
    } else {
      setApiProds(null);
      setMyListings(localListings);
      setPendingListings([]);
    }
    if (stays.status === 'fulfilled') {
      setApiStays(stays.value);
      const mine = stays.value.filter((x: ApiStay) => x.source === 'user');
      setMyStays(mergeLocalApproved(mine.map((x: ApiStay) => ({ ...x, mine: true as const, available: x.available })), localStays));
      setPendingStays(localStays.filter((l) => !mine.some((x) => x.id === l.id)));
    } else {
      setApiStays(null);
      setMyStays(localStays);
      setPendingStays([]);
    }
    if (usr.status === 'fulfilled') setApiUsers(usr.value);
    else setApiUsers(null);
    if (rep.status === 'fulfilled') setApiReports(rep.value);
    else setApiReports(null);
    if (nts.status === 'fulfilled') setHasUnread(nts.value.some((n: ApiNotification) => n.unread));
    else setHasUnread(false);
    setLoading(false);
  };
  useEffect(() => {
    // Non-admins never reach loadData on the admin route: no admin KPIs,
    // bookings, reports or admin-portal link are fetched or rendered.
    // Runs on role change too — navigating away from /dashboard/admin
    // must still load the new role's data.
    if (params.role === 'admin' && !getAdminPasscode()) { setIsAdmin(false); setLoading(false); return; }
    setIsAdmin(!!getAdminPasscode());
    setSignedInRole(store.getAuth()?.role ?? null);
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.role]);
  if (!title) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center">
        <p className="text-sm font-semibold text-text">That dashboard does not exist — taking you to your dashboard…</p>
        <Link href="/dashboard/user" className="mt-4 inline-block rounded-full bg-coral px-5 py-2.5 font-semibold text-white">Go to My Dashboard</Link>
      </div>
    );
  }
  // Admin route, non-admin viewer: no admin data is rendered at all —
  // no KPIs, bookings, reports or admin-portal link. (The loading
  // skeleton covers the first paint while isAdmin is still unknown.)
  if (params.role === 'admin' && !loading && !isAdmin) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold text-text">Admin dashboard — not authorised</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-dim">This dashboard is for admins only. Sign in with the admin passcode to continue.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/admin" className="rounded-full bg-coral px-5 py-2.5 font-semibold text-white">Admin sign-in</Link>
          <Link href="/dashboard/user" className="rounded-full border border-line px-5 py-2.5 font-semibold">My dashboard</Link>
        </div>
      </div>
    );
  }

  // Offer rows are keyed by API offer id, never by productId+date (F-B):
  // two offers can share a product and a date, and the old key made the
  // last row win — the counter input id collided with the first row's
  // (empty) input, and Decline PATCHed the wrong offer. Id-less rows
  // (offline-only) fall back to productId+date.
  const offerKey = (o: { id?: string; productId: string; date: string }) => o.id ?? `${o.productId}|${o.date}`;
  const apiOfferFor = (o: { id?: string }) => (o.id ? apiOfferByKey[o.id] : undefined);
  const updateOfferLocal = (o: { id?: string; productId: string; date: string }, patch: { status?: 'Sent' | 'Accepted' | 'Declined' | 'Countered'; counter?: number }) => {
    if (o.id) store.updateOfferById(o.id, patch);
    else store.updateOffer(o.productId, o.date, patch);
  };

  const apiEnquiryFor = (e: { id?: string; item: string; date: string }) => (e.id ? apiEnquiryByKey[e.id] : undefined);
  const enquiryKey = (e: { id?: string; item: string; date: string }) => e.id ?? `${e.item}|${e.date}`;

  const showNotice = (msg: string, isError = false) => { setNoticeError(isError); setNotice(msg); };
  /** Run a dashboard action: errors go in the notice, never a success message. */
  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    try {
      await fn();
      await loadData();
      showNotice(okMsg);
    } catch (err) {
      showNotice(err instanceof Error ? `Failed: ${err.message}` : 'Failed: something went wrong. Please try again.', true);
    }
  };

  // Status of a merged item, from its API row (local copies carry no status).
  const prodStatus = (id: string): string | null => apiProds?.find((x) => x.id === id)?.status ?? null;
  const stayStatus = (id: string): { status: string | null; available: boolean | null } => {
    const row = apiStays?.find((x) => x.id === id);
    return { status: row?.status ?? null, available: row ? row.available : null };
  };
  const propStatus = (id: string): string | null => apiProps?.find((x) => x.id === id)?.status ?? null;
  const apiOffline = apiProds === null && apiStays === null && apiProps === null;

  // ---- KPIs: every figure is computed from real rows. No invented numbers.
  const acceptedOffers = offers.filter((o) => o.status === 'Accepted').length;
  const openReports = apiReports ? apiReports.filter((r) => r.status === 'open').length : null;
  const hostAvgRating = myStays.length > 0
    ? (myStays.reduce((s, x) => s + (x.rating || 0), 0) / myStays.length).toFixed(1)
    : '—';
  const kpis: [string, string][] = params.role === 'user' ? [
    ['Saved items', String(savedCount)],
    ['Enquiries sent', String(enquiries.length)],
    ['Bookings', String(bookings.length)],
    ['Offers made', String(offers.length)],
  ] : params.role === 'seller' ? [
    ['Active ads', String(apiProds === null ? myListings.length : apiProds.filter((x) => x.source === 'user' && x.status === 'approved').length)],
    ['Pending review', String(pendingListings.length)],
    ['Offers received', String(offers.length)],
    ['Deals closed', String(acceptedOffers)],
  ] : params.role === 'host' ? [
    ['My stays', String(myStays.length)],
    ['Bookings', String(bookings.length)],
    ['Avg rating', hostAvgRating],
    ['Paused stays', String(apiStays === null ? myStays.filter((s) => !s.available).length : apiStays.filter((x) => x.source === 'user' && !x.available).length)],
  ] : params.role === 'builder' ? [
    ['My properties', String(myProps.length)],
    ['Pending review', String(pendingProps.length)],
    ['Visit enquiries', String(enquiries.filter((e) => e.kind === 'visit').length)],
    ['Enquiries', String(enquiries.length)],
  ] : [
    ['Users', apiUsers === null ? '—' : String(apiUsers.length)],
    ['Bookings', String(bookings.length)],
    ['Open reports', openReports === null ? String(store.getReports().length) : String(openReports)],
    ['Offers', String(offers.length)],
  ];

  // Link an enquiry to its listing when the itemId is known (QA R5 F4):
  // the enquiry was filed against a real property/product/stay.
  const enquiryHref = (itemId?: string | null): string | undefined => {
    if (!itemId) return undefined;
    if (apiProps?.some((p) => p.id === itemId)) return `/properties/${itemId}`;
    if (apiProds?.some((p) => p.id === itemId)) return `/marketplace/${itemId}`;
    if (apiStays?.some((s) => s.id === itemId)) return `/stays/${itemId}`;
    return undefined;
  };

  // ---- Recent activity rows, all from real rows (no demo rows anywhere).
  const userRows: [string, string, string, string?][] = params.role === 'user'
    ? [
        ...bookings.map((b): [string, string, string] => [`${b.stay}, ${b.city}`, `Booking · ${b.code}`, 'Confirmed']),
        ...offers.map((o): [string, string, string] => [o.title, `Offer ${inr(o.amount)}`, o.status === 'Countered' ? `Countered ${inr(o.counter || o.amount)}` : (o.status || 'Sent')]),
        ...enquiries.map((e): [string, string, string, string?] => [e.item, `Visit enquiry · ${e.date}`, 'Requested', enquiryHref(apiEnquiryFor(e)?.itemId)]),
      ].slice(0, 6)
    : params.role === 'seller'
      ? [
          ...myListings.map((l): [string, string, string] => [l.title, `${l.category} · ${inr(l.price)}`, prodStatus(l.id) === 'pending' ? 'Pending review' : prodStatus(l.id) === 'hidden' ? 'Paused' : 'Your ad — Live']),
          ...offers.map((o): [string, string, string] => [o.title, `Offer ${inr(o.amount)}`, o.status || 'Sent']),
        ].slice(0, 6)
      : params.role === 'host'
        ? [
            ...bookings.map((b): [string, string, string] => [`${b.stay}, ${b.city}`, `Booking · ${b.code} · ${b.date}`, 'Confirmed']),
            ...myStays.map((s): [string, string, string] => [s.name, `${s.city} · ${inr(s.price)}/night`, stayStatus(s.id).status === 'pending' ? 'Pending review' : stayStatus(s.id).available === false ? 'Paused' : 'Your stay — Live']),
          ].slice(0, 6)
        : params.role === 'builder'
          ? [
              ...myProps.map((p): [string, string, string] => [p.title, `${p.city} · ${p.priceLabel}`, propStatus(p.id) === 'pending' ? 'Pending review' : 'Your property — Live']),
              ...enquiries.map((e): [string, string, string, string?] => [e.item, `Enquiry · ${e.date}`, e.kind === 'visit' ? 'Visit requested' : 'Contact', enquiryHref(apiEnquiryFor(e)?.itemId)]),
            ].slice(0, 6)
          : [
              ...(apiReports ?? []).filter((r) => r.status === 'open').slice(0, 3).map((r): [string, string, string] => [r.title, `Report · ${r.reason}`, 'Open']),
              ...bookings.slice(0, 3).map((b): [string, string, string] => [`${b.stay}, ${b.city}`, `Booking · ${b.code}`, 'Confirmed']),
            ];
  const filteredRows = dashSearch
    ? userRows.filter((r) => r.join(' ').toLowerCase().includes(dashSearch.toLowerCase()))
    : userRows;
  const chartData = last7Days(bookings, enquiries);
  const chartHasData = chartData.some((d) => d.bookings > 0 || d.enquiries > 0);
  const sidebarNav: [string, string][] = [
    ['Overview', ROLE_DASHBOARD[params.role]],
    ['My listings', '#my-listings'],
    ['Bookings', '#bookings'],
    ['Messages', '/chat'],
    ['Saved items', '/wishlist'],
    ['Notifications', '/notifications'],
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-dim"><Link href="/" className="hover:text-coral">← Home</Link> / {title}</p>
        <div className="flex flex-wrap gap-2">
          {Object.keys(ROLE_TITLE).filter((r) => r !== 'admin' || isAdmin).map((r) => (
            <Link key={r} href={`/dashboard/${r}`} className={`rounded-full px-3 py-1.5 text-[13px] font-bold ${r === params.role ? 'bg-navy text-white' : 'bg-surface2 text-dim hover:bg-line'}`}>{ROLE_LABEL[r]}</Link>
          ))}
        </div>
      </div>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-text">{title}</h1>
      {notice && <p className={`bf-fade-up mt-3 rounded-xl p-3 text-sm font-medium ${noticeError ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'}`}>{notice}</p>}

      <div className="mt-5 grid gap-5 lg:grid-cols-[230px_1fr]">
        {/* Sidebar — horizontal scroll strip on mobile, vertical sidebar at lg. */}
        <aside className="bf-card flex h-fit gap-1 overflow-x-auto rounded-2xl p-2 lg:sticky lg:top-24 lg:block">
          {sidebarNav.map(([label, href], i) => (
            <Link key={label} href={href} className={`shrink-0 rounded-xl px-3.5 py-2.5 text-[13.5px] font-bold lg:block lg:w-full ${i === 0 ? 'bg-coral text-white' : 'text-dim hover:bg-surface2'}`}>{label}</Link>
          ))}
        </aside>

        <div className="min-w-0">
          {loading ? (
            <div className="bf-card rounded-2xl p-5" aria-busy="true" aria-label="Loading dashboard">
              <p className="text-sm font-semibold text-text">Loading dashboard…</p>
              <div className="mt-4 space-y-3">
                <div className="h-4 animate-pulse rounded bg-surface2" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-surface2" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-surface2" />
              </div>
            </div>
          ) : (
          <>
          {/* Content top bar */}
          <div className="bf-card flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
            <input value={dashSearch} onChange={(e) => setDashSearch(e.target.value)} placeholder="Search dashboard…" aria-label="Search dashboard" className="min-w-[160px] flex-1 rounded-full bg-surface2 px-4 py-2 text-sm text-text outline-none focus:ring-2 focus:ring-coral/30" />
            <Link href="/notifications" className="relative flex h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2" aria-label="Notifications">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
              {hasUnread && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-coral" />}
            </Link>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-coral text-sm font-bold text-white">{(signedInRole ?? ROLE_LABEL[params.role]).split(/[\s/]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
            <span>
              <span className="block text-sm font-bold text-text">{signedInRole ?? ROLE_LABEL[params.role]}</span>
              <span className="block text-xs text-faint">{ROLE_LABEL[params.role]} account</span>
            </span>
          </div>

          {/* KPI cards */}
          <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {kpis.map(([label, value]) => (
              <div key={label} className="bf-card min-w-0 rounded-2xl p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-coral/10 text-coral">
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
                </span>
                <p className="mt-3 truncate font-display text-2xl font-extrabold text-text">{value}</p>
                <p className="truncate text-[13px] text-dim">{label}</p>
              </div>
            ))}
          </div>

          {/* Charts */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="bf-card min-w-0 rounded-2xl p-4" id="bookings">
              <h2 className="font-semibold text-text">Bookings &amp; enquiries — last 7 days</h2>
              <div className="mt-2 flex items-center gap-4 text-xs font-semibold text-dim">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-coral" /> Bookings</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-navy" /> Enquiries</span>
              </div>
              {chartHasData ? <AreaChart data={chartData} /> : <p className="mt-3 text-sm text-dim">No bookings or enquiries in the last 7 days — activity will appear here when it happens.</p>}
            </div>
            <div className="bf-card min-w-0 rounded-2xl p-4">
              <h2 className="font-semibold text-text">Recent activity</h2>
              {userRows.length === 0 ? <p className="mt-3 text-sm text-dim">No activity yet — bookings, offers and enquiries will appear here when they happen.</p> : (
                <>
                  {dashSearch && filteredRows.length === 0 && <p className="mt-3 text-sm text-dim">No activity matches “{dashSearch}”.</p>}
                  <div>
                    <table className="mt-4 w-full text-sm">
                      <tbody>
                        {filteredRows.map((r) => (
                          <tr key={r[0] + r[1]} className="border-t border-line">
                            <td className="py-3 pr-2 font-medium text-text">{r[3] ? <Link href={r[3]} className="font-medium text-coral hover:underline">{r[0]}</Link> : r[0]}</td>
                            <td className="py-3 pr-2 text-dim">{r[1]}</td>
                            <td className="py-3"><span className="whitespace-nowrap rounded-full bg-coral/10 px-2.5 py-1 text-xs font-semibold text-coral">{r[2]}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>

          {params.role === 'user' && bookings.length > 0 && (
            <div className="bf-card mt-4 rounded-2xl p-4">
              <h2 className="font-semibold text-text">My bookings</h2>
              {cancelMsg && <p className="bf-fade-up mt-2 rounded-xl bg-green-50 p-3 text-sm text-green-800">{cancelMsg}</p>}
              <ul className="mt-3 space-y-2 text-sm">
                {bookings.map((b) => (
                  <li key={b.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                    <span><strong>{b.stay}</strong> · {b.city} · {b.room} · {b.nights} night{b.nights > 1 ? 's' : ''} · {b.code} · {inr(b.total)}</span>
                    <button onClick={() => { if (window.confirm(`Cancel booking ${b.code} for ${b.stay}? This cannot be undone.`)) runAction(async () => { await cancelBooking(apiBookingIdByCode[b.code] ?? b.code, b.code); setCancelMsg(`Booking ${b.code} cancelled.`); }, ''); }} className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50">Cancel booking</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {params.role === 'user' && (
            <div className="bf-card mt-4 rounded-2xl p-4" id="my-listings">
              <h2 className="font-semibold text-text">My offers &amp; enquiries</h2>
              <p className="mt-1 text-[13px] text-dim">Withdraw an offer, or ask an admin to remove an enquiry you sent — enquiries are kept for the listing owner and can only be removed by an admin.</p>
              {offers.length === 0 && enquiries.length === 0 ? <p className="mt-3 text-sm text-dim">No offers or enquiries yet.</p> : (
                <ul className="mt-3 space-y-2 text-sm">
                  {offers.map((o) => {
                    const api = apiOfferFor(o);
                    return (
                      <li key={offerKey(o)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                        <span><Link href={`/marketplace/${o.productId}`} className="font-semibold text-coral hover:underline">{o.title}</Link> · offer {inr(o.amount)} · {o.status || 'Sent'} · {o.date}</span>
                        <button onClick={() => { if (window.confirm(`Withdraw your offer of ${inr(o.amount)} on "${o.title}"?`)) runAction(async () => { if (api) await patchOffer(api, { status: 'Declined' }); else updateOfferLocal(o, { status: 'Declined' }); }, 'Offer withdrawn.'); }} className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50">Withdraw offer</button>
                      </li>
                    );
                  })}
                  {enquiries.map((e) => {
                    const href = enquiryHref(apiEnquiryFor(e)?.itemId);
                    return (
                      <li key={enquiryKey(e)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                        <span><strong>{e.kind === 'visit' ? 'Visit' : 'Contact'} enquiry</strong> · {href ? <Link href={href} className="font-semibold text-coral hover:underline">{e.item}</Link> : e.item} · {e.name} · {e.date}</span>
                        <span className="text-xs text-faint">Removal is handled by an admin — contact support if this needs deleting.</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {params.role === 'admin' && (
            <div className="bf-card mt-4 rounded-2xl p-4" id="my-listings">
              <h2 className="font-semibold text-text">Listings by segment</h2>
              <p className="mt-1 text-[13px] text-dim">Live (approved) listings per segment, counted from real rows. Full moderation lives in the admin portal.</p>
              {apiProps === null && apiProds === null && apiStays === null ? <p className="mt-3 text-sm text-dim">Counts unavailable — the API is unreachable right now.</p> : (
                <div className="mt-4"><BarChart data={[
                  ['Properties', (apiProps ?? []).filter((x) => x.status === 'approved').length],
                  ['Marketplace', (apiProds ?? []).filter((x) => x.status === 'approved').length],
                  ['Stays', (apiStays ?? []).filter((x) => x.status === 'approved').length],
                ]} /></div>
              )}
              <Link href="/admin" className="mt-4 inline-block rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral-dark">Open admin portal →</Link>
            </div>
          )}

          {params.role === 'host' && (
            <div className="bf-card mt-4 rounded-2xl p-4" id="my-listings">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-text">My stays</h2>
                <Link href="/stays/host" className="bf-btn-3d rounded-xl px-4 py-2 text-sm font-bold text-white">+ List a stay — FREE</Link>
              </div>
              {myStays.length === 0 && pendingStays.length === 0 ? (
                <p className="mt-3 text-sm text-dim">No stays listed yet. List your first stay — it appears in Stays, on the homepage and in search.</p>
              ) : (
                <ul className="mt-3 space-y-3 text-sm">
                  {myStays.map((s) => {
                    const st = stayStatus(s.id);
                    const badge = st.status === null ? null : st.status === 'pending' ? 'Pending review' : st.status === 'rejected' ? 'Rejected' : st.available === false ? 'Paused' : 'Live';
                    return (
                      <li key={s.id} className="rounded-xl bg-bgsoft p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span><Link href={`/stays/${s.id}`} className="font-semibold text-coral hover:underline">{s.name}</Link> · {s.city} · {s.type}</span>
                          {badge && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge === 'Live' ? 'bg-coral/10 text-coral' : badge === 'Pending review' ? 'bg-amber-100 text-amber-800' : badge === 'Rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{badge}</span>}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <label className="text-xs text-faint">Price / night ₹
                            <input type="number" min={1} value={stayPrices[s.id] ?? String(s.price)} onChange={(e) => setStayPrices((m) => ({ ...m, [s.id]: e.target.value }))} className="ml-1 w-24 rounded border border-line bg-white px-2 py-1 text-sm text-text" />
                          </label>
                          <button onClick={() => { const v = +(stayPrices[s.id] ?? s.price); if (v > 0) runAction(async () => { await patchStay(s.id, { price: v }); }, 'Stay price updated — rooms follow the stay price.'); }} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Save price</button>
                          <button onClick={() => runAction(async () => { await patchStay(s.id, { available: !s.available }); }, s.available ? 'Bookings paused for this stay.' : 'Bookings resumed for this stay.')} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">{s.available ? 'Pause bookings' : 'Resume bookings'}</button>
                          <PromoteListing listingType="stay" listingId={s.id} />
                          <span className="text-xs text-faint">To remove this stay permanently, contact an admin.</span>
                        </div>
                      </li>
                    );
                  })}
                  {pendingStays.map((s) => (
                    <li key={`pending-${s.id}`} className="rounded-xl bg-amber-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span><strong>{s.name}</strong> · {s.city} · {s.type}</span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Pending review</span>
                      </div>
                      <p className="mt-1 text-xs text-dim">Waiting for admin review — it is not live on the site yet.</p>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[13px] text-dim">Rooms on your stay follow the stay price. Availability pauses bookings instantly across the site.</p>
              {apiOffline && <p className="mt-2 text-[13px] text-dim">API unreachable — showing browser data; live / pending status is unknown right now.</p>}
            </div>
          )}

          {params.role === 'seller' && (
            <div className="bf-card mt-4 rounded-2xl p-4">
              <h2 className="font-semibold text-text">Offers received</h2>
              <p className="mt-1 text-[13px] text-dim">Offers buyers sent on marketplace items. Accept, decline, or counter with your price.</p>
              {offers.length === 0 ? (
                <p className="mt-3 text-sm text-dim">No offers yet. When a buyer makes an offer on any item, it appears here.</p>
              ) : (
                <ul className="mt-3 space-y-3 text-sm">
                  {offers.map((o) => {
                    const status = o.status || 'Sent';
                    return (
                      <li key={offerKey(o)} className="rounded-xl bg-bgsoft p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span><Link href={`/marketplace/${o.productId}`} className="font-semibold text-coral hover:underline">{o.title}</Link> · offer {inr(o.amount)}{o.buyerName ? ` · from ${o.buyerName}` : ''} · {o.date}</span>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === 'Accepted' ? 'bg-green-100 text-green-800' : status === 'Declined' ? 'bg-surface2 text-dim' : status === 'Countered' ? 'bg-amber-100 text-amber-800' : 'bg-coral/10 text-coral'}`}>{status === 'Countered' ? `Countered ${inr(o.counter || o.amount)}` : status}</span>
                        </div>
                        {status === 'Sent' && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button onClick={() => runAction(async () => { const api = apiOfferFor(o); if (api) await patchOffer(api, { status: 'Accepted' }); else updateOfferLocal(o, { status: 'Accepted' }); }, 'Offer accepted.')} className="rounded-full bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700">Accept {inr(o.amount)}</button>
                            <button onClick={() => runAction(async () => { const api = apiOfferFor(o); if (api) await patchOffer(api, { status: 'Declined' }); else updateOfferLocal(o, { status: 'Declined' }); }, 'Offer declined.')} className="rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100">Decline</button>
                            <span className="flex items-center gap-1 text-xs text-faint">Counter ₹
                              <input type="number" min={1} id={`counter-${offerKey(o)}`} placeholder={String(o.amount)} className="w-24 rounded border border-line bg-white px-2 py-1 text-sm text-text" />
                              <button onClick={() => { const el = document.getElementById(`counter-${offerKey(o)}`) as HTMLInputElement | null; const v = +(el?.value || 0); if (v > 0) runAction(async () => { const api = apiOfferFor(o); if (api) await patchOffer(api, { status: 'Countered', counter: v }); else updateOfferLocal(o, { status: 'Countered', counter: v }); }, 'Counter sent.'); }} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-bold text-text hover:border-coral hover:text-coral">Send counter</button>
                            </span>
                          </div>
                        )}
                        {status === 'Countered' && <p className="mt-2 text-xs text-dim">Waiting on the buyer — they can accept your counter of {inr(o.counter || o.amount)} from the product page.</p>}
                        {status === 'Accepted' && <p className="mt-2 text-xs text-green-800">Deal agreed at {inr(o.amount)} — chat with the buyer to arrange handover.</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Enquiries received (F-I): for seller/builder/host roles the
              scoped `enquiries` state holds only enquiries on their own
              listings, with the enquirer's name. Phone numbers are
              stripped for non-admins (Round 10: the client-asserted
              ?ownerOf= unmask was a PII leak — owner contact by phone
              needs server-side owner identity first, post-launch). No
              in-app reply flow — that is post-launch. */}
          {['seller', 'builder', 'host'].includes(params.role) && (
            <div className="bf-card mt-4 rounded-2xl p-4">
              <h2 className="font-semibold text-text">Enquiries received</h2>
              <p className="mt-1 text-[13px] text-dim">People who enquired on your listings — their names appear here.</p>
              {enquiries.length === 0 ? (
                <p className="mt-3 text-sm text-dim">No enquiries yet. When someone enquires on one of your listings, their name appears here.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {enquiries.map((e) => {
                    const href = enquiryHref(apiEnquiryFor(e)?.itemId);
                    return (
                      <li key={enquiryKey(e)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                        <span><strong>{e.kind === 'visit' ? 'Visit' : 'Contact'} enquiry</strong> · {href ? <Link href={href} className="font-semibold text-coral hover:underline">{e.item}</Link> : e.item} · {e.name}{e.phone ? ` · ${e.phone}` : ''} · {e.date}</span>
                        {e.phone && <a href={`tel:${e.phone.replace(/[^+\d]/g, '')}`} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Call {e.name.split(' ')[0]}</a>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {params.role === 'seller' && (
            <div className="bf-card mt-4 rounded-2xl p-4" id="my-listings">
              <h3 className="font-semibold text-text">My ads</h3>
              <p className="mt-1 text-[13px] text-dim">Edit the price, pause an ad, or resume it. Pausing hides the ad at once; resuming sends it for admin re-review before it goes live again.</p>
              {myListings.length === 0 && pendingListings.length === 0 ? (
                <p className="mt-3 text-sm text-dim">No ads yet. Post your first ad — it appears in the marketplace once approved.</p>
              ) : (
                <ul className="mt-3 space-y-3 text-sm">
                  {myListings.map((l) => {
                    const st = prodStatus(l.id);
                    const badge = st === null ? null : st === 'pending' ? 'Pending review' : st === 'rejected' ? 'Rejected' : st === 'hidden' ? 'Paused' : 'Live';
                    const paused = st === 'hidden';
                    return (
                      <li key={l.id} className="rounded-xl bg-bgsoft p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span><Link href={`/marketplace/${l.id}`} className="font-semibold text-coral hover:underline">{l.title}</Link> · {inr(l.price)} · {l.city}</span>
                          {badge && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge === 'Live' ? 'bg-coral/10 text-coral' : badge === 'Pending review' ? 'bg-amber-100 text-amber-800' : badge === 'Rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{badge}</span>}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <label className="text-xs text-faint">Price ₹
                            <input type="number" min={1} value={adPrices[l.id] ?? String(l.price)} onChange={(e) => setAdPrices((m) => ({ ...m, [l.id]: e.target.value }))} className="ml-1 w-24 rounded border border-line bg-white px-2 py-1 text-sm text-text" />
                          </label>
                          <button onClick={() => { const v = +(adPrices[l.id] ?? l.price); if (v > 0) (async () => { try { const res = await patchProduct(l.id, { price: v }); await loadData(); showNotice(res.offline ? 'Price saved offline — it will sync when the API returns.' : 'Ad price updated.'); } catch (err) { showNotice(err instanceof Error ? `Failed: ${err.message}` : 'Failed: something went wrong. Please try again.', true); } })(); }} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Save price</button>
                          {paused ? (
                            <button onClick={() => runAction(async () => { await patchListingStatus('product', l.id, 'pending'); }, 'Ad resumed — sent for admin re-review before it goes live again.')} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Resume (re-review)</button>
                          ) : (
                            <button onClick={() => runAction(async () => { await patchListingStatus('product', l.id, 'hidden'); }, 'Ad paused — hidden from the site.')} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Pause ad</button>
                          )}
                          <PromoteListing listingType="product" listingId={l.id} />
                          <span className="text-xs text-faint">To remove this ad permanently, contact an admin.</span>
                        </div>
                      </li>
                    );
                  })}
                  {pendingListings.map((l) => (
                    <li key={`pending-${l.id}`} className="rounded-xl bg-amber-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span><strong>{l.title}</strong> · {inr(l.price)} · {l.city}</span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Pending review</span>
                      </div>
                      <p className="mt-1 text-xs text-dim">Waiting for admin review — it is not live on the site yet.</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4">
                <h3 className="font-semibold text-text">Offers pipeline</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {([
                    ['Sent', offers.filter((o) => (o.status || 'Sent') === 'Sent').length],
                    ['Countered', offers.filter((o) => o.status === 'Countered').length],
                    ['Accepted', acceptedOffers],
                    ['Declined', offers.filter((o) => o.status === 'Declined').length],
                  ] as [string, number][]).map(([label, n]) => <span key={label} className="rounded-full bg-surface2 px-3 py-1 text-xs font-medium text-dim">{label} ({n})</span>)}
                </div>
              </div>
              <Link href="/marketplace/post" className="mt-4 inline-block rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral-dark">+ New listing</Link>
              {apiOffline && <p className="mt-2 text-[13px] text-dim">API unreachable — showing browser data; live / pending status is unknown right now.</p>}
            </div>
          )}

          {params.role === 'builder' && (
            <div className="bf-card mt-4 rounded-2xl p-4" id="my-listings">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-text">My properties</h2>
                <Link href="/properties/post" className="bf-btn-3d rounded-xl px-4 py-2 text-sm font-bold text-white">+ Post a property — FREE</Link>
              </div>
              <p className="mt-1 text-[13px] text-dim">Edit the price, pause a property, or resume it. Pausing hides the property at once; resuming sends it for admin re-review before it goes live again.</p>
              {myProps.length === 0 && pendingProps.length === 0 ? (
                <p className="mt-3 text-sm text-dim">No properties posted yet.</p>
              ) : (
                <ul className="mt-3 space-y-3 text-sm">
                  {myProps.map((p) => {
                    const st = propStatus(p.id);
                    const badge = st === null ? null : st === 'pending' ? 'Pending review' : st === 'rejected' ? 'Rejected' : st === 'hidden' ? 'Paused' : 'Live';
                    const paused = st === 'hidden';
                    return (
                      <li key={p.id} className="rounded-xl bg-bgsoft p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span><Link href={`/properties/${p.id}`} className="font-semibold text-coral hover:underline">{p.title}</Link> · {p.city} · {p.priceLabel}</span>
                          {badge && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge === 'Live' ? 'bg-coral/10 text-coral' : badge === 'Pending review' ? 'bg-amber-100 text-amber-800' : badge === 'Rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{badge}</span>}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <label className="text-xs text-faint">Price ₹
                            <input type="number" min={1} value={propPrices[p.id] ?? String(p.price)} onChange={(e) => setPropPrices((m) => ({ ...m, [p.id]: e.target.value }))} className="ml-1 w-24 rounded border border-line bg-white px-2 py-1 text-sm text-text" />
                          </label>
                          <button onClick={() => { const v = +(propPrices[p.id] ?? p.price); if (v > 0) (async () => { try { const res = await patchPropertyPrice(p.id, v); await loadData(); showNotice(res.offline ? 'Price saved offline — it will sync when the API returns.' : 'Property price updated.'); } catch (err) { showNotice(err instanceof Error ? `Failed: ${err.message}` : 'Failed: something went wrong. Please try again.', true); } })(); }} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Save price</button>
                          {paused ? (
                            <button onClick={() => runAction(async () => { await patchListingStatus('property', p.id, 'pending'); }, 'Property resumed — sent for admin re-review before it goes live again.')} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Resume (re-review)</button>
                          ) : (
                            <button onClick={() => runAction(async () => { await patchListingStatus('property', p.id, 'hidden'); }, 'Property paused — hidden from the site.')} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Pause property</button>
                          )}
                          <PromoteListing listingType="property" listingId={p.id} />
                          <span className="text-xs text-faint">To remove this property permanently, contact an admin.</span>
                        </div>
                      </li>
                    );
                  })}
                  {pendingProps.map((p) => (
                    <li key={`pending-${p.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2">
                      <span><Link href={`/properties/${p.id}`} onClick={() => markOwnerPreview(p.id)} className="font-semibold text-coral hover:underline">{p.title}</Link> · {p.city} · {p.priceLabel}</span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Pending review</span>
                    </li>
                  ))}
                </ul>
              )}
              {apiOffline && <p className="mt-2 text-[13px] text-dim">API unreachable — showing browser data; live / pending status is unknown right now.</p>}
            </div>
          )}

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Link href="/properties" className="bf-card block rounded-2xl p-5 transition hover:shadow-lift"><p className="font-semibold text-text">Browse properties</p><p className="text-sm text-dim">{(apiProps ?? PROPERTIES).length} listings</p></Link>
            <Link href="/marketplace" className="bf-card block rounded-2xl p-5 transition hover:shadow-lift"><p className="font-semibold text-text">Browse marketplace</p><p className="text-sm text-dim">{(apiProds ?? PRODUCTS).length} products</p></Link>
            <Link href="/stays" className="bf-card block rounded-2xl p-5 transition hover:shadow-lift"><p className="font-semibold text-text">Browse stays</p><p className="text-sm text-dim">{(apiStays ?? STAYS).length} stays</p></Link>
          </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
}
