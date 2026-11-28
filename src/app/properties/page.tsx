'use client';
import { useEffect, useMemo, useState } from 'react';
import { PROPERTIES, type ListingType } from '@/lib/data';
import { PropertyCard } from '@/components/Cards';
import { store } from '@/lib/store';

const TYPES: ('All' | ListingType)[] = ['All', 'Buy', 'Rent', 'PG', 'Plot', 'Commercial'];

export default function PropertiesPage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  // Honour ?type= / ?q= / ?city= links (e.g. home "Rent / PG") once mounted.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
    const t = sp.get('type');
    if (t && (TYPES as string[]).includes(t)) setType(t as 'All' | ListingType);
  }, []);
  const [bhk, setBhk] = useState('All');
  const [budget, setBudget] = useState('All');
  const [furn, setFurn] = useState('All');
  const [postedBy, setPostedBy] = useState('All');
  const [reraOnly, setReraOnly] = useState(false);
  const [sort, setSort] = useState('popular');
  const [type, setType] = useState<'All' | ListingType>('All');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [savedSearches, setSavedSearches] = useState(() => store.getSavedSearches());
  const [savedMsg, setSavedMsg] = useState('');

  const list = useMemo(() => {
    let out = PROPERTIES.filter((p) => {
      if (q && !`${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (homeCity && p.city !== homeCity) return false;
      if (type !== 'All' && p.listingType !== type) return false;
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
  }, [q, homeCity, type, bhk, budget, furn, postedBy, reraOnly, sort]);

  const sel = 'rounded-lg border border-gray-200 px-3 py-2 text-sm';
  const saveSearch = () => {
    const parts = [type !== 'All' ? type : 'All types', q ? `"${q}"` : '', bhk !== 'All' ? `${bhk} BHK` : '', budget !== 'All' ? budget : ''].filter(Boolean).join(' · ');
    const href = `/properties?type=${type}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
    store.addSavedSearch({ label: parts || 'All properties', href });
    setSavedSearches(store.getSavedSearches());
    setSavedMsg('Search saved — find it below.');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Properties</h1>
      <p className="mt-1 text-gray-600">Buy, rent, PG, plots and commercial — across India.{homeCity ? ` Showing results for ${homeCity}.` : ''}</p>
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Listing type">
        {TYPES.map((t) => (
          <button key={t} onClick={() => setType(t)} aria-pressed={type === t} className={`rounded-full px-4 py-2 text-sm font-medium ${type === t ? 'bg-brand text-white' : 'bg-gray-100 hover:bg-gray-200'}`}>{t === 'All' ? 'All types' : t}</button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search locality or city…" className="min-w-[220px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label="Search properties" />
        <select className={sel} value={bhk} onChange={(e) => setBhk(e.target.value)} aria-label="BHK"><option>All</option><option>1</option><option>2</option><option>3</option><option>4</option></select>
        <select className={sel} value={budget} onChange={(e) => setBudget(e.target.value)} aria-label="Budget"><option>All</option><option>Under 1 Cr</option><option>1–2 Cr</option><option>Above 2 Cr</option></select>
        <select className={sel} value={furn} onChange={(e) => setFurn(e.target.value)} aria-label="Furnishing"><option>All</option><option>Furnished</option><option>Semi-Furnished</option><option>Unfurnished</option></select>
        <select className={sel} value={postedBy} onChange={(e) => setPostedBy(e.target.value)} aria-label="Posted by"><option>All</option><option>Owner</option><option>Agent</option><option>Builder</option></select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={reraOnly} onChange={(e) => setReraOnly(e.target.checked)} className="accent-[#D92323]" /> RERA only</label>
        <select className={sel} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="popular">Most viewed</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
        <button onClick={saveSearch} className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold hover:border-brand hover:text-brand">🔔 Save this search</button>
        <div className="flex rounded-lg border border-gray-200 text-sm" role="group" aria-label="View">
          <button onClick={() => setView('grid')} aria-pressed={view === 'grid'} className={`rounded-l-lg px-3 py-2 font-semibold ${view === 'grid' ? 'bg-ink text-white' : ''}`}>Grid</button>
          <button onClick={() => setView('list')} aria-pressed={view === 'list'} className={`rounded-r-lg px-3 py-2 font-semibold ${view === 'list' ? 'bg-ink text-white' : ''}`}>List</button>
        </div>
      </div>
      {savedMsg && <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">{savedMsg}</p>}
      {savedSearches.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-gray-500">Saved searches:</span>
          {savedSearches.map((s) => (
            <a key={s.href} href={s.href} className="rounded-full bg-brand-light px-3 py-1 font-medium text-brand hover:underline">{s.label}</a>
          ))}
        </div>
      )}
      <p className="mt-4 text-sm text-gray-500">{list.length} result{list.length !== 1 ? 's' : ''}</p>
      {view === 'grid' ? (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
      ) : (
        <div className="mt-4 space-y-3">
          {list.map((p) => (
            <a key={p.id} href={`/properties/${p.id}`} className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm hover:border-brand sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.img} alt={p.title} className="h-36 w-full rounded-xl object-cover sm:w-56" />
              <div className="flex-1">
                <p className="text-lg font-bold text-brand">{p.priceLabel} <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">{p.listingType}</span></p>
                <h3 className="mt-1 font-semibold">{p.title}</h3>
                <p className="text-sm text-gray-500">{p.locality}, {p.city} · {p.type}</p>
                <p className="mt-2 text-sm text-gray-600">{p.bhk ? `${p.bhk} BHK · ` : ''}{p.baths ? `${p.baths} Bath · ` : ''}{p.area.toLocaleString('en-IN')} sqft · {p.furnishing} · {p.postedBy}{p.rera ? ' · RERA' : ''}</p>
                <p className="mt-1 text-xs text-gray-500">★ {p.rating} · {p.views.toLocaleString('en-IN')} views</p>
              </div>
            </a>
          ))}
        </div>
      )}
      {list.length === 0 && <p className="mt-8 rounded-xl bg-gray-50 p-8 text-center text-gray-600">No properties match these filters. Try clearing a filter.</p>}
    </div>
  );
}


