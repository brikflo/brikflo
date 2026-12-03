'use client';
import Link from 'next/link';
import { useState } from 'react';
import { inr } from '@/lib/data';
import { RENTOMOJO_CATEGORY_LABELS, fromRent, type RentomojoListing } from '@/lib/rentomojo';
import { rentomojoImage } from './fallbackImages';

/** Card image with a shimmer placeholder until it loads, and a graceful
 * fallback if the URL is dead (never shows a broken-image icon). Mirrors
 * the CardImg pattern in src/components/Cards.tsx. */
function CardImg({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState(false);
  return (
    <>
      {!loaded && !broken && <div className="absolute inset-0 animate-pulse bg-surface2" aria-hidden />}
      {broken ? (
        <div className="flex h-full w-full items-center justify-center bg-surface2 text-faint" role="img" aria-label={alt}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" />
          </svg>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" onLoad={() => setLoaded(true)} onError={() => setBroken(true)} className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${loaded ? 'opacity-100' : 'opacity-0'}`} />
      )}
    </>
  );
}

export function RentomojoCard({ item, className = '' }: { item: RentomojoListing; className?: string }) {
  const cities = item.cities ?? [];
  const shownCities = cities.slice(0, 3);
  const extraCities = cities.length - shownCities.length;
  // Single source of truth for the "from" price (see fromRent): the
  // lowest tenure rent, labelled with its tenure.
  const from = fromRent(item);
  return (
    <Link href={`/marketplace/rentomojo/${item.slug}`} className={`bf-card bf-lift group block overflow-hidden ${className}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-surface2">
        <CardImg src={rentomojoImage(item)} alt={item.title} />
        <span className="absolute left-3 top-3 rounded-full bg-navy px-2.5 py-1 text-[11px] font-bold text-white">
          {RENTOMOJO_CATEGORY_LABELS[item.category]}
        </span>
        <span className="absolute right-3 top-3 rounded-full bg-coral px-2.5 py-1 text-[11px] font-bold text-white">For rent</span>
      </div>
      <div className="p-4">
        <p className="font-display text-lg font-extrabold text-text">
          from {inr(from.rent)} <span className="font-sans text-sm font-semibold text-dim">/month</span>
        </p>
        <p className="text-[11.5px] font-semibold text-coral">Indicative rent{from.tenure ? ` · ${from.tenure}-month plan` : ''}</p>
        <h3 className="mt-1.5 line-clamp-2 min-h-[40px] text-[14.5px] font-semibold leading-snug text-text">{item.title}</h3>
        <p className="mt-1 text-[12.5px] text-dim">
          {item.subcategory ? `${item.subcategory} · ` : ''}Tenures 3–36 months · Deposit ~1 month&apos;s rent
        </p>
        {cities.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {shownCities.map((c) => (
              <span key={c} className="rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-medium text-dim">{c}</span>
            ))}
            {extraCities > 0 && <span className="rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-medium text-dim">+{extraCities} more</span>}
          </div>
        )}
        <p className="mt-3 border-t border-line pt-2.5 text-[11.5px] leading-relaxed text-faint">
          Prices indicative — final price confirmed on Rentomojo.
        </p>
      </div>
    </Link>
  );
}
