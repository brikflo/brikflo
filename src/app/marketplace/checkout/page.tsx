'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PRODUCTS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import { getProducts, getSettingsIfAdmin, validateCoupon, type ApiProduct } from '@/lib/api';

const PHONE_RE = /^[6-9]\d{9}$/;
function validPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return PHONE_RE.test(ten);
}

const PAY_METHODS = ['UPI', 'Card', 'COD (demo)'] as const;

export default function MarketplaceCheckoutPage() {
  const [cart, setCart] = useState<{ productId: string; qty: number }[]>([]);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const [myAds, setMyAds] = useState<ReturnType<typeof store.getListings>>([]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [payMethod, setPayMethod] = useState<(typeof PAY_METHODS)[number]>('UPI');
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState(false);
  const [appliedCode, setAppliedCode] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [couponError, setCouponError] = useState('');
  const [formError, setFormError] = useState('');
  const [feePct, setFeePct] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [orderCode, setOrderCode] = useState<string | null>(null);
  const [orderTotal, setOrderTotal] = useState(0);

  useEffect(() => {
    const update = () => setCart(store.getCart());
    update();
    window.addEventListener('brikflo:cart', update);
    setMyAds(store.getListings());
    let cancelled = false;
    getProducts('?limit=200').then((items) => { if (!cancelled) setApiProds(items); }).catch(() => {});
    getSettingsIfAdmin().then((s) => { if (s) setFeePct(s.platformFeePercent || 0); }).catch(() => {});
    return () => { cancelled = true; window.removeEventListener('brikflo:cart', update); };
  }, []);

  const catalogue = useMemo(() => (apiProds ? [...myAds, ...apiProds] : [...myAds, ...PRODUCTS]), [apiProds, myAds]);
  const lines = useMemo(
    () => cart.map((line) => ({ ...line, product: catalogue.find((p) => p.id === line.productId) })).filter((l) => l.product),
    [cart, catalogue],
  );
  const missing = cart.filter((line) => !catalogue.find((p) => p.id === line.productId));

  const subtotal = lines.reduce((a, l) => a + (l.product as ApiProduct).price * l.qty, 0);
  const discount = applied ? Math.round(subtotal * (discountPct / 100)) : 0;
  const taxes = Math.round((subtotal - discount) * 0.12);
  const platformFee = feePct > 0 ? Math.round((subtotal - discount) * (feePct / 100)) : 0;
  const total = subtotal - discount + taxes + platformFee;

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (lines.length === 0) { setFormError('Your cart is empty.'); return; }
    if (!buyerName.trim() || !buyerEmail.trim() || !buyerPhone.trim() || !address.trim()) { setFormError('Please fill in your name, email, phone and delivery address.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(buyerEmail.trim())) { setFormError('Please enter a valid email address.'); return; }
    if (!validPhone(buyerPhone.trim())) { setFormError('Please enter a valid 10-digit Indian mobile number (starting 6–9).'); return; }
    setPlacing(true);
    const payload = {
      items: lines.map((l) => ({ productId: l.productId, qty: l.qty })),
      couponCode: applied ? appliedCode : null,
      buyerName: buyerName.trim(), buyerEmail: buyerEmail.trim(), buyerPhone: buyerPhone.trim(),
      address: address.trim(), paymentMethod: payMethod,
    };
    let res: Response;
    try {
      res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    } catch {
      setFormError('Could not reach the server — check your connection and try again. Your cart is saved.');
      setPlacing(false);
      return;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const msg = (data as { error?: string }).error || `Order failed (${res.status}).`;
      // A 404 from /api/orders means a cart item is gone ("Product not
      // found: <id>") — say so. The "service not set up" text is only for
      // a 404 with no such message (the orders route itself missing).
      setFormError(res.status === 404 && msg.startsWith('Product not found')
        ? `${msg} — that item is no longer listed. Please remove it from your cart and try again.`
        : res.status === 404
          ? 'Ordering is not available yet — the orders service is still being set up. Your cart is saved; please try again later.'
          : `${msg} Nothing was charged.`);
      setPlacing(false);
      return;
    }
    const data = await res.json().catch(() => ({}));
    const code = (data as { item?: { code?: string }; code?: string; order?: { code?: string } }).item?.code
      ?? (data as { code?: string }).code
      ?? (data as { order?: { code?: string } }).order?.code
      ?? null;
    setOrderCode(code);
    setOrderTotal(total);
    store.clearCart();
    setPlacing(false);
  };

  if (orderCode) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">✅</p>
        <h1 className="mt-4 text-3xl font-bold">Order placed</h1>
        <p className="mt-2 text-dim">Thanks, {buyerName} — your order is confirmed. Delivery details will be shared on {buyerEmail}.</p>
        <p className="mt-4 inline-block rounded-xl bg-coral/10 px-5 py-3 font-bold text-brand">Order code: {orderCode}</p>
        <p className="mt-3 text-sm text-faint">Total (demo): {inr(orderTotal)} via {payMethod}. No payment was processed — this is a demo checkout.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/marketplace" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Continue shopping</Link>
          <Link href="/dashboard/user" className="rounded-full border border-line px-5 py-2.5 font-semibold">My dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/marketplace" className="text-sm font-bold text-dim hover:text-coral">← Back to Marketplace</Link>
      <h1 className="mt-3 text-3xl font-bold">Marketplace checkout</h1>
      <p className="mt-1 text-dim">Demo checkout — no real money is collected. The make-an-offer flow on each product is unchanged.</p>

      {lines.length === 0 ? (
        <div className="mt-8 rounded-2xl bg-bgsoft p-10 text-center">
          <p className="text-lg font-semibold">Your cart is empty</p>
          <p className="mt-1 text-dim">Add products from the marketplace — use “Add to cart” on any listing.</p>
          <Link href="/marketplace" className="mt-4 inline-block rounded-full bg-coral px-5 py-2.5 font-semibold text-white">Browse marketplace</Link>
        </div>
      ) : (
        <form onSubmit={placeOrder} className="mt-6 grid gap-8 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <div className="bf-card rounded-2xl p-5">
              <h2 className="font-semibold">Order summary</h2>
              <ul className="mt-4 space-y-4">
                {lines.map((l) => {
                  const p = l.product as ApiProduct;
                  return (
                    <li key={l.productId} className="flex items-center gap-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.img} alt={p.title} width={64} height={64} loading="lazy" decoding="async" className="h-16 w-16 rounded-xl object-cover" />
                      <div className="flex-1">
                        <p className="font-semibold">{p.title}</p>
                        <p className="text-sm text-dim">{inr(p.price)} each · {p.city} · {p.seller}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button type="button" aria-label="Decrease quantity" onClick={() => store.updateCartQty(l.productId, l.qty - 1)} className="h-8 w-8 rounded-lg border border-line font-bold">−</button>
                        <span className="w-6 text-center text-sm font-bold">{l.qty}</span>
                        <button type="button" aria-label="Increase quantity" onClick={() => store.updateCartQty(l.productId, l.qty + 1)} className="h-8 w-8 rounded-lg border border-line font-bold">+</button>
                      </div>
                      <p className="w-24 text-right font-bold">{inr(p.price * l.qty)}</p>
                      <button type="button" onClick={() => store.removeFromCart(l.productId)} className="text-sm font-semibold text-red-600 hover:underline">Remove</button>
                    </li>
                  );
                })}
              </ul>
              {missing.length > 0 && <p className="mt-3 text-sm text-amber-700">{missing.length} cart item{missing.length !== 1 ? 's are' : ' is'} no longer listed and {missing.length !== 1 ? 'were' : 'was'} left out of this order.</p>}
            </div>
            <div className="bf-card rounded-2xl p-5">
              <h2 className="font-semibold">Buyer details</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input required value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="Full name" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Full name" />
                <input required type="email" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Email" />
                <input required type="tel" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} placeholder="Phone (10-digit mobile)" className="rounded-lg border border-line px-3 py-2 text-sm" aria-label="Phone" />
                <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" className="rounded-lg border border-line px-3 py-2 text-sm sm:col-span-2" aria-label="Delivery address" />
              </div>
            </div>
            <div className="bf-card rounded-2xl p-5">
              <h2 className="font-semibold">Payment method (demo — no real charge)</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {PAY_METHODS.map((m) => (
                  <button key={m} type="button" onClick={() => setPayMethod(m)} className={`rounded-full px-4 py-2 text-sm font-medium ${payMethod === m ? 'bg-brand text-white' : 'bg-surface2'}`}>{m}</button>
                ))}
              </div>
              <p className="mt-3 text-sm text-dim">Demo only — no payment is processed for any method, including COD.</p>
            </div>
            {formError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
          </div>
          <div>
            <div className="bf-card bf-lift rounded-2xl p-5">
              <h2 className="font-semibold">Price breakdown</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt>Subtotal</dt><dd>{inr(subtotal)}</dd></div>
                {applied && <div className="flex justify-between text-green-700"><dt>Coupon {appliedCode} (−{discountPct}%)</dt><dd>−{inr(discount)}</dd></div>}
                <div className="flex justify-between"><dt>Tax (12%)</dt><dd>{inr(taxes)}</dd></div>
                {feePct > 0 && <div className="flex justify-between"><dt>Platform fee ({feePct}%)</dt><dd>{inr(platformFee)}</dd></div>}
                <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total</dt><dd>{inr(total)}</dd></div>
              </dl>
              <div className="mt-4 flex gap-2">
                <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Coupon code — try BRIK10" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" aria-label="Coupon code" />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await validateCoupon(coupon);
                    if (res.valid) { setApplied(true); setAppliedCode(coupon.trim().toUpperCase()); setDiscountPct(res.percentOff); setCouponError(''); }
                    else setCouponError('Invalid coupon. Try BRIK10.');
                  }}
                  className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white"
                >
                  Apply
                </button>
              </div>
              {couponError && <p className="mt-2 text-sm text-red-700">{couponError}</p>}
              {applied && <p className="mt-2 text-sm text-green-700">✓ {appliedCode} applied — {discountPct}% off.</p>}
              <button type="submit" disabled={placing} className="mt-5 w-full rounded-xl bg-coral py-3 font-semibold text-white hover:bg-coral-dark disabled:opacity-50">
                {placing ? 'Placing order…' : `Place order — ${inr(total)} (demo)`}
              </button>
              <p className="mt-2 text-center text-xs text-faint">Demo checkout — no payment is processed.</p>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
