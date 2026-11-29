'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { LEADS, PROPERTIES, PRODUCTS, STAYS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import { useSaved } from '@/lib/saved';

const ROLE_META: Record<string, { title: string; kpis: [string, string][]; rows: [string, string, string][] }> = {
  user: { title: 'My Dashboard', kpis: [['Saved items', '12'], ['Enquiries sent', '8'], ['Bookings', '4'], ['Offers made', '3']], rows: [['Casa Palmera, Goa', 'Booking · BF-ST-8842', 'Confirmed'], ['Lakeview 2 BHK', 'Enquiry', 'Owner replied'], ['iPhone 13', 'Offer ₹31,000', 'Accepted']] },
  seller: { title: 'Seller / Agent Dashboard', kpis: [['Active listings', '24'], ['Leads this month', '57'], ['Visits scheduled', '14'], ['Deals closed', '6']], rows: LEADS.map((l) => [l.name, `${l.item} · ${l.budget}`, l.stage]) },
  host: { title: 'Hotel Host Dashboard', kpis: [['Occupancy', '78%'], ['Bookings', '132'], ['Payout this month', '₹2.4 L'], ['Avg rating', '4.7']], rows: [['Casa Palmera — Deluxe Room', 'Dec 12–15 · 2 guests', 'Confirmed'], ['Lake Palace Inn — Suite', 'Dec 18–20 · 3 guests', 'Confirmed'], ['Coorg Estate — Cottage', 'Dec 22–24 · 4 guests', 'Pending']] },
  builder: { title: 'Builder Dashboard', kpis: [['Projects', '5'], ['Units available', '86'], ['Units sold', '142'], ['Site visits', '38']], rows: [['Sunrise Heights', '3 BHK · ₹2.85 Cr', '12 units left'], ['Hill Crest', '3 BHK · ₹1.68 Cr', '8 units left'], ['Tech Park Residences', '2 BHK · ₹1.10 Cr', 'Sold out']] },
  admin: { title: 'Admin Dashboard', kpis: [['KYC pending', '23'], ['Listings flagged', '7'], ['Open tickets', '11'], ['Users', '1,24,580']], rows: [['KYC — Rajesh Kumar', 'Aadhaar + PAN', 'Pending review'], ['Listing — Luxury Villa ₹9 Cr', 'Price mismatch', 'Flagged'], ['Ticket #4821', 'Refund request', 'Open']] },
};

const ROLE_LABEL: Record<string, string> = { user: 'User', seller: 'Seller/Agent', host: 'Hotel Host', builder: 'Builder', admin: 'Admin' };

const SIDEBAR_NAV: [string, string][] = [
  ['Overview', ''],
  ['My listings', '/marketplace/post'],
  ['Bookings', '/dashboard/user'],
  ['Messages', '/chat'],
  ['Saved items', '/wishlist'],
  ['Notifications', '/notifications'],
];

function AreaChart() {
  const W = 560, H = 200, P = 28;
  const months = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const views = [120, 190, 150, 240, 210];
  const leads = [40, 65, 55, 80, 72];
  const max = 260;
  const x = (i: number) => P + (i * (W - 2 * P)) / (months.length - 1);
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const line = (data: number[]) => data.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`).join(' ');
  const area = (data: number[]) => `${line(data)} L${x(data.length - 1)},${H - P} L${x(0)},${H - P} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" role="img" aria-label="Views and leads chart, August to December">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={P} x2={W - P} y1={H - P - f * (H - 2 * P)} y2={H - P - f * (H - 2 * P)} stroke="#E7E7EA" strokeWidth="1" />
      ))}
      <path d={area(views)} fill="#D92323" opacity="0.12" />
      <path d={line(views)} fill="none" stroke="#D92323" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <path d={area(leads)} fill="#111111" opacity="0.08" />
      <path d={line(leads)} fill="none" stroke="#111111" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {months.map((m, i) => (
        <text key={m} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#8E8E99">{m}</text>
      ))}
      {views.map((v, i) => (<circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="#D92323" stroke="#fff" strokeWidth="1.5" />))}
    </svg>
  );
}

