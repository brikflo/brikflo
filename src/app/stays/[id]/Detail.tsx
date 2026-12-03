'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { STAYS, CITY_COORDS, inr, type Stay } from '@/lib/data';
import { store } from '@/lib/store';
import { getStay, getReviews, type ApiStay } from '@/lib/api';
import { PRICE_NOTE, PARTNER_LABELS, buildDirectSource, computePriceSummary, partnerSearchUrl, type PriceSource, type PriceSourceLabel } from '@/lib/priceSources';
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
import { SpecIcon } from '@/components/SpecIcon';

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
  // Compare prices — coded against the shared contract in src/lib/priceSources.ts.
  // The API may attach priceSources / bestPrice / bestSource / priceRange to the
  // stay (backend worker, in progress); all four are treated as possibly
  // undefined. A price is shown ONLY when it is stored; a source without a
  // stored price is a "Check price" search link, never a number.
  type StayWithPrices = (ApiStay | Stay) & {
    priceSources?: PriceSource[];
    bestPrice?: number;
    bestSource?: PriceSourceLabel;
    priceRange?: { min: number; max: number | null } | null;
  };
  const pricedStay = s as StayWithPrices;
  const storedSources = pricedStay.priceSources;
  const partnerRows: PriceSource[] = PARTNER_LABELS.map((label) => {
    const stored = storedSources?.find((p) => p.source === label);
    if (stored) return stored;
    return { id: `check-${s.id}-${label}`, stayId: s.id, source: label, price: null, currency: 'INR', bookingUrl: null, checkedAt: null, createdBy: null };
  });
  const compareRows: PriceSource[] = [buildDirectSource(s.id, s.price), ...partnerRows];
  const computed = computePriceSummary(s.id, s.price, partnerRows);
  const bestPrice = typeof pricedStay.bestPrice === 'number' && pricedStay.bestPrice > 0 ? pricedStay.bestPrice : computed.bestPrice;
  const bestSource: PriceSourceLabel = pricedStay.bestSource ?? computed.bestSource;
  const firstRoom = s.rooms[0];
  const formatChecked = (iso: string | null): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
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
      {/* Spec icon grid (D6) — the key facts under the price, no scroll needed. */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { icon: 'building', label: 'Type', value: s.type },
          { icon: 'pin', label: 'Location', value: `${s.area}, ${s.city}` },
          { icon: 'bed', label: 'Rooms', value: `${s.rooms.length} room${s.rooms.length === 1 ? '' : 's'}` },
          { icon: 'user', label: 'Sleeps up to', value: s.rooms.length > 0 ? `${Math.max(...s.rooms.map((r) => r.sleeps))} guests` : '—' },
          { icon: 'tag', label: 'From', value: `${inr(s.price)} / night` },
          { icon: 'star', label: 'Rating', value: reviewCount === null ? '…' : reviewCount > 0 ? `★ ${reviewAvg} (${reviewCount})` : 'New — no reviews yet' },
        ].map((c) => (
          <div key={c.label} className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5">
            <span className="shrink-0 text-coral"><SpecIcon name={c.icon} /></span>
            <span className="min-w-0">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-faint">{c.label}</span>
              <span className="block truncate text-[13.5px] font-bold text-text">{c.value}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-4 max-w-3xl leading-relaxed text-dim">{s.desc}</p>
      {'mine' in s && s.mine && <p className="mt-3 w-fit rounded-full bg-coral/10 px-3 py-1 text-xs font-bold text-coral">Your listing</p>}
      {unavailable && <p className="mt-3 w-fit rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">Currently unavailable — the host has paused bookings for this stay.</p>}
      <h2 className="mt-8 text-xl font-bold">Amenities</h2>
      <div className="mt-3 flex flex-wrap gap-2">{s.amenities.map((a) => <span key={a} className="rounded-full border border-line px-3 py-1 text-sm">{a}</span>)}</div>
      <h2 id="rooms" className="mt-8 scroll-mt-24 text-xl font-bold">Rooms</h2>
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
      <section aria-label="Compare prices" className="mt-8">
        <div className="bf-card bf-lift rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Compare prices</h2>
              <p className="mt-1 text-sm text-dim">Per night, in INR — the lowest price across sources for this stay.</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-brand">{inr(bestPrice)} <span className="text-base font-normal text-faint">/ night</span></p>
              <p className="mt-1"><span className="rounded-full bg-coral px-2.5 py-1 text-[11px] font-bold text-white">Best price</span> <span className="text-sm text-dim">on {bestSource}</span></p>
            </div>
          </div>
          <ul className="mt-5 divide-y divide-line border-t border-line">
            {compareRows.map((row) => {
              const isBest = row.price != null && row.price === bestPrice && row.source === bestSource;
              const checked = formatChecked(row.checkedAt);
              const searchUrl = partnerSearchUrl(row.source, s.name, s.city);
              const isDirect = row.source === 'Brikflo Direct';
              return (
                <li key={row.source} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {row.source}
                      {isBest && <span className="ml-2 rounded-full bg-coral/10 px-2 py-0.5 text-[11px] font-bold text-coral">Best price</span>}
                    </span>
                    <span className="block text-xs text-faint">
                      {checked ? `Last checked ${checked}` : isDirect ? 'Brikflo\u2019s own price' : row.price != null ? 'Price on file' : 'No price stored'}
                    </span>
                  </span>
                  {row.price != null ? (
                    <span className="text-sm font-bold">{inr(row.price)} <span className="font-normal text-faint">/ night</span></span>
                  ) : searchUrl ? (
                    <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-coral px-3.5 py-2 text-sm font-bold text-white hover:bg-coral-dark">Check price ↗</a>
                  ) : (
                    <span className="text-sm text-faint">—</span>
                  )}
                  {isDirect ? (
                    unavailable ? (
                      <span className="rounded-xl bg-surface2 px-3.5 py-2 text-sm font-semibold text-faint">Booking paused</span>
                    ) : (
                      <Link href={`/stays/checkout?stay=${s.id}${firstRoom ? `&room=${encodeURIComponent(firstRoom.name)}` : ''}${tripParams}`} className="rounded-xl bg-coral px-3.5 py-2 text-sm font-bold text-white hover:bg-coral-dark">Book</Link>
                    )
                  ) : row.bookingUrl ? (
                    <a href={row.bookingUrl} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-line px-3.5 py-2 text-sm font-bold hover:border-coral hover:text-coral">Visit ↗</a>
                  ) : row.price != null && searchUrl ? (
                    <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-line px-3.5 py-2 text-sm font-bold hover:border-coral hover:text-coral">Check price ↗</a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-faint">{PRICE_NOTE}</p>
      </section>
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
      {/* Spacer so the fixed summary bar never covers the report button. */}
      <div className="h-24" aria-hidden />
      {/* Sticky summary bar (D4): price + primary action, always one tap away. */}
      <div className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-white/95 shadow-[0_-12px_28px_-12px_rgba(0,0,0,0.35)] backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-text">{s.name}</p>
            <p className="text-lg font-extrabold leading-tight text-brand">{inr(s.price)} <span className="text-xs font-semibold text-faint">/ night</span></p>
          </div>
          <a href="#rooms" className="shrink-0 rounded-xl bg-[#D92323] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#b91e1e]">See rooms</a>
        </div>
      </div>
    </div>
  );
}
