'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, PRODUCTS, STAYS, BLOG_POSTS, LEADS, inr } from '@/lib/data';
import { store } from '@/lib/store';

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

export default function AdminPortal() {
  const [authed, setAuthed] = useState(false);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [tab, setTab] = useState<Tab>('Overview');
  const [q, setQ] = useState('');
  const [notice, setNotice] = useState('');
  const [hiddenProps, setHiddenProps] = useState<string[]>([]);
  const [hiddenProds, setHiddenProds] = useState<string[]>([]);
  const [hiddenStays, setHiddenStays] = useState<string[]>([]);
  const [hiddenBlog, setHiddenBlog] = useState<string[]>([]);
  const [bookings, setBookings] = useState<ReturnType<typeof store.getBookings>>([]);
  const [offers, setOffers] = useState<ReturnType<typeof store.getOffers>>([]);
  const [enquiries, setEnquiries] = useState<ReturnType<typeof store.getEnquiries>>([]);
  const [reports, setReports] = useState<ReturnType<typeof store.getReports>>([]);
  const [myListings, setMyListings] = useState<ReturnType<typeof store.getListings>>([]);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [auth, setAuth] = useState<ReturnType<typeof store.getAuth>>(null);

  const loadAll = () => {
    setHiddenProps(store.getHidden('property'));
    setHiddenProds(store.getHidden('product'));
    setHiddenStays(store.getHidden('stay'));
    setHiddenBlog(store.getHidden('blog'));
    setBookings(store.getBookings());
    setOffers(store.getOffers());
    setEnquiries(store.getEnquiries());
    setReports(store.getReports());
    setMyListings(store.getListings());
    setMyProps(store.getMyProperties());
    setMyStays(store.getMyStays());
    setAuth(store.getAuth());
  };
  useEffect(() => { setAuthed(store.isAdmin()); loadAll(); }, []);

  const refresh = (msg: string) => { setNotice(msg); loadAll(); };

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
          <p className="mt-3 rounded-xl bg-bgsoft p-3 text-xs leading-relaxed text-dim">Demo gate — there is no backend yet, so this only guards the panel in this browser. Demo passcode: <span className="font-bold text-text">admin123</span></p>
        </div>
        <Link href="/" className="mt-4 text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      </div>
    );
  }

  const kpis: [string, string][] = [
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-dim"><Link href="/" className="hover:text-coral">← Home</Link> / Admin Portal</p>
        <button onClick={signOut} className="rounded-full border border-line px-3 py-1.5 text-[13px] font-bold text-dim hover:border-coral hover:text-coral">Sign out of admin</button>
      </div>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-text">Admin Portal</h1>
      <p className="mt-1 rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900">Demo admin — hiding, removing or cancelling here takes effect across the whole site in <strong>this browser only</strong> (listings, homepage rails and search all respect it). There is no backend yet, so nothing syncs to other devices.</p>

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
                  <div className="mt-4"><BarChart data={[['Properties', PROPERTIES.length - hiddenProps.length], ['Marketplace', PRODUCTS.length + myListings.length - hiddenProds.length], ['Stays', STAYS.length - hiddenStays.length], ['Blog posts', BLOG_POSTS.length - hiddenBlog.length]]} /></div>
                </div>
                <div className="bf-card rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Latest activity</h2>
                  {bookings.length + offers.length + enquiries.length === 0 && <p className="mt-3 text-sm text-dim">No bookings, offers or enquiries yet in this browser. They appear here the moment a visitor makes one.</p>}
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
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Catalogue</span><strong className="text-text">{PROPERTIES.length + PRODUCTS.length + myListings.length + STAYS.length} live listings</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Blog</span><strong className="text-text">{BLOG_POSTS.length - hiddenBlog.length} live posts</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Hidden by admin</span><strong className="text-text">{hiddenProps.length + hiddenProds.length + hiddenStays.length + hiddenBlog.length} items</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Data mode</span><strong className="text-text">Demo — browser only</strong></li>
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
            </>
          )}

          {tab === 'Properties' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <table className="w-full min-w-[640px]">
                <thead><tr className="border-b border-line"><th className={th}>Listing</th><th className={th}>City</th><th className={th}>Type</th><th className={th}>Price</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                <tbody>
                  {[...myProps, ...PROPERTIES].filter((p) => match(`${p.title} ${p.city} ${p.locality}`)).map((p) => {
                    const hidden = hiddenProps.includes(p.id);
                    const mine = 'mine' in p && p.mine;
                    return (
                      <tr key={p.id} className="border-t border-line">
                        <td className={td}><Link href={`/properties/${p.id}`} className="font-semibold text-coral hover:underline">{p.title}</Link><span className="block text-xs text-faint">{p.locality}{mine ? ' · Your listing' : ''}</span></td>
                        <td className={td}>{p.city}</td>
                        <td className={td}>{p.listingType}</td>
                        <td className={td}>{p.priceLabel}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : 'Live'}</span></td>
                        <td className={td}><div className="flex gap-2">{hidden
                          ? <button className={btn} onClick={() => { store.unhideItem('property', p.id); refresh(`"${p.title}" is live again.`); }}>Show</button>
                          : <button className={btn} onClick={() => { store.hideItem('property', p.id); refresh(`"${p.title}" is now hidden from the whole site.`); }}>Hide</button>}
                          {mine && <button className={btnDanger} onClick={() => { store.removeMyProperty(p.id); refresh(`"${p.title}" removed permanently.`); }}>Remove</button>}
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
                  {myListings.filter((m) => match(`${m.title} ${m.category} ${m.city}`)).map((m) => (
                    <tr key={m.id} className="border-t border-line bg-coral/[0.03]">
                      <td className={td}><Link href={`/marketplace/${m.id}`} className="font-semibold text-coral hover:underline">{m.title}</Link><span className="block text-xs text-faint">User-posted ad</span></td>
                      <td className={td}>{m.category}</td>
                      <td className={td}>{m.city}</td>
                      <td className={td}>{inr(m.price)}</td>
                      <td className={td}>You</td>
                      <td className={td}><span className="rounded-full bg-coral/10 px-2.5 py-1 text-xs font-semibold text-coral">Live</span></td>
                      <td className={td}><button className={btnDanger} onClick={() => { store.removeListing(m.id); refresh(`"${m.title}" removed permanently.`); }}>Remove</button></td>
                    </tr>
                  ))}
                  {PRODUCTS.filter((m) => match(`${m.title} ${m.category} ${m.city} ${m.seller}`)).map((m) => {
                    const hidden = hiddenProds.includes(m.id);
                    return (
                      <tr key={m.id} className="border-t border-line">
                        <td className={td}><Link href={`/marketplace/${m.id}`} className="font-semibold text-coral hover:underline">{m.title}</Link></td>
                        <td className={td}>{m.category}</td>
                        <td className={td}>{m.city}</td>
                        <td className={td}>{inr(m.price)}</td>
                        <td className={td}>{m.seller}{m.verified ? ' ✓' : ''}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : 'Live'}</span></td>
                        <td className={td}>{hidden
                          ? <button className={btn} onClick={() => { store.unhideItem('product', m.id); refresh(`"${m.title}" is live again.`); }}>Show</button>
                          : <button className={btn} onClick={() => { store.hideItem('product', m.id); refresh(`"${m.title}" is now hidden from the whole site.`); }}>Hide</button>}</td>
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
                  {[...myStays, ...STAYS].filter((s) => match(`${s.name} ${s.city} ${s.area}`)).map((s) => {
                    const hidden = hiddenStays.includes(s.id);
                    const mine = 'mine' in s && s.mine;
                    const paused = 'available' in s && !s.available;
                    return (
                      <tr key={s.id} className="border-t border-line">
                        <td className={td}><Link href={`/stays/${s.id}`} className="font-semibold text-coral hover:underline">{s.name}</Link><span className="block text-xs text-faint">{s.area}{mine ? ' · Your listing' : ''}</span></td>
                        <td className={td}>{s.city}</td>
                        <td className={td}>{s.type}</td>
                        <td className={td}>{inr(s.price)}</td>
                        <td className={td}>{s.rating} ★ ({s.reviews})</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : paused ? 'bg-amber-100 text-amber-800' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : paused ? 'Paused by host' : 'Live'}</span></td>
                        <td className={td}><div className="flex gap-2">{hidden
                          ? <button className={btn} onClick={() => { store.unhideItem('stay', s.id); refresh(`"${s.name}" is live again.`); }}>Show</button>
                          : <button className={btn} onClick={() => { store.hideItem('stay', s.id); refresh(`"${s.name}" is now hidden from the whole site.`); }}>Hide</button>}
                          {mine && <button className={btnDanger} onClick={() => { store.removeMyStay(s.id); refresh(`"${s.name}" removed permanently.`); }}>Remove</button>}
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
              {bookings.length === 0 ? <p className="p-5 text-sm text-dim">No bookings yet in this browser. Bookings made on the Stays pages will show up here with a cancel option.</p> : (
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
                        <td className={td}><button className={btnDanger} onClick={() => { store.removeBooking(b.code); refresh(`Booking ${b.code} cancelled.`); }}>Cancel</button></td>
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
                {offers.length === 0 ? <p className="p-4 text-sm text-dim">No offers yet in this browser.</p> : (
                  <table className="w-full min-w-[560px]">
                    <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Amount</th><th className={th}>Seller</th><th className={th}>Date</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {offers.filter((o) => match(o.title)).map((o) => (
                        <tr key={o.productId + o.date} className="border-t border-line">
                          <td className={td}>{o.title}</td>
                          <td className={td}>{inr(o.amount)}</td>
                          <td className={td}>{o.seller}</td>
                          <td className={td}>{o.date}</td>
                          <td className={td}>{o.status === 'Countered' ? `Countered ${inr(o.counter || o.amount)}` : (o.status || 'Sent')}</td>
                          <td className={td}><button className={btnDanger} onClick={() => { store.removeOffer(o.productId, o.date); refresh('Offer removed.'); }}>Remove</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">Enquiries</h2>
                {enquiries.length === 0 ? <p className="p-4 text-sm text-dim">No enquiries yet in this browser.</p> : (
                  <table className="w-full min-w-[560px]">
                    <thead><tr className="border-b border-line"><th className={th}>Type</th><th className={th}>Item</th><th className={th}>Name</th><th className={th}>Phone</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {enquiries.filter((e) => match(`${e.item} ${e.name}`)).map((e) => (
                        <tr key={e.item + e.date} className="border-t border-line">
                          <td className={td}>{e.kind === 'visit' ? 'Visit' : 'Contact'}</td>
                          <td className={td}>{e.item}</td>
                          <td className={td}>{e.name}</td>
                          <td className={td}>{e.phone}</td>
                          <td className={td}>{e.date}</td>
                          <td className={td}><button className={btnDanger} onClick={() => { store.removeEnquiry(e.item, e.date); refresh('Enquiry removed.'); }}>Remove</button></td>
                        </tr>
                      ))}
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
              {reports.length === 0 ? <p className="p-4 text-sm text-dim">No reports yet in this browser.</p> : (
                <table className="w-full min-w-[560px]">
                  <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Reason</th><th className={th}>Date</th><th className={th}>Actions</th></tr></thead>
                  <tbody>
                    {reports.filter((r) => match(r.title)).map((r) => (
                      <tr key={r.productId + r.date} className="border-t border-line">
                        <td className={td}><Link href={`/marketplace/${r.productId}`} className="font-semibold text-coral hover:underline">{r.title}</Link></td>
                        <td className={td}>{r.reason}</td>
                        <td className={td}>{r.date}</td>
                        <td className={td}>
                          <div className="flex gap-2">
                            <button className={btnDanger} onClick={() => { store.hideItem('product', r.productId); store.removeReport(r.productId, r.date); refresh(`"${r.title}" hidden from the site.`); }}>Hide listing</button>
                            <button className={btn} onClick={() => { store.removeReport(r.productId, r.date); refresh('Report dismissed.'); }}>Dismiss</button>
                          </div>
                        </td>
                      </tr>
                    ))}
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
                  {BLOG_POSTS.filter((b) => match(b.title)).map((b) => {
                    const hidden = hiddenBlog.includes(b.id);
                    return (
                      <tr key={b.id} className="border-t border-line">
                        <td className={td}><Link href={`/blog/${b.id}`} className="font-semibold text-coral hover:underline">{b.title}</Link></td>
                        <td className={td}>{b.tag}</td>
                        <td className={td}>{b.date}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : 'Live'}</span></td>
                        <td className={td}>{hidden
                          ? <button className={btn} onClick={() => { store.unhideItem('blog', b.id); refresh(`"${b.title}" is live again.`); }}>Show</button>
                          : <button className={btn} onClick={() => { store.hideItem('blog', b.id); refresh(`"${b.title}" is now hidden from the blog.`); }}>Hide</button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'Users' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">Leads &amp; demo users</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">Demo data — real user accounts need a backend. The signed-in account in this browser is shown below when present.</p>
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
              <p className="border-t border-line px-4 py-3 text-[13px] text-dim">Signed in now: {auth ? `${auth.role} · via ${auth.method}${auth.kycFile ? ' · KYC uploaded' : ''}` : 'nobody in this browser'}.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
