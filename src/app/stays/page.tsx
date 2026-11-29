'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { STAYS } from '@/lib/data';
import { StayCard } from '@/components/Cards';
import { store } from '@/lib/store';
import { getStays, mergeLocal, markMine, type ApiStay } from '@/lib/api';
import { useMounted } from '@/lib/useMounted';

export default function StaysPage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [trip, setTrip] = useState<{ checkIn: string; checkOut: string; guests: number } | null>(null);
  const mounted = useMounted();
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
    const t = sp.get('type');
    if (t && ['Hotel', 'Resort', 'Homestay', 'Houseboat', 'Camp'].includes(t)) setType(t);
    const checkIn = sp.get('checkIn') || '';
    const checkOut = sp.get('checkOut') || '';
    const guests = +(sp.get('guests') || 0);
    if (checkIn && checkOut) {
      const tr = { checkIn, checkOut, guests: guests > 0 ? guests : 2 };
      setTrip(tr);
      store.setTrip(tr);
    }
  }, []);
  const [type, setType] = useState('All');
  const [maxPrice, setMaxPrice] = useState(20000);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [apiStays, setApiStays] = useState<ApiStay[] | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setMyStays(store.getMyStays()); }, [mounted]);
  // API is the source of truth; seed data is the offline fallback.
  useEffect(() => {
    let cancelled = false;
    getStays().then((items) => { if (!cancelled) setApiStays(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const list = useMemo(() => mergeLocal(markMine(apiStays ?? STAYS), myStays).filter((s) => {
    if (mounted && store.isHidden('stay', s.id)) return false;
    if ('available' in s && !s.available) return false;
    if (q && !`${s.name} ${s.city} ${s.area}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (homeCity && s.city !== homeCity) return false;
    if (type !== 'All' && s.type !== type) return false;
    if (s.price > maxPrice) return false;
    return true;
  }), [q, homeCity, type, maxPrice, mounted, myStays, apiStays]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Stays</h1>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-dim">Hotels, homestays, resorts and vacation rentals across India.</p>
        <Link href="/stays/host" className="bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white">+ List your stay — FREE</Link>
      </div>

      <div className="bf-card mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <p className="text-sm text-dim">
          <span className="font-bold text-text">{list.length} stays</span>
          {homeCity ? ` · ${homeCity}` : ' · All destinations'}{type !== 'All' ? ` · ${type}` : ''} · up to ₹{maxPrice.toLocaleString('en-IN')}/night
          {trip ? ` · ${trip.checkIn} → ${trip.checkOut} · ${trip.guests} guest${trip.guests > 1 ? 's' : ''}` : ''}
        </p>
        <button onClick={() => searchRef.current?.focus()} className="rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral-dark">Modify search</button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search destination or stay…" className="min-w-[220px] flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Search stays" />
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Stay type">
          <option>All</option><option>Hotel</option><option>Resort</option><option>Homestay</option><option>Houseboat</option><option>Camp</option>
        </select>
        <label className="flex items-center gap-2 text-sm font-medium text-text">Max ₹{maxPrice.toLocaleString('en-IN')}/night
          <input type="range" min={3000} max={20000} step={500} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} className="accent-[#D92323]" aria-label="Maximum price per night" />
        </label>
      </div>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((s) => <StayCard key={s.id} s={s} className="w-full" />)}</div>
      {list.length === 0 && <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">No stays match. Try a higher budget or another destination.</p>}
    </div>
  );
}
