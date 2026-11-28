'use client';
import { useEffect, useMemo, useState } from 'react';
import { PRODUCTS, CATEGORIES } from '@/lib/data';
import { ProductCard } from '@/components/Cards';
import { store } from '@/lib/store';

export default function MarketplacePage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
  }, []);
  const [cat, setCat] = useState('All');
  const [cond, setCond] = useState('All');
  const [sort, setSort] = useState('popular');
  const [mine] = useState(() => store.getListings());
  const all = useMemo(() => [...mine, ...PRODUCTS], [mine]);
  const list = useMemo(() => {
    let out = all.filter((m) => {
      if (q && !`${m.title} ${m.category} ${m.city}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (homeCity && m.city !== homeCity) return false;
      if (cat !== 'All' && m.category !== cat) return false;
      if (cond !== 'All' && m.condition !== cond) return false;
      return true;
    });
    if (sort === 'low') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'high') out = [...out].sort((a, b) => b.price - a.price);
    return out;
  }, [q, homeCity, cat, cond, sort, all]);
  const sel = 'rounded-lg border border-gray-200 px-3 py-2 text-sm';
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Marketplace</h1>
      <p className="mt-1 text-gray-600">New and used products, verified sellers, safe deals.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {['All', ...CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`rounded-full px-4 py-2 text-sm font-medium ${cat === c ? 'bg-ink text-white' : 'bg-gray-100 hover:bg-gray-200'}`}>{c}</button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" className="min-w-[220px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label="Search products" />
        <select className={sel} value={cond} onChange={(e) => setCond(e.target.value)} aria-label="Condition"><option>All</option><option>New</option><option>Used — Like New</option><option>Used — Good</option></select>
        <select className={sel} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="popular">Most popular</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      </div>
      <p className="mt-4 text-sm text-gray-500">{list.length} results{mine.length > 0 ? ` — including ${mine.length} ad${mine.length !== 1 ? 's' : ''} you posted (saved on this device)` : ''}</p>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((m) => <ProductCard key={m.id} m={m} />)}</div>
      {list.length === 0 && <p className="mt-8 rounded-xl bg-gray-50 p-8 text-center text-gray-600">No products match. Try another search.</p>}
    </div>
  );
}


