'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getProperties, type ApiProperty } from '@/lib/api';
import { PROPERTIES } from '@/lib/data';
import { localityHref } from '@/lib/locality';

interface DirRow {
  locality: string;
  city: string;
  count: number;
  pincode: string | null;
  state: string | null;
  source: 'listing' | 'directory';
}

/** Localities index — live Brikflo listing localities first, plus a
 *  pan-India directory search (official All India Pincode Directory:
 *  locality + PIN code + city + state) so location search works with
 *  0 listings. Directory rows never invent a listing count. */
export default function LocalitiesPage() {
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [dirQuery, setDirQuery] = useState('');
  const [dirRows, setDirRows] = useState<DirRow[] | null>(null);
  const [dirLoading, setDirLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getProperties('?limit=200').then((items) => { if (!cancelled) setApiProps(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const q = dirQuery.trim();
    if (q.length < 2) { setDirRows(null); return; }
    setDirLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/localities?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((d) => { if (!cancelled) setDirRows((d.items ?? []) as DirRow[]); })
        .catch(() => { if (!cancelled) setDirRows([]); })
        .finally(() => { if (!cancelled) setDirLoading(false); });
    }, 250);
    let cancelled = false;
    return () => { cancelled = true; clearTimeout(t); };
  }, [dirQuery]);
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
        Search any locality in India — with its PIN code — from the official
        All India Pincode Directory. Localities with live Brikflo listings are
        listed below with their counts.
      </p>

      <div className="mt-6 max-w-2xl">
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="loc-search">
          Search localities across India
        </label>
        <input
          id="loc-search"
          value={dirQuery}
          onChange={(e) => setDirQuery(e.target.value)}
          placeholder="Type a locality or PIN code — e.g. Koramangala or 560034"
          className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25"
          autoComplete="off"
        />
        {dirLoading && <p className="mt-2 text-sm text-dim">Searching…</p>}
        {dirRows !== null && dirQuery.trim().length >= 2 && !dirLoading && (
          dirRows.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-bgsoft p-4 text-sm text-dim">No locality matches that search.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
              {dirRows.map((r) => (
                <li key={`${r.city}-${r.locality}-${r.pincode ?? ''}`}>
                  <Link href={localityHref(r.city, r.locality)} className="block px-4 py-3 hover:bg-surface2">
                    <span className="font-semibold">{r.locality}</span>
                    {r.pincode ? <span className="ml-2 text-sm text-dim">· PIN {r.pincode}</span> : null}
                    <span className="block text-sm text-dim">
                      {r.city}{r.state ? `, ${r.state}` : ''} · {r.source === 'listing' && r.count > 0 ? `${r.count} live listing${r.count !== 1 ? 's' : ''}` : 'No listings yet'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        )}
      </div>

      <h2 className="mt-10 text-xl font-bold">Localities with live listings</h2>
      <p className="mt-1 max-w-2xl text-sm text-dim">
        Each page shows the listings there, the median asking ₹/sq.ft computed from those live listings only, and resident
        reviews left on Brikflo. No outside market data — if a locality has too few listings, we say so instead of inventing a trend.
      </p>
      {groups.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-bgsoft p-8 text-center text-dim">No localities with live listings yet.</p>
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
