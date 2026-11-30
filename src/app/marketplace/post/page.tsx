'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CATEGORIES, inr } from '@/lib/data';
import { citiesByState, isValidPincode, listStates, localitiesByCity, OTHER_LOCALITY, stateForCity } from '@/lib/locations';
import type { DetectedLocation } from '@/lib/geolocate';
import UseMyLocationButton from '@/components/UseMyLocationButton';
import type { UserListing } from '@/lib/store';
import { ApiError, publishProduct } from '@/lib/api';

const STEPS = ['Category', 'Details', 'Photos & Price', 'Review'];
const CATEGORY_IMG: Record<string, string> = {
  Electronics: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&q=80',
  Furniture: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80',
  Vehicles: 'https://images.unsplash.com/photo-1502877338535-766e1452684a?w=800&q=80',
  Fashion: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&q=80',
  Sports: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=800&q=80',
  Appliances: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800&q=80',
};

export default function PostAdPage() {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [price, setPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [cityOther, setCityOther] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [locality, setLocality] = useState('');
  const [localityOther, setLocalityOther] = useState('');
  const [pincode, setPincode] = useState('');
  const [locNote, setLocNote] = useState('');
  const [desc, setDesc] = useState('');
  const [done, setDone] = useState(false);
  const [condition, setCondition] = useState<'New' | 'Used — Like New' | 'Used — Good'>('Used — Like New');
  const [photoNames, setPhotoNames] = useState<string[]>([]);
  const [photoData, setPhotoData] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [stepError, setStepError] = useState('');

  const effectiveCity = city === 'Other' ? cityOther.trim() : city;
  const stateCities = citiesByState(stateName);
  const cityLocalities = city === 'Other' ? [] : localitiesByCity(city);
  // Locality is optional for marketplace ads (pickup planning only).
  const effectiveLocality = locality === OTHER_LOCALITY ? localityOther.trim() : locality.trim();

  const onStateChange = (next: string) => {
    setStateName(next);
    const cs = citiesByState(next);
    if (!cs.includes(city)) { setCity(cs[0] ?? 'Other'); setLocality(''); setLocalityOther(''); }
  };
  const onCityChange = (next: string) => { setCity(next); setLocality(''); setLocalityOther(''); };

  // Fill State → City → Locality (+ PIN) from the device location. A city
  // the lookup cannot match stays as typed "Other" — accepted with no map
  // pin, never a wrong one.
  const onDetected = (d: DetectedLocation) => {
    const nextCity = d.city ?? null;
    if (nextCity) { setStateName(stateForCity(nextCity) ?? stateName); setCity(nextCity); }
    else if (d.cityName) { if (d.state) setStateName(d.state); setCity('Other'); setCityOther(d.cityName); }
    const locs = nextCity ? localitiesByCity(nextCity) : [];
    if (d.locality && locs.includes(d.locality)) { setLocality(d.locality); setLocalityOther(''); }
    else if (d.localityName) {
      if (locs.length > 0) { setLocality(OTHER_LOCALITY); setLocalityOther(d.localityName); }
      else { setLocality(d.localityName); setLocalityOther(''); }
    } else { setLocality(''); setLocalityOther(''); }
    if (d.pincode) setPincode(d.pincode);
    setLocNote('Location filled from your device — please check the state, city and locality before publishing.');
  };

  const onPhoto = (files: FileList | null) => {
    const f = files && files[0];
    if (!f) return;
    setPhotoNames(Array.from(files || []).map((x) => x.name));
    if (!f.type.startsWith('image/')) { setPhotoError('Please choose an image file.'); return; }
    if (f.size > 1024 * 1024) { setPhotoError('Photo must be under 1 MB (demo storage limit). The category photo will be used instead.'); setPhotoData(''); return; }
    setPhotoError('');
    const reader = new FileReader();
    reader.onload = () => setPhotoData(String(reader.result || ''));
    reader.readAsDataURL(f);
  };

  const publish = async () => {
    if (!(+price > 0)) { setStepError('Please add a price above ₹0.'); return; }
    if (!effectiveCity) { setStepError('Please pick a city (or type one under “Other”).'); return; }
    if (pincode.trim() && !isValidPincode(pincode.trim())) { setStepError('PIN code must be 6 digits (or leave it blank).'); return; }
    if (mrp.trim() && !(+mrp > +price)) { setStepError('MRP must be above the selling price (or leave it blank).'); return; }
    // No fake rating: user-posted ads stay unrated until reviewed.
    // MRP is optional — blank means no MRP and no savings line on the ad.
    const listing: UserListing = {
      id: `u-${Date.now()}`, title: title.trim(), category, price: +price,
      mrp: mrp.trim() ? +mrp : undefined,
      condition, city: effectiveCity, locality: effectiveLocality || undefined,
      state: stateName, pincode: pincode.trim() || undefined,
      seller: 'You', verified: false,
      img: photoData || CATEGORY_IMG[category] || CATEGORY_IMG.Electronics,
      desc: desc.trim() || 'Posted on Brikflo.', mine: true,
    };
    try {
      await publishProduct(listing);
    } catch (err) {
      // A server rejection must be shown, never swallowed as a success.
      setStepError(err instanceof ApiError ? err.message : 'Could not publish your ad. Please try again.');
      return;
    }
    setDone(true);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1 && !title.trim()) { setStepError('Please add a title.'); return; }
    if (step === 1 && !effectiveCity) { setStepError('Please pick a city (or type one under “Other”).'); return; }
    if (step === 1 && pincode.trim() && !isValidPincode(pincode.trim())) { setStepError('PIN code must be 6 digits (or leave it blank).'); return; }
    if (step === 2 && !(+price > 0)) { setStepError('Please add a price above ₹0.'); return; }
    if (step === 2 && mrp.trim() && !(+mrp > +price)) { setStepError('MRP must be above the selling price (or leave it blank).'); return; }
    if (step < 3) { setStepError(''); setStep(step + 1); return; }
    publish();
  };

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-4 text-3xl font-bold">Your ad is submitted for review</h1>
        <p className="mt-2 text-dim">{title} — {category} in {effectiveLocality ? `${effectiveLocality}, ` : ''}{effectiveCity} for {inr(+price || 0)}. Our team reviews new ads before they go live — it will appear in the marketplace once approved.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/marketplace" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Browse marketplace</Link>
          <Link href="/dashboard/seller" className="rounded-full border border-line px-5 py-2.5 font-semibold">My listings</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">Post an Ad — it&apos;s FREE</h1>
      <ol className="mt-6 flex gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex-1 rounded-full py-2 text-center text-xs font-semibold sm:text-sm ${i === step ? 'bg-brand text-white' : i < step ? 'bg-green-100 text-green-800' : 'bg-surface2 text-faint'}`}>{i + 1}. {s}</li>
        ))}
      </ol>
      <form className="mt-6 rounded-2xl border border-line p-6 shadow-sm" onSubmit={onSubmit}>
        {step === 0 && (
          <div>
            <h2 className="font-semibold">Choose a category</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CATEGORIES.map((c) => (
                <button key={c} type="button" onClick={() => setCategory(c)} className={`rounded-xl border px-4 py-3 text-left font-medium ${category === c ? 'border-brand bg-coral/10 text-brand' : 'border-line'}`}>{c}</button>
              ))}
            </div>
          </div>
        )}
        {step === 1 && (
          <div className="space-y-4">
            <div><label className="text-sm font-medium" htmlFor="ad-title">Ad title</label><input id="ad-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. iPhone 13, 128 GB — Like New" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
            <div><label className="text-sm font-medium" htmlFor="ad-desc">Description</label><textarea id="ad-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={4} placeholder="Condition, age, what's included…" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
            <div><label className="text-sm font-medium" htmlFor="ad-state">State</label>
              <select id="ad-state" value={stateName} onChange={(e) => onStateChange(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2">
                {listStates().map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="text-sm font-medium" htmlFor="ad-city">City</label>
              <select id="ad-city" value={city} onChange={(e) => onCityChange(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2">
                {stateCities.map((c) => <option key={c}>{c}</option>)}
                <option>Other</option>
              </select>
              {city === 'Other' && (
                <>
                  <input id="ad-city-other" required value={cityOther} onChange={(e) => setCityOther(e.target.value)} placeholder="Type your city" className="mt-2 w-full rounded-lg border border-line px-3 py-2" />
                  <p className="mt-1 text-xs text-dim">This city isn&apos;t in our list yet, so the ad will show without a map pin — never a pin in the wrong place.</p>
                </>
              )}
            </div>
            <div><label className="text-sm font-medium" htmlFor="ad-locality">Locality (optional)</label>
              {cityLocalities.length > 0 ? (
                <>
                  <select id="ad-locality" value={locality} onChange={(e) => setLocality(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2">
                    <option value="">No specific locality</option>
                    {cityLocalities.map((l) => <option key={l} value={l}>{l}</option>)}
                    <option value={OTHER_LOCALITY}>Other locality…</option>
                  </select>
                  {locality === OTHER_LOCALITY && <input id="ad-locality-other" value={localityOther} onChange={(e) => setLocalityOther(e.target.value)} placeholder="Type your locality" className="mt-2 w-full rounded-lg border border-line px-3 py-2" />}
                </>
              ) : (
                <input id="ad-locality" value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. Andheri West" className="mt-1 w-full rounded-lg border border-line px-3 py-2" />
              )}
              <p className="mt-1 text-xs text-faint">Helps buyers plan pickup.</p>
            </div>
            <div><label className="text-sm font-medium" htmlFor="ad-pincode">PIN code (optional)</label>
              <input id="ad-pincode" inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 400053" className="mt-1 w-full rounded-lg border border-line px-3 py-2" />
              <p className="mt-1 text-xs text-faint">6-digit Indian PIN code, if you know it.</p>
            </div>
            <div>
              <UseMyLocationButton onDetected={onDetected} />
              {locNote && <p className="mt-1 text-xs text-dim">{locNote}</p>}
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-4">
            <div><label className="text-sm font-medium" htmlFor="ad-price">Price (₹)</label><input id="ad-price" type="number" min={1} required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 25000" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
            <div><label className="text-sm font-medium" htmlFor="ad-mrp">MRP (₹) — optional</label><input id="ad-mrp" type="number" min={1} value={mrp} onChange={(e) => setMrp(e.target.value)} placeholder="Leave blank if you don't know the MRP" className="mt-1 w-full rounded-lg border border-line px-3 py-2" />
              <p className="mt-1 text-xs text-faint">Blank means no MRP is shown on your ad — and no “you save” line.</p>
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="ad-condition">Condition</label>
              <select id="ad-condition" value={condition} onChange={(e) => setCondition(e.target.value as typeof condition)} className="mt-1 w-full rounded-lg border border-line px-3 py-2">
                <option>New</option><option>Used — Like New</option><option>Used — Good</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="ad-photo">Photos</label>
              <input id="ad-photo" type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files)} className="mt-1 w-full rounded-lg border border-dashed border-line px-3 py-6 text-sm" />
              {photoNames.length > 0 && <p className="mt-2 text-sm text-green-700">✓ {photoNames.length} photo{photoNames.length !== 1 ? 's' : ''} selected: {photoNames.join(', ')}</p>}
              {photoData && (
                <div className="mt-2 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoData} alt="Your ad photo preview" className="h-16 w-16 rounded-xl object-cover" />
                  <p className="text-sm text-dim">This photo will be shown on your ad.</p>
                </div>
              )}
              {photoError && <p className="mt-2 text-sm text-amber-700">{photoError}</p>}
              <p className="mt-1 text-xs text-faint">Your first photo is stored with your ad (under 1 MB).</p>
            </div>
          </div>
        )}
        {step === 3 && (
          <div>
            <h2 className="font-semibold">Review your ad</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-faint">Title</dt><dd className="font-medium">{title || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">Category</dt><dd className="font-medium">{category}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">Price</dt><dd className="font-medium">{price ? inr(+price) : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">MRP</dt><dd className="font-medium">{mrp.trim() ? inr(+mrp) : 'Not given — no savings line will show'}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">Condition</dt><dd className="font-medium">{condition}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">City</dt><dd className="font-medium">{effectiveCity || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">Locality</dt><dd className="font-medium">{effectiveLocality || 'Not given'}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">PIN code</dt><dd className="font-medium">{pincode.trim() || 'Not given'}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">Description</dt><dd className="max-w-[60%] text-right font-medium">{desc || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">Photo</dt><dd className="max-w-[60%] text-right font-medium">{photoNames.length > 0 ? `${photoNames.length} photo${photoNames.length !== 1 ? 's' : ''}: ${photoNames.join(', ')}` : 'No photo uploaded — a category photo will be used'}</dd></div>
            </dl>
          </div>
        )}
        <div className="mt-6 flex justify-between">
          <button type="button" disabled={step === 0} onClick={() => { setStepError(''); setStep(step - 1); }} className="rounded-lg border border-line px-5 py-2 font-semibold disabled:opacity-40">Back</button>
          {step < 3
            ? <button type="submit" className="rounded-xl bg-coral px-5 py-2 font-semibold text-white">Continue</button>
            : <button type="submit" className="rounded-xl bg-coral px-5 py-2 font-semibold text-white">Publish ad</button>}
        </div>
        {stepError && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{stepError}</p>}
      </form>
    </div>
  );
}
