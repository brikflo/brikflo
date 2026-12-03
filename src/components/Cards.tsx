'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { Property, Product, Stay, inr } from '@/lib/data';
import type { PriceSource } from '@/lib/priceSources';
import { useSaved } from '@/lib/saved';
import { localityHref } from '@/lib/locality';

/** Stagger delay for list entrances: --i is the card's index in its grid
 * (bf-rise caps the delay at 11 items in globals.css). */
function riseStyle(index?: number): CSSProperties | undefined {
  return index === undefined ? undefined : { '--i': index } as CSSProperties;
}

/** Card image with a shimmer placeholder until it loads, and a graceful
 * fallback if the URL is dead (never shows a broken-image icon).
 * Unsplash photos (the whole seed catalogue) go through next/image — AVIF /
 * WebP + responsive sizes, explicitly 800x600 so the aspect box is reserved
 * before the bytes arrive. Any other URL (user uploads, data: previews)
 * renders as a plain <img> with explicit width/height + lazy + async decode,
 * so next/image never 400s on an unlisted host. */
function CardImg({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState(false);
  const imgClass = `h-full w-full object-cover transition duration-500 group-hover:scale-105 ${loaded ? 'opacity-100' : 'opacity-0'}`;
  return (
    <>
      {!loaded && !broken && <div className="bf-shimmer absolute inset-0" aria-hidden />}
      {broken ? (
        <div className="flex h-full w-full items-center justify-center bg-surface2 text-faint" role="img" aria-label={alt}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" />
          </svg>
        </div>
      ) : src.startsWith('https://images.unsplash.com/') ? (
        <Image src={src} alt={alt} width={800} height={600} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" loading="lazy" onLoad={() => setLoaded(true)} onError={() => setBroken(true)} className={imgClass} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} width={800} height={600} loading="lazy" decoding="async" onLoad={() => setLoaded(true)} onError={() => setBroken(true)} className={imgClass} />
      )}
    </>
  );
}

function SaveBtn({ id }: { id: string }) {
  const { toggle, isSaved } = useSaved();
  const saved = isSaved(id);
  return (
    <button
      onClick={(e) => { e.preventDefault(); toggle(id); }}
      aria-label={saved ? 'Remove from saved' : 'Save item'}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-black/35 backdrop-blur transition hover:bg-black/50 active:scale-90"
    >
      <svg key={String(saved)} width="17" height="17" viewBox="0 0 24 24" fill={saved ? '#D92323' : 'none'} stroke={saved ? '#D92323' : '#fff'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={saved ? 'bf-pop' : undefined}>
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      </svg>
    </button>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="text-[13px] leading-none tracking-wide" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} style={{ color: i <= Math.round(rating) ? '#D92323' : '#E7E7EA' }}>★</span>
      ))}
    </span>
  );
}

function BedIcon() {
  return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 4v16" /><path d="M2 8h18a2 2 0 0 1 2 2v10" /><path d="M2 17h20" /><path d="M6 8v9" /></svg>);
}
function AreaIcon() {
  return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></svg>);
}
function SofaIcon() {
  return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3" /><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z" /><path d="M4 18v2" /><path d="M20 18v2" /></svg>);
}
function PinIcon() {
  return (<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>);
}

function propertyBadge(p: Property): string {
  if (p.listingType === 'Rent') return 'For rent';
  if (p.listingType === 'PG') return 'PG & Co-living';
  if (p.listingType === 'Commercial') return 'Commercial';
  if (p.listingType === 'Plot') return 'Plot';
  return p.rera ? 'Featured' : 'New launch';
}

