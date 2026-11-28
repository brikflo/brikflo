'use client';
import { useState } from 'react';
import { emi, inr } from '@/lib/data';

export default function EmiCalculator({ price }: { price: number }) {
  const [downPct, setDownPct] = useState(20);
  const [rate, setRate] = useState(8.5);
  const [years, setYears] = useState(20);
  const loan = Math.round((price * (100 - downPct)) / 100);
  const monthly = emi(loan, rate, years);
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <h3 className="font-semibold">EMI Calculator</h3>
      <label className="mt-4 block text-sm font-medium">Down payment: {downPct}% ({inr(price - loan)})</label>
      <input type="range" min={0} max={50} value={downPct} onChange={(e) => setDownPct(+e.target.value)} className="w-full accent-[#D92323]" aria-label="Down payment percent" />
      <label className="mt-3 block text-sm font-medium">Interest rate: {rate}% p.a.</label>
      <input type="range" min={7} max={12} step={0.1} value={rate} onChange={(e) => setRate(+e.target.value)} className="w-full accent-[#D92323]" aria-label="Interest rate" />
      <label className="mt-3 block text-sm font-medium">Tenure: {years} years</label>
      <input type="range" min={5} max={30} value={years} onChange={(e) => setYears(+e.target.value)} className="w-full accent-[#D92323]" aria-label="Tenure years" />
      <div className="mt-4 rounded-xl bg-brand-light p-4">
        <p className="text-sm text-gray-600">Loan amount</p><p className="text-lg font-bold">{inr(loan)}</p>
        <p className="mt-2 text-sm text-gray-600">Monthly EMI</p><p className="text-2xl font-bold text-brand">{inr(monthly)} / month</p>
      </div>
      <p className="mt-2 text-xs text-gray-500">Indicative only. Actual EMI depends on the lender&apos;s rate and charges.</p>
    </div>
  );
}
