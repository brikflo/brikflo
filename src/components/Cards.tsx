'use client';
import Link from 'next/link';
import { Property, Product, Stay, inr } from '@/lib/data';
import { useSaved } from '@/lib/saved';

function SaveBtn({ id }: { id: string }) {
  const { toggle, isSaved } = useSaved();
  const saved = isSaved(id);
  return (
    <button onClick={(e) => { e.preventDefault(); toggle(id); }} aria-label={saved ? 'Remove from saved' : 'Save item'}
      className={`rounded-full px-2.5 py-1 text-sm shadow ${saved ? 'bg-brand text-white' : 'bg-white text-gray-700'}`}>{saved ? '♥ Saved' : '♡ Save'}</button>
  );
}

export function PropertyCard({ p }: { p: Property }) {
  return (
    <Link href={`/properties/${p.id}`} className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:shadow-lg">
      <div className="relative h-48 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.img} alt={p.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
        <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold">{p.postedBy}{p.rera ? ' · RERA' : ''}</span>
        <span className="absolute right-3 top-3"><SaveBtn id={p.id} /></span>
      </div>
      <div className="p-4">
        <p className="text-lg font-bold text-brand">{p.priceLabel}</p>
        <h3 className="mt-1 font-semibold leading-snug">{p.title}</h3>
        <p className="text-sm text-gray-500">{p.locality}, {p.city}</p>
        <p className="mt-2 text-sm text-gray-600">{p.bhk ? `${p.bhk} BHK · ` : ''}{p.baths ? `${p.baths} Bath · ` : ''}{p.area.toLocaleString('en-IN')} sqft · {p.furnishing}</p>
        <p className="mt-2 text-xs text-gray-500">★ {p.rating} · {p.views.toLocaleString('en-IN')} views</p>
      </div>
    </Link>
  );
}

export function ProductCard({ m }: { m: Product }) {
  return (
    <Link href={`/marketplace/${m.id}`} className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:shadow-lg">
      <div className="relative h-48 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={m.img} alt={m.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
        {m.verified && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-green-700">✓ Verified Seller</span>}
        <span className="absolute right-3 top-3"><SaveBtn id={m.id} /></span>
      </div>
      <div className="p-4">
        <p className="text-lg font-bold text-brand">{inr(m.price)} <span className="text-sm font-normal text-gray-400 line-through">{inr(m.mrp)}</span></p>
        <h3 className="mt-1 font-semibold leading-snug">{m.title}</h3>
        <p className="text-sm text-gray-500">{m.category} · {m.condition} · {m.city}</p>
        <p className="mt-2 text-xs text-gray-500">★ {m.rating} · {m.seller}</p>
      </div>
    </Link>
  );
}

export function StayCard({ s }: { s: Stay }) {
  return (
    <Link href={`/stays/${s.id}`} className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:shadow-lg">
      <div className="relative h-48 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.img} alt={s.name} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
        <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold">{s.type}</span>
        <span className="absolute right-3 top-3"><SaveBtn id={s.id} /></span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-snug">{s.name}</h3>
          <span className="shrink-0 rounded bg-brand px-1.5 py-0.5 text-xs font-bold text-white">★ {s.rating}</span>
        </div>
        <p className="text-sm text-gray-500">{s.area}, {s.city} · {s.reviews} reviews</p>
        <p className="mt-2 text-sm"><span className="text-lg font-bold text-brand">{inr(s.price)}</span> / night</p>
      </div>
    </Link>
  );
}
