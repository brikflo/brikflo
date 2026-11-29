'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { STAYS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import { getStay, getSettings, submitBooking, validateCoupon, type ApiStay } from '@/lib/api';

function CheckoutInner() {
  const sp = useSearchParams();
  const stayId = sp.get('stay') || STAYS[0].id;
  const [apiStay, setApiStay] = useState<ApiStay | null>(null);
  // API is the source of truth; seed data is the offline fallback.
  useEffect(() => {
    let cancelled = false;
    getStay(stayId).then((item) => { if (!cancelled) setApiStay(item); }).catch(() => {});
    return () => { cancelled = true; };
  }, [stayId]);
  const stay = apiStay ?? STAYS.find((s) => s.id === stayId) ?? STAYS[0];
  const roomName = sp.get('room') || stay.rooms[0].name;
  const roomPrice = +(sp.get('price') || stay.rooms[0].price);
  const tripNights = (() => {
    const ci = sp.get('checkIn');
    const co = sp.get('checkOut');
    if (!ci || !co) return null;
    const n = Math.round((new Date(co).getTime() - new Date(ci).getTime()) / 86400000);
    return Number.isFinite(n) ? Math.min(30, Math.max(1, n)) : null;
  })();
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
  const [nights, setNights] = useState(tripNights || 3);
  const [guests, setGuests] = useState(clamp(+(sp.get('guests') || 2), 1, 8));
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState(false);
  const [appliedCode, setAppliedCode] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [payMethod, setPayMethod] = useState('UPI');
  const [done, setDone] = useState(false);
  const [code, setCode] = useState(() => 'BF-ST-' + Math.floor(1000 + Math.random() * 9000));
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [couponError, setCouponError] = useState('');
  const [formError, setFormError] = useState('');
  const [feePct, setFeePct] = useState(0);
  // Platform fee % comes from admin settings (0 by default).
  useEffect(() => {
    getSettings().then((s) => setFeePct(s.platformFeePercent || 0)).catch(() => {});
  }, []);

  const confirmBooking = async () => {
    if (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim()) { setFormError('Please fill in your name, email and phone to confirm.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(guestEmail.trim())) { setFormError('Please enter a valid email address.'); return; }
    setFormError('');
    const res = await submitBooking({
      code, stay: stay.name, city: stay.city, room: roomName, nights, guests, total,
      method: payMethod, date: new Date().toISOString().slice(0, 10),
      stayId: stay.id, guestName: guestName.trim(), guestEmail: guestEmail.trim(),
      guestPhone: guestPhone.trim(),
      checkIn: sp.get('checkIn') || null, checkOut: sp.get('checkOut') || null,
      couponCode: applied ? appliedCode : null,
    });
    if (res.code !== code) setCode(res.code);
    setDone(true);
  };

  const subtotal = roomPrice * nights;
  const discount = applied ? Math.round(subtotal * (discountPct / 100)) : 0;
  const taxes = Math.round((subtotal - discount) * 0.12);
  const platformFee = feePct > 0 ? Math.round((subtotal - discount) * (feePct / 100)) : 0;
  const total = subtotal - discount + taxes + platformFee;

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">✅</p>
        <h1 className="mt-4 text-3xl font-bold">Booking confirmed</h1>
        <p className="mt-2 text-dim">Your stay at <strong>{stay.name}</strong>, {stay.city} is confirmed for {nights} nights, {guests} guests.</p>
        <p className="mt-4 inline-block rounded-xl bg-coral/10 px-5 py-3 font-bold text-brand">Booking code: {code}</p>
        <p className="mt-3 text-sm text-faint">Total paid (demo): {inr(total)} via {payMethod}. A confirmation has been added to your dashboard.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/dashboard/user" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">View my bookings</Link>
          <Link href="/stays" className="rounded-full border border-line px-5 py-2.5 font-semibold">Book another stay</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Checkout</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="bf-card rounded-2xl p-5">
            <h2 className="font-semibold">Your stay</h2>
            <p className="mt-2"><strong>{stay.name}</strong> — {roomName}</p>
            <p className="text-sm text-dim">{stay.area}, {stay.city}</p>
            <div className="mt-4 flex gap-4">
              <label className="text-sm">Nights <input type="number" min={1} max={30} value={nights} onChange={(e) => setNights(clamp(+e.target.value, 1, 30))} className="ml-1 w-16 rounded border border-line px-2 py-1" /></label>
              <label className="text-sm">Guests <input type="number" min={1} max={8} value={guests} onChange={(e) => setGuests(clamp(+e.target.value, 1, 8))} className="ml-1 w-16 rounded border border-line px-2 py-1" /></label>
            </div>
          </div>
          <div className="bf-card rounded-2xl p-5">
            <h2 className="font-semibold">Guest details</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Full name" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Full name" />
              <input required type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Email" />
              <input required type="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="Phone" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Phone" />
              <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="GSTIN (optional, for business stays)" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="GSTIN" />
            </div>
            {formError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
          </div>
          <div className="bf-card rounded-2xl p-5">
            <h2 className="font-semibold">Payment method (demo — no real charge)</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {['UPI', 'Card', 'Net Banking', 'Pay at Hotel'].map((m) => (
                <button key={m} onClick={() => setPayMethod(m)} className={`rounded-full px-4 py-2 text-sm font-medium ${payMethod === m ? 'bg-brand text-white' : 'bg-surface2'}`}>{m}</button>
              ))}
            </div>
            {payMethod === 'UPI' && <p className="mt-3 text-sm text-dim">Pay via any UPI app — demo only, no money is collected.</p>}
          </div>
        </div>
        <div>
          <div className="bf-card rounded-2xl p-5">
            <h2 className="font-semibold">Price breakdown</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt>{inr(roomPrice)} × {nights} nights</dt><dd>{inr(subtotal)}</dd></div>
              {applied && <div className="flex justify-between text-green-700"><dt>Coupon {appliedCode} (−{discountPct}%)</dt><dd>−{inr(discount)}</dd></div>}
              <div className="flex justify-between"><dt>Taxes &amp; fees (12%)</dt><dd>{inr(taxes)}</dd></div>
              {feePct > 0 && <div className="flex justify-between"><dt>Platform fee ({feePct}%)</dt><dd>{inr(platformFee)}</dd></div>}
              <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total</dt><dd>{inr(total)}</dd></div>
            </dl>
            <form className="mt-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const res = await validateCoupon(coupon); if (res.valid) { setApplied(true); setAppliedCode(coupon.trim().toUpperCase()); setDiscountPct(res.percentOff); setCouponError(''); } else setCouponError('Invalid coupon. Try BRIK10.'); }}>
              <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Coupon code — try BRIK10" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" aria-label="Coupon code" />
              <button className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white">Apply</button>
            </form>
            {couponError && <p className="mt-2 text-sm text-red-700">{couponError}</p>}
            {applied && <p className="mt-2 text-sm text-green-700">✓ {appliedCode} applied — {discountPct}% off.</p>}
            <button onClick={confirmBooking} className="mt-5 w-full rounded-xl bg-coral py-3 font-semibold text-white hover:bg-coral-dark">Pay {inr(total)} &amp; confirm</button>
            <p className="mt-2 text-center text-xs text-faint">Demo checkout — no payment is processed.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-8">Loading checkout…</div>}>
      <CheckoutInner />
    </Suspense>
  );
}
