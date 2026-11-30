'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { STAYS, CITY_COORDS, inr, type Stay } from '@/lib/data';
import { store } from '@/lib/store';
import { getStay, getReviews, type ApiStay } from '@/lib/api';
import ReviewsSection from '@/components/Reviews';

// The two sample reviews shown for every stay (also passed to
// ReviewsSection below) — the header count/average is computed from these
// plus reviews visitors actually left, never from the seed review total.
const STAY_SEED_REVIEWS = [
  { n: 'Priya S.', t: 'Beautiful property, spotless rooms and the staff went out of their way. Will come back.', r: 5 },
  { n: 'Rahul M.', t: 'Great location and honest pricing. Breakfast was excellent.', r: 4 },
];
import Gallery from '@/components/Gallery';
import ReportButton from '@/components/ReportButton';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80';

export default function StayDetail({ params, initialItem }: { params: { id: string }; initialItem?: ApiStay | Stay }) {
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [apiItem, setApiItem] = useState<ApiStay | null>(null);
  const [apiChecked, setApiChecked] = useState(false);
  const [storeLoaded, setStoreLoaded] = useState(false);
  // Real reviews listed for this stay: the sample reviews shown below plus
  // reviews visitors actually left (API, local fallback when offline).
  // null = not loaded yet. The seed review total (e.g. 842) is never shown.
  const [reviewCount, setReviewCount] = useState<number | null>(null);
  const [reviewAvg, setReviewAvg] = useState<string | null>(null);
  // API is the source of truth; seed data + local store are the offline fallback.
  useEffect(() => {
    setMyStays(store.getMyStays());
    setStoreLoaded(true);
    let cancelled = false;
    getStay(params.id)
      .then((item) => { if (!cancelled) { setApiItem({ ...item, mine: item.source === 'user' }); setApiChecked(true); } })
      .catch(() => { if (!cancelled) setApiChecked(true); });
    const apply = (apiReviews: { rating: number }[]) => {
      const all = [...STAY_SEED_REVIEWS.map((s) => ({ rating: s.r })), ...apiReviews];
      setReviewCount(all.length);
      setReviewAvg((all.reduce((a, r) => a + r.rating, 0) / all.length).toFixed(1));
    };
    getReviews(params.id).then((items) => { if (!cancelled) apply(items); }).catch(() => { if (!cancelled) apply(store.getReviews(params.id)); });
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
  // Map pin: the STAY's own coordinates when present. Otherwise the city
  // centre (labelled honestly below) — and no map at all when the city has
  // no coordinates either. Never silently pin the centre of India.
  const hasCoords = s.lat != null && s.lng != null;
  const cityCoords = CITY_COORDS[s.city];
  const coords: [number, number] | null = hasCoords ? [s.lat as number, s.lng as number] : cityCoords ?? null;
  const mapSrc = coords ? `https://www.openstreetmap.org/export/embed.html?bbox=${coords[1] - 0.06}%2C${coords[0] - 0.04}%2C${coords[1] + 0.06}%2C${coords[0] + 0.04}&layer=mapnik&marker=${coords[0]}%2C${coords[1]}` : null;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/stays" className="text-sm font-bold text-dim hover:text-coral">← All stays</Link>
      <div className="mt-4">
        <Gallery images={(s as ApiStay).images ?? []} main={s.img} alt={s.name} fallback={FALLBACK_IMG} />
      </div>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{s.name}</h1>
          <p className="mt-1 text-dim">{s.area}, {s.city} · {s.type}</p>
          <p className="mt-2">
            {reviewCount === null ? null : reviewCount > 0 ? (
              <><span className="rounded bg-brand px-2 py-0.5 text-sm font-bold text-white">★ {reviewAvg}</span> <span className="text-sm text-dim">{reviewCount} review{reviewCount !== 1 ? 's' : ''}</span></>
            ) : (
              <span className="text-sm text-dim">New — no reviews yet</span>
            )}
          </p>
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
      <h2 className="mt-8 text-xl font-bold">Location</h2>
      <p className="mt-2 text-sm text-dim">{s.area}, {s.city}{hasCoords ? '.' : ' — approximate area shown.'}</p>
      {mapSrc && coords ? (
        <div className="mt-4 overflow-hidden rounded-2xl border border-line">
          <iframe title={`Map of ${s.area}, ${s.city}`} src={mapSrc} className="h-72 w-full border-0" loading="lazy" />
          <p className="bg-bgsoft px-4 py-2 text-xs text-faint">Map: © OpenStreetMap contributors — {hasCoords ? `${s.area}, ${s.city}.` : `Approximate area: ${s.city} centre — exact location shared on enquiry.`}</p>
          {hasCoords && (
            <p className="flex flex-wrap gap-4 bg-bgsoft px-4 pb-3 text-xs font-semibold">
              <a href={`https://www.google.com/maps?q=${coords[0]},${coords[1]}`} target="_blank" rel="noreferrer" className="text-coral hover:underline">View on Google Maps ↗</a>
              <a href={`https://www.openstreetmap.org/?mlat=${coords[0]}&mlon=${coords[1]}#map=16/${coords[0]}/${coords[1]}`} target="_blank" rel="noreferrer" className="text-coral hover:underline">Open in OpenStreetMap ↗</a>
            </p>
          )}
        </div>
      ) : (
        <p className="mt-4 rounded-2xl border border-line bg-bgsoft px-4 py-3 text-sm text-dim">Location not mapped yet — the exact location is shared on enquiry.</p>
      )}
      <div className="mt-8">
        <ReviewsSection
          itemId={s.id}
          itemType="stay"
          seed={STAY_SEED_REVIEWS}
          seedCount={s.reviews}
        />
      </div>
      <h2 className="mt-8 text-xl font-bold">House rules</h2>
      <p className="mt-2 text-sm text-dim">Check-in 2 PM · Check-out 11 AM · No smoking indoors · Pets on request · Government ID required at check-in.</p>
      <div className="mt-8 max-w-xl"><ReportButton itemId={s.id} itemType="stay" title={s.name} /></div>
    </div>
  );
}
