'use client';
import { useEffect, useState } from 'react';
import { store, type Review } from '@/lib/store';
import { getReviews, submitReview, ApiError } from '@/lib/api';

export type SeedReview = { n: string; t: string; r: number };

/** Reviews for a stay / property / product: seed reviews (if any) plus
 * reviews visitors leave here, stored in the database via the API
 * (localStorage is the offline fallback). */
export default function ReviewsSection({ itemId, itemType, seed = [] }: {
  itemId: string;
  itemType: Review['itemType'];
  seed?: SeedReview[];
  // NOTE: a legacy `seedCount` prop may still be passed by callers — it is
  // deliberately ignored here. It was a seed-data total, not a count of real
  // reviews, so it must never be shown as a review count.
  seedCount?: number;
}) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [name, setName] = useState('');
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [offlineNote, setOfflineNote] = useState(false);
  // API is the source of truth; reviews saved on this device are the fallback.
  useEffect(() => {
    let cancelled = false;
    getReviews(itemId)
      .then((items) => { if (!cancelled) setReviews(items); })
      .catch(() => { if (!cancelled) setReviews(store.getReviews(itemId)); });
    return () => { cancelled = true; };
  }, [itemId]);

  const all = [
    ...seed.map((s) => ({ name: s.n, rating: s.r, text: s.t, date: '' })),
    ...reviews,
  ];
  // Only reviews actually shown count: seed reviews rendered here plus
  // reviews returned by the API / saved on this device. Any seed total
  // passed in by callers is NOT a real review count and is never shown.
  const shown = all.length;
  const avg = all.length > 0 ? (all.reduce((a, r) => a + r.rating, 0) / all.length).toFixed(1) : null;

  const submit = async () => {
    if (!name.trim()) { setError('Please add your name.'); return; }
    if (!text.trim()) { setError('Please write a few words about your experience.'); return; }
    const r: Review = { itemId, itemType, name: name.trim(), rating, text: text.trim(), date: new Date().toISOString().slice(0, 10) };
    let res;
    try {
      res = await submitReview(r);
    } catch (err) {
      // API rejected the review (4xx/5xx): show the error, never a success.
      setError(err instanceof ApiError ? err.message : 'Could not submit your review. Please try again.');
      return;
    }
    setOfflineNote(res.offline);
    const fresh = await getReviews(itemId).catch(() => null);
    setReviews(fresh ?? store.getReviews(itemId));
    setText('');
    setError('');
    setDone(true);
  };

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-xl font-bold">Reviews</h2>
        {avg && <span className="text-sm text-dim">★ {avg} average from {shown} review{shown !== 1 ? 's' : ''} shown</span>}
      </div>
      <div className="mt-4 space-y-3">
        {all.length === 0 && <p className="text-sm text-dim">No reviews yet — be the first to share your experience.</p>}
        {all.map((v, i) => (
          <div key={`${v.name}-${i}`} className="rounded-2xl border border-line p-4">
            <p className="font-semibold">{v.name} <span className="text-brand">{'★'.repeat(v.rating)}{'☆'.repeat(5 - v.rating)}</span>{v.date ? <span className="ml-2 text-xs font-normal text-faint">{v.date}</span> : null}</p>
            <p className="mt-1 text-sm text-dim">{v.text}</p>
          </div>
        ))}
      </div>
      <div className="bf-card mt-4 rounded-2xl p-4">
        <h3 className="font-semibold">Write a review</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} onClick={() => setRating(n)} className={`min-h-6 min-w-6 text-2xl leading-none ${n <= rating ? 'text-coral' : 'text-line'}`} aria-label={`${n} star${n > 1 ? 's' : ''}`}>★</button>
            ))}
          </div>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="How was your stay / this place / this item?" aria-label="Your review" className="mt-3 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
        {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
        {done && <p className="bf-fade-up mt-2 rounded-xl bg-green-50 p-3 text-sm text-green-800">Thanks — your review is live{offlineNote ? ' on this device (saved offline — it will sync when the connection returns)' : ''}.</p>}
        <button onClick={submit} className="bf-btn-3d mt-3 rounded-xl px-5 py-2.5 text-sm font-bold text-white">Submit review</button>
      </div>
    </div>
  );
}
