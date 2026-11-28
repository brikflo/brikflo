'use client';
import { useMemo, useState } from 'react';
import { PROPERTIES } from '@/lib/data';
import { PropertyCard } from '@/components/Cards';

export default function PropertiesPage() {
  const [q, setQ] = useState('');
  const [bhk, setBhk] = useState('All');
  const [budget, setBudget] = useState('All');
  const [furn, setFurn] = useState('All');
  const [postedBy, setPostedBy] = useState('All');
  const [reraOnly, setReraOnly] = useState(false);
  const [sort, setSort] = useState('popular');

  const list = useMemo(() => {
    let out = PROPERTIES.filter((p) => {
      if (q && !`${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (bhk !== 'All' && p.bhk !== +bhk) return false;
      if (furn !== 'All' && p.furnishing !== furn) return false;
      if (postedBy !== 'All' && p.postedBy !== postedBy) return false;
      if (reraOnly && !p.rera) return false;
      if (budget === 'Under 1 Cr' && p.price >= 10000000) return false;
      if (budget === '1–2 Cr' && (p.price < 10000000 || p.price > 20000000)) return false;
      if (budget === 'Above 2 Cr' && p.price <= 20000000) return false;
      return true;
    });
    if (sort === 'low') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'high') out = [...out].sort((a, b) => b.price - a.price);
    if (sort === 'popular') out = [...out].sort((a, b) => b.views - a.views);
    return out;
  }, [q, bhk, budget, furn, postedBy, reraOnly, sort]);

  const sel = 'rounded-lg border border-gray-200 px-3 py-2 text-sm';
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Properties</h1>
      <p className="mt-1 text-gray-600">Buy, rent, PG, plots and commercial — across India.</p>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search locality or city…" className="min-w-[220px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label="Search properties" />
        <select className={sel} value={bhk} onChange={(e) => setBhk(e.target.value)} aria-label="BHK"><option>All</option><option>1</option><option>2</option><option>3</option><option>4</option></select>
        <select className={sel} value={budget} onChange={(e) => setBudget(e.target.value)} aria-label="Budget"><option>All</option><option>Under 1 Cr</option><option>1–2 Cr</option><option>Above 2 Cr</option></select>
        <select className={sel} value={furn} onChange={(e) => setFurn(e.target.value)} aria-label="Furnishing"><option>All</option><option>Furnished</option><option>Semi-Furnished</option><option>Unfurnished</option></select>
        <select className={sel} value={postedBy} onChange={(e) => setPostedBy(e.target.value)} aria-label="Posted by"><option>All</option><option>Owner</option><option>Agent</option><option>Builder</option></select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={reraOnly} onChange={(e) => setReraOnly(e.target.checked)} className="accent-[#D92323]" /> RERA only</label>
        <select className={sel} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="popular">Most viewed</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      </div>
      <p className="mt-4 text-sm text-gray-500">{list.length} result{list.length !== 1 ? 's' : ''}</p>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => <PropertyCard key={p.id} p={p} />)}
      </div>
      {list.length === 0 && <p className="mt-8 rounded-xl bg-gray-50 p-8 text-center text-gray-600">No properties match these filters. Try clearing a filter.</p>}
    </div>
  );
}
