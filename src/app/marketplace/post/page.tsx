'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CATEGORIES, inr } from '@/lib/data';

const STEPS = ['Category', 'Details', 'Photos & Price', 'Review'];

export default function PostAdPage() {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [price, setPrice] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [desc, setDesc] = useState('');
  const [done, setDone] = useState(false);
  const suggestion = price ? Math.round(+price * 0.92) : 0;

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-4 text-3xl font-bold">Your ad is live (demo)</h1>
        <p className="mt-2 text-gray-600">{title} — {category} in {city} for {inr(+price || 0)}. It will appear in the marketplace after a quick review.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/marketplace" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Browse marketplace</Link>
          <Link href="/dashboard/seller" className="rounded-full border border-gray-200 px-5 py-2.5 font-semibold">My listings</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">Post an Ad — it&apos;s FREE</h1>
      <ol className="mt-6 flex gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex-1 rounded-full py-2 text-center text-xs font-semibold sm:text-sm ${i === step ? 'bg-brand text-white' : i < step ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'}`}>{i + 1}. {s}</li>
        ))}
      </ol>
      <div className="mt-6 rounded-2xl border border-gray-100 p-6 shadow-sm">
        {step === 0 && (
          <div>
            <h2 className="font-semibold">Choose a category</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {CATEGORIES.map((c) => (
                <button key={c} onClick={() => setCategory(c)} className={`rounded-xl border px-4 py-3 text-left font-medium ${category === c ? 'border-brand bg-brand-light text-brand' : 'border-gray-200'}`}>{c}</button>
              ))}
            </div>
          </div>
        )}
        {step === 1 && (
          <div className="space-y-4">
            <div><label className="text-sm font-medium" htmlFor="ad-title">Ad title</label><input id="ad-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. iPhone 13, 128 GB — Like New" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>
            <div><label className="text-sm font-medium" htmlFor="ad-desc">Description</label><textarea id="ad-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={4} placeholder="Condition, age, what's included…" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>
            <div><label className="text-sm font-medium" htmlFor="ad-city">City</label><input id="ad-city" value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-4">
            <div><label className="text-sm font-medium" htmlFor="ad-price">Price (₹)</label><input id="ad-price" type="number" required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 25000" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></div>
            {price && <p className="rounded-lg bg-brand-light p-3 text-sm">💡 Suggested price based on similar ads: <strong>{inr(suggestion)}</strong></p>}
            <div>
              <label className="text-sm font-medium" htmlFor="ad-photo">Photos</label>
              <input id="ad-photo" type="file" accept="image/*" multiple className="mt-1 w-full rounded-lg border border-dashed border-gray-300 px-3 py-6 text-sm" />
              <p className="mt-1 text-xs text-gray-500">Photos are stored locally in this demo — nothing is uploaded.</p>
            </div>
          </div>
        )}
        {step === 3 && (
          <div>
            <h2 className="font-semibold">Review your ad</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Title</dt><dd className="font-medium">{title || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Category</dt><dd className="font-medium">{category}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Price</dt><dd className="font-medium">{price ? inr(+price) : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">City</dt><dd className="font-medium">{city}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Description</dt><dd className="max-w-[60%] text-right font-medium">{desc || '—'}</dd></div>
            </dl>
          </div>
        )}
        <div className="mt-6 flex justify-between">
          <button disabled={step === 0} onClick={() => setStep(step - 1)} className="rounded-lg border border-gray-200 px-5 py-2 font-semibold disabled:opacity-40">Back</button>
          {step < 3
            ? <button onClick={() => { if (step === 1 && !title.trim()) { alert('Please add a title.'); return; } setStep(step + 1); }} className="rounded-lg bg-brand px-5 py-2 font-semibold text-white">Continue</button>
            : <button onClick={() => setDone(true)} className="rounded-lg bg-brand px-5 py-2 font-semibold text-white">Publish ad</button>}
        </div>
      </div>
    </div>
  );
}
