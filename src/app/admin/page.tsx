'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, PRODUCTS, STAYS, BLOG_POSTS, LEADS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import {
  getProperties, getProducts, getStays, getBlogPosts, getBookings, getOffers,
  getEnquiries, getReports, getUsers, getStats, getAudit,
  patchListingStatus, deleteListing, cancelBooking, deleteOfferApi,
  deleteEnquiryApi, deleteReportApi, patchUserStatus,
  type ApiProperty, type ApiProduct, type ApiStay, type ApiBlogPost,
  type ApiBooking, type ApiOffer, type ApiEnquiry, type ApiReport, type ApiUser,
} from '@/lib/api';

const ADMIN_PASSCODE = 'admin123';

const TABS = ['Overview', 'Properties', 'Marketplace', 'Stays', 'Bookings', 'Offers & Enquiries', 'Reports', 'Blog', 'Users'] as const;
type Tab = (typeof TABS)[number];

const btn = 'rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-text hover:border-coral hover:text-coral';
const btnDanger = 'rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100';
const th = 'px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-faint';
const td = 'px-3 py-3 align-top text-sm text-text';

function BarChart({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return (
    <div className="space-y-3">
      {data.map(([label, v]) => (
        <div key={label} className="flex items-center gap-3">
          <span className="w-24 text-xs text-faint">{label}</span>
          <div className="h-6 flex-1 overflow-hidden rounded bg-surface2"><div className="h-full rounded bg-coral" style={{ width: `${Math.round((v / max) * 100)}%` }} /></div>
          <span className="w-10 text-right text-sm font-semibold text-text">{v}</span>
        </div>
      ))}
    </div>
  );
}

type Stats = {
  counts: Record<string, number>;
  revenue: { bookingRevenue: number; acceptedOfferValue: number };
  topCities: { city: string; count: number }[];
  topCategories: { category: string; count: number }[];
  topStayCities: { city: string; count: number }[];
};
type AuditEntry = { id: string; actor: string; action: string; entityType: string; entityId: string; detail: string | null; createdAt: string };

export default function AdminPortal() {
  const [authed, setAuthed] = useState(false);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [tab, setTab] = useState<Tab>('Overview');
  const [q, setQ] = useState('');
  const [notice, setNotice] = useState('');
  const [apiUp, setApiUp] = useState(false);
  // API rows (null = API unreachable, fall back to seed + local store).
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const [apiStays, setApiStays] = useState<ApiStay[] | null>(null);
  const [apiBlog, setApiBlog] = useState<ApiBlogPost[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [apiUsers, setApiUsers] = useState<ApiUser[] | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  // Local-store rows (fallback + legacy browser-only items).
  const [hiddenProps, setHiddenProps] = useState<string[]>([]);
  const [hiddenProds, setHiddenProds] = useState<string[]>([]);
  const [hiddenStays, setHiddenStays] = useState<string[]>([]);
  const [hiddenBlog, setHiddenBlog] = useState<string[]>([]);
  const [bookings, setBookings] = useState<ReturnType<typeof store.getBookings>>([]);
  const [apiBookingIds, setApiBookingIds] = useState<Record<string, string>>({});
  const [cancelledCodes, setCancelledCodes] = useState<Set<string>>(new Set());
  const [offers, setOffers] = useState<ReturnType<typeof store.getOffers>>([]);
  const [apiOffers, setApiOffers] = useState<ApiOffer[] | null>(null);
  const [enquiries, setEnquiries] = useState<ReturnType<typeof store.getEnquiries>>([]);
  const [apiEnquiries, setApiEnquiries] = useState<ApiEnquiry[] | null>(null);
  const [reports, setReports] = useState<ReturnType<typeof store.getReports>>([]);
  const [apiReports, setApiReports] = useState<ApiReport[] | null>(null);
  const [myListings, setMyListings] = useState<ReturnType<typeof store.getListings>>([]);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [auth, setAuth] = useState<ReturnType<typeof store.getAuth>>(null);

  // API is the source of truth; seed data + local store are the offline fallback.
  const loadAll = async () => {
    const [props, prods, stays, blog, bks, ofs, enq, rep, usr, st, aud] = await Promise.allSettled([
      getProperties('?status=all'), getProducts('?status=all'), getStays('?status=all'),
      getBlogPosts('?status=all'), getBookings(), getOffers(), getEnquiries(), getReports(),
      getUsers(), getStats(), getAudit(),
    ]);
    const anyOk = [props, prods, stays, blog, bks, ofs, enq, rep, usr, st].some((r) => r.status === 'fulfilled');
    setApiUp(anyOk);
    if (props.status === 'fulfilled') {
      setApiProps(props.value);
      setHiddenProps(props.value.filter((p) => p.status === 'hidden').map((p) => p.id));
    } else setHiddenProps(store.getHidden('property'));
    if (prods.status === 'fulfilled') {
      setApiProds(prods.value);
      setHiddenProds(prods.value.filter((p) => p.status === 'hidden').map((p) => p.id));
    } else setHiddenProds(store.getHidden('product'));
    if (stays.status === 'fulfilled') {
      setApiStays(stays.value);
      setHiddenStays(stays.value.filter((s) => s.status === 'hidden').map((s) => s.id));
    } else setHiddenStays(store.getHidden('stay'));
    if (blog.status === 'fulfilled') {
      setApiBlog(blog.value);
      setHiddenBlog(blog.value.filter((b) => b.status === 'hidden').map((b) => b.id));
    } else setHiddenBlog(store.getHidden('blog'));
    if (bks.status === 'fulfilled') {
      const map: Record<string, string> = {};
      setBookings(bks.value.map((x: ApiBooking) => {
        map[x.code] = x.id;
        return { code: x.code, stay: x.stay, city: x.city, room: x.room, nights: x.nights, guests: x.guests, total: x.total, method: x.method, date: x.date };
      }));
      setApiBookingIds(map);
      setCancelledCodes(new Set(bks.value.filter((x: ApiBooking) => x.status === 'cancelled').map((x: ApiBooking) => x.code)));
    } else setBookings(store.getBookings());
    if (ofs.status === 'fulfilled') {
      setApiOffers(ofs.value);
      setOffers(ofs.value.map((x: ApiOffer) => ({ productId: x.productId, title: x.title, amount: x.amount, seller: x.seller, date: x.date, status: x.status, counter: x.counter ?? undefined })));
    } else { setApiOffers(null); setOffers(store.getOffers()); }
    if (enq.status === 'fulfilled') {
      setApiEnquiries(enq.value);
      setEnquiries(enq.value.map((x: ApiEnquiry) => ({ kind: x.kind, item: x.item, name: x.name, phone: x.phone, date: x.date })));
    } else { setApiEnquiries(null); setEnquiries(store.getEnquiries()); }
    if (rep.status === 'fulfilled') {
      setApiReports(rep.value);
      setReports(rep.value.map((x: ApiReport) => ({ productId: x.productId, title: x.title, reason: x.reason, date: x.date })));
    } else { setApiReports(null); setReports(store.getReports()); }
    if (usr.status === 'fulfilled') setApiUsers(usr.value);
    else setApiUsers(null);
    if (st.status === 'fulfilled') setStats(st.value);
    else setStats(null);
    if (aud.status === 'fulfilled') setAudit(aud.value);
    setMyListings(store.getListings());
    setMyProps(store.getMyProperties());
    setMyStays(store.getMyStays());
    setAuth(store.getAuth());
  };
  useEffect(() => { setAuthed(store.isAdmin()); loadAll(); }, []);

  const refresh = async (msg: string) => { setNotice(msg); await loadAll(); };

  const signIn = () => {
    if (code.trim() === ADMIN_PASSCODE) {
      store.setAdmin(true);
      setAuthed(true);
      setCodeErr('');
    } else {
      setCodeErr('Wrong passcode. Try again.');
    }
  };
  const signOut = () => { store.setAdmin(false); setAuthed(false); setCode(''); };

  if (!authed) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 py-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-coral text-xl font-extrabold text-white">B</span>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-text">Brikflo Admin Portal</h1>
        <p className="mt-1 text-center text-sm text-dim">Control centre for the whole platform — listings, bookings, offers, enquiries, blog and users.</p>
        <div className="bf-card mt-6 w-full rounded-2xl p-5">
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="admin-code">Admin passcode</label>
          <input id="admin-code" type="password" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && signIn()} placeholder="Enter passcode" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
          {codeErr && <p className="mt-2 text-sm font-semibold text-coral">{codeErr}</p>}
          <button onClick={signIn} className="mt-4 w-full rounded-xl bg-coral px-4 py-2.5 text-sm font-bold text-white hover:bg-coral-dark">Enter admin portal →</button>
          <p className="mt-3 rounded-xl bg-bgsoft p-3 text-xs leading-relaxed text-dim">Demo passcode gate — the passcode only guards the panel in this browser. Demo passcode: <span className="font-bold text-text">admin123</span></p>
        </div>
        <Link href="/" className="mt-4 text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      </div>
    );
  }

  // Effective lists: API rows when available, else seed + local store.
  const propsList = apiProps ?? [...myProps, ...PROPERTIES];
  const prodsList = apiProds ?? [...myListings, ...PRODUCTS];
  const staysList = apiStays ?? [...myStays, ...STAYS];
  const blogList = apiBlog ?? BLOG_POSTS;
  const isHidden = (kind: 'property' | 'product' | 'stay' | 'blog', id: string, status?: string) =>
    status ? status === 'hidden' : kind === 'property' ? hiddenProps.includes(id) : kind === 'product' ? hiddenProds.includes(id) : kind === 'stay' ? hiddenStays.includes(id) : hiddenBlog.includes(id);
  const isMine = (item: object) => {
    const x = item as { source?: string; mine?: boolean };
    return x.source === 'user' || x.mine === true;
  };

  const c = stats?.counts;
  const kpis: [string, string][] = c ? [
    ['Properties live', `${c.properties_live} / ${c.properties_total}`],
    ['Marketplace live', `${c.products_live} / ${c.products_total}`],
    ['Stays live', `${c.stays_live} / ${c.stays_total}`],
    ['Bookings', String(c.bookings_total)],
    ['Offers', String(c.offers_total)],
    ['Enquiries', String(c.enquiries_total)],
    ['Reports', String(c.reports_open)],
    ['Pending review', String(c.properties_pending + c.products_pending + c.stays_pending)],
    ['Hidden items', String(propsList.filter((p) => isHidden('property', p.id, (p as ApiProperty).status)).length + prodsList.filter((p) => isHidden('product', p.id, (p as ApiProduct).status)).length + staysList.filter((s) => isHidden('stay', s.id, (s as ApiStay).status)).length + blogList.filter((b) => isHidden('blog', b.id, (b as ApiBlogPost).status)).length)],
  ] : [
    ['Properties live', `${PROPERTIES.length + myProps.length - hiddenProps.length} / ${PROPERTIES.length + myProps.length}`],
    ['Marketplace live', `${PRODUCTS.length + myListings.length - hiddenProds.length} / ${PRODUCTS.length + myListings.length}`],
    ['Stays live', `${STAYS.length + myStays.length - hiddenStays.length} / ${STAYS.length + myStays.length}`],
    ['Bookings', String(bookings.length)],
    ['Offers', String(offers.length)],
    ['Enquiries', String(enquiries.length)],
    ['Reports', String(reports.length)],
    ['User-posted ads', String(myListings.length)],
    ['Hidden items', String(hiddenProps.length + hiddenProds.length + hiddenStays.length + hiddenBlog.length)],
  ];

  const match = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());

  const hideShow = async (kind: 'property' | 'product' | 'stay' | 'blog', id: string, title: string, hidden: boolean) => {
    // patchListingStatus already mirrors into the local store when offline.
    await patchListingStatus(kind, id, hidden ? 'approved' : 'hidden');
    await refresh(hidden ? `"${title}" is live again.` : `"${title}" is now hidden from the whole site.`);
  };
  const removeListing = async (kind: 'property' | 'product' | 'stay', id: string, title: string) => {
    await deleteListing(kind, id);
    await refresh(`"${title}" removed permanently.`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-dim"><Link href="/" className="hover:text-coral">← Home</Link> / Admin Portal</p>
        <button onClick={signOut} className="rounded-full border border-line px-3 py-1.5 text-[13px] font-bold text-dim hover:border-coral hover:text-coral">Sign out of admin</button>
      </div>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-text">Admin Portal</h1>
      <p className="mt-1 rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900">Hiding, removing or cancelling here takes effect across the whole site for everyone — listings, bookings and reports are stored in the database. {apiUp ? 'API connected.' : 'API unreachable right now — changes apply in this browser only until it returns.'}</p>

      {notice && <p className="bf-fade-up mt-3 rounded-xl bg-green-50 p-3 text-sm font-medium text-green-800">{notice}</p>}

      <div className="mt-5 grid gap-5 lg:grid-cols-[230px_1fr]">
        <aside className="bf-card flex h-fit gap-1 overflow-x-auto rounded-2xl p-2 lg:sticky lg:top-24 lg:block">
          {TABS.map((t) => (
            <button key={t} onClick={() => { setTab(t); setQ(''); setNotice(''); }} className={`shrink-0 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-bold lg:block lg:w-full ${t === tab ? 'bg-coral text-white' : 'text-dim hover:bg-surface2'}`}>{t}{t === 'Reports' && reports.length > 0 ? ` (${reports.length})` : ''}</button>
          ))}
          <div className="mt-2 hidden shrink-0 border-t border-line px-3.5 py-3 lg:block">
            <p className="text-xs font-bold text-dim">Quick links</p>
            <Link href="/dashboard/admin" className="mt-1.5 block text-[13px] font-medium text-coral hover:underline">Role dashboard (Admin)</Link>
            <Link href="/marketplace/post" className="mt-1 block text-[13px] font-medium text-coral hover:underline">Post an ad</Link>
            <Link href="/blog" className="mt-1 block text-[13px] font-medium text-coral hover:underline">View blog</Link>
          </div>
        </aside>

        <div className="min-w-0">
          {tab !== 'Overview' && (
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${tab.toLowerCase()}…`} className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
          )}

          {tab === 'Overview' && (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {kpis.map(([label, value]) => (
                  <div key={label} className="bf-card bf-lift rounded-2xl p-4">
                    <p className="font-display text-2xl font-extrabold text-text">{value}</p>
                    <p className="text-[13px] text-dim">{label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="bf-card rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Live listings by segment</h2>
                  <div className="mt-4"><BarChart data={[['Properties', propsList.filter((p) => !isHidden('property', p.id, (p as ApiProperty).status)).length], ['Marketplace', prodsList.filter((p) => !isHidden('product', p.id, (p as ApiProduct).status)).length], ['Stays', staysList.filter((s) => !isHidden('stay', s.id, (s as ApiStay).status)).length], ['Blog posts', blogList.filter((b) => !isHidden('blog', b.id, (b as ApiBlogPost).status)).length]]} /></div>
                  {stats && (
                    <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                      <p className="flex justify-between"><span className="text-dim">Booking revenue (confirmed)</span><strong>{inr(stats.revenue.bookingRevenue)}</strong></p>
                      <p className="flex justify-between"><span className="text-dim">Accepted offer value</span><strong>{inr(stats.revenue.acceptedOfferValue)}</strong></p>
                      <p className="flex justify-between"><span className="text-dim">Top property city</span><strong>{stats.topCities[0] ? `${stats.topCities[0].city} (${stats.topCities[0].count})` : '—'}</strong></p>
                      <p className="flex justify-between"><span className="text-dim">Top marketplace category</span><strong>{stats.topCategories[0] ? `${stats.topCategories[0].category} (${stats.topCategories[0].count})` : '—'}</strong></p>
                    </div>
                  )}
                </div>
                <div className="bf-card rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Latest activity</h2>
                  {bookings.length + offers.length + enquiries.length === 0 && <p className="mt-3 text-sm text-dim">No bookings, offers or enquiries yet. They appear here the moment a visitor makes one.</p>}
                  <ul className="mt-3 space-y-2 text-sm">
                    {bookings.slice(0, 3).map((b) => <li key={b.code} className="rounded-xl bg-bgsoft px-3 py-2"><strong>{b.stay}</strong> · {b.city} · {b.code} · {inr(b.total)}</li>)}
                    {offers.slice(0, 3).map((o) => <li key={o.productId + o.date} className="rounded-xl bg-bgsoft px-3 py-2"><strong>Offer {inr(o.amount)}</strong> on {o.title} · {o.date}</li>)}
                    {enquiries.slice(0, 3).map((e) => <li key={e.item + e.date} className="rounded-xl bg-bgsoft px-3 py-2"><strong>{e.kind === 'visit' ? 'Visit' : 'Contact'} enquiry</strong> · {e.item} · {e.name} · {e.date}</li>)}
                  </ul>
                </div>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="bf-card bf-lift rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Platform health</h2>
                  <ul className="mt-3 space-y-2 text-sm text-dim">
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Catalogue</span><strong className="text-text">{propsList.length + prodsList.length + staysList.length} listings</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Blog</span><strong className="text-text">{blogList.filter((b) => !isHidden('blog', b.id, (b as ApiBlogPost).status)).length} live posts</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Hidden by admin</span><strong className="text-text">{hiddenProps.length + hiddenProds.length + hiddenStays.length + hiddenBlog.length} items</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Data mode</span><strong className="text-text">{apiUp ? 'API + Postgres' : 'Offline — browser only'}</strong></li>
                  </ul>
                </div>
                <div className="bf-card bf-lift rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Quick actions</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href="/marketplace/post" className="bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white">+ Post an ad</Link>
                    <button onClick={() => setTab('Bookings')} className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-text hover:border-coral">Review bookings</button>
                    <button onClick={() => setTab('Offers & Enquiries')} className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-text hover:border-coral">Review offers</button>
                    <Link href="/" className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-text hover:border-coral">View live site →</Link>
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-dim">Tip: hiding a listing removes it from search, the homepage rails and its category page at once. Use the tabs on the left to manage each section.</p>
                </div>
              </div>
              {audit.length > 0 && (
                <div className="bf-card mt-4 rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Recent admin activity</h2>
                  <ul className="mt-3 space-y-2 text-sm">
                    {audit.slice(0, 8).map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                        <span><strong>{a.action}</strong> · {a.entityType} {a.entityId} {a.detail ? `· ${a.detail}` : ''}</span>
                        <span className="text-xs text-faint">{new Date(a.createdAt).toLocaleString('en-IN')}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {tab === 'Properties' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <table className="w-full min-w-[640px]">
                <thead><tr className="border-b border-line"><th className={th}>Listing</th><th className={th}>City</th><th className={th}>Type</th><th className={th}>Price</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                <tbody>
                  {propsList.filter((p) => match(`${p.title} ${p.city} ${p.locality}`)).map((p) => {
                    const hidden = isHidden('property', p.id, (p as ApiProperty).status);
                    const mine = isMine(p);
                    return (
                      <tr key={p.id} className="border-t border-line">
                        <td className={td}><Link href={`/properties/${p.id}`} className="font-semibold text-coral hover:underline">{p.title}</Link><span className="block text-xs text-faint">{p.locality}{mine ? ' · Your listing' : ''}</span></td>
                        <td className={td}>{p.city}</td>
                        <td className={td}>{p.listingType}</td>
                        <td className={td}>{p.priceLabel}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : (p as ApiProperty).status === 'pending' ? 'Pending' : 'Live'}</span></td>
                        <td className={td}><div className="flex gap-2">{hidden
                          ? <button className={btn} onClick={() => hideShow('property', p.id, p.title, true)}>Show</button>
                          : <button className={btn} onClick={() => hideShow('property', p.id, p.title, false)}>Hide</button>}
                          {mine && <button className={btnDanger} onClick={() => removeListing('property', p.id, p.title)}>Remove</button>}
                        </div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'Marketplace' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <table className="w-full min-w-[640px]">
                <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Category</th><th className={th}>City</th><th className={th}>Price</th><th className={th}>Seller</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                <tbody>
                  {prodsList.filter((m) => match(`${m.title} ${m.category} ${m.city} ${m.seller}`)).map((m) => {
                    const hidden = isHidden('product', m.id, (m as ApiProduct).status);
                    const mine = isMine(m);
                    return (
                      <tr key={m.id} className={`border-t border-line ${mine ? 'bg-coral/[0.03]' : ''}`}>
                        <td className={td}><Link href={`/marketplace/${m.id}`} className="font-semibold text-coral hover:underline">{m.title}</Link>{mine && <span className="block text-xs text-faint">User-posted ad</span>}</td>
                        <td className={td}>{m.category}</td>
                        <td className={td}>{m.city}</td>
                        <td className={td}>{inr(m.price)}</td>
                        <td className={td}>{m.seller}{m.verified ? ' ✓' : ''}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : (m as ApiProduct).status === 'pending' ? 'Pending' : 'Live'}</span></td>
                        <td className={td}><div className="flex gap-2">{hidden
                          ? <button className={btn} onClick={() => hideShow('product', m.id, m.title, true)}>Show</button>
                          : <button className={btn} onClick={() => hideShow('product', m.id, m.title, false)}>Hide</button>}
                          {mine && <button className={btnDanger} onClick={() => removeListing('product', m.id, m.title)}>Remove</button>}
                        </div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'Stays' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <table className="w-full min-w-[640px]">
                <thead><tr className="border-b border-line"><th className={th}>Stay</th><th className={th}>City</th><th className={th}>Type</th><th className={th}>Price / night</th><th className={th}>Rating</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                <tbody>
                  {staysList.filter((s) => match(`${s.name} ${s.city} ${s.area}`)).map((s) => {
                    const hidden = isHidden('stay', s.id, (s as ApiStay).status);
                    const mine = isMine(s);
                    const paused = 'available' in s && !s.available;
                    return (
                      <tr key={s.id} className="border-t border-line">
                        <td className={td}><Link href={`/stays/${s.id}`} className="font-semibold text-coral hover:underline">{s.name}</Link><span className="block text-xs text-faint">{s.area}{mine ? ' · Your listing' : ''}</span></td>
                        <td className={td}>{s.city}</td>
                        <td className={td}>{s.type}</td>
                        <td className={td}>{inr(s.price)}</td>
                        <td className={td}>{s.rating} ★ ({s.reviews})</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : paused ? 'bg-amber-100 text-amber-800' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : paused ? 'Paused by host' : (s as ApiStay).status === 'pending' ? 'Pending' : 'Live'}</span></td>
                        <td className={td}><div className="flex gap-2">{hidden
                          ? <button className={btn} onClick={() => hideShow('stay', s.id, s.name, true)}>Show</button>
                          : <button className={btn} onClick={() => hideShow('stay', s.id, s.name, false)}>Hide</button>}
                          {mine && <button className={btnDanger} onClick={() => removeListing('stay', s.id, s.name)}>Remove</button>}
                        </div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'Bookings' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              {bookings.length === 0 ? <p className="p-5 text-sm text-dim">No bookings yet. Bookings made on the Stays pages will show up here with a cancel option.</p> : (
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}>Code</th><th className={th}>Stay</th><th className={th}>City</th><th className={th}>Nights · Guests</th><th className={th}>Total</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {bookings.filter((b) => match(`${b.stay} ${b.city} ${b.code}`)).map((b) => (
                      <tr key={b.code} className="border-t border-line">
                        <td className={td}><strong>{b.code}</strong></td>
                        <td className={td}>{b.stay}<span className="block text-xs text-faint">{b.room}</span></td>
                        <td className={td}>{b.city}</td>
                        <td className={td}>{b.nights} · {b.guests}</td>
                        <td className={td}>{inr(b.total)}</td>
                        <td className={td}>{b.date}</td>
                        <td className={td}>{cancelledCodes.has(b.code)
                          ? <span className="rounded-full bg-surface2 px-2.5 py-1 text-xs font-semibold text-dim">Cancelled</span>
                          : <button className={btnDanger} onClick={async () => { await cancelBooking(apiBookingIds[b.code] ?? b.code, b.code); await refresh(`Booking ${b.code} cancelled.`); }}>Cancel</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'Offers & Enquiries' && (
            <>
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">Offers</h2>
                {offers.length === 0 ? <p className="p-4 text-sm text-dim">No offers yet.</p> : (
                  <table className="w-full min-w-[560px]">
                    <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Amount</th><th className={th}>Seller</th><th className={th}>Date</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {offers.filter((o) => match(o.title)).map((o) => {
                        const api = apiOffers?.find((x) => x.productId === o.productId && x.date === o.date);
                        return (
                          <tr key={o.productId + o.date} className="border-t border-line">
                            <td className={td}>{o.title}</td>
                            <td className={td}>{inr(o.amount)}</td>
                            <td className={td}>{o.seller}</td>
                            <td className={td}>{o.date}</td>
                            <td className={td}>{o.status === 'Countered' ? `Countered ${inr(o.counter || o.amount)}` : (o.status || 'Sent')}</td>
                            <td className={td}><button className={btnDanger} onClick={async () => { if (api) await deleteOfferApi(api); else store.removeOffer(o.productId, o.date); await refresh('Offer removed.'); }}>Remove</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">Enquiries</h2>
                {enquiries.length === 0 ? <p className="p-4 text-sm text-dim">No enquiries yet.</p> : (
                  <table className="w-full min-w-[560px]">
                    <thead><tr className="border-b border-line"><th className={th}>Type</th><th className={th}>Item</th><th className={th}>Name</th><th className={th}>Phone</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {enquiries.filter((e) => match(`${e.item} ${e.name}`)).map((e) => {
                        const api = apiEnquiries?.find((x) => x.item === e.item && x.date === e.date);
                        return (
                          <tr key={e.item + e.date} className="border-t border-line">
                            <td className={td}>{e.kind === 'visit' ? 'Visit' : 'Contact'}</td>
                            <td className={td}>{e.item}</td>
                            <td className={td}>{e.name}</td>
                            <td className={td}>{e.phone}</td>
                            <td className={td}>{e.date}</td>
                            <td className={td}><button className={btnDanger} onClick={async () => { if (api) await deleteEnquiryApi(api); else store.removeEnquiry(e.item, e.date); await refresh('Enquiry removed.'); }}>Remove</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {tab === 'Reports' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">Reported ads</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">Reports from visitors land here. Hide the listing to take it down, or dismiss the report.</p>
              {reports.length === 0 ? <p className="p-4 text-sm text-dim">No reports yet.</p> : (
                <table className="w-full min-w-[560px]">
                  <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Reason</th><th className={th}>Date</th><th className={th}>Actions</th></tr></thead>
                  <tbody>
                    {reports.filter((r) => match(r.title)).map((r) => {
                      const api = apiReports?.find((x) => x.productId === r.productId && x.date === r.date);
                      return (
                        <tr key={r.productId + r.date} className="border-t border-line">
                          <td className={td}><Link href={`/marketplace/${r.productId}`} className="font-semibold text-coral hover:underline">{r.title}</Link></td>
                          <td className={td}>{r.reason}</td>
                          <td className={td}>{r.date}</td>
                          <td className={td}>
                            <div className="flex gap-2">
                              <button className={btnDanger} onClick={async () => { await patchListingStatus('product', r.productId, 'hidden'); if (api) await deleteReportApi(api); else store.removeReport(r.productId, r.date); await refresh(`"${r.title}" hidden from the site.`); }}>Hide listing</button>
                              <button className={btn} onClick={async () => { if (api) await deleteReportApi(api); else store.removeReport(r.productId, r.date); await refresh('Report dismissed.'); }}>Dismiss</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'Blog' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <table className="w-full min-w-[560px]">
                <thead><tr className="border-b border-line"><th className={th}>Post</th><th className={th}>Tag</th><th className={th}>Date</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                <tbody>
                  {blogList.filter((b) => match(b.title)).map((b) => {
                    const hidden = isHidden('blog', b.id, (b as ApiBlogPost).status);
                    return (
                      <tr key={b.id} className="border-t border-line">
                        <td className={td}><Link href={`/blog/${b.id}`} className="font-semibold text-coral hover:underline">{b.title}</Link></td>
                        <td className={td}>{b.tag}</td>
                        <td className={td}>{b.date}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : 'Live'}</span></td>
                        <td className={td}>{hidden
                          ? <button className={btn} onClick={() => hideShow('blog', b.id, b.title, true)}>Show</button>
                          : <button className={btn} onClick={() => hideShow('blog', b.id, b.title, false)}>Hide</button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'Users' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">Users</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">{apiUsers ? 'Registered users from the database. Blocked users cannot post or book.' : 'Demo data — user accounts live in the database when the API is reachable.'} The signed-in account in this browser is shown below when present.</p>
              {apiUsers ? (
                <table className="w-full min-w-[560px]">
                  <thead><tr className="border-b border-line"><th className={th}>Name</th><th className={th}>Role</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {apiUsers.filter((u) => match(u.name)).map((u) => (
                      <tr key={u.id} className="border-t border-line">
                        <td className={td}><strong>{u.name}</strong>{u.email ? <span className="block text-xs text-faint">{u.email}</span> : null}</td>
                        <td className={td}>{u.role}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${u.status === 'blocked' ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{u.status}</span></td>
                        <td className={td}>
                          {u.status === 'blocked'
                            ? <button className={btn} onClick={async () => { await patchUserStatus(u.id, 'active'); await refresh(`${u.name} unblocked.`); }}>Unblock</button>
                            : <button className={btnDanger} onClick={async () => { await patchUserStatus(u.id, 'blocked'); await refresh(`${u.name} blocked.`); }}>Block</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full min-w-[560px]">
                  <thead><tr className="border-b border-line"><th className={th}>Name</th><th className={th}>Interested in</th><th className={th}>Budget</th><th className={th}>Stage</th><th className={th}>When</th></tr></thead>
                  <tbody>
                    {LEADS.filter((l) => match(`${l.name} ${l.item}`)).map((l) => (
                      <tr key={l.name + l.item} className="border-t border-line">
                        <td className={td}><strong>{l.name}</strong></td>
                        <td className={td}>{l.item}</td>
                        <td className={td}>{l.budget}</td>
                        <td className={td}><span className="rounded-full bg-coral/10 px-2.5 py-1 text-xs font-semibold text-coral">{l.stage}</span></td>
                        <td className={td}>{l.time}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="border-t border-line px-4 py-3 text-[13px] text-dim">Signed in now: {auth ? `${auth.role} · via ${auth.method}${auth.kycFile ? ' · KYC uploaded' : ''}` : 'nobody in this browser'}.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
