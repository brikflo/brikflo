'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getProperties, type ApiProperty } from '@/lib/api';
import { PROPERTIES } from '@/lib/data';
import { localityHref } from '@/lib/locality';

/** Localities index — built only from Brikflo's own live listings. */
export default function LocalitiesPage() {
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    getProperties('?limit=200').then((items) => { if (!cancelled) setApiProps(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const groups = useMemo(() => {
    const all = apiProps ?? PROPERTIES;
    const map = new Map<string, { city: string; locality: string; count: number }>();
    for (const p of all) {
      if (!p.locality) continue;
      const key = `${p.city}|||${p.locality}`;
      const g = map.get(key) ?? { city: p.city, locality: p.locality, count: 0 };
      g.count += 1;
      map.set(key, g);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.locality.localeCompare(b.locality));
  }, [apiProps]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/properties" className="text-sm font-bold text-dim hover:text-coral">← All properties</Link>
      <h1 className="mt-4 text-3xl font-bold">Localities</h1>
      <p className="mt-2 max-w-2xl text-dim">
        Every locality with live Brikflo listings. Each page shows the listings there,
        the median asking ₹/sq.ft computed from those live listings only, and resident
        reviews left on Brikflo. No outside market data — if a locality has too few
        listings, we say so instead of inventing a trend.
      </p>
      {groups.length === 0 ? (
        <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">No localities yet.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <Link key={`${g.city}-${g.locality}`} href={localityHref(g.city, g.locality)} className="bf-card bf-lift block rounded-2xl p-5">
              <h2 className="font-semibold">{g.locality}</h2>
              <p className="mt-1 text-sm text-dim">{g.city}</p>
              <p className="mt-2 text-sm font-semibold text-brand">{g.count} live listing{g.count !== 1 ? 's' : ''} →</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
