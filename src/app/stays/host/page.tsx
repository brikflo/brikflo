'use client';
import { useState } from 'react';
import Link from 'next/link';
import { citiesByState, isValidPincode, listStates, localitiesByCity, OTHER_LOCALITY, stateForCity } from '@/lib/locations';
import type { DetectedLocation } from '@/lib/geolocate';
import UseMyLocationButton from '@/components/UseMyLocationButton';
import type { MyStay } from '@/lib/store';
import { ApiError, publishStay } from '@/lib/api';
import { PARTNER_LABELS, type PriceSourceLabel } from '@/lib/priceSources';
import { createPriceSource, todayIso, validatePriceSourceInput } from '@/lib/priceSourcesApi';

/** One compare-prices row in the post-a-stay form. All fields optional
 *  as a group: the row is only saved when it has a price or a link. */
type PriceRow = { key: string; source: PriceSourceLabel; price: string; bookingUrl: string; checkedAt: string };
const newPriceRow = (): PriceRow => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  source: 'Booking.com',
  price: '',
  bookingUrl: '',
  checkedAt: todayIso(),
});

const TYPE_IMG: Record<string, string> = {
  Hotel: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80',
  Resort: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800&q=80',
  Homestay: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&q=80',
  Houseboat: 'https://images.unsplash.com/photo-1548013146-72479768bada?w=800&q=80',
  Camp: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=800&q=80',
};

const AMENITY_OPTIONS = ['Free WiFi', 'Pool', 'Breakfast', 'Parking', 'Restaurant', 'Bonfire', 'Mountain View', 'Beach Access', 'Spa', 'Gym', 'Airport Shuttle', 'Pet Friendly'];

