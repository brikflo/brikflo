'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { JsonLd, faqJsonLd } from '@/lib/seo';
import { emi, inr } from '@/lib/data';
import { REGISTRATION_CAP, REGISTRATION_RATE_PCT, STAMP_DUTY_RATES, registrationEstimate, stampDutyRateForState } from '@/lib/stampDuty';


const TOOLS_FAQS = [
  { q: 'Are these calculators exact?', a: 'No — every figure here is indicative. Your lender confirms the final EMI, rate and eligibility, and your state\u2019s stamp duty and registration rates apply at the time you register.' },
  { q: 'How is EMI calculated?', a: 'On a reducing-balance basis: the EMI depends on the loan amount, the interest rate and the tenure. Paying extra towards the principal shortens the loan and reduces total interest — try the Prepayment tab.' },
  { q: 'What is stamp duty?', a: 'A state tax paid when a property is registered in the buyer\u2019s name. The rate varies by state and by the buyer\u2019s gender in some states, and registration charges apply on top. Check your state\u2019s figure in the Stamp duty tab.' },
  { q: 'What does rent vs buy assume?', a: 'Stamp duty is assumed at 6% of the home price in that comparison, and the rent-growth and price-growth rates are your own assumptions, not forecasts. It ignores tax benefits, maintenance, brokerage and moving costs.' },
];


const TABS = ['EMI', 'Eligibility', 'Affordability', 'Stamp duty', 'Rent vs buy', 'Prepayment'] as const;
type Tab = (typeof TABS)[number];

const input = 'mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm';
const label = 'text-sm font-medium';
const note = 'mt-3 text-xs text-faint';

function Num({ id, lab, value, set, min = 0, step }: { id: string; lab: string; value: number; set: (n: number) => void; min?: number; step?: number }) {
  return (
    <div>
      <label className={label} htmlFor={id}>{lab}</label>
      <input id={id} type="number" min={min} step={step} value={Number.isFinite(value) ? value : ''} onChange={(e) => set(+e.target.value || 0)} className={input} />
    </div>
  );
}

/** Max loan for a monthly EMI capacity (present value of an annuity). */
function maxLoanForEmi(monthlyCapacity: number, rate: number, years: number): number {
  if (monthlyCapacity <= 0 || rate <= 0 || years <= 0) return 0;
  const r = rate / 1200;
  const n = years * 12;
  return Math.round((monthlyCapacity * (Math.pow(1 + r, n) - 1)) / (r * Math.pow(1 + r, n)));
}

function loanBalance(principal: number, rate: number, years: number, monthsPaid: number): number {
  const r = rate / 1200;
  const monthly = emi(principal, rate, years);
  const k = Math.min(monthsPaid, years * 12);
  return Math.max(0, Math.round(principal * Math.pow(1 + r, k) - monthly * ((Math.pow(1 + r, k) - 1) / r)));
}

