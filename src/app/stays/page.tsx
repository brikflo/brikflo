'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { STAYS, CITIES, mergeLocalApproved } from '@/lib/data';
import { StayCard } from '@/components/Cards';
import { store } from '@/lib/store';
import { getStays, markMine, type ApiStay } from '@/lib/api';
import { AdSlot } from '@/components/AdSlot';
import { useMounted } from '@/lib/useMounted';
import { PullToRefresh } from '@/components/Motion';

const PAGE_SIZE = 12;

export default function StaysPage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [trip, setTrip] = useState<{ checkIn: string; checkOut: string; guests: number } | null>(null);
  const [notice, setNotice] = useState('');
  const mounted = useMounted();
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
    const t = sp.get('type');
    if (t && ['Hotel', 'Resort', 'Homestay', 'Houseboat', 'Camp'].includes(t)) setType(t);
    if (sp.get('notice') === 'choose-stay') setNotice('Choose a stay and a room first — checkout needs a stay to price from.');
    const checkIn = sp.get('checkIn') || '';
    const checkOut = sp.get('checkOut') || '';
    const guests = +(sp.get('guests') || 0);
    if (checkIn && checkOut) {
      const tr = { checkIn, checkOut, guests: guests > 0 ? guests : 2 };
      setTrip(tr);
      store.setTrip(tr);
      setCheckIn(checkIn);
      setCheckOut(checkOut);
      setGuests(tr.guests);
    } else {
      const saved = store.getTrip();
      if (saved) {
        setTrip(saved);
        setCheckIn(saved.checkIn);
        setCheckOut(saved.checkOut);
        setGuests(saved.guests);
      }
    }
  }, []);
  const [type, setType] = useState('All');
  const [maxPrice, setMaxPrice] = useState(20000);
  const [minPrice, setMinPrice] = useState(0);
  const [stayAmenities, setStayAmenities] = useState<string[]>([]);
  const [sort, setSort] = useState('popular');
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [apiStays, setApiStays] = useState<ApiStay[] | null>(null);
  const [page, setPage] = useState(1);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState(2);
  const [dateError, setDateError] = useState('');
  useEffect(() => { setMyStays(store.getMyStays()); }, [mounted]);
  // API is the source of truth; seed data is the offline fallback. Local
  // mirror items only surface when the API knows them (approved) — see
  // mergeLocalApproved — so pending stays stay off public lists.
  // Re-fetch used by pull-to-refresh (same call as the mount effect).
  const reload = useCallback(() => {
    getStays('?limit=200').then((items) => setApiStays(items)).catch(() => {});
  }, []);
  useEffect(() => {
    let cancelled = false;
    getStays('?limit=200').then((items) => { if (!cancelled) setApiStays(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const all = useMemo(() => {
    if (!apiStays) return [...myStays, ...STAYS];
    const merged = mergeLocalApproved(markMine(apiStays), myStays);
    // The API row is the source of truth for rating/reviews: a local mirror
    // must never override them, or a brand-new unreviewed stay would show
    // the mirror's stale rating (a fabricated ★5) instead of 0 / "New".
    const apiById = new Map(apiStays.map((s) => [s.id, s]));
    return merged.map((s) => {
      const api = apiById.get(s.id);
      return api ? { ...s, rating: api.rating, reviews: api.reviews } : s;
    });
  }, [myStays, apiStays]);
  const stayAmenityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of all) for (const a of s.amenities || []) counts.set(a, (counts.get(a) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [all]);
  const list = useMemo(() => {
    let out = all.filter((s) => {
      if (mounted && store.isHidden('stay', s.id)) return false;
      if ('available' in s && !s.available) return false;
      if (q && !`${s.name} ${s.city} ${s.area}`.toLowerCase().includes(q.toLowerCase())) return false;
      // A ?city= value is a location query, not an exact city name:
      // "Goa" must match "North Goa", "Candolim" must match the Candolim
      // area (QA Round 1 P1-4 — the old exact match sent "View all stays"
      // to an empty list). Exact city names still match as before.
      if (homeCity && !`${s.city} ${s.area}`.toLowerCase().includes(homeCity.toLowerCase())) return false;
      if (type !== 'All' && s.type !== type) return false;
      if (s.price > maxPrice) return false;
      if (s.price < minPrice) return false;
      if (stayAmenities.length > 0 && !stayAmenities.some((a) => (s.amenities || []).includes(a))) return false;
      return true;
    });
    if (sort === 'low') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'high') out = [...out].sort((a, b) => b.price - a.price);
    if (sort === 'reviewed') out = [...out].sort((a, b) => b.reviews - a.reviews);
    if (sort === 'popular') out = [...out].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
    return out;
  }, [q, homeCity, type, maxPrice, minPrice, stayAmenities, sort, mounted, all]);

  // Back to page 1 whenever the filters change.
  useEffect(() => { setPage(1); }, [q, homeCity, type, maxPrice, minPrice, stayAmenities, sort]);
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount);
  const pageItems = list.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);

  const applyDates = () => {
    setDateError('');
    if (!checkIn || !checkOut) { setDateError('Pick a check-in and a check-out date.'); return; }
    if (checkOut <= checkIn) { setDateError('Check-out must be after check-in.'); return; }
    if (checkIn < new Date().toISOString().slice(0, 10)) { setDateError('Check-in cannot be in the past.'); return; }
    const tr = { checkIn, checkOut, guests: Math.max(1, Math.min(12, guests || 1)) };
    setTrip(tr);
    store.setTrip(tr);
  };
  const clearDates = () => {
    setCheckIn('');
    setCheckOut('');
    setGuests(2);
    setTrip(null);
    try { localStorage.removeItem('brikflo-trip'); } catch {}
  };

  return (
    <PullToRefresh onRefresh={reload}>
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Stays</h1>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-dim">Hotels, homestays, resorts and vacation rentals across India.</p>
        <Link href="/stays/host" className="bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white">+ List your stay — FREE</Link>
      </div>

      {notice && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">{notice}</p>}

      <div className="bf-card mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <p className="text-sm text-dim">
          <span className="font-bold text-text">{list.length} stays</span>
          {homeCity ? ` · ${homeCity}` : ' · All destinations'}{type !== 'All' ? ` · ${type}` : ''} · up to ₹{maxPrice.toLocaleString('en-IN')}/night
          {trip ? ` · ${trip.checkIn} → ${trip.checkOut} · ${trip.guests} guest${trip.guests > 1 ? 's' : ''}` : ''}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search destination or stay…" className="min-w-[220px] flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Search stays" />
        <select value={homeCity} onChange={(e) => setHomeCity(e.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="City">
          <option value="">All cities</option>{CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Stay type">
          <option>All</option><option>Hotel</option><option>Resort</option><option>Homestay</option><option>Houseboat</option><option>Camp</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Sort stays">
          <option value="popular">Most popular</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="reviewed">Most reviewed</option>
        </select>
        <label className="flex items-center gap-2 text-sm font-medium text-text">Max ₹{maxPrice.toLocaleString('en-IN')}/night
          <input type="range" min={2500} max={20000} step={500} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} className="accent-[#D92323]" aria-label="Maximum price per night" />
        </label>
        <input type="number" min={0} value={minPrice || ''} onChange={(e) => setMinPrice(Math.max(0, +e.target.value || 0))} placeholder="Min ₹/night" aria-label="Minimum price per night" className="w-32 rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-dim">Amenities (any):</span>
        {stayAmenityCounts.map(([a, n]) => (
          <label key={a} className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-text">
            <input type="checkbox" checked={stayAmenities.includes(a)} onChange={() => setStayAmenities((l) => (l.includes(a) ? l.filter((x) => x !== a) : [...l, a]))} className="h-4 w-4 accent-[#D92323]" />
            {a} <span className="text-xs text-faint">({n})</span>
          </label>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-white p-4">
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="st-checkin">Check-in</label>
          <input id="st-checkin" type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="st-checkout">Check-out</label>
          <input id="st-checkout" type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="st-guests">Guests</label>
          <input id="st-guests" type="number" min={1} max={12} value={guests} onChange={(e) => setGuests(Math.max(1, Math.min(12, +e.target.value || 1)))} className="w-20 rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
        </div>
        <button onClick={applyDates} className="rounded-xl bg-coral px-4 py-2.5 text-sm font-bold text-white hover:bg-coral-dark">Set dates</button>
        {trip && <button onClick={clearDates} className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold">Clear</button>}
        {dateError && <p className="w-full text-sm text-red-700">{dateError}</p>}
        {trip && <p className="w-full text-sm text-dim">Trip saved: {trip.checkIn} → {trip.checkOut}, {trip.guests} guest{trip.guests > 1 ? 's' : ''}. It is used on stay pages and at checkout, and expires after 7 days.</p>}
      </div>

      {/* Sponsored slot — one live house ad at most, above the organic grid.
          Renders nothing when no live ad exists. */}
      <AdSlot placement="stays" className="mt-4" />
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{pageItems.map((s, i) => <StayCard key={s.id} s={s} index={i} className="w-full" />)}</div>
      {pageCount > 1 && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <button disabled={pageSafe === 1} onClick={() => setPage(pageSafe - 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">← Prev</button>
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
            <button key={n} onClick={() => setPage(n)} aria-current={pageSafe === n ? 'page' : undefined} className={`rounded-xl px-3.5 py-2 text-sm font-bold ${pageSafe === n ? 'bg-navy text-white' : 'border border-line bg-white text-dim hover:text-text'}`}>{n}</button>
          ))}
          <button disabled={pageSafe === pageCount} onClick={() => setPage(pageSafe + 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">Next →</button>
        </div>
      )}
      {list.length === 0 && <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">No stays match. Try a higher budget or another destination.</p>}
    </div>
    </PullToRefresh>
  );
}
