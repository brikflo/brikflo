'use client';
import Link from 'next/link';
import { inr } from '@/lib/data';
import { stateForCity, totalCostEstimate } from '@/lib/stampDuty';

/** Total-cost view for Buy listings: price + stamp duty + registration
 *  estimate, from the same labelled assumptions as /tools. Shown as an
 *  estimate RANGE, never as a quoted charge. */
export default function TotalCostCard({ price, city }: { price: number; city: string }) {
  const state = stateForCity(city);
  const est = totalCostEstimate(price, state);
  return (
    <div className="bf-card bf-lift rounded-2xl p-5">
      <h3 className="font-semibold">Total cost — estimate</h3>
      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-faint">Property price</dt><dd className="font-medium">{inr(price)}</dd></div>
        <div className="flex justify-between"><dt className="text-faint">Stamp duty ({state}, ~{est.stampDutyRate}%)</dt><dd className="font-medium">{inr(est.stampDuty)}</dd></div>
        <div className="flex justify-between"><dt className="text-faint">Registration (1%, capped ₹30,000)</dt><dd className="font-medium">{inr(est.registration)}</dd></div>
        <div className="flex justify-between border-t border-line pt-2"><dt className="font-semibold">Estimated total</dt><dd className="font-bold text-brand">{inr(est.low)} – {inr(est.high)}</dd></div>
      </dl>
      <p className="mt-3 text-xs text-faint">
        Estimate only — not a quoted charge. Stamp-duty rates are approximate assumptions
        (they vary by state, city and buyer); registration is assumed at 1% capped at ₹30,000.
        The range allows ±1 point of duty for local variation. Confirm the exact amount
        with your lawyer or the state registration office.{' '}
        <Link href="/tools" className="font-semibold text-coral hover:underline">Adjust the rates in the calculator hub →</Link>
      </p>
    </div>
  );
}
