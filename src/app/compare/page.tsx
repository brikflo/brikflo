'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, emi, inr, mergeLocalApproved, type Property } from '@/lib/data';
import { store } from '@/lib/store';
import { getProperties, markMine, type ApiProperty } from '@/lib/api';
import { useSaved } from '@/lib/saved';

export default function ComparePage() {
  const { saved } = useSaved();
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  useEffect(() => {
    setMyProps(store.getMyProperties());
    let cancelled = false;
    getProperties('?limit=200').then((items) => { if (!cancelled) setApiProps(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  // Pool is API properties first, seed fallback — not seed-only.
  const pool: (Property | ApiProperty)[] = useMemo(
    () => (apiProps ? mergeLocalApproved(markMine(apiProps), myProps) : [...myProps, ...PROPERTIES]),
    [apiProps, myProps],
  );
  const savedProps = pool.filter((p) => saved.includes(p.id));
  const comparePool = savedProps.length >= 2 ? savedProps : pool;
  const [aId, setAId] = useState(comparePool[0]?.id ?? '');
  const [bId, setBId] = useState(comparePool[1]?.id ?? '');
  const [cId, setCId] = useState(comparePool[2]?.id ?? '');
  // Keep the picks valid as the pool loads/changes; never compare a
  // property with itself.
  useEffect(() => {
    if (!comparePool.find((p) => p.id === aId)) setAId(comparePool[0]?.id ?? '');
  }, [comparePool, aId]);
  useEffect(() => {
    if (!comparePool.find((p) => p.id === bId) || aId === bId) {
      const other = comparePool.find((p) => p.id !== aId);
      if (other) setBId(other.id);
    }
  }, [aId, bId, comparePool]);
  useEffect(() => {
    if (!comparePool.find((p) => p.id === cId) || cId === aId || cId === bId) {
      const other = comparePool.find((p) => p.id !== aId && p.id !== bId);
      if (other) setCId(other.id);
    }
  }, [aId, bId, cId, comparePool]);
  const a = pool.find((p) => p.id === aId) || comparePool[0];
  const b = pool.find((p) => p.id === bId) || comparePool[1];
  const c = pool.find((p) => p.id === cId) || comparePool[2];
  const cols = [a, b, c].filter((p): p is NonNullable<typeof p> => Boolean(p));
  const emiFor = (p: (typeof PROPERTIES)[number]) =>
    p.listingType === 'Rent' || p.listingType === 'PG' ? `${p.priceLabel} (no EMI)` : `${inr(emi(Math.round(p.price * 0.8), 8.5, 20))}/mo`;
  const ratingOf = (p: (typeof PROPERTIES)[number]) => (p.rating != null ? `★ ${p.rating}` : 'Not rated yet');
  if (cols.length < 2) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-3xl font-bold">Compare Properties</h1>
        <p className="mt-1 text-dim">Loading properties…</p>
      </div>
    );
  }
  const rows: [string, (p: (typeof PROPERTIES)[number]) => string][] = [
    ['Price', (p) => p.priceLabel],
    ['Listing type', (p) => p.listingType],
    ['BHK / Bath', (p) => `${p.bhk} / ${p.baths}`],
    ['Area', (p) => `${p.area.toLocaleString('en-IN')} sqft`],
    ['Furnishing', (p) => p.furnishing],
    ['Posted by', (p) => p.postedBy],
    ['RERA', (p) => (p.rera ? 'Yes' : 'No')],
    ['Rating', (p) => ratingOf(p)],
    ['EMI (20% down, 8.5%, 20y)', (p) => emiFor(p)],
  ];
  const sel = 'w-full rounded-lg border border-line px-3 py-2 text-sm';
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">Compare Properties</h1>
      <p className="mt-1 text-dim">{savedProps.length >= 2 ? 'Comparing your saved properties — pick any three below.' : 'Save properties with the ♡ button and they will appear here to compare. Showing three popular listings for now.'}</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="bf-card bf-lift rounded-2xl p-4"><label className="text-sm font-medium" htmlFor="cmp-a">First property</label><select id="cmp-a" value={aId} onChange={(e) => setAId(e.target.value)} className={`${sel} mt-1`}>{comparePool.map((p) => <option key={p.id} value={p.id}>{p.title} — {p.priceLabel}</option>)}</select></div>
        <div className="bf-card bf-lift rounded-2xl p-4"><label className="text-sm font-medium" htmlFor="cmp-b">Second property</label><select id="cmp-b" value={bId} onChange={(e) => setBId(e.target.value)} className={`${sel} mt-1`}>{comparePool.filter((p) => p.id !== aId).map((p) => <option key={p.id} value={p.id}>{p.title} — {p.priceLabel}</option>)}</select></div>
        <div className="bf-card bf-lift rounded-2xl p-4"><label className="text-sm font-medium" htmlFor="cmp-c">Third property</label><select id="cmp-c" value={cId} onChange={(e) => setCId(e.target.value)} className={`${sel} mt-1`}>{comparePool.filter((p) => p.id !== aId && p.id !== bId).map((p) => <option key={p.id} value={p.id}>{p.title} — {p.priceLabel}</option>)}</select></div>
      </div>
      <div className="bf-card mt-6 overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="bg-bgsoft"><th className="p-4 text-left"></th>{cols.map((p) => <th key={p.id} className="p-4 text-left"><Link href={`/properties/${p.id}`} className="font-semibold text-brand hover:underline">{p.title}</Link><p className="font-normal text-faint">{p.locality}, {p.city}</p></th>)}</tr></thead>
          <tbody>{rows.map(([label, fn]) => (<tr key={label} className="border-t border-line"><td className="p-4 font-medium text-faint">{label}</td>{cols.map((p) => <td key={p.id} className="p-4">{fn(p)}</td>)}</tr>))}</tbody>
        </table>
      </div>
      <p className="mt-4"><Link href="/wishlist" className="font-semibold text-brand hover:underline">← Back to wishlist</Link></p>
    </div>
  );
}