export default function ToolsPage() {
  const [tab, setTab] = useState<Tab>('EMI');

  // Deep link: /tools?tab=Eligibility (used by the homepage tools grid).
  // Read on mount from window.location (not useSearchParams) so the static
  // prerender needs no Suspense boundary.
  useEffect(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t && (TABS as readonly string[]).includes(t)) setTab(t as Tab);
    } catch { /* ignore — default EMI tab stands */ }
  }, []);

  // EMI
  const [emiPrice, setEmiPrice] = useState(10000000);
  const [emiDownPct, setEmiDownPct] = useState(20);
  const [emiRate, setEmiRate] = useState(8.5);
  const [emiYears, setEmiYears] = useState(20);
  const emiLoan = Math.round((emiPrice * (100 - emiDownPct)) / 100);
  const emiMonthly = emi(emiLoan, emiRate, emiYears);

  // Eligibility
  const [elIncome, setElIncome] = useState(150000);
  const [elExisting, setElExisting] = useState(0);
  const [elRate, setElRate] = useState(8.5);
  const [elYears, setElYears] = useState(20);
  const [elFoir, setElFoir] = useState(50);
  const elCapacity = Math.max(0, Math.round((elIncome * elFoir) / 100) - elExisting);
  const elMaxLoan = maxLoanForEmi(elCapacity, elRate, elYears);

  // Affordability
  const [afIncome, setAfIncome] = useState(150000);
  const [afDown, setAfDown] = useState(2000000);
  const [afRate, setAfRate] = useState(8.5);
  const [afYears, setAfYears] = useState(20);
  const [afFoir, setAfFoir] = useState(50);
  const afMaxLoan = maxLoanForEmi(Math.max(0, Math.round((afIncome * afFoir) / 100)), afRate, afYears);
  const afMaxPrice = afMaxLoan + afDown;

  // Stamp duty
  const [sdPrice, setSdPrice] = useState(10000000);
  const [sdState, setSdState] = useState('Maharashtra');
  const [sdRate, setSdRate] = useState(stampDutyRateForState('Maharashtra').rate);
  const [sdRegRate, setSdRegRate] = useState(1);
  const [sdRegCap, setSdRegCap] = useState(30000);
  const sdDuty = Math.round((sdPrice * sdRate) / 100);
  const sdReg = registrationEstimate(sdPrice, sdRegRate, sdRegCap);

  // Rent vs buy
  const [rbRent, setRbRent] = useState(30000);
  const [rbPrice, setRbPrice] = useState(10000000);
  const [rbDownPct, setRbDownPct] = useState(20);
  const [rbRate, setRbRate] = useState(8.5);
  const [rbYears, setRbYears] = useState(20);
  const [rbHorizon, setRbHorizon] = useState(10);
  const [rbRentGrowth, setRbRentGrowth] = useState(5);
  const [rbAppreciation, setRbAppreciation] = useState(4);
  const rbCalc = useMemo(() => {
    const down = Math.round((rbPrice * rbDownPct) / 100);
    const loan = rbPrice - down;
    const monthly = emi(loan, rbRate, rbYears);
    const months = rbHorizon * 12;
    const paidEmi = monthly * months;
    const balance = loanBalance(loan, rbRate, rbYears, months);
    const homeValue = Math.round(rbPrice * Math.pow(1 + rbAppreciation / 100, rbHorizon));
    const stamp = Math.round((rbPrice * 6) / 100); // shown as an editable assumption below via the stamp-duty tab
    const buyCost = down + paidEmi + stamp + registrationEstimate(rbPrice) - (homeValue - balance);
    let rentCost = 0;
    let monthlyRent = rbRent;
    for (let y = 0; y < rbHorizon; y++) {
      rentCost += monthlyRent * 12;
      monthlyRent = Math.round(monthlyRent * (1 + rbRentGrowth / 100));
    }
    return { buyCost, rentCost, monthly };
  }, [rbRent, rbPrice, rbDownPct, rbRate, rbYears, rbHorizon, rbRentGrowth, rbAppreciation]);

  // Prepayment
  const [ppLoan, setPpLoan] = useState(8000000);
  const [ppRate, setPpRate] = useState(8.5);
  const [ppYears, setPpYears] = useState(20);
  const [ppExtra, setPpExtra] = useState(5000);
  const ppCalc = useMemo(() => {
    const monthly = emi(ppLoan, ppRate, ppYears);
    const r = ppRate / 1200;
    const baseInterest = monthly * ppYears * 12 - ppLoan;
    let bal = ppLoan;
    let months = 0;
    let interest = 0;
    while (bal > 0 && months < 600) {
      const intr = bal * r;
      interest += intr;
      const pay = Math.min(bal + intr, monthly + ppExtra);
      bal = bal + intr - pay;
      months += 1;
    }
    const newInterest = Math.round(interest);
    return { monthly, baseInterest, months, newInterest, saved: baseInterest - newInterest, yearsSaved: ppYears * 12 - months };
  }, [ppLoan, ppRate, ppYears, ppExtra]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
      <Link href="/properties" className="text-sm font-bold text-dim hover:text-coral">← All properties</Link>
      <h1 className="mt-4 text-3xl font-bold">Home-buying calculators</h1>
      <p className="mt-2 text-dim">
        Free, lender-neutral tools that run entirely in your browser — no lender names, no lender rates,
        nothing is sent anywhere. Every result is <strong>indicative only</strong>: confirm the final
        figures with your bank or lawyer before you decide.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === t ? 'bg-coral text-white' : 'bg-surface2 text-dim hover:bg-line'}`}>{t}</button>
        ))}
      </div>

      <div className="bf-card mt-6 rounded-2xl p-5">
        {tab === 'EMI' && (
          <div>
            <h2 className="text-xl font-bold">EMI calculator</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Num id="emi-price" lab="Property price (₹)" value={emiPrice} set={setEmiPrice} />
              <Num id="emi-down" lab="Down payment (%)" value={emiDownPct} set={setEmiDownPct} />
              <Num id="emi-rate" lab="Interest rate (% p.a.) — enter your lender's rate" value={emiRate} set={setEmiRate} step={0.1} />
              <Num id="emi-years" lab="Tenure (years)" value={emiYears} set={setEmiYears} />
            </div>
            <div className="mt-4 rounded-xl bg-coral/10 p-4">
              <p className="text-sm text-dim">Loan amount</p><p className="text-lg font-bold">{inr(emiLoan)}</p>
              <p className="mt-2 text-sm text-dim">Monthly EMI</p><p className="text-2xl font-bold text-brand">{inr(emiMonthly)} / month</p>
            </div>
            <p className={note}>Indicative only. Actual EMI depends on the lender&apos;s rate and charges.</p>
          </div>
        )}

        {tab === 'Eligibility' && (
          <div>
            <h2 className="text-xl font-bold">Home-loan eligibility</h2>
            <p className="mt-1 text-sm text-dim">Estimates the largest loan your EMI capacity supports. Lenders typically allow total EMIs up to ~50% of monthly income — that percentage is an assumption you can change.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Num id="el-income" lab="Monthly income (₹)" value={elIncome} set={setElIncome} />
              <Num id="el-existing" lab="Existing monthly EMIs (₹)" value={elExisting} set={setElExisting} />
              <Num id="el-rate" lab="Interest rate (% p.a.)" value={elRate} set={setElRate} step={0.1} />
              <Num id="el-years" lab="Tenure (years)" value={elYears} set={setElYears} />
              <Num id="el-foir" lab="Max EMI as % of income (assumption)" value={elFoir} set={setElFoir} />
            </div>
            <div className="mt-4 rounded-xl bg-coral/10 p-4">
              <p className="text-sm text-dim">EMI you can afford</p><p className="text-lg font-bold">{inr(elCapacity)} / month</p>
              <p className="mt-2 text-sm text-dim">Maximum loan (indicative)</p><p className="text-2xl font-bold text-brand">{inr(elMaxLoan)}</p>
            </div>
            <p className={note}>Indicative only. Lenders also check credit score, employment, property value and their own policy — this is not an approval.</p>
          </div>
        )}

        {tab === 'Affordability' && (
          <div>
            <h2 className="text-xl font-bold">Affordability — how much home can you buy?</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Num id="af-income" lab="Monthly income (₹)" value={afIncome} set={setAfIncome} />
              <Num id="af-down" lab="Down payment saved (₹)" value={afDown} set={setAfDown} />
              <Num id="af-rate" lab="Interest rate (% p.a.)" value={afRate} set={setAfRate} step={0.1} />
              <Num id="af-years" lab="Tenure (years)" value={afYears} set={setAfYears} />
              <Num id="af-foir" lab="Max EMI as % of income (assumption)" value={afFoir} set={setAfFoir} />
            </div>
            <div className="mt-4 rounded-xl bg-coral/10 p-4">
              <p className="text-sm text-dim">Maximum loan (indicative)</p><p className="text-lg font-bold">{inr(afMaxLoan)}</p>
              <p className="mt-2 text-sm text-dim">Maximum home price</p><p className="text-2xl font-bold text-brand">{inr(afMaxPrice)}</p>
            </div>
            <p className={note}>Indicative only. Remember stamp duty and registration (5–7% extra) are not in this price — use the Stamp duty tab.</p>
          </div>
        )}

        {tab === 'Stamp duty' && (
          <div>
            <h2 className="text-xl font-bold">Stamp duty &amp; registration</h2>
            <p className="mt-1 text-sm text-dim">Rates below are <strong>approximate assumptions you can edit</strong> — not official figures. Confirm against your state&apos;s official source before budgeting.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Num id="sd-price" lab="Property price (₹)" value={sdPrice} set={setSdPrice} />
              <div>
                <label className={label} htmlFor="sd-state">State</label>
                <select id="sd-state" value={sdState} onChange={(e) => { setSdState(e.target.value); setSdRate(stampDutyRateForState(e.target.value).rate); setSdRegRate(REGISTRATION_RATE_PCT); setSdRegCap(REGISTRATION_CAP); }} className={input}>
                  {STAMP_DUTY_RATES.map((r) => <option key={r.state}>{r.state}</option>)}
                </select>
              </div>
              <Num id="sd-rate" lab="Stamp-duty rate (% — editable assumption)" value={sdRate} set={setSdRate} step={0.05} />
              <Num id="sd-reg-rate" lab="Registration rate (% — editable assumption)" value={sdRegRate} set={setSdRegRate} step={0.1} />
              <Num id="sd-reg-cap" lab="Registration cap (₹ — editable assumption)" value={sdRegCap} set={setSdRegCap} />
            </div>
            <p className="mt-2 text-xs text-faint">{stampDutyRateForState(sdState).note}</p>
            <div className="mt-4 rounded-xl bg-coral/10 p-4">
              <p className="text-sm text-dim">Stamp duty (~{sdRate}%)</p><p className="text-lg font-bold">{inr(sdDuty)}</p>
              <p className="mt-2 text-sm text-dim">Registration</p><p className="text-lg font-bold">{inr(sdReg)}</p>
              <p className="mt-2 text-sm text-dim">Total extra over the price</p><p className="text-2xl font-bold text-brand">{inr(sdDuty + sdReg)}</p>
            </div>
            <p className={note}>Indicative only. Rates vary by state, city, buyer and property value; charges are usually on the higher of agreement value or circle rate.</p>
          </div>
        )}

        {tab === 'Rent vs buy' && (
          <div>
            <h2 className="text-xl font-bold">Rent vs buy</h2>
            <p className="mt-1 text-sm text-dim">Compares total cash cost over the years you plan to stay. Stamp duty is assumed at 6% of the home price here — check your state&apos;s figure in the Stamp duty tab.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Num id="rb-rent" lab="Monthly rent today (₹)" value={rbRent} set={setRbRent} />
              <Num id="rb-price" lab="Home price (₹)" value={rbPrice} set={setRbPrice} />
              <Num id="rb-down" lab="Down payment (%)" value={rbDownPct} set={setRbDownPct} />
              <Num id="rb-rate" lab="Home-loan rate (% p.a.)" value={rbRate} set={setRbRate} step={0.1} />
              <Num id="rb-years" lab="Loan tenure (years)" value={rbYears} set={setRbYears} />
              <Num id="rb-horizon" lab="Years you plan to stay" value={rbHorizon} set={setRbHorizon} />
              <Num id="rb-growth" lab="Annual rent growth (% — assumption)" value={rbRentGrowth} set={setRbRentGrowth} step={0.5} />
              <Num id="rb-appr" lab="Annual home-price growth (% — assumption)" value={rbAppreciation} set={setRbAppreciation} step={0.5} />
            </div>
            <div className="mt-4 rounded-xl bg-coral/10 p-4">
              <p className="text-sm text-dim">EMI if you buy</p><p className="text-lg font-bold">{inr(rbCalc.monthly)} / month</p>
              <p className="mt-2 text-sm text-dim">Total cost of renting ({rbHorizon} yrs)</p><p className="text-lg font-bold">{inr(rbCalc.rentCost)}</p>
              <p className="mt-2 text-sm text-dim">Total net cost of buying ({rbHorizon} yrs, after home value minus loan left)</p><p className="text-lg font-bold">{inr(rbCalc.buyCost)}</p>
              <p className="mt-3 text-base font-bold text-brand">
                {rbCalc.buyCost < rbCalc.rentCost
                  ? `Buying costs about ${inr(rbCalc.rentCost - rbCalc.buyCost)} less over ${rbHorizon} years.`
                  : `Renting costs about ${inr(rbCalc.buyCost - rbCalc.rentCost)} less over ${rbHorizon} years.`}
              </p>
            </div>
            <p className={note}>Indicative only. Ignores tax benefits, maintenance, brokerage and moving costs; growth rates are your assumptions, not forecasts.</p>
          </div>
        )}

        {tab === 'Prepayment' && (
          <div>
            <h2 className="text-xl font-bold">Prepayment — what extra payments save</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Num id="pp-loan" lab="Loan amount (₹)" value={ppLoan} set={setPpLoan} />
              <Num id="pp-rate" lab="Interest rate (% p.a.)" value={ppRate} set={setPpRate} step={0.1} />
              <Num id="pp-years" lab="Tenure (years)" value={ppYears} set={setPpYears} />
              <Num id="pp-extra" lab="Extra payment every month (₹)" value={ppExtra} set={setPpExtra} />
            </div>
            <div className="mt-4 rounded-xl bg-coral/10 p-4">
              <p className="text-sm text-dim">Monthly EMI</p><p className="text-lg font-bold">{inr(ppCalc.monthly)} / month</p>
              <p className="mt-2 text-sm text-dim">Total interest without prepayment</p><p className="text-lg font-bold">{inr(ppCalc.baseInterest)}</p>
              <p className="mt-2 text-sm text-dim">Total interest with prepayment</p><p className="text-lg font-bold">{inr(ppCalc.newInterest)}</p>
              <p className="mt-2 text-sm text-dim">Interest saved</p><p className="text-2xl font-bold text-brand">{inr(ppCalc.saved)}</p>
              <p className="mt-2 text-sm text-dim">Loan finishes {Math.floor(ppCalc.yearsSaved / 12)} yrs {ppCalc.yearsSaved % 12} mo early ({Math.floor(ppCalc.months / 12)} yrs {ppCalc.months % 12} mo instead of {ppYears} yrs)</p>
            </div>
            <p className={note}>Indicative only. Check your lender&apos;s prepayment charges — some fixed-rate loans charge a fee.</p>
          </div>
        )}
      </div>
      <p className="mt-4 text-sm text-dim">Buying or renting? Read the <Link href="/guides" className="font-semibold text-coral hover:underline">buyer &amp; renter guides</Link>, or browse <Link href="/properties" className="font-semibold text-coral hover:underline">properties</Link>.</p>
      <section className="mt-10">
        <h2 className="text-xl font-bold">Frequently asked questions</h2>
        <div className="mt-4 space-y-4">
          {TOOLS_FAQS.map((f) => (
            <details key={f.q} className="bf-card rounded-2xl p-5">
              <summary className="cursor-pointer font-semibold">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-dim">{f.a}</p>
            </details>
          ))}
        </div>
        <JsonLd data={faqJsonLd(TOOLS_FAQS)} />
      </section>
    </div>
  );
}
