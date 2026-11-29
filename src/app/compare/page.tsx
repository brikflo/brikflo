'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, emi, inr } from '@/lib/data';
import { useSaved } from '@/lib/saved';

export default function ComparePage() {
  const { saved } = useSaved();
  const savedProps = PROPERTIES.filter((p) => saved.includes(p.id));
  const pool = savedProps.length >= 2 ? savedProps : PROPERTIES;
  const [aId, setAId] = useState(pool[0].id);
  const [bId, setBId] = useState(pool[1].id);
  // Never compare a property with itself; keep the second pick valid as the pool changes.
  useEffect(() => {
    if (aId === bId) {
      const other = pool.find((p) => p.id !== aId);
      if (other) setBId(other.id);
    }
  }, [aId, bId, pool]);
  const a = PROPERTIES.find((p) => p.id === aId) || pool[0];
  const b = PROPERTIES.find((p) => p.id === bId) || pool[1];
  const emiFor = (p: (typeof PROPERTIES)[number]) =>
    p.listingType === 'Rent' || p.listingType === 'PG' ? `${p.priceLabel} (no EMI)` : `${inr(emi(Math.round(p.price * 0.8), 8.5, 20))}/mo`;
  const rows: [string, string, string][] = [
    ['Price', a.priceLabel, b.priceLabel],
    ['Listing type', a.listingType, b.listingType],
    ['BHK / Bath', `${a.bhk} / ${a.baths}`, `${b.bhk} / ${b.baths}`],
    ['Area', `${a.area.toLocaleString('en-IN')} sqft`, `${b.area.toLocaleString('en-IN')} sqft`],
    ['Furnishing', a.furnishing, b.furnishing],
    ['Posted by', a.postedBy, b.postedBy],
    ['RERA', a.rera ? 'Yes' : 'No', b.rera ? 'Yes' : 'No'],
    ['Rating', `★ ${a.rating}`, `★ ${b.rating}`],
    ['EMI (20% down, 8.5%, 20y)', emiFor(a), emiFor(b)],
  ];
  const sel = 'w-full rounded-lg border border-line px-3 py-2 text-sm';
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">Compare Properties</h1>
      <p className="mt-1 text-dim">{savedProps.length >= 2 ? 'Comparing your saved properties — pick any two below.' : 'Save properties with the ♡ button and they will appear here to compare. Showing two popular listings for now.'}</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div><label className="text-sm font-medium" htmlFor="cmp-a">First property</label><select id="cmp-a" value={aId} onChange={(e) => setAId(e.target.value)} className={`${sel} mt-1`}>{pool.map((p) => <option key={p.id} value={p.id}>{p.title} — {p.priceLabel}</option>)}</select></div>
        <div><label className="text-sm font-medium" htmlFor="cmp-b">Second property</label><select id="cmp-b" value={bId} onChange={(e) => setBId(e.target.value)} className={`${sel} mt-1`}>{pool.filter((p) => p.id !== aId).map((p) => <option key={p.id} value={p.id}>{p.title} — {p.priceLabel}</option>)}</select></div>
      </div>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="bg-bgsoft"><th className="p-4 text-left"></th><th className="p-4 text-left"><Link href={`/properties/${a.id}`} className="font-semibold text-brand hover:underline">{a.title}</Link><p className="font-normal text-faint">{a.locality}, {a.city}</p></th><th className="p-4 text-left"><Link href={`/properties/${b.id}`} className="font-semibold text-brand hover:underline">{b.title}</Link><p className="font-normal text-faint">{b.locality}, {b.city}</p></th></tr></thead>
          <tbody>{rows.map(([label, x, y]) => (<tr key={label} className="border-t border-line"><td className="p-4 font-medium text-faint">{label}</td><td className="p-4">{x}</td><td className="p-4">{y}</td></tr>))}</tbody>
        </table>
      </div>
      <p className="mt-4"><Link href="/wishlist" className="font-semibold text-brand hover:underline">← Back to wishlist</Link></p>
    </div>
  );
}
