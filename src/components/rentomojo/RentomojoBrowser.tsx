'use client';
import { useMemo, useState } from 'react';
import { RENTOMOJO_CATEGORY_LABELS, type RentomojoCategory, type RentomojoListing } from '@/lib/rentomojo';
import { RentomojoCard } from './RentomojoCard';

type Tab = 'all' | RentomojoCategory;

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All rentals' },
  { id: 'furniture', label: RENTOMOJO_CATEGORY_LABELS.furniture },
  { id: 'appliances', label: RENTOMOJO_CATEGORY_LABELS.appliances },
  { id: 'packages', label: RENTOMOJO_CATEGORY_LABELS.packages },
];

/** Category tabs + city filter + rental card grid (client-side filtering
 * over the server-fetched listing set). */
export function RentomojoBrowser({ items }: { items: RentomojoListing[] }) {
  const [tab, setTab] = useState<Tab>('all');
  const [city, setCity] = useState('');

  const cities = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => (i.cities ?? []).forEach((c) => set.add(c)));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filtered = useMemo(
    () =>
      items.filter((i) => {
        if (tab !== 'all' && i.category !== tab) return false;
        if (city && !(i.cities ?? []).includes(city)) return false;
        return true;
      }),
    [items, tab, city],
  );

  return (
    <div>
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Rental category">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${tab === t.id ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label htmlFor="rentomojo-city" className="text-sm font-semibold text-dim">City</label>
        <select
          id="rentomojo-city"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25"
        >
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        {(tab !== 'all' || city) && (
          <button
            onClick={() => { setTab('all'); setCity(''); }}
            className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm font-bold text-dim hover:text-coral"
          >
            Clear filters
          </button>
        )}
      </div>

      <p className="mt-4 text-sm text-dim">
        {filtered.length} rental{filtered.length !== 1 ? 's' : ''} {city ? `in ${city}` : ''}
        {tab !== 'all' ? ` · ${TABS.find((t) => t.id === tab)?.label}` : ''}
      </p>

      {filtered.length > 0 ? (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((item) => (
            <RentomojoCard key={item.id} item={item} className="w-full" />
          ))}
        </div>
      ) : (
        <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">
          No rentals match these filters. Try another category or city.
        </p>
      )}
    </div>
  );
}
