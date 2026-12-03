'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { STAYS, inr } from '@/lib/data';
import { getStay, getSettingsIfAdmin, submitBooking, validateCoupon, ApiError, type ApiStay } from '@/lib/api';

const PHONE_RE = /^[6-9]\d{9}$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/** Indian mobile: 10 digits starting 6–9, with an optional +91/91 prefix or spaces. */
function validPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return PHONE_RE.test(ten);
}

function CheckoutInner() {
  const sp = useSearchParams();
  const router = useRouter();
  // No `stay` param: never silently default to the first stay — send the
  // visitor back to /stays with a notice.
  const stayId = sp.get('stay') || '';
  useEffect(() => {
    if (!stayId) router.replace('/stays?notice=choose-stay');
  }, [stayId, router]);
  const [apiStay, setApiStay] = useState<ApiStay | null>(null);
  const [apiChecked, setApiChecked] = useState(false);
  // API is the source of truth; seed data is the offline fallback.
  useEffect(() => {
    if (!stayId) return;
    let cancelled = false;
    getStay(stayId)
      .then((item) => { if (!cancelled) { setApiStay(item); setApiChecked(true); } })
      .catch(() => { if (!cancelled) setApiChecked(true); });
    return () => { cancelled = true; };
  }, [stayId]);
  const stay = apiStay ?? STAYS.find((s) => s.id === stayId);
  // Price comes ONLY from the fetched stay/room — the `price` URL param is
  // ignored entirely (it used to be trusted).
  const roomNameParam = sp.get('room') || '';
  const room = stay ? (stay.rooms.find((r) => r.name === roomNameParam) ?? stay.rooms[0]) : undefined;
  const roomPrice = room?.price ?? 0;
  const roomName = room?.name ?? roomNameParam;
  // The server rejects guests > 8, so the cap is the room's sleeps AND 8.
  const maxGuests = Math.min(room?.sleeps ?? 2, 8);
  // Dates are collected on this page (QA Round 1 P1-5): a booking must
  // never confirm without them. Prefilled from the URL when the stay page
  // passed a saved trip; otherwise the guest picks them here.
  const todayStr = new Date().toISOString().slice(0, 10);
  const [checkIn, setCheckIn] = useState(sp.get('checkIn') || '');
  const [checkOut, setCheckOut] = useState(sp.get('checkOut') || '');
  const rawNights = checkIn && checkOut
    ? Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000)
    : null;
  const tripNights = (() => {
    if (rawNights === null || !Number.isFinite(rawNights)) return null;
    return Math.min(30, Math.max(1, rawNights));
  })();
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
  const [nights, setNights] = useState(tripNights || 3);
  const [guests, setGuests] = useState(clamp(+(sp.get('guests') || 2), 1, maxGuests));
  // Nights come from the picked dates when both are set (the input is
  // disabled then); otherwise from the manual nights input.
  const effNights = tripNights ?? nights;
  // Keep guests within the room's sleeps once the room loads.
  useEffect(() => { setGuests((g) => clamp(g, 1, maxGuests)); }, [maxGuests]);
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState(false);
  const [appliedCode, setAppliedCode] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [payMethod, setPayMethod] = useState('UPI');
  const [done, setDone] = useState(false);
  const [offlineNote, setOfflineNote] = useState('');
  // The booking code is minted SERVER-side (BF-ST-XXXXXX) — the client
  // never invents one. `code` below only holds the server-returned code
  // (or an offline fallback) for the confirmation screen.
  const [code, setCode] = useState('');
  // Server-returned nights/total for the confirmation screen: the server
  // derives nights from the dates and recomputes the total, so the
  // confirmation must show those, not the client-computed ones.
  const [doneNights, setDoneNights] = useState<number | null>(null);
  const [doneTotal, setDoneTotal] = useState<number | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [couponError, setCouponError] = useState('');
  const [formError, setFormError] = useState('');
  const [feePct, setFeePct] = useState(0);
  // Platform fee % comes from admin settings (0 by default).
  useEffect(() => {
    getSettingsIfAdmin().then((s) => { if (s) setFeePct(s.platformFeePercent || 0); }).catch(() => {});
  }, []);

  const subtotal = roomPrice * effNights;
  const discount = applied ? Math.round(subtotal * (discountPct / 100)) : 0;
  const taxes = Math.round((subtotal - discount) * 0.12);
  const platformFee = feePct > 0 ? Math.round((subtotal - discount) * (feePct / 100)) : 0;
  const total = subtotal - discount + taxes + platformFee;

  const confirmBooking = async () => {
    if (!stay || !room) { setFormError('This stay could not be loaded. Pick a stay from the Stays page.'); return; }
    if (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim()) { setFormError('Please fill in your name, email and phone to confirm.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(guestEmail.trim())) { setFormError('Please enter a valid email address.'); return; }
    if (!validPhone(guestPhone.trim())) { setFormError('Please enter a valid 10-digit Indian mobile number (starting 6–9).'); return; }
    const gstinClean = gstin.trim().toUpperCase();
    if (gstinClean && !GSTIN_RE.test(gstinClean)) { setFormError('GSTIN looks invalid — it should be 15 characters (e.g. 27ABCDE1234F1Z5). Leave it blank if you do not have one.'); return; }
    // Dates are mandatory: never confirm a dateless booking (QA Round 1
    // P1-5). Flag a bad range here instead of silently clamping it.
    if (!checkIn || !checkOut) { setFormError('Pick check-in and check-out dates to confirm your stay.'); return; }
    if (rawNights === null || rawNights < 1) { setFormError('Check-out must be after check-in.'); return; }
    if (rawNights > 30) { setFormError('Stays are limited to 30 nights — pick a shorter trip.'); return; }
    if (checkIn < todayStr) { setFormError('Check-in can’t be in the past.'); return; }
    setFormError('');
    // The server recomputes the total from the stay/room price × nights
    // minus any validated coupon — the client total below is display-only
    // and is ignored server-side. submitBooking throws ApiError on HTTP
    // errors, so a rejection never shows a false confirmation; only a
    // network failure falls back to the on-device mirror (offline: true).
    const payload = {
      code, stayId: stay.id, stay: stay.name, city: stay.city, room: roomName, nights: effNights, guests, total,
      method: payMethod, guestName: guestName.trim(), guestEmail: guestEmail.trim(),
      guestPhone: guestPhone.trim(), gstin: gstinClean || null,
      checkIn, checkOut,
      date: new Date().toISOString().slice(0, 10), couponCode: applied ? appliedCode : null,
    };
    try {
      const res = await submitBooking(payload);
      if (res.offline) setOfflineNote('Saved on this device (offline) — it will sync when the connection returns.');
      setCode(res.code);
      setDoneNights(res.nights);
      setDoneTotal(res.total);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError) setFormError(`${err.message} Nothing was charged.`);
      else setFormError('Could not reach the server — check your connection and try again. Nothing was charged.');
    }
  };

  if (!stayId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-3xl font-bold">Choose a stay first</h1>
        <p className="mt-2 text-dim">Checkout needs a stay and a room to price from. Pick one from the Stays page.</p>
        <Link href="/stays" className="mt-6 inline-block rounded-full bg-coral px-5 py-2.5 font-semibold text-white">Browse stays</Link>
      </div>
    );
  }
  if (!stay) {
    if (!apiChecked) return <div className="mx-auto max-w-7xl px-4 py-8">Loading checkout…</div>;
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-3xl font-bold">Stay not found</h1>
        <p className="mt-2 text-dim">That stay does not exist or is no longer listed.</p>
        <Link href="/stays" className="mt-6 inline-block rounded-full bg-coral px-5 py-2.5 font-semibold text-white">Browse stays</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">✅</p>
        <h1 className="mt-4 text-3xl font-bold">Booking confirmed</h1>
        <p className="mt-2 text-dim">Your stay at <strong>{stay.name}</strong>, {stay.city} is confirmed for {doneNights ?? effNights} nights, {guests} guests.</p>
        <p className="mt-4 inline-block rounded-xl bg-coral/10 px-5 py-3 font-bold text-brand">Booking code: {code}</p>
        <p className="mt-3 text-sm text-faint">Total (demo — no payment taken): {inr(doneTotal ?? total)} via {payMethod}. A confirmation has been added to your dashboard.{offlineNote ? ` ${offlineNote}` : ''}</p>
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
            <div className="mt-4 flex flex-wrap gap-4">
              <label className="text-sm">Check-in <input type="date" value={checkIn} min={todayStr} onChange={(e) => setCheckIn(e.target.value)} className="ml-1 rounded border border-line px-2 py-1" aria-label="Check-in date" /></label>
              <label className="text-sm">Check-out <input type="date" value={checkOut} min={checkIn || todayStr} onChange={(e) => setCheckOut(e.target.value)} className="ml-1 rounded border border-line px-2 py-1" aria-label="Check-out date" /></label>
            </div>
            {checkIn && checkOut && rawNights !== null && rawNights < 1 && <p className="mt-2 text-sm text-red-700">Check-out must be after check-in.</p>}
            <div className="mt-4 flex gap-4">
              <label className="text-sm">Nights <input type="number" min={1} max={30} value={effNights} disabled={tripNights !== null} title={tripNights !== null ? 'Nights are set by your check-in / check-out dates' : undefined} onChange={(e) => setNights(clamp(+e.target.value, 1, 30))} className="ml-1 w-16 rounded border border-line px-2 py-1 disabled:opacity-50" /></label>
              <label className="text-sm">Guests (max {maxGuests} for this room) <input type="number" min={1} max={maxGuests} value={guests} onChange={(e) => setGuests(clamp(+e.target.value, 1, maxGuests))} className="ml-1 w-16 rounded border border-line px-2 py-1" /></label>
            </div>
            {tripNights !== null && <p className="mt-2 text-xs text-dim">Nights are set by your check-in / check-out dates — change the dates to change the stay length.</p>}
          </div>
          <div className="bf-card rounded-2xl p-5">
            <h2 className="font-semibold">Guest details</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Full name" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Full name" />
              <input required type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Email" />
              <input required type="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="Phone (10-digit mobile)" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Phone" />
              <input value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder="GSTIN (optional, for business stays)" maxLength={15} className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="GSTIN" />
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
          <div className="bf-card bf-lift rounded-2xl p-5">
            <h2 className="font-semibold">Price breakdown</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt>{inr(roomPrice)} × {effNights} nights</dt><dd>{inr(subtotal)}</dd></div>
              {applied && <div className="flex justify-between text-green-700"><dt>Coupon {appliedCode} (−{discountPct}%)</dt><dd>−{inr(discount)}</dd></div>}
              <div className="flex justify-between"><dt>Taxes &amp; fees (12%)</dt><dd>{inr(taxes)}</dd></div>
              {feePct > 0 && <div className="flex justify-between"><dt>Platform fee ({feePct}%)</dt><dd>{inr(platformFee)}</dd></div>}
              <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total</dt><dd>{inr(total)}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-faint">The final total is confirmed by the server from the room price — the price shown here comes from the stay itself, not the link you arrived on.</p>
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
