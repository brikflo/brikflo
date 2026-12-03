'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { PRODUCTS, inr, type Product } from '@/lib/data';
import { store } from '@/lib/store';
import { getProduct, getOffers, patchOffer, type ApiProduct, type ApiOffer } from '@/lib/api';
import ReviewsSection from '@/components/Reviews';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&q=80';
const REPORT_REASONS = ['Spam', 'Misleading photos', 'Wrong price', 'Offensive content', 'Other'];

/** POST that surfaces HTTP errors instead of swallowing them: the shared
 *  api.ts writers return { offline: true } for every failure, so callers
 *  cannot tell a server rejection from a network failure. Throws Error('offline')
 *  only when the request never reached the server. */
async function postJson(path: string, body: unknown): Promise<{ item?: { id?: string } }> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('offline');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as { item?: { id?: string } };
}

/** Dedupe rendered offers by API id (F-K): the optimistic local mirror
 *  row and the fetched API row are the same offer, and without the id
 *  they render twice after a second offer in-session + reload. Id-less
 *  (offline-only) rows fall back to productId+date+amount. */
function dedupeOffers<T extends { id?: string; productId: string; date: string; amount: number }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((o) => {
    const k = o.id ?? `${o.productId}|${o.date}|${o.amount}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export default function ProductDetail({ params, initialItem }: { params: { id: string }; initialItem?: ApiProduct | Product }) {
  const [mine, setMine] = useState<ReturnType<typeof store.getListings>[number] | undefined>(undefined);
  const [hidden, setHidden] = useState(false);
  const [myOffers, setMyOffers] = useState<ReturnType<typeof store.getOffers>>([]);
  const [apiItem, setApiItem] = useState<ApiProduct | null>(null);
  const [apiOffers, setApiOffers] = useState<ApiOffer[] | null>(null);
  const [apiChecked, setApiChecked] = useState(false);
  const [storeLoaded, setStoreLoaded] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  // API is the source of truth; seed data + local store are the offline fallback.
  useEffect(() => {
    setMine(store.getListings().find((x) => x.id === params.id));
    setHidden(store.isHidden('product', params.id));
    setMyOffers(dedupeOffers(store.getOffers().filter((o) => o.productId === params.id)));
    setStoreLoaded(true);
    let cancelled = false;
    getProduct(params.id)
      .then((item) => { if (!cancelled) { setApiItem({ ...item, mine: item.source === 'user' }); setApiChecked(true); } })
      .catch(() => { if (!cancelled) setApiChecked(true); });
    getOffers().then((items) => { if (!cancelled) setApiOffers(dedupeOffers(items.filter((o) => o.productId === params.id))); }).catch(() => {});
    return () => { cancelled = true; };
  }, [params.id]);
  useEffect(() => {
    const update = () => setCartCount(store.getCartCount());
    update();
    window.addEventListener('brikflo:cart', update);
    return () => window.removeEventListener('brikflo:cart', update);
  }, []);
  const m = apiItem ?? initialItem ?? PRODUCTS.find((x) => x.id === params.id) ?? mine;
  const [offer, setOffer] = useState('');
  // Buyer name for the offer (F-G): the demo sign-in keeps no name, so
  // there is nothing to prefill from the session — the name typed here
  // is remembered on this device and prefilled next time.
  const [buyerName, setBuyerName] = useState(() => {
    try { return localStorage.getItem('brikflo-buyer-name') || ''; } catch { return ''; }
  });
  const [sent, setSent] = useState('');
  const [offerNote, setOfferNote] = useState('');
  const [offerError, setOfferError] = useState('');
  const [reported, setReported] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportError, setReportError] = useState('');
  const [reportNote, setReportNote] = useState('');
  const [addedToCart, setAddedToCart] = useState(false);
  if (!m && apiChecked && storeLoaded) notFound();
  if (!m || hidden) {
    if (hidden) notFound();
    return <div className="mx-auto max-w-7xl px-4 py-16 text-dim">Loading product…</div>;
  }
  const offersShown = dedupeOffers(apiOffers ?? myOffers);
  const hasMrp = m.mrp != null && m.mrp > m.price;
  const refreshOffers = async () => {
    setMyOffers(dedupeOffers(store.getOffers().filter((o) => o.productId === m.id)));
    const fresh = await getOffers().catch(() => null);
    if (fresh) setApiOffers(dedupeOffers(fresh.filter((o) => o.productId === m.id)));
  };
  const sendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfferError('');
    setOfferNote('');
    const amount = +offer;
    if (!(amount > 0)) { setOfferError('Enter an offer above ₹0.'); return; }
    if (!buyerName.trim()) { setOfferError('Enter your name so the seller knows who offered.'); return; }
    const payload = { productId: m.id, title: m.title, amount, seller: m.seller, date: new Date().toISOString().slice(0, 10), buyerName: buyerName.trim() };
    try { localStorage.setItem('brikflo-buyer-name', buyerName.trim()); } catch {}
    try {
      // Keep the minted API id on the local mirror row: without it the
      // optimistic row and the fetched row are indistinguishable and the
      // newest offer renders twice (F-K).
      const created = await postJson('/api/offers', payload);
      store.addOffer({ ...payload, id: created?.item?.id });
      setSent(offer);
    } catch (err) {
      if (err instanceof Error && err.message === 'offline') {
        store.addOffer(payload);
        setSent(offer);
        setOfferNote('Saved on this device (offline) — it will sync when the connection returns.');
      } else {
        setOfferError(err instanceof Error ? err.message : 'Could not send the offer.');
        return;
      }
    }
    await refreshOffers();
  };
  const sendReport = async () => {
    setReportError('');
    setReportNote('');
    const payload = { productId: m.id, title: m.title, reason: reportReason, date: new Date().toISOString().slice(0, 10) };
    try {
      await postJson('/api/reports', payload);
      store.addReport(payload);
      setReported(true);
    } catch (err) {
      if (err instanceof Error && err.message === 'offline') {
        store.addReport(payload);
        setReported(true);
        setReportNote('Saved on this device (offline).');
      } else {
        setReportError(err instanceof Error ? err.message : 'Could not send the report.');
      }
    }
  };
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/marketplace" className="text-sm font-bold text-dim hover:text-coral">← All products</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-2">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.img} alt={m.title} width={1200} height={900} fetchPriority="high" decoding="async" onError={(e) => { const t = e.currentTarget; if (t.src !== FALLBACK_IMG) t.src = FALLBACK_IMG; }} className="h-96 w-full rounded-3xl object-cover" />
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{m.category}</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{m.condition}</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{m.city}</span>
            {'mine' in m && m.mine && <span className="rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-brand">Your ad</span>}
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-bold">{m.title}</h1>
          <p className="mt-2 text-3xl font-bold text-brand">{inr(m.price)} {hasMrp && <span className="text-base font-normal text-faint line-through">{inr(m.mrp as number)}</span>}</p>
          {hasMrp && <p className="mt-1 text-sm text-green-700 font-semibold">You save {inr((m.mrp as number) - m.price)} ({Math.round((((m.mrp as number) - m.price) / (m.mrp as number)) * 100)}% off MRP)</p>}
          <p className="mt-4 leading-relaxed text-dim">{m.desc}</p>
          <div className="bf-card bf-lift mt-5 rounded-2xl p-5">
            <p className="font-semibold">Seller: {m.seller} {m.verified ? <span className="text-green-700">✓ Verified</span> : <span className="text-amber-600">Unverified</span>}</p>
            <p className="text-sm text-faint">{m.rating != null && m.rating > 0 ? `★ ${m.rating}` : 'No ratings yet'} · Usually responds within 1 hour</p>
            <div className="mt-4 flex gap-2">
              <Link href={`/chat?seller=${encodeURIComponent(m.seller)}`} className="flex-1 rounded-xl bg-coral py-2.5 text-center font-semibold text-white hover:bg-coral-dark">Chat with seller</Link>
              <button
                onClick={() => { store.addToCart(m.id, 1); setAddedToCart(true); }}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold hover:border-coral hover:text-coral"
              >
                {addedToCart ? '✓ Added to cart' : 'Add to cart'}
              </button>
            </div>
            {cartCount > 0 && <p className="mt-3 text-sm"><Link href="/marketplace/checkout" className="font-semibold text-brand hover:underline">View cart ({cartCount} item{cartCount !== 1 ? 's' : ''}) →</Link></p>}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="text-sm font-medium" htmlFor="report-reason">Report ad:</label>
              <select id="report-reason" value={reportReason} onChange={(e) => setReportReason(e.target.value)} className="rounded-lg border border-line px-3 py-2 text-sm">
                {REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}
              </select>
              {reported ? (
                <span className="bf-fade-up rounded-lg bg-green-50 px-4 py-2 text-sm font-semibold text-green-800">✓ Reported — our team will review it.{reportNote ? ` ${reportNote}` : ''}</span>
              ) : (
                <button onClick={sendReport} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold">Report ad</button>
              )}
            </div>
            {reportError && <p className="mt-2 text-sm text-red-700">{reportError}</p>}
          </div>
          <div className="bf-card bf-lift mt-5 rounded-2xl p-5">
            <h2 className="font-semibold">Make an offer</h2>
            <form className="mt-3 flex flex-col gap-2" onSubmit={sendOffer}>
              <input type="text" required value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="Your name" maxLength={200} className="w-full rounded-lg border border-line px-3 py-2 text-sm" aria-label="Your name" />
              <div className="flex gap-2">
                <input type="number" min={1} required value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="Your offer in ₹" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" aria-label="Offer amount" />
                <button className="rounded-xl bg-navy px-5 py-2 text-sm font-semibold text-white">Send offer</button>
              </div>
            </form>
            {offerError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{offerError}</p>}
            {sent && <p className="bf-fade-up mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">Offer of {inr(+sent)} sent to {m.seller}. They will reply in chat. It is saved in your dashboard.{offerNote ? ` ${offerNote}` : ''}</p>}
            {offersShown.length > 0 && (
              <div className="mt-3 space-y-2 text-sm">
                {offersShown.map((o) => {
                  const status = o.status || 'Sent';
                  return (
                    <p key={'id' in o ? (o as ApiOffer).id : o.productId + o.date} className="rounded-lg bg-bgsoft p-3 text-dim">
                      Your offer {inr(o.amount)} ({o.date}) — <strong className={status === 'Accepted' ? 'text-green-700' : status === 'Declined' ? 'text-red-600' : 'text-text'}>{status === 'Countered' ? `seller countered ${inr(o.counter || o.amount)}` : status}</strong>
                      {status === 'Countered' && (
                        <button onClick={async () => { if ('id' in o && o.id) { await patchOffer(o as ApiOffer, { status: 'Accepted', amount: o.counter || o.amount }); const fresh = await getOffers().catch(() => null); if (fresh) setApiOffers(fresh.filter((x) => x.productId === params.id)); } else { store.updateOffer(o.productId, o.date, { status: 'Accepted', amount: o.counter || o.amount }); setMyOffers(store.getOffers().filter((x) => x.productId === params.id)); } }} className="ml-2 rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white hover:bg-green-700">Accept {inr(o.counter || o.amount)}</button>
                      )}
                    </p>
                  );
                })}
              </div>
            )}
            <p className="mt-3 text-xs text-faint">Safety tip: meet in a public place, inspect the item, and never pay in advance.</p>
          </div>
        </div>
      </div>
      <div className="mt-10 max-w-3xl"><ReviewsSection itemId={m.id} itemType="product" seedCount={0} /></div>
    </div>
  );
}
