'use client';
import { useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { PRODUCTS, inr } from '@/lib/data';
import { store } from '@/lib/store';

export default function ProductDetail({ params }: { params: { id: string } }) {
  const m = PRODUCTS.find((x) => x.id === params.id) || store.getListings().find((x) => x.id === params.id);
  const [offer, setOffer] = useState('');
  const [sent, setSent] = useState('');
  const [reported, setReported] = useState(false);
  const [myOffers] = useState(() => store.getOffers().filter((o) => o.productId === params.id));
  if (!m) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/marketplace" className="text-sm font-medium text-brand hover:underline">← All products</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-2">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.img} alt={m.title} className="h-96 w-full rounded-2xl object-cover" />
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{m.category}</span>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{m.condition}</span>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{m.city}</span>
            {'mine' in m && m.mine && <span className="rounded-full bg-brand-light px-3 py-1 text-sm font-semibold text-brand">Your ad</span>}
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-bold">{m.title}</h1>
          <p className="mt-2 text-3xl font-bold text-brand">{inr(m.price)} <span className="text-base font-normal text-gray-400 line-through">{inr(m.mrp)}</span></p>
          <p className="mt-1 text-sm text-green-700 font-semibold">You save {inr(m.mrp - m.price)} ({Math.round(((m.mrp - m.price) / m.mrp) * 100)}% off MRP)</p>
          <p className="mt-4 leading-relaxed text-gray-700">{m.desc}</p>
          <div className="mt-5 rounded-2xl border border-gray-100 p-5">
            <p className="font-semibold">Seller: {m.seller} {m.verified ? <span className="text-green-700">✓ Verified</span> : <span className="text-amber-600">Unverified</span>}</p>
            <p className="text-sm text-gray-500">★ {m.rating} · Usually responds within 1 hour</p>
            <div className="mt-4 flex gap-2">
              <Link href="/chat" className="flex-1 rounded-lg bg-brand py-2.5 text-center font-semibold text-white hover:bg-brand-dark">Chat with seller</Link>
              {reported ? (
                <span className="rounded-lg bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-800">✓ Reported — our team will review it.</span>
              ) : (
                <button onClick={() => setReported(true)} className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold">Report ad</button>
              )}
            </div>
          </div>
          <div className="mt-5 rounded-2xl border border-gray-100 p-5">
            <h2 className="font-semibold">Make an offer</h2>
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!offer) return; store.addOffer({ productId: m.id, title: m.title, amount: +offer, seller: m.seller, date: new Date().toISOString().slice(0, 10) }); setSent(offer); }}>
              <input type="number" required value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="Your offer in ₹" className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label="Offer amount" />
              <button className="rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-white">Send offer</button>
            </form>
            {sent && <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">Offer of {inr(+sent)} sent to {m.seller} (demo). They will reply in chat. It is saved in your dashboard.</p>}
            {myOffers.length > 0 && <p className="mt-3 text-sm text-gray-600">Your earlier offers on this item: {myOffers.map((o) => inr(o.amount)).join(', ')}</p>}
            <p className="mt-3 text-xs text-gray-500">Safety tip: meet in a public place, inspect the item, and never pay in advance.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
