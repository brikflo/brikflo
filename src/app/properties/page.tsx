'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, CITIES, mergeLocalApproved, type ListingType } from '@/lib/data';
import { PropertyCard } from '@/components/Cards';
import { store } from '@/lib/store';
import { getProperties, markMine, type ApiProperty } from '@/lib/api';
import { useMounted } from '@/lib/useMounted';

const TYPES: ('All' | ListingType)[] = ['All', 'Buy', 'Rent', 'PG', 'Plot', 'Commercial'];
const BUDGETS = ['All', 'Under 50L', '50L–1 Cr', 'Under 1 Cr', '1–2 Cr', 'Above 2 Cr'];
const PAGE_SIZE = 12;

export default function PropertiesPage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
    const t = sp.get('type');
    if (t && (TYPES as string[]).includes(t)) setType(t as 'All' | ListingType);
    const b = sp.get('budget');
    if (b && BUDGETS.includes(b)) setBudget(b);
    const bh = sp.get('bhk');
    if (bh && ['1', '2', '3', '4', '5+'].includes(bh)) setBhk(bh);
    const f = sp.get('furnishing');
    if (f && ['Furnished', 'Semi-Furnished', 'Unfurnished'].includes(f)) setFurn(f);
    if (sp.get('rera') === '1') setReraOnly(true);
    setSavedSearches(store.getSavedSearches());
  }, []);
  const [bhk, setBhk] = useState('All');
  const [budget, setBudget] = useState('All');
  const [furn, setFurn] = useState('All');
  const [postedBy, setPostedBy] = useState('All');
  const [reraOnly, setReraOnly] = useState(false);
  const [sort, setSort] = useState('popular');
  const [type, setType] = useState<'All' | ListingType>('All');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [savedSearches, setSavedSearches] = useState<{ label: string; href: string }[]>([]);
  const [savedMsg, setSavedMsg] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [page, setPage] = useState(1);
  const mounted = useMounted();
  useEffect(() => { setMyProps(store.getMyProperties()); }, [mounted]);
  // API is the source of truth; seed data is the offline fallback. Local
  // mirror items only surface when the API knows them (approved) — see
  // mergeLocalApproved — so pending posts stay off public lists.
  useEffect(() => {
    let cancelled = false;
    getProperties('?limit=200').then((items) => { if (!cancelled) setApiProps(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const ALL = useMemo(() => (apiProps ? mergeLocalApproved(markMine(apiProps), myProps) : [...myProps, ...PROPERTIES]), [myProps, apiProps]);

  const list = useMemo(() => {
    let out = ALL.filter((p) => {
      if (mounted && store.isHidden('property', p.id)) return false;
      if (q && !`${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (homeCity && p.city !== homeCity) return false;
      if (type !== 'All' && p.listingType !== type) return false;
      if (bhk !== 'All' && (bhk === '5+' ? p.bhk < 5 : p.bhk !== +bhk)) return false;
      if (furn !== 'All' && p.furnishing !== furn) return false;
      if (postedBy !== 'All' && p.postedBy !== postedBy) return false;
      if (reraOnly && !p.rera) return false;
      if (budget === 'Under 50L' && p.price >= 5000000) return false;
      if (budget === '50L–1 Cr' && (p.price < 5000000 || p.price >= 10000000)) return false;
      if (budget === 'Under 1 Cr' && p.price >= 10000000) return false;
      if (budget === '1–2 Cr' && (p.price < 10000000 || p.price > 20000000)) return false;
      if (budget === 'Above 2 Cr' && p.price <= 20000000) return false;
      return true;
    });
    if (sort === 'low') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'high') out = [...out].sort((a, b) => b.price - a.price);
    if (sort === 'popular') out = [...out].sort((a, b) => b.views - a.views);
    return out;
  }, [q, homeCity, type, bhk, budget, furn, postedBy, reraOnly, sort, mounted, ALL]);

  // Back to page 1 whenever the filters change.
  useEffect(() => { setPage(1); }, [q, homeCity, type, bhk, budget, furn, postedBy, reraOnly, sort]);
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount);
  const pageItems = list.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);

  const sel = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
  const saveSearch = () => {
    const parts = [type !== 'All' ? type : 'All types', homeCity || '', q ? `"${q}"` : '', bhk !== 'All' ? `${bhk} BHK` : '', budget !== 'All' ? budget : '', furn !== 'All' ? furn : '', reraOnly ? 'RERA only' : ''].filter(Boolean).join(' · ');
    const sp = new URLSearchParams();
    if (type !== 'All') sp.set('type', type);
    if (q) sp.set('q', q);
    if (homeCity) sp.set('city', homeCity);
    if (budget !== 'All') sp.set('budget', budget);
    if (bhk !== 'All') sp.set('bhk', bhk);
    if (furn !== 'All') sp.set('furnishing', furn);
    if (reraOnly) sp.set('rera', '1');
    const href = `/properties?${sp.toString()}`;
    store.addSavedSearch({ label: parts || 'All properties', href });
    setSavedSearches(store.getSavedSearches());
    setSavedMsg('Search saved — find it below.');
  };

  const filters = (
    <div className="space-y-4">
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-q">Search</label>
        <input id="f-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search locality or city…" className={sel} />
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-city">City</label>
        <select id="f-city" className={sel} value={homeCity} onChange={(e) => setHomeCity(e.target.value)}><option value="">All cities</option>{CITIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-bhk">BHK</label>
        <select id="f-bhk" className={sel} value={bhk} onChange={(e) => setBhk(e.target.value)}><option>All</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5+</option></select>
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-budget">Budget</label>
        <select id="f-budget" className={sel} value={budget} onChange={(e) => setBudget(e.target.value)}>{BUDGETS.map((b) => <option key={b}>{b}</option>)}</select>
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-furn">Furnishing</label>
        <select id="f-furn" className={sel} value={furn} onChange={(e) => setFurn(e.target.value)}><option>All</option><option>Furnished</option><option>Semi-Furnished</option><option>Unfurnished</option></select>
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-by">Posted by</label>
        <select id="f-by" className={sel} value={postedBy} onChange={(e) => setPostedBy(e.target.value)}><option>All</option><option>Owner</option><option>Agent</option><option>Builder</option></select>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium text-text"><input type="checkbox" checked={reraOnly} onChange={(e) => setReraOnly(e.target.checked)} className="h-4 w-4 accent-[#D92323]" /> RERA only</label>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-sort">Sort by</label>
        <select id="f-sort" className={sel} value={sort} onChange={(e) => setSort(e.target.value)}><option value="popular">Most viewed</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      </div>
      <button onClick={saveSearch} className="w-full rounded-xl border border-line px-3 py-2.5 text-sm font-bold text-text hover:border-coral hover:text-coral">🔔 Save this search</button>
      {savedMsg && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{savedMsg}</p>}
    </div>
  );

  const pager = pageCount > 1 && (
    <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
      <button disabled={pageSafe === 1} onClick={() => setPage(pageSafe - 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">← Prev</button>
      {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
        <button key={n} onClick={() => setPage(n)} aria-current={pageSafe === n ? 'page' : undefined} className={`rounded-xl px-3.5 py-2 text-sm font-bold ${pageSafe === n ? 'bg-navy text-white' : 'border border-line bg-white text-dim hover:text-text'}`}>{n}</button>
      ))}
      <button disabled={pageSafe === pageCount} onClick={() => setPage(pageSafe + 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">Next →</button>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Properties in India</h1>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-dim">Buy, rent, PG, plots and commercial — across India.{homeCity ? ` Showing results for ${homeCity}.` : ''}</p>
        <Link href="/properties/post" className="bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white">+ Post a property — FREE</Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Listing type">
        {TYPES.map((t) => (
          <button key={t} onClick={() => setType(t)} aria-pressed={type === t} className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${type === t ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2'}`}>{t === 'All' ? 'All types' : t}</button>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-5 lg:flex-row">
        <button onClick={() => setShowFilters((v) => !v)} className="rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold text-text lg:hidden" aria-expanded={showFilters}>
          {showFilters ? 'Hide filters ✕' : `Show filters (${list.length} results)`}
        </button>
        <aside className={`bf-card shrink-0 rounded-2xl p-4 lg:sticky lg:top-24 lg:block lg:h-fit lg:w-[260px] ${showFilters ? 'block' : 'hidden'}`}>{filters}</aside>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-dim">{list.length} result{list.length !== 1 ? 's' : ''}{pageCount > 1 ? ` · page ${pageSafe} of ${pageCount}` : ''}</p>
            <div className="flex rounded-xl border border-line bg-white text-sm" role="group" aria-label="View">
              {(['grid', 'list'] as const).map((v) => (
                <button key={v} onClick={() => setView(v)} aria-pressed={view === v} className={`px-3.5 py-2 font-bold capitalize ${view === v ? 'bg-navy text-white first:rounded-l-xl last:rounded-r-xl' : 'text-dim hover:text-text'}`}>{v}</button>
              ))}
            </div>
          </div>

          {savedSearches.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-dim">Saved searches:</span>
              {savedSearches.map((s) => (
                <a key={s.href} href={s.href} className="rounded-full bg-coral/10 px-3 py-1 font-medium text-coral hover:underline">{s.label}</a>
              ))}
            </div>
          )}

          {view === 'grid' && (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{pageItems.map((p) => <PropertyCard key={p.id} p={p} className="w-full" />)}</div>
          )}
          {view === 'list' && (
            <div className="mt-4 space-y-3">
              {pageItems.map((p) => (
                <a key={p.id} href={`/properties/${p.id}`} className="bf-card flex flex-col gap-4 p-4 transition hover:shadow-lift sm:flex-row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.img} alt={p.title} className="h-36 w-full rounded-xl object-cover sm:w-56" />
                  <div className="flex-1">
                    <p className="font-display text-lg font-extrabold text-coral">{p.priceLabel} <span className="ml-2 rounded-full bg-surface2 px-2 py-0.5 text-xs font-semibold text-dim">{p.listingType}</span></p>
                    <h3 className="mt-1 font-semibold text-text">{p.title}</h3>
                    <p className="text-sm text-dim">{p.locality}, {p.city} · {p.type}</p>
                    <p className="mt-2 text-sm text-dim">{p.bhk ? `${p.bhk} BHK · ` : ''}{p.baths ? `${p.baths} Bath · ` : ''}{p.area.toLocaleString('en-IN')} sqft · {p.furnishing} · {p.postedBy}{p.rera ? ' · RERA' : ''}</p>
                    <p className="mt-1 text-xs text-faint">{p.rating != null ? `★ ${p.rating} · ` : ''}{p.views.toLocaleString('en-IN')} views</p>
                  </div>
                </a>
              ))}
            </div>
          )}
          {pager}
          {list.length === 0 && <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">No properties match these filters. Try clearing a filter.</p>}
        </div>
      </div>
    </div>
  );
}
