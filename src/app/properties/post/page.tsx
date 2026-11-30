'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CITIES, priceLabel, type ListingType } from '@/lib/data';
import type { MyProperty } from '@/lib/store';
import { publishProperty } from '@/lib/api';

const TYPE_IMG: Record<string, string> = {
  Apartment: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80',
  Villa: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800&q=80',
  'Row House': 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800&q=80',
  Plot: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
  Office: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=800&q=80',
  PG: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=800&q=80',
};

// Amenities are per property type — a Plot never gets "Power Backup" and
// the poster picks what actually applies instead of a hardcoded pair.
const AMENITY_OPTIONS: Record<string, string[]> = {
  Plot: ['Gated', 'Compound Wall', 'Road Access', 'Clear Title', 'Water Connection'],
  PG: ['Food Included', 'WiFi', 'Power Backup', 'Laundry', 'Housekeeping'],
  default: ['Parking', 'Lift', 'Power Backup', 'Clubhouse', 'Pool', 'Gym', 'Garden'],
};
const DEFAULT_AMENITIES: Record<string, string[]> = {
  Plot: ['Gated'],
  PG: ['Food Included', 'WiFi'],
  default: ['Parking', 'Power Backup'],
};

export default function PostPropertyPage() {
  const [title, setTitle] = useState('');
  const [listingType, setListingType] = useState<ListingType>('Buy');
  const [city, setCity] = useState('Mumbai');
  const [cityOther, setCityOther] = useState('');
  const [locality, setLocality] = useState('');
  const [type, setType] = useState('Apartment');
  const [bhk, setBhk] = useState(2);
  const [baths, setBaths] = useState(2);
  const [area, setArea] = useState('');
  const [furnishing, setFurnishing] = useState<'Furnished' | 'Semi-Furnished' | 'Unfurnished'>('Semi-Furnished');
  const [price, setPrice] = useState('');
  const [desc, setDesc] = useState('');
  const [postedBy, setPostedBy] = useState<'Owner' | 'Agent' | 'Builder'>('Owner');
  const [rera, setRera] = useState(false);
  const [amenities, setAmenities] = useState<string[]>(['Parking', 'Power Backup']);
  const [photoData, setPhotoData] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const amenityOptions = AMENITY_OPTIONS[type] || AMENITY_OPTIONS.default;
  const noBhk = listingType === 'Plot' || listingType === 'Commercial';
  const noBaths = listingType === 'Plot';
  const effectiveCity = city === 'Other' ? cityOther.trim() : city;

  const onTypeChange = (next: string) => {
    setType(next);
    setAmenities(DEFAULT_AMENITIES[next] || DEFAULT_AMENITIES.default);
  };

  const toggleAmenity = (a: string) => setAmenities((list) => (list.includes(a) ? list.filter((x) => x !== a) : [...list, a]));

  const onPhoto = (files: FileList | null) => {
    const f = files && files[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { setPhotoError('Please choose an image file.'); return; }
    if (f.size > 1024 * 1024) { setPhotoError('Photo must be under 1 MB (demo storage limit). A stock photo will be used instead.'); setPhotoData(''); return; }
    setPhotoError('');
    const reader = new FileReader();
    reader.onload = () => setPhotoData(String(reader.result || ''));
    reader.readAsDataURL(f);
  };

  const publish = async () => {
    if (!title.trim()) { setError('Please add a title.'); return; }
    if (!locality.trim()) { setError('Please add a locality.'); return; }
    if (!effectiveCity) { setError('Please pick a city (or type one under “Other”).'); return; }
    if (!(+price > 0)) { setError('Please add a price above ₹0.'); return; }
    if (!(+area > 0)) { setError('Please add the area in sq.ft.'); return; }
    // No fake rating: user-posted listings stay unrated until reviewed.
    // No BHK for Plot/Commercial, no baths for Plot (left 0, not defaulted).
    const p: MyProperty = {
      id: `up-${Date.now()}`, title: title.trim(), city: effectiveCity, locality: locality.trim(), price: +price,
      priceLabel: priceLabel(+price, listingType), bhk: noBhk ? 0 : bhk, baths: noBaths ? 0 : baths, area: +area, type,
      furnishing, postedBy, rera,
      img: photoData || TYPE_IMG[type] || TYPE_IMG.Apartment,
      amenities, desc: desc.trim() || 'Posted on Brikflo.',
      views: 1, listingType, mine: true,
    };
    await publishProperty(p);
    setDone(true);
  };

  const input = 'mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm';
  const label = 'text-sm font-medium';

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-4 text-3xl font-bold">Your property is submitted for review</h1>
        <p className="mt-2 text-dim">{title} — {locality}, {effectiveCity} for {priceLabel(+price, listingType)}. Our team reviews new listings before they go live — it will appear in Properties once approved.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/properties" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Browse properties</Link>
          <Link href="/dashboard/user" className="rounded-full border border-line px-5 py-2.5 font-semibold">My dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">Post a Property — it&apos;s FREE</h1>
      <p className="mt-1 text-dim">List a home, PG, plot or office for sale or rent. It appears in Properties once reviewed and approved.</p>
      <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); publish(); }}>
        <div><label className={label} htmlFor="pp-title">Title</label><input id="pp-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Sunny 2 BHK near the metro" className={input} /></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="pp-type">Listing type</label>
            <select id="pp-type" value={listingType} onChange={(e) => setListingType(e.target.value as ListingType)} className={input}>
              <option>Buy</option><option>Rent</option><option>PG</option><option>Plot</option><option>Commercial</option>
            </select></div>
          <div><label className={label} htmlFor="pp-ptype">Property type</label>
            <select id="pp-ptype" value={type} onChange={(e) => onTypeChange(e.target.value)} className={input}>
              <option>Apartment</option><option>Villa</option><option>Row House</option><option>Plot</option><option>Office</option><option>PG</option>
            </select></div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="pp-city">City</label>
            <select id="pp-city" value={city} onChange={(e) => setCity(e.target.value)} className={input}>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
              <option>Other</option>
            </select>
            {city === 'Other' && <input id="pp-city-other" required value={cityOther} onChange={(e) => setCityOther(e.target.value)} placeholder="Type your city" className={`${input} mt-2`} />}
          </div>
          <div><label className={label} htmlFor="pp-locality">Locality</label><input id="pp-locality" required value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. Andheri West" className={input} /></div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {!noBhk && <div><label className={label} htmlFor="pp-bhk">BHK</label><input id="pp-bhk" type="number" min={0} max={10} value={bhk} onChange={(e) => setBhk(Math.max(0, +e.target.value || 0))} className={input} /></div>}
          {!noBaths && <div><label className={label} htmlFor="pp-baths">Baths</label><input id="pp-baths" type="number" min={0} max={10} value={baths} onChange={(e) => setBaths(Math.max(0, +e.target.value || 0))} className={input} /></div>}
          <div><label className={label} htmlFor="pp-area">Area (sq.ft.)</label><input id="pp-area" type="number" min={1} required value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. 1050" className={input} /></div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="pp-furn">Furnishing</label>
            <select id="pp-furn" value={furnishing} onChange={(e) => setFurnishing(e.target.value as typeof furnishing)} className={input}>
              <option>Furnished</option><option>Semi-Furnished</option><option>Unfurnished</option>
            </select></div>
          <div><label className={label} htmlFor="pp-price">Price (₹){listingType === 'Rent' || listingType === 'PG' ? ' / month' : ''}</label><input id="pp-price" type="number" min={1} required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 28500000" className={input} /></div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="pp-postedby">Listed by</label>
            <select id="pp-postedby" value={postedBy} onChange={(e) => setPostedBy(e.target.value as typeof postedBy)} className={input}>
              <option>Owner</option><option>Agent</option><option>Builder</option>
            </select></div>
          <label htmlFor="pp-rera" className="flex cursor-pointer items-end gap-2 pb-2 text-sm font-medium">
            <input id="pp-rera" type="checkbox" checked={rera} onChange={(e) => setRera(e.target.checked)} className="h-4 w-4 accent-[#D92323]" />
            RERA registered project
          </label>
        </div>
        <div>
          <span className={label}>Amenities — only what this property actually has</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {amenityOptions.map((a) => (
              <button key={a} type="button" onClick={() => toggleAmenity(a)} aria-pressed={amenities.includes(a)} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${amenities.includes(a) ? 'bg-coral text-white' : 'bg-surface2 text-dim hover:bg-line'}`}>{a}</button>
            ))}
          </div>
        </div>
        {price && <p className="rounded-xl bg-coral/10 p-3 text-sm">Your listing will show as <strong>{priceLabel(+price, listingType)}</strong></p>}
        <div><label className={label} htmlFor="pp-desc">Description</label><textarea id="pp-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="Highlights, nearby landmarks, who it suits…" className={input} /></div>
        <div>
          <label className={label} htmlFor="pp-photo">Photo</label>
          <input id="pp-photo" type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files)} className="mt-1 w-full rounded-lg border border-dashed border-line px-3 py-6 text-sm" />
          {photoData && (
            <div className="mt-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoData} alt="Your property photo preview" className="h-16 w-16 rounded-xl object-cover" />
              <p className="text-sm text-dim">This photo will be shown on your listing.</p>
            </div>
          )}
          {photoError && <p className="mt-2 text-sm text-amber-700">{photoError}</p>}
          <p className="mt-1 text-xs text-faint">Your photo is stored with your listing (under 1 MB).</p>
        </div>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" className="bf-btn-3d w-full rounded-xl px-5 py-3 font-bold text-white">Publish property — FREE</button>
      </form>
    </div>
  );
}
