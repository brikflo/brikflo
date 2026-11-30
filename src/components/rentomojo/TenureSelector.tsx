'use client';
import { useState } from 'react';
import { inr } from '@/lib/data';
import { TENURES, depositForTenure, rentForTenure, type RentomojoListing } from '@/lib/rentomojo';

/**
 * Tenure picker for a Rentomojo detail page. Selecting a tenure updates
 * the displayed monthly rent (from rent_by_tenure) and the refundable
 * deposit (deposit_months x that month's rent). All rents indicative.
 */
export function TenureSelector({ listing }: { listing: RentomojoListing }) {
  const [tenure, setTenure] = useState<number>(12);
  const monthly = rentForTenure(listing, tenure);
  const deposit = depositForTenure(listing, tenure);
  const depositMonths = typeof listing.deposit_months === 'number' && listing.deposit_months > 0 ? listing.deposit_months : 1;

  return (
    <div>
      <p className="text-sm font-bold text-text">Choose your tenure</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Rental tenure in months">
        {TENURES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTenure(t)}
            aria-pressed={tenure === t}
            className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              tenure === t ? 'bg-navy text-white' : 'border border-line bg-white text-dim hover:border-coral hover:text-coral'
            }`}
          >
            {t} months
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-2xl bg-bgsoft p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-display text-2xl font-extrabold text-text">
            {inr(monthly)} <span className="font-sans text-sm font-semibold text-dim">/month</span>
          </p>
          <span className="rounded-full bg-coral/10 px-2.5 py-1 text-[11px] font-bold text-brand">Indicative · {tenure}-month tenure</span>
        </div>
        <p className="mt-1 text-[13px] text-dim">
          Refundable deposit: {inr(deposit)} ({depositMonths} month{depositMonths !== 1 ? 's' : ''} rent · 100% refundable)
        </p>
        <p className="mt-1 text-[13px] text-dim">
          Total to start: {inr(monthly + deposit)} (first month&apos;s rent + refundable deposit)
        </p>
        <p className="mt-2 text-xs leading-relaxed text-faint">
          Prices indicative — final price confirmed on Rentomojo. Longer tenures usually mean lower monthly rent.
        </p>
      </div>
    </div>
  );
}
