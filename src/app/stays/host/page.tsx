'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CITIES } from '@/lib/data';
import type { MyStay } from '@/lib/store';
import { publishStay } from '@/lib/api';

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
  const [city, setCity] = useState('Goa');
  const [cityOther, setCityOther] = useState('');
  const [area, setArea] = useState('');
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

  const effectiveCity = city === 'Other' ? cityOther.trim() : city;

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
    if (!name.trim()) { setError('Please add the stay name.'); return; }
    if (!area.trim()) { setError('Please add the area / locality.'); return; }
    if (!effectiveCity) { setError('Please pick a city (or type one under “Other”).'); return; }
    if (!(+price > 0)) { setError('Please add a price per night above ₹0.'); return; }
    // The room carries the stay price, so the price shown after saving is
    // always the price just entered. (The stay payload itself sends no
    // rating — the API stores its own default; see the fix report.)
    const s: MyStay = {
      id: `us-${Date.now()}`, name: name.trim(), city: effectiveCity, area: area.trim(), price: +price,
      rating: 5, reviews: 0, type, img: photoData || TYPE_IMG[type] || TYPE_IMG.Homestay,
      desc: desc.trim() || 'Listed on Brikflo.', amenities: amenities.length > 0 ? amenities : ['Free WiFi'],
      rooms: [{ name: roomName.trim() || 'Standard Room', price: +price, sleeps: Math.max(1, sleeps) }],
      mine: true, available: true,
    };
    await publishStay(s);
    setDone(true);
  };

  const input = 'mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm';
  const label = 'text-sm font-medium';

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-4 text-3xl font-bold">Your stay is submitted for review</h1>
        <p className="mt-2 text-dim">{name} — {area}, {effectiveCity} at ₹{Number(price).toLocaleString('en-IN')}/night. Room “{roomName.trim() || 'Standard Room'}” sleeps {sleeps} at the same ₹{Number(price).toLocaleString('en-IN')}/night. Our team reviews new stays before they go live — it will appear in Stays once approved. Manage price and availability from the Hotel Host dashboard.</p>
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
          <div><label className={label} htmlFor="hs-city">City</label>
            <select id="hs-city" value={city} onChange={(e) => setCity(e.target.value)} className={input}>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
              <option>Other</option>
            </select>
            {city === 'Other' && <input id="hs-city-other" required value={cityOther} onChange={(e) => setCityOther(e.target.value)} placeholder="Type your city" className={`${input} mt-2`} />}
          </div>
          <div><label className={label} htmlFor="hs-area">Area / locality</label><input id="hs-area" required value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Candolim Beach" className={input} /></div>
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
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" className="bf-btn-3d w-full rounded-xl px-5 py-3 font-bold text-white">Publish stay — FREE</button>
      </form>
    </div>
  );
}
