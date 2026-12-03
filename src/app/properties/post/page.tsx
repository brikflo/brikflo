'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { priceLabel, type ListingType } from '@/lib/data';
import { citiesByState, isValidPincode, listStates, localitiesByCity, OTHER_LOCALITY, stateForCity } from '@/lib/locations';
import type { DetectedLocation } from '@/lib/geolocate';
import UseMyLocationButton from '@/components/UseMyLocationButton';
import type { MyProperty } from '@/lib/store';
import { store } from '@/lib/store';
import { ApiError, publishProperty } from '@/lib/api';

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
  const [stateName, setStateName] = useState('Maharashtra');
  const [city, setCity] = useState('Mumbai');
  const [cityOther, setCityOther] = useState('');
  const [locality, setLocality] = useState('');
  const [localityOther, setLocalityOther] = useState('');
  const [pincode, setPincode] = useState('');
  const [dirSugg, setDirSugg] = useState<{ locality: string; city: string; pincode: string | null; state: string | null }[]>([]);
  const [dirOpen, setDirOpen] = useState(false);
  const [detectedAt, setDetectedAt] = useState<{ city: string; locality: string; lat: number; lng: number } | null>(null);
  const [locNote, setLocNote] = useState('');
  const [type, setType] = useState('Apartment');
  const [bhk, setBhk] = useState(2);
  const [baths, setBaths] = useState(2);
  const [area, setArea] = useState('');
  const [furnishing, setFurnishing] = useState<'Furnished' | 'Semi-Furnished' | 'Unfurnished'>('Semi-Furnished');
  const [price, setPrice] = useState('');
  const [desc, setDesc] = useState('');
  // (a) "Listed by" defaults from the signed-in role: an agent posts as
  // Agent, a builder as Builder — the old 'Owner' default mislabelled
  // every agent post.
  const postedByForRole = (r?: string): 'Owner' | 'Agent' | 'Builder' => (r === 'Agent / Broker' ? 'Agent' : r === 'Builder' ? 'Builder' : 'Owner');
  const [postedBy, setPostedBy] = useState<'Owner' | 'Agent' | 'Builder'>(() => {
    try { return postedByForRole(store.getAuth()?.role); } catch { return 'Owner'; }
  });
  const [rera, setRera] = useState(false);
  // Round 4 wave 2 — all optional; blank stays blank (shown as "Not specified").
  const [deposit, setDeposit] = useState('');
  const [maintenance, setMaintenance] = useState('');
  const [brokerage, setBrokerage] = useState('');
  const [availability, setAvailability] = useState('');
  const [possessionStatus, setPossessionStatus] = useState<'Ready to move' | 'Under construction' | ''>('');
  const [possessionDate, setPossessionDate] = useState('');
  const [floorNo, setFloorNo] = useState('');
  const [facing, setFacing] = useState('');
  const [ageYears, setAgeYears] = useState('');
  const [pgOccupancy, setPgOccupancy] = useState('');
  const [pgFood, setPgFood] = useState(false);
  const [pgGender, setPgGender] = useState<'Boys' | 'Girls' | 'Co-ed' | ''>('');
  const [commercialSeats, setCommercialSeats] = useState('');
  const [commercialPreleased, setCommercialPreleased] = useState(false);
  const [commercialParking, setCommercialParking] = useState('');
  const [landmarks, setLandmarks] = useState('');
  const [amenities, setAmenities] = useState<string[]>(['Parking', 'Power Backup']);
  const [photoData, setPhotoData] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [offlineDone, setOfflineDone] = useState(false);
  const [postedId, setPostedId] = useState('');

  const amenityOptions = AMENITY_OPTIONS[type] || AMENITY_OPTIONS.default;
  // A Plot has no BHK, baths or furnishing — keyed off the property type,
  // not just the listing type (Buy + type Plot used to show "2 BHK").
  // A PG has no BHK or baths either (F-N): the form used to store the
  // 2/2 defaults for PGs.
  const noBhk = listingType === 'Plot' || listingType === 'Commercial' || listingType === 'PG' || type === 'Plot';
  const noBaths = listingType === 'Plot' || listingType === 'PG' || type === 'Plot';
  // Dashboard for the signed-in role (same mapping as the auth flow).
  // (f) Agents belong on the Seller / Agent dashboard, not the Builder
  // one — the old mapping sent every agent to /dashboard/builder.
  const dashForRole = (r?: string) => r === 'Admin' ? 'admin' : r === 'Seller / Owner' || r === 'Agent / Broker' ? 'seller' : r === 'Builder' ? 'builder' : r === 'Hotel Host' ? 'host' : 'user';
  let signedInRole: string | undefined;
  try { signedInRole = store.getAuth()?.role; } catch { signedInRole = undefined; }
  const myDash = `/dashboard/${dashForRole(signedInRole)}`;
  const effectiveCity = city === 'Other' ? cityOther.trim() : city;
  const stateCities = citiesByState(stateName);
  const cityLocalities = city === 'Other' ? [] : localitiesByCity(city);
  const effectiveLocality = locality === OTHER_LOCALITY ? localityOther.trim() : locality.trim();

  const onStateChange = (next: string) => {
    setStateName(next);
    const cs = citiesByState(next);
    if (!cs.includes(city)) { setCity(cs[0] ?? 'Other'); setLocality(''); setLocalityOther(''); }
  };
  const onCityChange = (next: string) => { setCity(next); setLocality(''); setLocalityOther(''); };

  // Directory-backed locality suggestions (official pincode directory)
  // for the free-text locality inputs — pan-India, with PIN codes.
  // Picking one fills the locality and its PIN code.
  const typedLocality = cityLocalities.length === 0 ? locality : locality === OTHER_LOCALITY ? localityOther : '';
  useEffect(() => {
    const q = typedLocality.trim();
    if (q.length < 2) { setDirSugg([]); setDirOpen(false); return; }
    const t = setTimeout(() => {
      const cityParam = effectiveCity && effectiveCity !== 'Other' ? `&city=${encodeURIComponent(effectiveCity)}` : '';
      fetch(`/api/localities?q=${encodeURIComponent(q)}${cityParam}`)
        .then((r) => r.json())
        .then((d) => { setDirSugg(((d.items ?? []) as typeof dirSugg).slice(0, 6)); setDirOpen(true); })
        .catch(() => setDirSugg([]));
    }, 250);
    return () => clearTimeout(t);
  }, [typedLocality, effectiveCity, cityLocalities.length, locality]);
  const pickDirLocality = (s: { locality: string; pincode: string | null }) => {
    if (cityLocalities.length === 0) setLocality(s.locality);
    else setLocalityOther(s.locality);
    if (s.pincode) setPincode(s.pincode);
    setDirSugg([]);
    setDirOpen(false);
  };
  const dirSuggestList = dirOpen && dirSugg.length > 0 ? (
    <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white shadow-lift">
      {dirSugg.map((s) => (
        <li key={`${s.city}-${s.locality}-${s.pincode ?? ''}`}>
          <button type="button" onMouseDown={() => pickDirLocality(s)} className="block w-full px-3 py-2 text-left text-sm hover:bg-surface2">
            <span className="font-semibold">{s.locality}</span>
            {s.pincode ? <span className="text-dim"> · PIN {s.pincode}</span> : null}
            <span className="block text-xs text-dim">{s.city}{s.state ? `, ${s.state}` : ''}</span>
          </button>
        </li>
      ))}
    </ul>
  ) : null;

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
    if (d.lat !== undefined && d.lng !== undefined && d.city && d.locality) setDetectedAt({ city: d.city, locality: d.locality, lat: d.lat, lng: d.lng }); else setDetectedAt(null);
    setLocNote('Location filled from your device — please check the state, city and locality before publishing.');
  };

  const onTypeChange = (next: string) => {
    setType(next);
    setAmenities(DEFAULT_AMENITIES[next] || DEFAULT_AMENITIES.default);
  };

  const toggleAmenity = (a: string) => setAmenities((list) => (list.includes(a) ? list.filter((x) => x !== a) : [...list, a]));

  const onPhoto = (files: FileList | null) => {
    const f = files && files[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { setPhotoError('Please choose an image file.'); return; }
    if (f.size > 1024 * 1024) { setPhotoError('Photo must be under 1 MB (demo storage limit). Please choose a smaller photo.'); setPhotoData(''); return; }
    // Total-photo rule (F-M), order-independent: a main photo on top of
    // 3 gallery photos would make 4. Reject it here, the same way the
    // gallery handler rejects an over-full batch below.
    if (!photoData && gallery.length >= 3) { setPhotoError('You already have 3 photos — remove one before adding a main photo.'); return; }
    setPhotoError('');
    const reader = new FileReader();
    reader.onload = () => setPhotoData(String(reader.result || ''));
    reader.readAsDataURL(f);
  };

  // Gallery: extra photos towards the mandatory 2–3 total (same ≤1MB rule
  // as the main photo). Main photo + gallery together must be 2–3.
  const [gallery, setGallery] = useState<string[]>([]);
  const [galleryError, setGalleryError] = useState('');
  const onGallery = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = 3 - (photoData ? 1 : 0) - gallery.length;
    if (remaining <= 0) { setGalleryError('Upload 2–3 photos in total.'); return; }
    // Total-photo rule (F-M): never silently discard a photo. If the
    // batch would take the total past 3, reject the whole batch with a
    // clear message instead of quietly keeping the first few.
    if (files.length > remaining) { setGalleryError(`Only ${remaining} more photo${remaining === 1 ? '' : 's'} allowed — 2–3 photos in total. No photos were added; pick ${remaining} or fewer.`); return; }
    const picked = [...files];
    const bad = picked.find((f) => !f.type.startsWith('image/') || f.size > 1024 * 1024);
    if (bad) { setGalleryError('Each gallery photo must be an image under 1 MB.'); return; }
    setGalleryError('');
    let done = 0;
    const results: string[] = [];
    picked.forEach((f) => {
      const reader = new FileReader();
      reader.onload = () => {
        results.push(String(reader.result || ''));
        done += 1;
        if (done === picked.length) setGallery((g) => [...g, ...results].slice(0, 3 - (photoData ? 1 : 0)));
      };
      reader.readAsDataURL(f);
    });
  };

  // Floor plan: the poster's own plan image only (never a copied brochure).
  const [floorPlanData, setFloorPlanData] = useState('');
  const [floorPlanError, setFloorPlanError] = useState('');
  const onFloorPlan = (files: FileList | null) => {
    const f = files && files[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { setFloorPlanError('Please choose an image file.'); return; }
    if (f.size > 1024 * 1024) { setFloorPlanError('Floor plan must be under 1 MB.'); setFloorPlanData(''); return; }
    setFloorPlanError('');
    const reader = new FileReader();
    reader.onload = () => setFloorPlanData(String(reader.result || ''));
    reader.readAsDataURL(f);
  };

  const publish = async () => {
    if (!title.trim()) { setError('Please add a title.'); return; }
    if (!effectiveLocality) { setError('Please pick a locality (or choose “Other locality” and type one).'); return; }
    if (!effectiveCity) { setError('Please pick a city (or type one under “Other”).'); return; }
    if (pincode.trim() && !isValidPincode(pincode.trim())) { setError('PIN code must be 6 digits (or leave it blank).'); return; }
    if (!(+price > 0)) { setError('Please add a price above ₹0.'); return; }
    if (!(+area > 0)) { setError('Please add the area in sq.ft.'); return; }
    // Genuine photos are mandatory: 2–3 in total (main photo + gallery).
    const photoCount = (photoData ? 1 : 0) + gallery.length;
    if (photoCount < 2 || photoCount > 3) {
      setPhotoError('Please upload 2–3 photos of the property (mandatory).');
      setError('Please upload 2–3 photos of the property (mandatory).');
      return;
    }
    // No fake rating: user-posted listings stay unrated until reviewed.
    // No BHK for Plot/Commercial, no baths for Plot (left 0, not defaulted).
    const p = {
      id: `up-${Date.now()}`, title: title.trim(), city: effectiveCity, locality: effectiveLocality, price: +price,
      priceLabel: priceLabel(+price, listingType), bhk: noBhk ? 0 : bhk, baths: noBaths ? 0 : baths, area: +area, type,
      // A Plot has no furnishing: the select is hidden for Plots, but the
      // form default ('Semi-Furnished') used to leak into the stored row.
      // The furnishing column is NOT NULL, so the stored representation
      // is the neutral 'Unfurnished' default — literal NULL needs a live
      // DDL migration (post-launch). Never store the hidden default.
      furnishing: type === 'Plot' ? 'Unfurnished' : furnishing, postedBy, rera, state: stateName, pincode: pincode.trim() || undefined,
      lat: detectedAt && detectedAt.city === effectiveCity && detectedAt.locality === effectiveLocality ? detectedAt.lat : null,
      lng: detectedAt && detectedAt.city === effectiveCity && detectedAt.locality === effectiveLocality ? detectedAt.lng : null,
      // The cover is the first genuine photo; the gallery holds all of
      // them (the detail page shows the gallery when non-empty).
      img: photoData || gallery[0] || TYPE_IMG[type] || TYPE_IMG.Apartment,
      amenities, desc: desc.trim() || 'Posted on Brikflo.',
      views: 1, listingType, mine: true as const,
      deposit: deposit ? +deposit : null,
      maintenanceMonthly: maintenance ? +maintenance : null,
      brokerage: brokerage.trim() || null,
      availability: availability.trim() || null,
      possessionStatus: possessionStatus || null,
      possessionDate: possessionDate || null,
      floorNo: floorNo !== '' ? +floorNo : null,
      facing: facing || null,
      ageYears: ageYears ? +ageYears : null,
      pgOccupancy: listingType === 'PG' ? pgOccupancy.trim() || null : null,
      pgFood: listingType === 'PG' ? pgFood : null,
      pgGender: listingType === 'PG' ? pgGender || null : null,
      commercialSeats: listingType === 'Commercial' && commercialSeats ? +commercialSeats : null,
      commercialPreleased: listingType === 'Commercial' ? commercialPreleased : null,
      commercialParking: listingType === 'Commercial' ? commercialParking.trim() || null : null,
      landmarks: landmarks.trim() || null,
      images: photoData ? [photoData, ...gallery] : gallery,
      floorPlan: floorPlanData || null,
    };
    try {
      const res = await publishProperty(p);
      // Offline mirror only: the server never received the listing, so the
      // success screen must say so instead of claiming it is under review.
      setOfflineDone(res.offline);
      setPostedId(res.id);
    } catch (err) {
      // A server rejection must be shown, never swallowed as a success.
      setError(err instanceof ApiError ? err.message : 'Could not publish your property. Please try again.');
      return;
    }
    setDone(true);
  };

  const input = 'mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm';
  const label = 'text-sm font-medium';

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-4 text-3xl font-bold">Your property is submitted for review</h1>
        <p className="mt-2 text-dim">{title} — {effectiveLocality}, {effectiveCity} for {priceLabel(+price, listingType)}. Our team reviews new listings before they go live — it will appear in Properties once approved.</p>
        {offlineDone && <p className="mx-auto mt-3 max-w-md rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">Couldn&apos;t reach the server — this listing is saved on this device only and has not been submitted for review. Check your connection and publish again.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {postedId && <Link href={`/properties/${postedId}`} className="rounded-full bg-coral px-5 py-2.5 font-semibold text-white">Preview your listing</Link>}
          <Link href="/properties" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Browse properties</Link>
          <Link href={myDash} className="rounded-full border border-line px-5 py-2.5 font-semibold">My dashboard</Link>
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
          <div><label className={label} htmlFor="pp-state">State</label>
            <select id="pp-state" value={stateName} onChange={(e) => onStateChange(e.target.value)} className={input}>
              {listStates().map((s) => <option key={s}>{s}</option>)}
            </select></div>
          <div><label className={label} htmlFor="pp-city">City</label>
            <select id="pp-city" value={city} onChange={(e) => onCityChange(e.target.value)} className={input}>
              {stateCities.map((c) => <option key={c}>{c}</option>)}
              <option>Other</option>
            </select>
            {city === 'Other' && (
              <>
                <input id="pp-city-other" required value={cityOther} onChange={(e) => setCityOther(e.target.value)} placeholder="Type your city" className={`${input} mt-2`} />
                <p className="mt-1 text-xs text-dim">This city isn&apos;t in our list yet, so the listing will show without a map pin — never a pin in the wrong place.</p>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="pp-locality">Locality</label>
            {cityLocalities.length > 0 ? (
              <>
                <select id="pp-locality" required value={locality} onChange={(e) => setLocality(e.target.value)} className={input}>
                  <option value="">Pick a locality</option>
                  {cityLocalities.map((l) => <option key={l} value={l}>{l}</option>)}
                  <option value={OTHER_LOCALITY}>Other locality…</option>
                </select>
                {locality === OTHER_LOCALITY && (
                  <div className="relative">
                    <input id="pp-locality-other" required value={localityOther} onChange={(e) => setLocalityOther(e.target.value)} placeholder="Type your locality" className={`${input} mt-2`} autoComplete="off" />
                    {dirSuggestList}
                  </div>
                )}
              </>
            ) : (
              <div className="relative">
                <input id="pp-locality" required value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. Andheri West" className={input} autoComplete="off" />
                {dirSuggestList}
              </div>
            )}
          </div>
          <div><label className={label} htmlFor="pp-pincode">PIN code (optional)</label>
            <input id="pp-pincode" inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 400053" className={input} />
            <p className="mt-1 text-xs text-faint">6-digit Indian PIN code — filled automatically when you pick a directory suggestion.</p>
          </div>
        </div>
        <div>
          <UseMyLocationButton onDetected={onDetected} />
          {locNote && <p className="mt-1 text-xs text-dim">{locNote}</p>}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {!noBhk && <div><label className={label} htmlFor="pp-bhk">BHK</label><input id="pp-bhk" type="number" min={0} max={10} value={bhk} onChange={(e) => setBhk(Math.max(0, +e.target.value || 0))} className={input} /></div>}
          {!noBaths && <div><label className={label} htmlFor="pp-baths">Baths</label><input id="pp-baths" type="number" min={0} max={10} value={baths} onChange={(e) => setBaths(Math.max(0, +e.target.value || 0))} className={input} /></div>}
          <div><label className={label} htmlFor="pp-area">Area (sq.ft.)</label><input id="pp-area" type="number" min={1} required value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. 1050" className={input} /></div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {type !== 'Plot' && <div><label className={label} htmlFor="pp-furn">Furnishing</label>
            <select id="pp-furn" value={furnishing} onChange={(e) => setFurnishing(e.target.value as typeof furnishing)} className={input}>
              <option>Furnished</option><option>Semi-Furnished</option><option>Unfurnished</option>
            </select></div>}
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
        <div className="rounded-2xl border border-line p-4">
          <h2 className="text-sm font-bold">Price &amp; terms <span className="font-normal text-faint">(optional)</span></h2>
          <p className="mt-0.5 text-xs text-faint">Only what applies — leave anything blank and it shows as “Not specified”.</p>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className={label} htmlFor="pp-deposit">Deposit (₹)</label><input id="pp-deposit" type="number" min={0} value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="e.g. 64000" className={input} /></div>
            <div><label className={label} htmlFor="pp-maint">Monthly maintenance (₹)</label><input id="pp-maint" type="number" min={0} value={maintenance} onChange={(e) => setMaintenance(e.target.value)} placeholder="e.g. 3500" className={input} /></div>
            <div><label className={label} htmlFor="pp-brokerage">Brokerage</label><input id="pp-brokerage" value={brokerage} onChange={(e) => setBrokerage(e.target.value)} placeholder="e.g. No brokerage / 1 month rent" className={input} /></div>
            <div><label className={label} htmlFor="pp-avail">Availability</label><input id="pp-avail" value={availability} onChange={(e) => setAvailability(e.target.value)} placeholder="e.g. Immediately / From Jan 2027" className={input} /></div>
          </div>
        </div>
        <div className="rounded-2xl border border-line p-4">
          <h2 className="text-sm font-bold">Possession &amp; details <span className="font-normal text-faint">(optional)</span></h2>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className={label} htmlFor="pp-poss">Possession status</label>
              <select id="pp-poss" value={possessionStatus} onChange={(e) => setPossessionStatus(e.target.value as typeof possessionStatus)} className={input}>
                <option value="">Not specified</option><option>Ready to move</option><option>Under construction</option>
              </select></div>
            <div><label className={label} htmlFor="pp-possdate">Possession date</label><input id="pp-possdate" type="date" value={possessionDate} onChange={(e) => setPossessionDate(e.target.value)} className={input} /></div>
            <div><label className={label} htmlFor="pp-floor">Floor</label><input id="pp-floor" type="number" min={0} max={200} value={floorNo} onChange={(e) => setFloorNo(e.target.value)} placeholder="e.g. 3" className={input} /></div>
            <div><label className={label} htmlFor="pp-facing">Facing</label>
              <select id="pp-facing" value={facing} onChange={(e) => setFacing(e.target.value)} className={input}>
                <option value="">Not specified</option><option>East</option><option>West</option><option>North</option><option>South</option><option>North-East</option><option>North-West</option><option>South-East</option><option>South-West</option>
              </select></div>
            <div><label className={label} htmlFor="pp-age">Property age (years)</label><input id="pp-age" type="number" min={0} max={200} value={ageYears} onChange={(e) => setAgeYears(e.target.value)} placeholder="e.g. 5" className={input} /></div>
          </div>
        </div>
        {listingType === 'PG' && (
          <div className="rounded-2xl border border-line p-4">
            <h2 className="text-sm font-bold">PG details <span className="font-normal text-faint">(optional)</span></h2>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="pp-pgocc">Occupancy</label><input id="pp-pgocc" value={pgOccupancy} onChange={(e) => setPgOccupancy(e.target.value)} placeholder="e.g. Single / Double sharing" className={input} /></div>
              <div><label className={label} htmlFor="pp-pggender">For</label>
                <select id="pp-pggender" value={pgGender} onChange={(e) => setPgGender(e.target.value as typeof pgGender)} className={input}>
                  <option value="">Not specified</option><option>Boys</option><option>Girls</option><option>Co-ed</option>
                </select></div>
              <label htmlFor="pp-pgfood" className="flex cursor-pointer items-end gap-2 pb-2 text-sm font-medium">
                <input id="pp-pgfood" type="checkbox" checked={pgFood} onChange={(e) => setPgFood(e.target.checked)} className="h-4 w-4 accent-[#D92323]" />
                Food included
              </label>
            </div>
          </div>
        )}
        {listingType === 'Commercial' && (
          <div className="rounded-2xl border border-line p-4">
            <h2 className="text-sm font-bold">Commercial details <span className="font-normal text-faint">(optional)</span></h2>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="pp-seats">Workstations / seats</label><input id="pp-seats" type="number" min={0} value={commercialSeats} onChange={(e) => setCommercialSeats(e.target.value)} placeholder="e.g. 60" className={input} /></div>
              <div><label className={label} htmlFor="pp-park">Parking</label><input id="pp-park" value={commercialParking} onChange={(e) => setCommercialParking(e.target.value)} placeholder="e.g. 10 covered bays" className={input} /></div>
              <label htmlFor="pp-preleased" className="flex cursor-pointer items-end gap-2 pb-2 text-sm font-medium">
                <input id="pp-preleased" type="checkbox" checked={commercialPreleased} onChange={(e) => setCommercialPreleased(e.target.checked)} className="h-4 w-4 accent-[#D92323]" />
                Pre-leased (already tenanted)
              </label>
            </div>
          </div>
        )}
        <div><label className={label} htmlFor="pp-landmarks">Nearby places <span className="font-normal text-faint">(optional)</span></label><input id="pp-landmarks" value={landmarks} onChange={(e) => setLandmarks(e.target.value)} placeholder="Nearest metro / school / hospital + distance, as entered by you" className={input} /><p className="mt-1 text-xs text-faint">Shown on your listing exactly as you write it, labelled “Posted by {postedBy.toLowerCase()}”.</p></div>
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
          <label className={label} htmlFor="pp-photo">Upload 2–3 photos (mandatory)</label>
          <input id="pp-photo" type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files)} className="mt-1 w-full rounded-lg border border-dashed border-line px-3 py-6 text-sm" />
          {photoData && (
            <div className="mt-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoData} alt="Your property photo preview" className="h-16 w-16 rounded-xl object-cover" />
              <p className="text-sm text-dim">This photo will be shown on your listing.</p>
            </div>
          )}
          {photoError && <p className="mt-2 text-sm text-amber-700">{photoError}</p>}
          <p className="mt-1 text-xs text-faint">Upload 2–3 photos of this property (each under 1 MB). Only photos you took.</p>
        </div>
        <div>
          <label className={label} htmlFor="pp-gallery">More photos <span className="font-normal text-faint">(2–3 photos in total, mandatory)</span></label>
          <input id="pp-gallery" type="file" accept="image/*" multiple onChange={(e) => onGallery(e.target.files)} className="mt-1 w-full rounded-lg border border-dashed border-line px-3 py-6 text-sm" />
          {gallery.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {gallery.map((g, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g} alt={`Gallery photo ${i + 1} preview`} className="h-16 w-16 rounded-xl object-cover" />
                  <button type="button" aria-label={`Remove gallery photo ${i + 1}`} onClick={() => setGallery((list) => list.filter((_, j) => j !== i))} className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-xs font-bold text-white">×</button>
                </div>
              ))}
            </div>
          )}
          {galleryError && <p className="mt-2 text-sm text-amber-700">{galleryError}</p>}
          <p className="mt-1 text-xs text-faint">Each photo must be an image under 1 MB. Only photos you took of this property.</p>
        </div>
        <div>
          <label className={label} htmlFor="pp-floorplan">Floor plan <span className="font-normal text-faint">(optional)</span></label>
          <input id="pp-floorplan" type="file" accept="image/*" onChange={(e) => onFloorPlan(e.target.files)} className="mt-1 w-full rounded-lg border border-dashed border-line px-3 py-6 text-sm" />
          {floorPlanData && (
            <div className="mt-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={floorPlanData} alt="Your floor plan preview" className="h-16 w-16 rounded-xl object-cover" />
              <p className="text-sm text-dim">Your own floor-plan image will be shown on your listing.</p>
            </div>
          )}
          {floorPlanError && <p className="mt-2 text-sm text-amber-700">{floorPlanError}</p>}
          <p className="mt-1 text-xs text-faint">Upload only a floor plan you made or were given for this property — never a copied brochure.</p>
        </div>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" className="bf-btn-3d w-full rounded-xl px-5 py-3 font-bold text-white">Publish property — FREE</button>
      </form>
    </div>
  );
}
