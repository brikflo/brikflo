'use client';
import { useEffect, useMemo, useState } from 'react';
import { STAYS } from '@/lib/data';
import { StayCard } from '@/components/Cards';

export default function StaysPage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
  }, []);
  const [type, setType] = useState('All');
  const [maxPrice, setMaxPrice] = useState(20000);
  const list = useMemo(() => STAYS.filter((s) => {
    if (q && !`${s.name} ${s.city} ${s.area}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (homeCity && s.city !== homeCity) return false;
    if (type !== 'All' && s.type !== type) return false;
    if (s.price > maxPrice) return false;
    return true;
  }), [q, homeCity, type, maxPrice]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Stays</h1>
      <p className="mt-1 text-gray-600">Hotels, homestays, resorts and vacation rentals across India.</p>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search destination or stay…" className="min-w-[220px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label="Search stays" />
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label="Stay type">
          <option>All</option><option>Hotel</option><option>Resort</option><option>Homestay</option><option>Houseboat</option><option>Camp</option>
        </select>
        <label className="flex items-center gap-2 text-sm">Max ₹{maxPrice.toLocaleString('en-IN')}/night
          <input type="range" min={3000} max={20000} step={500} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} className="accent-[#D92323]" aria-label="Maximum price per night" />
        </label>
      </div>
      <p className="mt-4 text-sm text-gray-500">{list.length} stays</p>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((s) => <StayCard key={s.id} s={s} />)}</div>
      {list.length === 0 && <p className="mt-8 rounded-xl bg-gray-50 p-8 text-center text-gray-600">No stays match. Try a higher budget or another destination.</p>}
    </div>
  );
}