export function PropertyCard({ p, className = '', index }: { p: Property; className?: string; index?: number }) {
  const router = useRouter();
  const isRental = p.listingType === 'Rent' || p.listingType === 'PG';
  const priceNote = isRental ? 'per month' : `₹${Math.round(p.price / p.area).toLocaleString('en-IN')} / sq.ft.`;
  return (
    <Link href={`/properties/${p.id}`} style={riseStyle(index)} className={`bf-card bf-lift bf-rise bf-press group block overflow-hidden ${className}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-surface2">
        <CardImg src={p.img} alt={p.title} />
        <span className="absolute left-3 top-3 rounded-full bg-segprop px-2.5 py-1 text-[11px] font-bold text-white">{propertyBadge(p)}</span>
        <span className="absolute right-3 top-3"><SaveBtn id={p.id} /></span>
        {p.rera && (
          <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>
            RERA Verified
          </span>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-lg font-extrabold text-text">{p.priceLabel}</p>
          {p.rating > 0 ? <span className="mt-1 text-[11px] font-medium text-faint">★ {p.rating}</span> : <span className="mt-1 text-[11px] font-medium text-faint">New</span>}
        </div>
        <h3 className="mt-0.5 truncate text-[15px] font-semibold text-text">{p.title}</h3>
        <p className="mt-0.5 flex items-center gap-1 text-[13px] text-dim"><PinIcon /><span
          role="link"
          tabIndex={0}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); router.push(localityHref(p.city, p.locality)); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); router.push(localityHref(p.city, p.locality)); } }}
          className="cursor-pointer font-semibold text-coral hover:underline"
        >{p.locality}</span>, {p.city}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-[12.5px] text-dim">
          {p.bhk ? <span className="flex items-center gap-1.5"><BedIcon />{p.bhk} BHK</span> : null}
          <span className="flex items-center gap-1.5"><AreaIcon />{p.area.toLocaleString('en-IN')} sq.ft.</span>
          <span className="flex items-center gap-1.5"><SofaIcon />{p.furnishing}</span>
        </div>
        <p className="mt-2 truncate text-[11.5px] text-faint">{priceNote} · Posted by {p.postedBy}</p>
      </div>
    </Link>
  );
}

export function ProductCard({ m, className = '', index }: { m: Product; className?: string; index?: number }) {
  const used = m.condition !== 'New';
  return (
    <Link href={`/marketplace/${m.id}`} style={riseStyle(index)} className={`bf-card bf-lift bf-rise bf-press group block overflow-hidden ${className}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-surface2">
        <CardImg src={m.img} alt={m.title} />
        <span className="absolute left-3 top-3 rounded-full bg-segmarket px-2.5 py-1 text-[11px] font-bold text-white">{m.condition}</span>
        <span className="absolute right-3 top-3"><SaveBtn id={m.id} /></span>
      </div>
      <div className="p-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-display text-lg font-extrabold text-text">
            {inr(m.price)} <span className="text-[13px] font-normal text-faint line-through">{inr(m.mrp)}</span>
          </p>
          {used && <span className="text-[11px] font-semibold text-text">Negotiable</span>}
        </div>
        <h3 className="mt-0.5 line-clamp-2 min-h-[40px] text-[14.5px] font-semibold leading-snug text-text">{m.title}</h3>
        <p className="mt-1 flex items-center justify-between text-[12.5px] text-dim">
          <span>{m.category} · {m.city}</span>
          {m.rating > 0 ? <span className="text-faint">★ {m.rating}</span> : <span className="text-faint">New</span>}
        </p>
      </div>
    </Link>
  );
}

export function StayCard({ s, className = '', index }: { s: Stay & { bestPrice?: number; priceSources?: PriceSource[] }; className?: string; index?: number }) {
  // Displayed price is the best (lowest) price when the API compared sources;
  // filtering/sorting elsewhere still uses the stay's own Direct price.
  const bestPrice = typeof s.bestPrice === 'number' && s.bestPrice > 0 ? s.bestPrice : s.price;
  const hasPartnerPrice = (s.priceSources ?? []).some((p) => p.source !== 'Brikflo Direct' && p.price != null && p.price > 0);
  // Tag only when a real comparison exists. List responses carry bestPrice
  // but not priceSources (backend strips them); bestPrice < price can only
  // happen when a stored partner price undercuts Direct, since bestPrice is
  // the min over stored rows + Direct — so it is proof of a cheaper partner
  // price even when the rows themselves are not attached.
  const showBestTag = bestPrice < s.price && (s.priceSources === undefined || hasPartnerPrice);
  const taxes = Math.round(bestPrice * 0.12);
  return (
    <Link href={`/stays/${s.id}`} style={riseStyle(index)} className={`bf-card bf-lift bf-rise bf-press group block overflow-hidden ${className}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-surface2">
        <CardImg src={s.img} alt={s.name} />
        <span className="absolute left-3 top-3 rounded-full bg-segstay px-2.5 py-1 text-[11px] font-bold text-white">{s.type}</span>
        <span className="absolute right-3 top-3"><SaveBtn id={s.id} /></span>
        {s.rating > 0 ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">★ {s.rating} ({s.reviews.toLocaleString('en-IN')})</span>
        ) : s.reviews > 0 ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">{s.reviews.toLocaleString('en-IN')} reviews</span>
        ) : (
          <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">New</span>
        )}
      </div>
      <div className="p-4">
        <h3 className="truncate text-[15.5px] font-semibold text-text">{s.name}</h3>
        <p className="mt-0.5 text-[13px] text-dim">{s.area}, {s.city}</p>
        {s.rating > 0 ? <div className="mt-2"><Stars rating={s.rating} /></div> : null}
        <div className="bf-fade-right mt-2 flex flex-nowrap gap-1.5 overflow-hidden">
          {s.amenities.slice(0, 2).map((a) => (
            <span key={a} className="shrink-0 whitespace-nowrap rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-medium text-dim">{a}</span>
          ))}
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <p className="font-display text-lg font-extrabold text-text">from {inr(bestPrice)} <span className="font-sans text-xs font-normal text-faint">per night + {inr(taxes)} taxes</span>{showBestTag && <span className="ml-2 rounded-full bg-coral/10 px-2 py-0.5 align-middle font-sans text-[11px] font-bold text-coral">Best price</span>}</p>
        </div>
      </div>
    </Link>
  );
}
