'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { PRODUCTS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import { getProduct, getOffers, submitOffer, submitReport, patchOffer, type ApiProduct, type ApiOffer } from '@/lib/api';
import ReviewsSection from '@/components/Reviews';

export default function ProductDetail({ params }: { params: { id: string } }) {
  const [mine, setMine] = useState<ReturnType<typeof store.getListings>[number] | undefined>(undefined);
  const [hidden, setHidden] = useState(false);
  const [myOffers, setMyOffers] = useState<ReturnType<typeof store.getOffers>>([]);
  const [apiItem, setApiItem] = useState<ApiProduct | null>(null);
  const [apiOffers, setApiOffers] = useState<ApiOffer[] | null>(null);
  const [apiChecked, setApiChecked] = useState(false);
  const [storeLoaded, setStoreLoaded] = useState(false);
  // API is the source of truth; seed data + local store are the offline fallback.
  useEffect(() => {
    setMine(store.getListings().find((x) => x.id === params.id));
    setHidden(store.isHidden('product', params.id));
    setMyOffers(store.getOffers().filter((o) => o.productId === params.id));
    setStoreLoaded(true);
    let cancelled = false;
    getProduct(params.id)
      .then((item) => { if (!cancelled) { setApiItem({ ...item, mine: item.source === 'user' }); setApiChecked(true); } })
      .catch(() => { if (!cancelled) setApiChecked(true); });
    getOffers().then((items) => { if (!cancelled) setApiOffers(items.filter((o) => o.productId === params.id)); }).catch(() => {});
    return () => { cancelled = true; };
  }, [params.id]);
  const m = apiItem ?? PRODUCTS.find((x) => x.id === params.id) ?? mine;
  const [offer, setOffer] = useState('');
  const [sent, setSent] = useState('');
  const [reported, setReported] = useState(false);
  if (!m && apiChecked && storeLoaded) notFound();
  if (!m || hidden) {
    if (hidden) notFound();
    return <div className="mx-auto max-w-7xl px-4 py-16 text-dim">Loading product…</div>;
  }
  const offersShown = apiOffers ?? myOffers;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/marketplace" className="text-sm font-bold text-dim hover:text-coral">← All products</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-2">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.img} alt={m.title} className="h-96 w-full rounded-3xl object-cover" />
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{m.category}</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{m.condition}</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{m.city}</span>
            {'mine' in m && m.mine && <span className="rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-brand">Your ad</span>}
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-bold">{m.title}</h1>
          <p className="mt-2 text-3xl font-bold text-brand">{inr(m.price)} <span className="text-base font-normal text-faint line-through">{inr(m.mrp)}</span></p>
          <p className="mt-1 text-sm text-green-700 font-semibold">You save {inr(m.mrp - m.price)} ({Math.round(((m.mrp - m.price) / m.mrp) * 100)}% off MRP)</p>
          <p className="mt-4 leading-relaxed text-dim">{m.desc}</p>
          <div className="mt-5 rounded-2xl border border-line p-5">
            <p className="font-semibold">Seller: {m.seller} {m.verified ? <span className="text-green-700">✓ Verified</span> : <span className="text-amber-600">Unverified</span>}</p>
            <p className="text-sm text-faint">★ {m.rating} · Usually responds within 1 hour</p>
            <div className="mt-4 flex gap-2">
              <Link href={`/chat?seller=${encodeURIComponent(m.seller)}`} className="flex-1 rounded-xl bg-coral py-2.5 text-center font-semibold text-white hover:bg-coral-dark">Chat with seller</Link>
              {reported ? (
                <span className="bf-fade-up rounded-lg bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-800">✓ Reported — our team will review it.</span>
              ) : (
                <button onClick={async () => { await submitReport({ productId: m.id, title: m.title, reason: 'Reported by a visitor', date: new Date().toISOString().slice(0, 10) }); setReported(true); }} className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Report ad</button>
              )}
            </div>
          </div>
          <div className="mt-5 rounded-2xl border border-line p-5">
            <h2 className="font-semibold">Make an offer</h2>
            <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!offer) return; await submitOffer({ productId: m.id, title: m.title, amount: +offer, seller: m.seller, date: new Date().toISOString().slice(0, 10) }); setSent(offer); setMyOffers(store.getOffers().filter((o) => o.productId === m.id)); const fresh = await getOffers().catch(() => null); if (fresh) setApiOffers(fresh.filter((o) => o.productId === m.id)); }}>
              <input type="number" required value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="Your offer in ₹" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" aria-label="Offer amount" />
              <button className="rounded-xl bg-navy px-5 py-2 text-sm font-semibold text-white">Send offer</button>
            </form>
            {sent && <p className="bf-fade-up mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">Offer of {inr(+sent)} sent to {m.seller}. They will reply in chat. It is saved in your dashboard.</p>}
            {offersShown.length > 0 && (
              <div className="mt-3 space-y-2 text-sm">
                {offersShown.map((o) => {
                  const status = o.status || 'Sent';
                  return (
                    <p key={o.productId + o.date} className="rounded-lg bg-bgsoft p-3 text-dim">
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