export default function HostStayPage() {
  const [name, setName] = useState('');
  const [stateName, setStateName] = useState('Goa');
  const [city, setCity] = useState('Goa');
  const [cityOther, setCityOther] = useState('');
  const [area, setArea] = useState('');
  const [areaOther, setAreaOther] = useState('');
  const [pincode, setPincode] = useState('');
  const [detectedAt, setDetectedAt] = useState<{ city: string; area: string; lat: number; lng: number } | null>(null);
  const [locNote, setLocNote] = useState('');
  const [type, setType] = useState('Homestay');
  const [price, setPrice] = useState('');
  const [roomName, setRoomName] = useState('Standard Room');
  const [sleeps, setSleeps] = useState(2);
  const [amenities, setAmenities] = useState<string[]>(['Free WiFi']);
  const [desc, setDesc] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  // Compare prices (optional): partner prices the host also lists this
  // stay at. Never required, never pre-filled — a platform with no row
  // shows as a "Check price" link instead of a price.
  const [priceRows, setPriceRows] = useState<PriceRow[]>([]);
  // Shown on the success screen when a price row could not be saved —
  // the stay itself still went through.
  const [priceSaveNote, setPriceSaveNote] = useState('');

  const effectiveCity = city === 'Other' ? cityOther.trim() : city;
  const stateCities = citiesByState(stateName);
  const cityLocalities = city === 'Other' ? [] : localitiesByCity(city);
  const effectiveArea = area === OTHER_LOCALITY ? areaOther.trim() : area.trim();

  const onStateChange = (next: string) => {
    setStateName(next);
    const cs = citiesByState(next);
    if (!cs.includes(city)) { setCity(cs[0] ?? 'Other'); setArea(''); setAreaOther(''); }
  };
  const onCityChange = (next: string) => { setCity(next); setArea(''); setAreaOther(''); };

  // Fill State → City → Area (+ PIN) from the device location. A city
  // the lookup cannot match stays as typed "Other" — accepted with no map
  // pin, never a wrong one.
  const onDetected = (d: DetectedLocation) => {
    const nextCity = d.city ?? null;
    if (nextCity) { setStateName(stateForCity(nextCity) ?? stateName); setCity(nextCity); }
    else if (d.cityName) { if (d.state) setStateName(d.state); setCity('Other'); setCityOther(d.cityName); }
    const locs = nextCity ? localitiesByCity(nextCity) : [];
    if (d.locality && locs.includes(d.locality)) { setArea(d.locality); setAreaOther(''); }
    else if (d.localityName) {
      if (locs.length > 0) { setArea(OTHER_LOCALITY); setAreaOther(d.localityName); }
      else { setArea(d.localityName); setAreaOther(''); }
    } else { setArea(''); setAreaOther(''); }
    if (d.pincode) setPincode(d.pincode);
    if (d.lat !== undefined && d.lng !== undefined && d.city && d.locality) setDetectedAt({ city: d.city, area: d.locality, lat: d.lat, lng: d.lng }); else setDetectedAt(null);
    setLocNote('Location filled from your device — please check the state, city and area before publishing.');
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

  // Gallery: up to 6 extra photos (same ≤1MB rule as the main photo).
  const [gallery, setGallery] = useState<string[]>([]);
  const [galleryError, setGalleryError] = useState('');
  const onGallery = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = 6 - gallery.length;
    if (remaining <= 0) { setGalleryError('Up to 6 gallery photos.'); return; }
    // Same rule as the property form (F-M): never silently discard a
    // photo — reject an over-full batch with a clear message.
    if (files.length > remaining) { setGalleryError(`Only ${remaining} more photo${remaining === 1 ? '' : 's'} allowed — up to 6 gallery photos. No photos were added; pick ${remaining} or fewer.`); return; }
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
        if (done === picked.length) setGallery((g) => [...g, ...results].slice(0, 6));
      };
      reader.readAsDataURL(f);
    });
  };

  const publish = async () => {
    if (!name.trim()) { setError('Please add the stay name.'); return; }
    if (!effectiveArea) { setError('Please pick an area / locality (or choose “Other locality” and type one).'); return; }
    if (!effectiveCity) { setError('Please pick a city (or type one under “Other”).'); return; }
    if (pincode.trim() && !isValidPincode(pincode.trim())) { setError('PIN code must be 6 digits (or leave it blank).'); return; }
    if (!(+price > 0)) { setError('Please add a price per night above ₹0.'); return; }
    // Compare prices: blank rows (no price, no link) are dropped
    // silently — the section is optional. Anything else must pass the
    // same rules the server enforces before the stay is created.
    const enteredRows = priceRows.filter((r) => r.price.trim() !== '' || r.bookingUrl.trim() !== '');
    for (const r of enteredRows) {
      const bad = validatePriceSourceInput({
        source: r.source,
        price: r.price.trim() === '' ? null : Number(r.price),
        bookingUrl: r.bookingUrl.trim() === '' ? null : r.bookingUrl.trim(),
        checkedAt: r.checkedAt,
      });
      if (bad) { setError(`Compare prices — ${r.source}: ${bad}`); return; }
    }
    // The room carries the stay price, so the price shown after saving is
    // always the price just entered. No fake rating: a new stay is unrated
    // (rating 0) until reviewed — never a fabricated ★5.
    const s: MyStay = {
      id: `us-${Date.now()}`, name: name.trim(), city: effectiveCity, area: effectiveArea, price: +price,
      rating: 0, reviews: 0, type, state: stateName, pincode: pincode.trim() || undefined,
      lat: detectedAt && detectedAt.city === effectiveCity && detectedAt.area === effectiveArea ? detectedAt.lat : null,
      lng: detectedAt && detectedAt.city === effectiveCity && detectedAt.area === effectiveArea ? detectedAt.lng : null,
      img: photoData || TYPE_IMG[type] || TYPE_IMG.Homestay,
      desc: desc.trim() || 'Listed on Brikflo.', amenities: amenities.length > 0 ? amenities : ['Free WiFi'],
      rooms: [{ name: roomName.trim() || 'Standard Room', price: +price, sleeps: Math.max(1, sleeps) }],
      mine: true, available: true,
    };
    let stayId = s.id;
    let offline = false;
    try {
      const res = await publishStay(s, { images: gallery });
      stayId = res.id;
      offline = res.offline;
    } catch (err) {
      // A server rejection must be shown, never swallowed as a success.
      setError(err instanceof ApiError ? err.message : 'Could not publish your stay. Please try again.');
      return;
    }
    // Compare prices are saved after the stay exists, one POST per row.
    // A failed price-source save must NOT fail the stay creation — the
    // stay is already in, and the host is told which rows did not save.
    if (enteredRows.length > 0) {
      if (offline) {
        setPriceSaveNote('Your stay was saved on this device (you appear to be offline), so the compare prices you entered were not saved. Please add them again once you are back online.');
      } else {
        let failed = 0;
        for (const r of enteredRows) {
          try {
            await createPriceSource(stayId, {
              source: r.source,
              price: r.price.trim() === '' ? null : Number(r.price),
              bookingUrl: r.bookingUrl.trim() === '' ? null : r.bookingUrl.trim(),
              checkedAt: r.checkedAt,
            });
          } catch {
            failed += 1;
          }
        }
        if (failed > 0) {
          setPriceSaveNote(`Your stay was submitted, but ${failed} of ${enteredRows.length} compare price${enteredRows.length === 1 ? '' : 's'} could not be saved. You can add ${failed === 1 ? 'it' : 'them'} again from the Host dashboard.`);
        }
      }
    }
    setDone(true);
  };

  const input = 'mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm';
  const label = 'text-sm font-medium';

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-4 text-3xl font-bold">Your stay is submitted for review</h1>
        <p className="mt-2 text-dim">{name} — {effectiveArea}, {effectiveCity} at ₹{Number(price).toLocaleString('en-IN')}/night. Room “{roomName.trim() || 'Standard Room'}” sleeps {sleeps} at the same ₹{Number(price).toLocaleString('en-IN')}/night. Our team reviews new stays before they go live — it will appear in Stays once approved. Manage price and availability from the Hotel Host dashboard.</p>
        {priceSaveNote && <p className="mx-auto mt-4 max-w-xl rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">{priceSaveNote}</p>}
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/stays" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Browse stays</Link>
          <Link href="/dashboard/host" className="rounded-full border border-line px-5 py-2.5 font-semibold">Host dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">List your stay — it&apos;s FREE</h1>
      <p className="mt-1 text-dim">Hotels, homestays, resorts, houseboats and camps. Your listing appears in Stays once reviewed and approved. Manage it from the Hotel Host dashboard.</p>
      <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); publish(); }}>
        <div><label className={label} htmlFor="hs-name">Stay name</label><input id="hs-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riverside Homestay" className={input} /></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="hs-state">State</label>
            <select id="hs-state" value={stateName} onChange={(e) => onStateChange(e.target.value)} className={input}>
              {listStates().map((s) => <option key={s}>{s}</option>)}
            </select></div>
          <div><label className={label} htmlFor="hs-city">City</label>
            <select id="hs-city" value={city} onChange={(e) => onCityChange(e.target.value)} className={input}>
              {stateCities.map((c) => <option key={c}>{c}</option>)}
              <option>Other</option>
            </select>
            {city === 'Other' && (
              <>
                <input id="hs-city-other" required value={cityOther} onChange={(e) => setCityOther(e.target.value)} placeholder="Type your city" className={`${input} mt-2`} />
                <p className="mt-1 text-xs text-dim">This city isn&apos;t in our list yet, so the stay will show without a map pin — never a pin in the wrong place.</p>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="hs-area">Area / locality</label>
            {cityLocalities.length > 0 ? (
              <>
                <select id="hs-area" required value={area} onChange={(e) => setArea(e.target.value)} className={input}>
                  <option value="">Pick an area</option>
                  {cityLocalities.map((l) => <option key={l} value={l}>{l}</option>)}
                  <option value={OTHER_LOCALITY}>Other locality…</option>
                </select>
                {area === OTHER_LOCALITY && <input id="hs-area-other" required value={areaOther} onChange={(e) => setAreaOther(e.target.value)} placeholder="Type your area" className={`${input} mt-2`} />}
              </>
            ) : (
              <input id="hs-area" required value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Candolim Beach" className={input} />
            )}
          </div>
          <div><label className={label} htmlFor="hs-pincode">PIN code (optional)</label>
            <input id="hs-pincode" inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 403515" className={input} />
            <p className="mt-1 text-xs text-faint">6-digit Indian PIN code, if you know it.</p>
          </div>
        </div>
        <div>
          <UseMyLocationButton onDetected={onDetected} />
          {locNote && <p className="mt-1 text-xs text-dim">{locNote}</p>}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="hs-type">Stay type</label>
            <select id="hs-type" value={type} onChange={(e) => setType(e.target.value)} className={input}>
              <option>Hotel</option><option>Resort</option><option>Homestay</option><option>Houseboat</option><option>Camp</option>
            </select></div>
          <div><label className={label} htmlFor="hs-price">Price per night (₹)</label><input id="hs-price" type="number" min={1} required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 4500" className={input} /></div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="hs-room">Room name</label><input id="hs-room" value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="e.g. Valley View Room" className={input} /></div>
          <div><label className={label} htmlFor="hs-sleeps">Sleeps (guests)</label><input id="hs-sleeps" type="number" min={1} max={12} value={sleeps} onChange={(e) => setSleeps(Math.max(1, Math.min(12, +e.target.value || 1)))} className={input} /></div>
        </div>
        <div>
          <span className={label}>Amenities</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {AMENITY_OPTIONS.map((a) => (
              <button key={a} type="button" onClick={() => toggleAmenity(a)} aria-pressed={amenities.includes(a)} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${amenities.includes(a) ? 'bg-coral text-white' : 'bg-surface2 text-dim hover:bg-line'}`}>{a}</button>
            ))}
          </div>
        </div>
        <div><label className={label} htmlFor="hs-desc">Description</label><textarea id="hs-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="What makes your stay special…" className={input} /></div>
        <div>
          <label className={label} htmlFor="hs-photo">Photo</label>
          <input id="hs-photo" type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files)} className="mt-1 w-full rounded-lg border border-dashed border-line px-3 py-6 text-sm" />
          {photoData && (
            <div className="mt-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoData} alt="Your stay photo preview" className="h-16 w-16 rounded-xl object-cover" />
              <p className="text-sm text-dim">This photo will be shown on your listing.</p>
            </div>
          )}
          {photoError && <p className="mt-2 text-sm text-amber-700">{photoError}</p>}
          <p className="mt-1 text-xs text-faint">Your photo is stored with your listing (under 1 MB).</p>
        </div>
        <div>
          <label className={label} htmlFor="hs-gallery">More photos <span className="font-normal text-faint">(optional, up to 6)</span></label>
          <input id="hs-gallery" type="file" accept="image/*" multiple onChange={(e) => onGallery(e.target.files)} className="mt-1 w-full rounded-lg border border-dashed border-line px-3 py-6 text-sm" />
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
          <p className="mt-1 text-xs text-faint">Each photo must be an image under 1 MB. Only photos you took of this stay.</p>
        </div>
        <div className="rounded-2xl border border-line bg-bgsoft p-4">
          <h2 className="text-sm font-bold">Compare prices <span className="font-normal text-faint">(optional)</span></h2>
          <p className="mt-1 text-[13px] text-dim">Add the prices you also list this stay at on other platforms — optional, helps guests compare. Only add prices you actually list at, with the date you last checked them; never guess. A platform you leave out shows as a “Check price” link instead of a price.</p>
          {priceRows.map((r, i) => (
            <div key={r.key} className="mt-3 rounded-xl border border-line bg-white p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor={`hs-ps-source-${i}`}>Platform</label>
                  <select id={`hs-ps-source-${i}`} value={r.source} onChange={(e) => setPriceRows((rows) => rows.map((x) => (x.key === r.key ? { ...x, source: e.target.value as PriceSourceLabel } : x)))} className={input}>
                    {PARTNER_LABELS.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className={label} htmlFor={`hs-ps-price-${i}`}>Price / night (₹) <span className="font-normal text-faint">(optional)</span></label>
                  <input id={`hs-ps-price-${i}`} type="number" min={1} step={1} value={r.price} onChange={(e) => setPriceRows((rows) => rows.map((x) => (x.key === r.key ? { ...x, price: e.target.value } : x)))} placeholder="e.g. 5200" className={input} />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor={`hs-ps-url-${i}`}>Booking link <span className="font-normal text-faint">(optional)</span></label>
                  <input id={`hs-ps-url-${i}`} type="url" inputMode="url" value={r.bookingUrl} onChange={(e) => setPriceRows((rows) => rows.map((x) => (x.key === r.key ? { ...x, bookingUrl: e.target.value } : x)))} placeholder="https://…" className={input} />
                </div>
                <div>
                  <label className={label} htmlFor={`hs-ps-date-${i}`}>Price checked on</label>
                  <input id={`hs-ps-date-${i}`} type="date" value={r.checkedAt} onChange={(e) => setPriceRows((rows) => rows.map((x) => (x.key === r.key ? { ...x, checkedAt: e.target.value } : x)))} className={input} />
                </div>
              </div>
              <p className="mt-2 text-xs text-faint">At least a price or a booking link per row — a row with neither is ignored.</p>
              <button type="button" onClick={() => setPriceRows((rows) => rows.filter((x) => x.key !== r.key))} className="mt-2 text-xs font-bold text-red-700 hover:underline">Remove this row</button>
            </div>
          ))}
          <button type="button" onClick={() => setPriceRows((rows) => [...rows, newPriceRow()])} className="mt-3 rounded-full border border-line bg-white px-4 py-2 text-xs font-bold text-text hover:border-coral hover:text-coral">+ Add a platform price</button>
        </div>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" className="bf-btn-3d w-full rounded-xl px-5 py-3 font-bold text-white">Publish stay — FREE</button>
      </form>
    </div>
  );
}
