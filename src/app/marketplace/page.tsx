'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PRODUCTS, CATEGORIES } from '@/lib/data';
import { ProductCard } from '@/components/Cards';
import { store } from '@/lib/store';
import { getProducts, mergeLocal, markMine, type ApiProduct } from '@/lib/api';
import { useMounted } from '@/lib/useMounted';

export default function MarketplacePage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
    const c = sp.get('cat');
    if (c && CATEGORIES.includes(c)) setCat(c);
    const mx = sp.get('max');
    if (mx && /^\d+$/.test(mx)) setMaxPrice(+mx);
  }, []);
  const [cat, setCat] = useState('All');
  const [cond, setCond] = useState('All');
  const [sort, setSort] = useState('popular');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [mine, setMine] = useState<ReturnType<typeof store.getListings>>([]);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const mounted = useMounted();
  useEffect(() => { setMine(store.getListings()); }, [mounted]);
  // API is the source of truth; seed data is the offline fallback.
  useEffect(() => {
    let cancelled = false;
    getProducts().then((items) => { if (!cancelled) setApiProds(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const all = useMemo(() => mergeLocal(markMine(apiProds ?? PRODUCTS), mine), [mine, apiProds]);
  const list = useMemo(() => {
    let out = all.filter((m) => {
      if (mounted && store.isHidden('product', m.id)) return false;
      if (q && !`${m.title} ${m.category} ${m.city}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (homeCity && m.city !== homeCity) return false;
      if (cat !== 'All' && m.category !== cat) return false;
      if (cond !== 'All' && m.condition !== cond) return false;
      if (maxPrice !== null && m.price > maxPrice) return false;
      return true;
    });
    if (sort === 'low') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'high') out = [...out].sort((a, b) => b.price - a.price);
    return out;
  }, [q, homeCity, cat, cond, sort, all, maxPrice, mounted]);
  const sel = 'rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Marketplace</h1>
      <p className="mt-1 text-[15px] text-dim">New and used products, verified sellers, safe deals.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {['All', ...CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${cat === c ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2'}`}>{c}</button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" className="min-w-[220px] flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Search products" />
        <select className={sel} value={cond} onChange={(e) => setCond(e.target.value)} aria-label="Condition"><option>All</option><option>New</option><option>Used — Like New</option><option>Used — Good</option></select>
        <select className={sel} value={maxPrice === null ? 'Any' : String(maxPrice)} onChange={(e) => setMaxPrice(e.target.value === 'Any' ? null : +e.target.value)} aria-label="Maximum price">
          <option value="Any">Any price</option><option value="5000">Under ₹5,000</option><option value="25000">Under ₹25,000</option><option value="100000">Under ₹1,00,000</option><option value="500000">Under ₹5,00,000</option>
        </select>
        <select className={sel} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="popular">Most popular</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      </div>
      <p className="mt-4 text-sm text-dim">{list.length} results{mine.length > 0 ? ` — including ${mine.length} ad${mine.length !== 1 ? 's' : ''} you posted` : ''}</p>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((m) => <ProductCard key={m.id} m={m} className="w-full" />)}</div>
      {list.length === 0 && <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">No products match. Try another search.</p>}
    </div>
  );
}
