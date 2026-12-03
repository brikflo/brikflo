'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, CITIES, mergeLocalApproved, type ListingType } from '@/lib/data';
import { PropertyCard } from '@/components/Cards';
import PropertyMap from '@/components/PropertyMap';
import { store } from '@/lib/store';
import { getProperties, markMine, type ApiProperty } from '@/lib/api';
import { useMounted } from '@/lib/useMounted';
import { PullToRefresh } from '@/components/Motion';

const TYPES: ('All' | ListingType)[] = ['All', 'Buy', 'Rent', 'PG', 'Plot', 'Commercial'];
const BUDGETS = ['All', 'Under 50L', '50L–1 Cr', 'Under 1 Cr', '1–2 Cr', 'Above 2 Cr'];
// Monthly-rent budgets (₹/month) — used when the Rent or PG tab is active, so
// renters filter on monthly rent instead of sale prices in lakh/crore.
const RENT_BUDGETS = ['All', 'Under ₹10k/mo', '₹10–25k/mo', '₹25–50k/mo', '₹50k–1L/mo', 'Above ₹1L/mo'];
const FACINGS = ['East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West'];
const PAGE_SIZE = 12;

export default function PropertiesPage({ initialProps }: { initialProps?: ApiProperty[] | null }) {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
    const t = sp.get('type');
    if (t && (TYPES as string[]).includes(t)) setType(t as 'All' | ListingType);
    const b = sp.get('budget');
    if (b && [...BUDGETS, ...RENT_BUDGETS].includes(b)) setBudget(b);
    const bh = sp.get('bhk');
    if (bh && ['1', '2', '3', '4', '5+'].includes(bh)) setBhk(bh);
    const f = sp.get('furnishing');
    if (f && ['Furnished', 'Semi-Furnished', 'Unfurnished'].includes(f)) setFurn(f);
    if (sp.get('rera') === '1') setReraOnly(true);
    // minBudget/maxBudget are raw rupees in the URL. In rent mode they are a
    // monthly rent; otherwise they convert to lakh for the sale inputs.
    const urlRent = t === 'Rent' || t === 'PG';
    const mn = sp.get('minBudget');
    if (mn && /^\d+$/.test(mn)) { if (urlRent) setMinRent(mn); else setMinBudgetLakh(String(Math.round(+mn / 100000))); }
    const mx = sp.get('maxBudget');
    if (mx && /^\d+$/.test(mx)) { if (urlRent) setMaxRent(mx); else setMaxBudgetLakh(String(Math.round(+mx / 100000))); }
    const ps = sp.get('postedSince');
    if (ps && ['24h', '7d', '30d'].includes(ps)) setPostedSince(ps);
    const s = sp.get('sort');
    if (s && ['popular', 'low', 'high', 'newest', 'pricePerSqft'].includes(s)) setSort(s);
    if (sp.get('newProjects') === '1') setNewProjects(true);
    const by = sp.get('by');
    if (by && ['Owner', 'Agent', 'Builder'].includes(by)) setPostedBy(by);
    setSavedSearches(store.getSavedSearches());
  }, []);
  const [bhk, setBhk] = useState('All');
  const [budget, setBudget] = useState('All');
  const [minBudgetLakh, setMinBudgetLakh] = useState('');
  const [maxBudgetLakh, setMaxBudgetLakh] = useState('');
  const [minRent, setMinRent] = useState('');
  const [maxRent, setMaxRent] = useState('');
  const [minArea, setMinArea] = useState('');
  const [maxArea, setMaxArea] = useState('');
  const [minBaths, setMinBaths] = useState('Any');
  const [amenities, setAmenities] = useState<string[]>([]);
  const [possession, setPossession] = useState('All');
  const [postedSince, setPostedSince] = useState('All');
  const [facing, setFacing] = useState('All');
  const [floor, setFloor] = useState('');
  const [newProjects, setNewProjects] = useState(false);
  const [furn, setFurn] = useState('All');
  const [postedBy, setPostedBy] = useState('All');
  const [reraOnly, setReraOnly] = useState(false);
  const [sort, setSort] = useState('popular');
  const [type, setType] = useState<'All' | ListingType>('All');

  // Rent mode = the Rent or PG tab: prices are monthly rent, so the budget
  // filter switches to monthly ranges. Switching modes resets the budget so
  // a sale preset never filters rent results (or vice versa).
  const isRentMode = type === 'Rent' || type === 'PG';
  const activeBudgets = isRentMode ? RENT_BUDGETS : BUDGETS;
  const changeType = (next: 'All' | ListingType) => {
    const wasRent = type === 'Rent' || type === 'PG';
    const nowRent = next === 'Rent' || next === 'PG';
    if (wasRent !== nowRent) { setBudget('All'); setMinBudgetLakh(''); setMaxBudgetLakh(''); setMinRent(''); setMaxRent(''); }
    setType(next);
  };
  const [locSugg, setLocSugg] = useState<{ locality: string; city: string; count: number }[]>([]);
  const [showLocSugg, setShowLocSugg] = useState(false);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [mapView, setMapView] = useState(false);
  const [savedSearches, setSavedSearches] = useState<{ label: string; href: string }[]>([]);
  const [savedMsg, setSavedMsg] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  // SSR initial data (QA Round 7): the server page fetched the same
  // ?limit=200 list this effect fetches. It is initial state only —
  // the effect below still re-fetches for freshness.
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(initialProps ?? null);
  const [page, setPage] = useState(1);
  const mounted = useMounted();
  useEffect(() => { setMyProps(store.getMyProperties()); }, [mounted]);
  // API is the source of truth; seed data is the offline fallback. Local
  // mirror items only surface when the API knows them (approved) — see
  // mergeLocalApproved — so pending posts stay off public lists.
  // Re-fetch used by pull-to-refresh (same call as the mount effect).
  const reload = useCallback(() => {
    getProperties('?limit=200').then((items) => setApiProps(items)).catch(() => {});
  }, []);
  useEffect(() => {
    let cancelled = false;
    getProperties('?limit=200').then((items) => { if (!cancelled) setApiProps(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const ALL = useMemo(() => (apiProps ? mergeLocalApproved(markMine(apiProps), myProps) : [...myProps, ...PROPERTIES]), [myProps, apiProps]);

  // Amenity counts across the whole catalogue (not the filtered list), so
  // ticking one box does not hide the counts of the others.
  const amenityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of ALL) for (const a of p.amenities || []) counts.set(a, (counts.get(a) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [ALL]);

  // Possession / Facing / Floor filters only offer values that actually
  // occur in the catalogue (QA Round 1 P1-2): every live listing has
  // possessionStatus/facing/floorNo null, so offering those filters could
  // only ever return zero results. When no listing carries the data, the
  // whole filter is hidden instead of promising results that cannot exist.
  // The options reappear automatically once listings with the data arrive.
  const possessionOptions = useMemo(() => (
    ['Ready to move', 'Under construction'].filter((v) => ALL.some((p) => (p as ApiProperty).possessionStatus === v))
  ), [ALL]);
  const facingOptions = useMemo(() => (
    FACINGS.filter((f) => ALL.some((p) => (p as ApiProperty).facing === f))
  ), [ALL]);
  const hasFloorData = useMemo(() => ALL.some((p) => (p as ApiProperty).floorNo != null), [ALL]);

  // Locality suggestions come from Brikflo's own approved listings only.
  useEffect(() => {
    if (q.trim().length < 2) { setLocSugg([]); return; }
    let cancelled = false;
    const t = setTimeout(() => {
      fetch(`/api/localities?q=${encodeURIComponent(q.trim())}`)
        .then((r) => r.json())
        .then((d) => { if (!cancelled) setLocSugg((d.items ?? []).slice(0, 6)); })
        .catch(() => {});
    }, 200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  const clearAllFilters = () => {
    setQ(''); setHomeCity(''); setType('All'); setBhk('All'); setBudget('All');
    setMinBudgetLakh(''); setMaxBudgetLakh(''); setMinRent(''); setMaxRent(''); setMinArea(''); setMaxArea('');
    setMinBaths('Any'); setAmenities([]); setPossession('All'); setPostedSince('All');
    setFacing('All'); setFloor(''); setNewProjects(false); setFurn('All');
    setPostedBy('All'); setReraOnly(false);
  };
  const activeChips: { key: string; label: string; clear: () => void }[] = [
    ...(q ? [{ key: 'q', label: `"${q}"`, clear: () => setQ('') }] : []),
    ...(homeCity ? [{ key: 'city', label: homeCity, clear: () => setHomeCity('') }] : []),
    ...(type !== 'All' ? [{ key: 'type', label: type, clear: () => changeType('All') }] : []),
    ...(bhk !== 'All' ? [{ key: 'bhk', label: `${bhk} BHK`, clear: () => setBhk('All') }] : []),
    ...(budget !== 'All' ? [{ key: 'budget', label: budget, clear: () => setBudget('All') }] : []),
    ...(minBudgetLakh ? [{ key: 'minB', label: `Min ₹${minBudgetLakh} L`, clear: () => setMinBudgetLakh('') }] : []),
    ...(maxBudgetLakh ? [{ key: 'maxB', label: `Max ₹${maxBudgetLakh} L`, clear: () => setMaxBudgetLakh('') }] : []),
    ...(minRent ? [{ key: 'minR', label: `Min ₹${(+minRent).toLocaleString('en-IN')}/mo`, clear: () => setMinRent('') }] : []),
    ...(maxRent ? [{ key: 'maxR', label: `Max ₹${(+maxRent).toLocaleString('en-IN')}/mo`, clear: () => setMaxRent('') }] : []),
    ...(minArea || maxArea ? [{ key: 'area', label: `${minArea || '…'}–${maxArea || '…'} sqft`, clear: () => { setMinArea(''); setMaxArea(''); } }] : []),
    ...(minBaths !== 'Any' ? [{ key: 'baths', label: `${minBaths}+ baths`, clear: () => setMinBaths('Any') }] : []),
    ...amenities.map((a) => ({ key: `am-${a}`, label: a, clear: () => setAmenities((l) => l.filter((x) => x !== a)) })),
    ...(possession !== 'All' ? [{ key: 'poss', label: possession, clear: () => setPossession('All') }] : []),
    ...(postedSince !== 'All' ? [{ key: 'ps', label: `Posted: ${postedSince === '24h' ? 'last 24 hours' : postedSince === '7d' ? 'last 7 days' : 'last 30 days'}`, clear: () => setPostedSince('All') }] : []),
    ...(facing !== 'All' ? [{ key: 'facing', label: `${facing} facing`, clear: () => setFacing('All') }] : []),
    ...(floor ? [{ key: 'floor', label: `Floor ${floor}`, clear: () => setFloor('') }] : []),
    ...(furn !== 'All' ? [{ key: 'furn', label: furn, clear: () => setFurn('All') }] : []),
    ...(postedBy !== 'All' ? [{ key: 'by', label: postedBy, clear: () => setPostedBy('All') }] : []),
    ...(reraOnly ? [{ key: 'rera', label: 'RERA only', clear: () => setReraOnly(false) }] : []),
    ...(newProjects ? [{ key: 'np', label: 'New projects', clear: () => setNewProjects(false) }] : []),
  ];

  const list = useMemo(() => {
    const rentMode = type === 'Rent' || type === 'PG';
    const minB = minBudgetLakh ? +minBudgetLakh * 100000 : null;
    const maxB = maxBudgetLakh ? +maxBudgetLakh * 100000 : null;
    const minR = minRent ? +minRent : null;
    const maxR = maxRent ? +maxRent : null;
    const sinceMs = postedSince === '24h' ? 24 * 60 * 60 * 1000 : postedSince === '7d' ? 7 * 24 * 60 * 60 * 1000 : postedSince === '30d' ? 30 * 24 * 60 * 60 * 1000 : null;
    let out = ALL.filter((p) => {
      if (mounted && store.isHidden('property', p.id)) return false;
      if (q && !`${p.title} ${p.city} ${p.locality} ${(p as ApiProperty).landmarks ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (homeCity && p.city !== homeCity) return false;
      if (type !== 'All' && p.listingType !== type) return false;
      if (newProjects && !(p.postedBy === 'Builder' && p.rera)) return false;
      if (bhk !== 'All' && (bhk === '5+' ? p.bhk < 5 : p.bhk !== +bhk)) return false;
      if (furn !== 'All' && p.furnishing !== furn) return false;
      if (postedBy !== 'All' && p.postedBy !== postedBy) return false;
      if (reraOnly && !p.rera) return false;
      if (rentMode) {
        if (budget === 'Under ₹10k/mo' && p.price >= 10000) return false;
        if (budget === '₹10–25k/mo' && (p.price < 10000 || p.price >= 25000)) return false;
        if (budget === '₹25–50k/mo' && (p.price < 25000 || p.price >= 50000)) return false;
        if (budget === '₹50k–1L/mo' && (p.price < 50000 || p.price >= 100000)) return false;
        if (budget === 'Above ₹1L/mo' && p.price <= 100000) return false;
        if (minR !== null && p.price < minR) return false;
        if (maxR !== null && p.price > maxR) return false;
      } else {
        if (budget === 'Under 50L' && p.price >= 5000000) return false;
        if (budget === '50L–1 Cr' && (p.price < 5000000 || p.price >= 10000000)) return false;
        if (budget === 'Under 1 Cr' && p.price >= 10000000) return false;
        if (budget === '1–2 Cr' && (p.price < 10000000 || p.price > 20000000)) return false;
        if (budget === 'Above 2 Cr' && p.price <= 20000000) return false;
        if (minB !== null && p.price < minB) return false;
        if (maxB !== null && p.price > maxB) return false;
      }
      if (minArea && p.area < +minArea) return false;
      if (maxArea && p.area > +maxArea) return false;
      if (minBaths !== 'Any' && p.baths < +minBaths) return false;
      if (amenities.length > 0 && !amenities.some((a) => (p.amenities || []).includes(a))) return false;
      const ap = p as ApiProperty;
      if (possession !== 'All' && ap.possessionStatus !== possession) return false;
      if (sinceMs !== null) {
        const created = (p as ApiProperty).createdAt ? Date.parse((p as ApiProperty).createdAt as string) : NaN;
        if (Number.isNaN(created) || Date.now() - created > sinceMs) return false;
      }
      if (facing !== 'All' && ap.facing !== facing) return false;
      if (floor !== '' && ap.floorNo !== +floor) return false;
      return true;
    });
    if (sort === 'low') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'high') out = [...out].sort((a, b) => b.price - a.price);
    if (sort === 'popular') out = [...out].sort((a, b) => b.views - a.views);
    if (sort === 'newest') out = [...out].sort((a, b) => Date.parse(((b as ApiProperty).createdAt as string) || '') - Date.parse(((a as ApiProperty).createdAt as string) || ''));
    if (sort === 'pricePerSqft') out = [...out].sort((a, b) => (a.area > 0 ? a.price / a.area : Infinity) - (b.area > 0 ? b.price / b.area : Infinity));
    return out;
  }, [q, homeCity, type, bhk, budget, minBudgetLakh, maxBudgetLakh, minRent, maxRent, minArea, maxArea, minBaths, amenities, possession, postedSince, facing, floor, newProjects, furn, postedBy, reraOnly, sort, mounted, ALL]);

  // Back to page 1 whenever the filters change.
  useEffect(() => { setPage(1); }, [q, homeCity, type, bhk, budget, minBudgetLakh, maxBudgetLakh, minRent, maxRent, minArea, maxArea, minBaths, amenities, possession, postedSince, facing, floor, newProjects, furn, postedBy, reraOnly, sort]);

  // (d) City + Posted-by filters sync to the URL as they change, so a
  // filtered view is shareable and survives reload. replaceState keeps
  // the history clean. The first run is skipped so the mount-read above
  // isn't overwritten with defaults; other params are preserved as-is.
  const urlSyncStarted = useRef(false);
  useEffect(() => {
    if (!mounted) return;
    if (!urlSyncStarted.current) { urlSyncStarted.current = true; return; }
    const sp = new URLSearchParams(window.location.search);
    if (homeCity) sp.set('city', homeCity); else sp.delete('city');
    if (postedBy !== 'All') sp.set('by', postedBy); else sp.delete('by');
    const next = sp.toString();
    window.history.replaceState(null, '', next ? `${window.location.pathname}?${next}` : window.location.pathname);
  }, [homeCity, postedBy, mounted]);
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount);
  const pageItems = list.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);

  const sel = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
  const saveSearch = () => {
    const parts = [type !== 'All' ? type : 'All types', homeCity || '', q ? `"${q}"` : '', bhk !== 'All' ? `${bhk} BHK` : '', budget !== 'All' ? budget : '', isRentMode ? (minRent ? `min ₹${minRent}/mo` : '') : (minBudgetLakh ? `min ₹${minBudgetLakh} L` : ''), isRentMode ? (maxRent ? `max ₹${maxRent}/mo` : '') : (maxBudgetLakh ? `max ₹${maxBudgetLakh} L` : ''), furn !== 'All' ? furn : '', reraOnly ? 'RERA only' : '', newProjects ? 'New projects' : '', postedSince !== 'All' ? `posted ${postedSince}` : ''].filter(Boolean).join(' · ');
    const sp = new URLSearchParams();
    if (type !== 'All') sp.set('type', type);
    if (q) sp.set('q', q);
    if (homeCity) sp.set('city', homeCity);
    if (budget !== 'All') sp.set('budget', budget);
    if (isRentMode) {
      if (minRent) sp.set('minBudget', minRent);
      if (maxRent) sp.set('maxBudget', maxRent);
    } else {
      if (minBudgetLakh) sp.set('minBudget', String(+minBudgetLakh * 100000));
      if (maxBudgetLakh) sp.set('maxBudget', String(+maxBudgetLakh * 100000));
    }
    if (bhk !== 'All') sp.set('bhk', bhk);
    if (furn !== 'All') sp.set('furnishing', furn);
    if (postedBy !== 'All') sp.set('by', postedBy);
    if (reraOnly) sp.set('rera', '1');
    if (postedSince !== 'All') sp.set('postedSince', postedSince);
    if (sort !== 'popular') sp.set('sort', sort);
    if (newProjects) sp.set('newProjects', '1');
    const href = `/properties?${sp.toString()}`;
    store.addSavedSearch({ label: parts || 'All properties', href });
    setSavedSearches(store.getSavedSearches());
    setSavedMsg('Search saved — find it below.');
  };

  const filters = (
    <div className="space-y-4">
      <div className="relative">
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-q">Search locality or place</label>
        <input id="f-q" value={q} onChange={(e) => { setQ(e.target.value); setShowLocSugg(true); }} onFocus={() => setShowLocSugg(true)} onBlur={() => setTimeout(() => setShowLocSugg(false), 150)} placeholder="Search locality or city…" className={sel} autoComplete="off" />
        {showLocSugg && locSugg.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white shadow-lift">
            {locSugg.map((s) => (
              <li key={`${s.city}-${s.locality}`}>
                <button type="button" onMouseDown={() => { setQ(s.locality); setHomeCity(s.city); setLocSugg([]); }} className="block w-full px-3 py-2 text-left text-sm hover:bg-surface2">
                  <span className="font-semibold">{s.locality}</span> <span className="text-dim">· {s.city} ({s.count})</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-[11px] text-faint">Suggestions come from localities already listed on Brikflo.</p>
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-city">City</label>
        <select id="f-city" className={sel} value={homeCity} onChange={(e) => setHomeCity(e.target.value)}><option value="">All cities</option>{CITIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      </div>
      <div>
        <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim">{isRentMode ? 'Monthly rent' : 'Budget'}</span>
        <div className="flex flex-wrap gap-1.5">
          {activeBudgets.map((b) => (
            <button key={b} type="button" onClick={() => setBudget(b)} aria-pressed={budget === b} className={`rounded-full px-2.5 py-1.5 text-xs font-bold ${budget === b ? 'bg-navy text-white' : 'bg-surface2 text-dim hover:bg-line'}`}>{b}</button>
          ))}
        </div>
        {isRentMode ? (
          <>
            <div className="mt-2 flex items-center gap-2">
              <input type="number" min={0} value={minRent} onChange={(e) => setMinRent(e.target.value)} placeholder="Min ₹ /mo" aria-label="Minimum monthly rent in rupees" className={sel} />
              <span className="text-dim">–</span>
              <input type="number" min={0} value={maxRent} onChange={(e) => setMaxRent(e.target.value)} placeholder="Max ₹ /mo" aria-label="Maximum monthly rent in rupees" className={sel} />
            </div>
            <p className="mt-1 text-[11px] text-faint">Type a range in ₹ per month (e.g. 15000 – 40000). Works together with a preset above.</p>
          </>
        ) : (
          <>
            <div className="mt-2 flex items-center gap-2">
              <input type="number" min={0} value={minBudgetLakh} onChange={(e) => setMinBudgetLakh(e.target.value)} placeholder="Min ₹ L" aria-label="Minimum budget in lakh rupees" className={sel} />
              <span className="text-dim">–</span>
              <input type="number" min={0} value={maxBudgetLakh} onChange={(e) => setMaxBudgetLakh(e.target.value)} placeholder="Max ₹ L" aria-label="Maximum budget in lakh rupees" className={sel} />
            </div>
            <p className="mt-1 text-[11px] text-faint">Type a range in ₹ lakh (e.g. 60 – 90). Works together with a preset above.</p>
          </>
        )}
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-bhk">BHK</label>
        <select id="f-bhk" className={sel} value={bhk} onChange={(e) => setBhk(e.target.value)}><option>All</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5+</option></select>
      </div>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-baths">Baths</label>
        <select id="f-baths" className={sel} value={minBaths} onChange={(e) => setMinBaths(e.target.value)}><option>Any</option><option>1</option><option>2</option><option>3</option><option>4</option></select>
      </div>
      <div>
        <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim">Area (sq.ft.)</span>
        <div className="flex items-center gap-2">
          <input type="number" min={0} value={minArea} onChange={(e) => setMinArea(e.target.value)} placeholder="Min" aria-label="Minimum area in sq ft" className={sel} />
          <span className="text-dim">–</span>
          <input type="number" min={0} value={maxArea} onChange={(e) => setMaxArea(e.target.value)} placeholder="Max" aria-label="Maximum area in sq ft" className={sel} />
        </div>
      </div>
      {possessionOptions.length > 0 && (
        <div>
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-poss">Possession</label>
          <select id="f-poss" className={sel} value={possession} onChange={(e) => setPossession(e.target.value)}><option>All</option>{possessionOptions.map((o) => <option key={o}>{o}</option>)}</select>
        </div>
      )}
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-ps">Posted</label>
        <select id="f-ps" className={sel} value={postedSince} onChange={(e) => setPostedSince(e.target.value)}><option value="All">Any time</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select>
      </div>
      {facingOptions.length > 0 && (
        <div>
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-facing">Facing</label>
          <select id="f-facing" className={sel} value={facing} onChange={(e) => setFacing(e.target.value)}><option>All</option>{facingOptions.map((f) => <option key={f}>{f}</option>)}</select>
        </div>
      )}
      {hasFloorData && (
        <div>
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-floor">Floor</label>
          <input id="f-floor" type="number" min={0} value={floor} onChange={(e) => setFloor(e.target.value)} placeholder="e.g. 3" className={sel} />
        </div>
      )}
      <div>
        <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim">Amenities (any of these)</span>
        <div className="space-y-1.5">
          {amenityCounts.map(([a, n]) => (
            <label key={a} className="flex cursor-pointer items-center gap-2 text-sm font-medium text-text">
              <input type="checkbox" checked={amenities.includes(a)} onChange={() => setAmenities((l) => (l.includes(a) ? l.filter((x) => x !== a) : [...l, a]))} className="h-4 w-4 accent-[#D92323]" />
              {a} <span className="text-xs text-faint">({n})</span>
            </label>
          ))}
        </div>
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
      <label className="flex items-center gap-2 text-sm font-medium text-text"><input type="checkbox" checked={newProjects} onChange={(e) => setNewProjects(e.target.checked)} className="h-4 w-4 accent-[#D92323]" /> New projects — builder-posted &amp; RERA</label>
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="f-sort">Sort by</label>
        <select id="f-sort" className={sel} value={sort} onChange={(e) => setSort(e.target.value)}><option value="popular">Most viewed</option><option value="newest">Newest first</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="pricePerSqft">₹/sq.ft: low to high</option></select>
      </div>
      {activeChips.length > 0 && (
        <button onClick={clearAllFilters} className="w-full rounded-xl border border-line px-3 py-2.5 text-sm font-bold text-text hover:border-coral hover:text-coral">Clear all filters ({activeChips.length})</button>
      )}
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
    <PullToRefresh onRefresh={reload}>
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Properties in India</h1>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-dim">Buy, rent, PG, plots and commercial — across India.{homeCity ? ` Showing results for ${homeCity}.` : ''}</p>
        <Link href="/properties/post" className="bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white">+ Post a property — FREE</Link>
      </div>
      <p className="mt-3 text-sm text-dim">
        <Link href="/tools" className="font-semibold text-coral hover:underline">Calculators: EMI, eligibility, stamp duty &amp; more →</Link>
        {' · '}
        <Link href="/guides" className="font-semibold text-coral hover:underline">Buyer &amp; renter guides →</Link>
        {' · '}
        <Link href="/localities" className="font-semibold text-coral hover:underline">Explore localities →</Link>
      </p>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Listing type">
        {TYPES.map((t) => (
          <button key={t} onClick={() => changeType(t)} aria-pressed={type === t} className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${type === t ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2'}`}>{t === 'All' ? 'All types' : t}</button>
        ))}
        <button onClick={() => setNewProjects((v) => !v)} aria-pressed={newProjects} title="Builder-posted listings that are RERA registered" className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${newProjects ? 'bg-coral text-white' : 'bg-white text-dim hover:bg-surface2'}`}>New projects</button>
      </div>
      {newProjects && <p className="mt-2 text-xs text-faint">New projects = listings posted by a builder and marked RERA registered. Only Brikflo&apos;s own builder posts — not a project catalogue.</p>}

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
              <button onClick={() => setMapView((v) => !v)} aria-pressed={mapView} className={`rounded-r-xl px-3.5 py-2 font-bold ${mapView ? 'bg-navy text-white' : 'text-dim hover:text-text'}`}>Map</button>
            </div>
          </div>

          {mapView && (
            <div className="mt-4"><PropertyMap items={list} /></div>
          )}

          {savedSearches.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-dim">Saved searches:</span>
              {savedSearches.map((s) => (
                <a key={s.href} href={s.href} className="rounded-full bg-coral/10 px-3 py-1 font-medium text-coral hover:underline">{s.label}</a>
              ))}
            </div>
          )}

          {activeChips.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Active filters">
              {activeChips.map((c) => (
                <button key={c.key} onClick={c.clear} title={`Remove filter: ${c.label}`} className="rounded-full bg-navy px-3 py-1 text-xs font-bold text-white hover:bg-coral">
                  {c.label} ✕
                </button>
              ))}
              <button onClick={clearAllFilters} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-dim hover:text-coral">Clear all</button>
            </div>
          )}

          {view === 'grid' && (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{pageItems.map((p, i) => <PropertyCard key={p.id} p={p} index={i} className="w-full" />)}</div>
          )}
          {view === 'list' && (
            <div className="mt-4 space-y-3">
              {pageItems.map((p) => (
                <a key={p.id} href={`/properties/${p.id}`} className="bf-card flex flex-col gap-4 p-4 transition hover:shadow-lift sm:flex-row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.img} alt={p.title} width={800} height={600} loading="lazy" decoding="async" className="h-36 w-full rounded-xl object-cover sm:w-56" />
                  <div className="flex-1">
                    <p className="font-display text-lg font-extrabold text-coral">{p.priceLabel} <span className="ml-2 rounded-full bg-surface2 px-2 py-0.5 text-xs font-semibold text-dim">{p.listingType}</span></p>
                    <h3 className="mt-1 font-semibold text-text">{p.title}</h3>
                    <p className="text-sm text-dim">{p.locality}, {p.city} · {p.type}</p>
                    <p className="mt-2 text-sm text-dim">{p.bhk ? `${p.bhk} BHK · ` : ''}{p.baths ? `${p.baths} Bath · ` : ''}{p.area.toLocaleString('en-IN')} sqft · {p.furnishing} · {p.postedBy}{p.rera ? ' · RERA' : ''}</p>
                    <p className="mt-1 text-xs text-faint">{p.rating != null && p.rating > 0 ? `★ ${p.rating} · ` : ''}{p.views.toLocaleString('en-IN')} views</p>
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
    </PullToRefresh>
  );
}
