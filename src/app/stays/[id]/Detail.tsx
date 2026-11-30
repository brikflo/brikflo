'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { STAYS, inr, type Stay } from '@/lib/data';
import { store } from '@/lib/store';
import { getStay, type ApiStay } from '@/lib/api';
import ReviewsSection from '@/components/Reviews';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80';

export default function StayDetail({ params, initialItem }: { params: { id: string }; initialItem?: ApiStay | Stay }) {
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [apiItem, setApiItem] = useState<ApiStay | null>(null);
  const [apiChecked, setApiChecked] = useState(false);
  const [storeLoaded, setStoreLoaded] = useState(false);
  // API is the source of truth; seed data + local store are the offline fallback.
  useEffect(() => {
    setMyStays(store.getMyStays());
    setStoreLoaded(true);
    let cancelled = false;
    getStay(params.id)
      .then((item) => { if (!cancelled) { setApiItem({ ...item, mine: item.source === 'user' }); setApiChecked(true); } })
      .catch(() => { if (!cancelled) setApiChecked(true); });
    return () => { cancelled = true; };
  }, [params.id]);
  const s = apiItem ?? initialItem ?? STAYS.find((x) => x.id === params.id) ?? myStays.find((x) => x.id === params.id);
  const [hidden, setHidden] = useState(false);
  const [trip, setTrip] = useState<{ checkIn: string; checkOut: string; guests: number } | null>(null);
  useEffect(() => { setHidden(store.isHidden('stay', params.id)); setTrip(store.getTrip()); }, [params.id]);
  if (!s && apiChecked && storeLoaded) notFound();
  if (!s || hidden) {
    if (hidden) notFound();
    return <div className="mx-auto max-w-7xl px-4 py-16 text-dim">Loading stay…</div>;
  }
  const tripParams = trip ? `&checkIn=${trip.checkIn}&checkOut=${trip.checkOut}&guests=${trip.guests}` : '';
  const unavailable = 'available' in s && !s.available;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/stays" className="text-sm font-bold text-dim hover:text-coral">← All stays</Link>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={s.img} alt={s.name} onError={(e) => { const t = e.currentTarget; if (t.src !== FALLBACK_IMG) t.src = FALLBACK_IMG; }} className="mt-4 h-72 w-full rounded-3xl object-cover sm:h-96" />
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{s.name}</h1>
          <p className="mt-1 text-dim">{s.area}, {s.city} · {s.type}</p>
          <p className="mt-2"><span className="rounded bg-brand px-2 py-0.5 text-sm font-bold text-white">★ {s.rating}</span> <span className="text-sm text-dim">{s.reviews} reviews</span></p>
        </div>
        <p className="text-2xl font-bold text-brand">{inr(s.price)} <span className="text-base font-normal text-faint">/ night</span></p>
      </div>
      <p className="mt-4 max-w-3xl leading-relaxed text-dim">{s.desc}</p>
      {'mine' in s && s.mine && <p className="mt-3 w-fit rounded-full bg-coral/10 px-3 py-1 text-xs font-bold text-coral">Your listing</p>}
      {unavailable && <p className="mt-3 w-fit rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">Currently unavailable — the host has paused bookings for this stay.</p>}
      <h2 className="mt-8 text-xl font-bold">Amenities</h2>
      <div className="mt-3 flex flex-wrap gap-2">{s.amenities.map((a) => <span key={a} className="rounded-full border border-line px-3 py-1 text-sm">{a}</span>)}</div>
      <h2 className="mt-8 text-xl font-bold">Rooms</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {s.rooms.map((r) => (
          <div key={r.name} className="bf-card bf-lift rounded-2xl p-5">
            <h3 className="font-semibold">{r.name}</h3>
            <p className="text-sm text-faint">Sleeps {r.sleeps}</p>
            <p className="mt-2 text-lg font-bold text-brand">{inr(r.price)} <span className="text-sm font-normal text-faint">/ night</span></p>
            {unavailable ? (
              <span className="mt-3 block rounded-xl bg-surface2 py-2.5 text-center text-sm font-semibold text-faint">Booking paused</span>
            ) : (
              <Link href={`/stays/checkout?stay=${s.id}&room=${encodeURIComponent(r.name)}${tripParams}`} className="mt-3 block rounded-xl bg-coral py-2.5 text-center font-semibold text-white hover:bg-coral-dark">Book this room</Link>
            )}
          </div>
        ))}
      </div>
      <div className="mt-8">
        <ReviewsSection
          itemId={s.id}
          itemType="stay"
          seed={[
            { n: 'Priya S.', t: 'Beautiful property, spotless rooms and the staff went out of their way. Will come back.', r: 5 },
            { n: 'Rahul M.', t: 'Great location and honest pricing. Breakfast was excellent.', r: 4 },
          ]}
          seedCount={s.reviews}
        />
      </div>
      <h2 className="mt-8 text-xl font-bold">House rules</h2>
      <p className="mt-2 text-sm text-dim">Check-in 2 PM · Check-out 11 AM · No smoking indoors · Pets on request · Government ID required at check-in.</p>
    </div>
  );
}
