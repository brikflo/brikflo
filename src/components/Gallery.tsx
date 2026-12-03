'use client';
import { useState } from 'react';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80';

/** Multi-photo gallery. `images` is the poster's own photo list (max 6);
 *  when empty, the single legacy photo is shown instead. The cover photo
 *  (`main`) is shown first when it is a user upload not already in the
 *  gallery — a poster uploading main + gallery photos must see all of them. */
export default function Gallery({ images, main, alt, fallback }: {
  images: string[];
  main: string;
  alt: string;
  fallback?: string;
}) {
  const all = images.length > 0
    ? (main.startsWith('data:image/') && !images.includes(main) ? [main, ...images] : images)
    : [main];
  const [active, setActive] = useState(0);
  const [broken, setBroken] = useState(false);
  const fb = fallback ?? FALLBACK_IMG;
  const src = broken ? fb : all[Math.min(active, all.length - 1)];
  return (
    <div>
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          width={1200}
          height={900}
          fetchPriority="high"
          decoding="async"
          onError={(e) => { const t = e.currentTarget; if (t.src !== fb) { t.src = fb; } else setBroken(true); }}
          className="h-72 w-full rounded-3xl object-cover sm:h-96"
        />
        {all.length > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-3 py-1 text-xs font-bold text-white backdrop-blur">
            {active + 1} / {all.length} photos
          </span>
        )}
      </div>
      {all.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {all.map((im, i) => (
            <button
              key={`${i}-${im.slice(0, 24)}`}
              type="button"
              onClick={() => { setActive(i); setBroken(false); }}
              aria-label={`Photo ${i + 1} of ${all.length}`}
              aria-pressed={active === i}
              className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${active === i ? 'border-coral' : 'border-transparent opacity-70 hover:opacity-100'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im} alt={`${alt} — photo ${i + 1}`} width={80} height={64} loading="lazy" decoding="async" onError={(e) => { const t = e.currentTarget; if (t.src !== fb) t.src = fb; }} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
