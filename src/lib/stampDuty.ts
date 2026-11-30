// Shared stamp-duty / registration assumptions (Round 4 wave 2).
// These are APPROXIMATE, user-editable assumptions — not scraped lender or
// government data, and not a quoted charge. Every UI that uses them labels
// them as such and lets the user change the rate. Rates below are rough
// all-in stamp-duty percentages for a typical residential purchase; several
// states vary by buyer gender, property value band, or city (e.g. Mumbai
// metro cess), so the user must confirm against the official state source
// before relying on the figure.
export interface StampDutyAssumption {
  state: string;
  /** Approximate stamp-duty rate, percent of property price. */
  rate: number;
  note: string;
}

export const STAMP_DUTY_RATES: StampDutyAssumption[] = [
  { state: 'Maharashtra', rate: 6, note: 'Approx. 6% incl. metro cess in Mumbai; women buyers get a small rebate in some cases.' },
  { state: 'Karnataka', rate: 5.65, note: 'Approx. 5.65% for most residential purchases.' },
  { state: 'Delhi', rate: 6, note: 'Approx. 6% for men, 4% for women — 6% used as the default; edit to match your case.' },
  { state: 'Tamil Nadu', rate: 7, note: 'Approx. 7% stamp duty.' },
  { state: 'Telangana', rate: 5.5, note: 'Approx. 5.5% stamp duty.' },
  { state: 'West Bengal', rate: 6, note: 'Approx. 6% incl. cess; varies by property value.' },
  { state: 'Rajasthan', rate: 6, note: 'Approx. 6% stamp duty.' },
  { state: 'Uttar Pradesh', rate: 7, note: 'Approx. 7% stamp duty.' },
  { state: 'Gujarat', rate: 4.9, note: 'Approx. 4.9% stamp duty.' },
  { state: 'Haryana', rate: 7, note: 'Approx. 7% incl. stamp duty and surcharges.' },
  { state: 'Kerala', rate: 8, note: 'Approx. 8% stamp duty.' },
  { state: 'Madhya Pradesh', rate: 7.5, note: 'Approx. 7.5% stamp duty.' },
  { state: 'Punjab', rate: 7, note: 'Approx. 7% stamp duty; women buyers pay less in some cases.' },
  { state: 'Goa', rate: 4, note: 'Approx. 4% stamp duty.' },
  { state: 'Other', rate: 6, note: 'Default assumption — edit the rate to match your state.' },
];

export const CITY_TO_STATE: Record<string, string> = {
  Mumbai: 'Maharashtra', Pune: 'Maharashtra', Bengaluru: 'Karnataka',
  Delhi: 'Delhi', Hyderabad: 'Telangana', Chennai: 'Tamil Nadu',
  Kolkata: 'West Bengal', Jaipur: 'Rajasthan', Jodhpur: 'Rajasthan',
  Udaipur: 'Rajasthan', Jaisalmer: 'Rajasthan', Goa: 'Goa',
  Gurugram: 'Haryana', Noida: 'Uttar Pradesh', Lucknow: 'Uttar Pradesh',
  Varanasi: 'Uttar Pradesh', Ahmedabad: 'Gujarat', Kochi: 'Kerala',
  Indore: 'Madhya Pradesh', Amritsar: 'Punjab',
};

export function stateForCity(city: string): string {
  return CITY_TO_STATE[city] ?? 'Other';
}

export function stampDutyRateForState(state: string): StampDutyAssumption {
  return STAMP_DUTY_RATES.find((r) => r.state === state) ?? STAMP_DUTY_RATES[STAMP_DUTY_RATES.length - 1];
}

/** Registration is usually ~1% of the property value, capped in some
 *  states. Assumption: 1% capped at ₹30,000. */
export const REGISTRATION_RATE_PCT = 1;
export const REGISTRATION_CAP = 30000;

export function registrationEstimate(price: number, ratePct = REGISTRATION_RATE_PCT, cap = REGISTRATION_CAP): number {
  return Math.min(Math.round((price * ratePct) / 100), cap);
}

export interface TotalCostEstimate {
  price: number;
  state: string;
  stampDutyRate: number;
  stampDuty: number;
  registration: number;
  /** Low end: price + duty at the assumed rate + registration. */
  low: number;
  /** High end: low + 1 percentage point of duty, to cover state/city
   *  variations (cess, gender or value-band differences). */
  high: number;
}

export function totalCostEstimate(price: number, state: string, rateOverride?: number): TotalCostEstimate {
  const rate = rateOverride ?? stampDutyRateForState(state).rate;
  const stampDuty = Math.round((price * rate) / 100);
  const registration = registrationEstimate(price);
  const low = price + stampDuty + registration;
  const high = low + Math.round(price / 100); // +1pp of duty
  return { price, state, stampDutyRate: rate, stampDuty, registration, low, high };
}
