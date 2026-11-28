import { notFound } from 'next/navigation';
import Link from 'next/link';
import { STAYS, inr } from '@/lib/data';

export function generateStaticParams() { return STAYS.map((s) => ({ id: s.id })); }

export default function StayDetail({ params }: { params: { id: string } }) {
  const s = STAYS.find((x) => x.id === params.id);
  if (!s) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/stays" className="text-sm font-medium text-brand hover:underline">← All stays</Link>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={s.img} alt={s.name} className="mt-4 h-80 w-full rounded-2xl object-cover" />
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{s.name}</h1>
          <p className="mt-1 text-gray-600">{s.area}, {s.city} · {s.type}</p>
          <p className="mt-2"><span className="rounded bg-brand px-2 py-0.5 text-sm font-bold text-white">★ {s.rating}</span> <span className="text-sm text-gray-600">{s.reviews} reviews</span></p>
        </div>
        <p className="text-2xl font-bold text-brand">{inr(s.price)} <span className="text-base font-normal text-gray-500">/ night</span></p>
      </div>
      <p className="mt-4 max-w-3xl leading-relaxed text-gray-700">{s.desc}</p>
      <h2 className="mt-8 text-xl font-bold">Amenities</h2>
      <div className="mt-3 flex flex-wrap gap-2">{s.amenities.map((a) => <span key={a} className="rounded-full border border-gray-200 px-3 py-1 text-sm">{a}</span>)}</div>
      <h2 className="mt-8 text-xl font-bold">Rooms</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {s.rooms.map((r) => (
          <div key={r.name} className="rounded-2xl border border-gray-100 p-5 shadow-sm">
            <h3 className="font-semibold">{r.name}</h3>
            <p className="text-sm text-gray-500">Sleeps {r.sleeps} · Free cancellation</p>
            <p className="mt-2 text-lg font-bold text-brand">{inr(r.price)} <span className="text-sm font-normal text-gray-500">/ night</span></p>
            <Link href={`/stays/checkout?stay=${s.id}&room=${encodeURIComponent(r.name)}&price=${r.price}`} className="mt-3 block rounded-lg bg-brand py-2.5 text-center font-semibold text-white hover:bg-brand-dark">Book this room</Link>
          </div>
        ))}
      </div>
      <h2 className="mt-8 text-xl font-bold">Reviews</h2>
      <div className="mt-4 space-y-3">
        {[{ n: 'Priya S.', t: 'Beautiful property, spotless rooms and the staff went out of their way. Will come back.', r: 5 }, { n: 'Rahul M.', t: 'Great location and honest pricing. Breakfast was excellent.', r: 4 }].map((v) => (
          <div key={v.n} className="rounded-2xl border border-gray-100 p-4"><p className="font-semibold">{v.n} <span className="text-brand">{'★'.repeat(v.r)}</span></p><p className="mt-1 text-sm text-gray-700">{v.t}</p></div>
        ))}
      </div>
      <h2 className="mt-8 text-xl font-bold">House rules</h2>
      <p className="mt-2 text-sm text-gray-700">Check-in 2 PM · Check-out 11 AM · No smoking indoors · Pets on request · Government ID required at check-in.</p>
    </div>
  );
}