function BarChart({ data }: { data: [string, number][] }) {
  const max = Math.max(...data.map((d) => d[1]));
  return (
    <div className="space-y-3">
      {data.map(([label, v]) => (
        <div key={label} className="flex items-center gap-3">
          <span className="w-12 text-xs text-faint">{label}</span>
          <div className="h-6 flex-1 overflow-hidden rounded bg-surface2"><div className="h-full rounded bg-coral" style={{ width: `${Math.round((v / max) * 100)}%` }} /></div>
          <span className="w-10 text-right text-sm font-semibold text-text">{v}</span>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage({ params }: { params: { role: string } }) {
  const meta = ROLE_META[params.role];
  const { count: savedCount } = useSaved();
  const [bookings, setBookings] = useState<ReturnType<typeof store.getBookings>>([]);
  const [offers, setOffers] = useState<ReturnType<typeof store.getOffers>>([]);
  const [enquiries, setEnquiries] = useState<ReturnType<typeof store.getEnquiries>>([]);
  const [myListings, setMyListings] = useState<ReturnType<typeof store.getListings>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [stayPrices, setStayPrices] = useState<Record<string, string>>({});
  const [dashSearch, setDashSearch] = useState('');
  const [cancelMsg, setCancelMsg] = useState('');
  useEffect(() => {
    setBookings(store.getBookings());
    setOffers(store.getOffers());
    setEnquiries(store.getEnquiries());
    setMyListings(store.getListings());
    setMyStays(store.getMyStays());
  }, []);
  const [adminMsg, setAdminMsg] = useState('');
  if (!meta) notFound();

  const kpis: [string, string][] = [...meta.kpis];
  if (params.role === 'user') {
    kpis[0] = ['Saved items', String(savedCount)];
    kpis[1] = ['Enquiries sent', String(enquiries.length)];
    kpis[2] = ['Bookings', String(bookings.length || 4)];
    kpis[3] = ['Offers made', String(offers.length || 3)];
  }
  if (params.role === 'seller') {
    kpis[0] = ['Active listings', String(24 + myListings.length)];
  }

  const userRows: [string, string, string][] = params.role === 'user'
    ? [
        ...bookings.map((b): [string, string, string] => [`${b.stay}, ${b.city}`, `Booking · ${b.code}`, 'Confirmed']),
        ...offers.map((o): [string, string, string] => [o.title, `Offer ${inr(o.amount)}`, o.status === 'Countered' ? `Countered ${inr(o.counter || o.amount)}` : (o.status || 'Sent')]),
        ...enquiries.map((e): [string, string, string] => [e.item, `Visit enquiry · ${e.date}`, 'Requested']),
        ...meta.rows,
      ].slice(0, 6)
    : params.role === 'seller'
      ? [
          ...myListings.map((l): [string, string, string] => [l.title, `${l.category} · ${inr(l.price)}`, 'Your ad — Live']),
          ...meta.rows,
        ]
      : meta.rows;
  const filteredRows = dashSearch
    ? userRows.filter((r) => r.join(' ').toLowerCase().includes(dashSearch.toLowerCase()))
    : userRows;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-dim"><Link href="/" className="hover:text-coral">← Home</Link> / {meta.title}</p>
        <div className="flex flex-wrap gap-2">
          {Object.keys(ROLE_META).map((r) => (
            <Link key={r} href={`/dashboard/${r}`} className={`rounded-full px-3 py-1.5 text-[13px] font-bold ${r === params.role ? 'bg-navy text-white' : 'bg-surface2 text-dim hover:bg-line'}`}>{ROLE_LABEL[r]}</Link>
          ))}
        </div>
      </div>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-text">{meta.title}</h1>

      <div className="mt-5 grid gap-5 lg:grid-cols-[230px_1fr]">
        {/* Sidebar */}
        <aside className="bf-card h-fit rounded-2xl p-2 lg:sticky lg:top-24">
          {SIDEBAR_NAV.map(([label, href], i) => (
            <Link key={label} href={href || `/dashboard/${params.role}`} className={`block rounded-xl px-3.5 py-2.5 text-[13.5px] font-bold ${i === 0 ? 'bg-coral text-white' : 'text-dim hover:bg-surface2'}`}>{label}</Link>
          ))}
        </aside>

        <div className="min-w-0">
          {/* Content top bar */}
          <div className="bf-card flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
            <input value={dashSearch} onChange={(e) => setDashSearch(e.target.value)} placeholder="Search dashboard…" aria-label="Search dashboard" className="min-w-[160px] flex-1 rounded-full bg-surface2 px-4 py-2 text-sm text-text outline-none focus:ring-2 focus:ring-coral/30" />
            <Link href="/notifications" className="relative flex h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2" aria-label="Notifications">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-coral" />
            </Link>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-coral text-sm font-bold text-white">PM</span>
            <span>
              <span className="block text-sm font-bold text-text">Prince M.</span>
              <span className="block text-xs text-faint">{ROLE_LABEL[params.role]} account · KYC verified</span>
            </span>
          </div>

          {/* KPI cards */}
          <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {kpis.map(([label, value]) => (
              <div key={label} className="bf-card rounded-2xl p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-coral/10 text-coral">
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
                </span>
                <p className="mt-3 font-display text-2xl font-extrabold text-text">{value}</p>
                <p className="text-[13px] text-dim">{label}</p>
              </div>
            ))}
          </div>

          {/* Charts */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="bf-card rounded-2xl p-4">
              <h2 className="font-semibold text-text">Views &amp; leads — last 5 months</h2>
              <div className="mt-2 flex items-center gap-4 text-xs font-semibold text-dim">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-coral" /> Views</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-navy" /> Leads</span>
              </div>
              <AreaChart />
            </div>
            <div className="bf-card rounded-2xl p-4">
              <h2 className="font-semibold text-text">Recent activity</h2>
              {dashSearch && filteredRows.length === 0 && <p className="mt-3 text-sm text-dim">No activity matches “{dashSearch}”.</p>}
              <table className="mt-4 w-full text-sm">
                <tbody>
                  {filteredRows.map((r) => (
                    <tr key={r[0]} className="border-t border-line">
                      <td className="py-3 pr-2 font-medium text-text">{r[0]}</td>
                      <td className="py-3 pr-2 text-dim">{r[1]}</td>
                      <td className="py-3"><span className="rounded-full bg-coral/10 px-2.5 py-1 text-xs font-semibold text-coral">{r[2]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
                    <button onClick={() => { store.removeBooking(b.code); setBookings(store.getBookings()); setCancelMsg(`Booking ${b.code} cancelled.`); }} className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50">Cancel booking</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {params.role === 'admin' && (
            <div className="bf-card mt-4 rounded-2xl p-4">
              <h2 className="font-semibold text-text">Segment GMV share</h2>
              <div className="mt-4"><BarChart data={[['Properties', 46], ['Marketplace', 31], ['Stays', 23]]} /></div>
            </div>
          )}

          {params.role === 'host' && (
            <div className="bf-card mt-4 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-text">My stays</h2>
                <Link href="/stays/host" className="bf-btn-3d rounded-xl px-4 py-2 text-sm font-bold text-white">+ List a stay — FREE</Link>
              </div>
              {myStays.length === 0 ? (
                <p className="mt-3 text-sm text-dim">No stays listed yet in this browser. List your first stay — it appears in Stays, on the homepage and in search.</p>
              ) : (
                <ul className="mt-3 space-y-3 text-sm">
                  {myStays.map((s) => (
                    <li key={s.id} className="rounded-xl bg-bgsoft p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span><Link href={`/stays/${s.id}`} className="font-semibold text-coral hover:underline">{s.name}</Link> · {s.city} · {s.type}</span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.available ? 'bg-coral/10 text-coral' : 'bg-amber-100 text-amber-800'}`}>{s.available ? 'Live' : 'Paused'}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label className="text-xs text-faint">Price / night ₹
                          <input type="number" min={1} value={stayPrices[s.id] ?? String(s.price)} onChange={(e) => setStayPrices((m) => ({ ...m, [s.id]: e.target.value }))} className="ml-1 w-24 rounded border border-line bg-white px-2 py-1 text-sm text-text" />
                        </label>
                        <button onClick={() => { const v = +(stayPrices[s.id] ?? s.price); if (v > 0) { store.updateMyStay(s.id, { price: v, rooms: s.rooms.map((r, i) => (i === 0 ? { ...r, price: v } : r)) }); setMyStays(store.getMyStays()); } }} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">Save price</button>
                        <button onClick={() => { store.updateMyStay(s.id, { available: !s.available }); setMyStays(store.getMyStays()); }} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-text hover:border-coral hover:text-coral">{s.available ? 'Pause bookings' : 'Resume bookings'}</button>
                        <button onClick={() => { store.removeMyStay(s.id); setMyStays(store.getMyStays()); }} className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100">Remove</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[13px] text-dim">Rooms on your stay follow the first room's price. Availability pauses bookings instantly across the site.</p>
            </div>
          )}

          {params.role === 'seller' && (
            <div className="bf-card mt-4 rounded-2xl p-4">
              <h2 className="font-semibold text-text">Offers received</h2>
              <p className="mt-1 text-[13px] text-dim">Offers buyers sent on marketplace items in this browser. Accept, decline, or counter with your price.</p>
              {offers.length === 0 ? (
                <p className="mt-3 text-sm text-dim">No offers yet. When a buyer makes an offer on any item, it appears here.</p>
              ) : (
                <ul className="mt-3 space-y-3 text-sm">
                  {offers.map((o) => {
                    const status = o.status || 'Sent';
                    return (
                      <li key={o.productId + o.date} className="rounded-xl bg-bgsoft p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span><Link href={`/marketplace/${o.productId}`} className="font-semibold text-coral hover:underline">{o.title}</Link> · offer {inr(o.amount)} · {o.date}</span>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === 'Accepted' ? 'bg-green-100 text-green-800' : status === 'Declined' ? 'bg-surface2 text-dim' : status === 'Countered' ? 'bg-amber-100 text-amber-800' : 'bg-coral/10 text-coral'}`}>{status === 'Countered' ? `Countered ${inr(o.counter || o.amount)}` : status}</span>
                        </div>
                        {status === 'Sent' && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button onClick={() => { store.updateOffer(o.productId, o.date, { status: 'Accepted' }); setOffers(store.getOffers()); }} className="rounded-full bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700">Accept {inr(o.amount)}</button>
                            <button onClick={() => { store.updateOffer(o.productId, o.date, { status: 'Declined' }); setOffers(store.getOffers()); }} className="rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100">Decline</button>
                            <span className="flex items-center gap-1 text-xs text-faint">Counter ₹
                              <input type="number" min={1} id={`counter-${o.productId}-${o.date}`} placeholder={String(o.amount)} className="w-24 rounded border border-line bg-white px-2 py-1 text-sm text-text" />
                              <button onClick={() => { const el = document.getElementById(`counter-${o.productId}-${o.date}`) as HTMLInputElement | null; const v = +(el?.value || 0); if (v > 0) { store.updateOffer(o.productId, o.date, { status: 'Countered', counter: v }); setOffers(store.getOffers()); } }} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-bold text-text hover:border-coral hover:text-coral">Send counter</button>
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

          {params.role === 'seller' && (
            <div className="bf-card mt-4 rounded-2xl p-4">
              <h3 className="font-semibold text-text">Leads pipeline</h3>
              <div className="mt-2 flex flex-wrap gap-2">{['New (18)', 'Contacted (16)', 'Visit Scheduled (12)', 'Negotiation (7)', 'Closed (6)'].map((s) => <span key={s} className="rounded-full bg-surface2 px-3 py-1 text-xs font-medium text-dim">{s}</span>)}</div>
              <Link href="/marketplace/post" className="mt-4 inline-block rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral-dark">+ New listing</Link>
              {myListings.length > 0 && (
                <div className="mt-4">
                  <h3 className="font-semibold text-text">My ads</h3>
                  <ul className="mt-2 space-y-2 text-sm">
                    {myListings.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                        <span><Link href={`/marketplace/${l.id}`} className="font-medium text-coral hover:underline">{l.title}</Link> · {inr(l.price)}</span>
                        <button onClick={() => { store.removeListing(l.id); setMyListings(store.getListings()); }} className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-text hover:border-coral hover:text-coral">Remove</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {params.role === 'admin' && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button onClick={() => setAdminMsg('KYC approved (demo) — Rajesh Kumar is now verified.')} className="rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral-dark">Approve KYC</button>
              <button onClick={() => setAdminMsg('Ticket #4821 assigned to the support team (demo).')} className="rounded-xl border border-line px-4 py-2 text-sm font-bold text-text hover:border-coral">Assign ticket</button>
              {adminMsg && <p className="w-full rounded-xl bg-green-50 p-3 text-sm text-green-800">{adminMsg}</p>}
            </div>
          )}

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Link href="/properties" className="bf-card block rounded-2xl p-5 transition hover:shadow-lift"><p className="font-semibold text-text">Browse properties</p><p className="text-sm text-dim">{PROPERTIES.length} demo listings</p></Link>
            <Link href="/marketplace" className="bf-card block rounded-2xl p-5 transition hover:shadow-lift"><p className="font-semibold text-text">Browse marketplace</p><p className="text-sm text-dim">{PRODUCTS.length} demo products</p></Link>
            <Link href="/stays" className="bf-card block rounded-2xl p-5 transition hover:shadow-lift"><p className="font-semibold text-text">Browse stays</p><p className="text-sm text-dim">{STAYS.length} demo stays</p></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
