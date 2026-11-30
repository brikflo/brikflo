// Sponsored ad slot (feature/advertisements — Worker C, UI side).
//
// One live ad per placement, fetched from the public endpoint
// GET /api/ads?placement=... (see src/lib/adsApi.ts). The same
// component and the same API serve the web portal and the Android app:
// the app loads the live site, so server-rendered slots from this API
// are what it shows too — nothing app-specific is built here.
//
// Rules enforced here, not left to callers:
//  - Renders NOTHING (not even an empty box) while loading, on any
//    fetch failure, or when no live ad exists.
//  - At most ONE ad per slot — getFirstLiveAd() caps the fetch at 1.
//  - Every rendered ad carries a visible "Ad" badge AND a "Sponsored"
//    caption at all times — an ad can never render unlabelled.
//  - The link (when present and safe) opens in a new tab.
//  - Only Brikflo house ads exist; no third-party advertiser or brand
//    is invented anywhere in this component.
'use client';

import { useEffect, useState } from 'react';
import { getFirstLiveAd, isSafeAdLink, type AdPlacement, type ApiAdvertisement } from '@/lib/adsApi';

export type { AdPlacement };

export function AdSlot({
  placement,
  className = '',
}: {
  placement: AdPlacement;
  className?: string;
}) {
  const [ad, setAd] = useState<ApiAdvertisement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getFirstLiveAd(placement)
      .then((a) => { if (!cancelled) setAd(a); })
      .catch(() => { /* getFirstLiveAd never throws; kept for safety */ })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [placement]);

  // No live ad (or still loading / fetch failed): render nothing —
  // never an empty box, never a placeholder.
  if (!loaded || !ad) return null;

  const href = isSafeAdLink(ad.linkUrl) ? (ad.linkUrl as string) : null;

  const inner = (
    <>
      <div className="relative h-44 shrink-0 overflow-hidden sm:h-auto sm:w-72">
        {ad.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ad.imageUrl} alt={ad.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-coral/10 px-4 text-center font-display text-lg font-extrabold text-coral">
            {ad.title}
          </div>
        )}
        {/* "Ad" label — always on the creative, never removable. */}
        <span className="absolute left-3 top-3 rounded-full bg-[#0A0A0A] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow">
          Ad
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center p-5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Sponsored</p>
        <p className="mt-1 font-display text-lg font-extrabold leading-snug text-text sm:text-xl">{ad.title}</p>
        {href && (
          <p className="mt-2 text-sm font-bold text-coral">
            {ad.linkUrl?.startsWith('/') ? 'Open on Brikflo →' : 'Visit site →'}
          </p>
        )}
      </div>
    </>
  );

  const cardClass =
    'bf-card bf-lift block overflow-hidden rounded-2xl text-left';
  const layoutClass = 'flex flex-col sm:flex-row';

  return (
    <div className={className} data-testid="ad-slot" data-placement={placement} aria-label="Sponsored advertisement">
      {href ? (
        <a href={href} target="_blank" rel="sponsored noopener noreferrer" className={`${cardClass} ${layoutClass}`}>
          {inner}
        </a>
      ) : (
        <div className={`${cardClass} ${layoutClass}`}>{inner}</div>
      )}
    </div>
  );
}
