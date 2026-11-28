import { notFound } from 'next/navigation';
import Link from 'next/link';
import { PROPERTIES, CITY_COORDS } from '@/lib/data';
import EmiCalculator from '@/components/EmiCalculator';
import ContactForm from '@/components/ContactForm';
import { PropertyCard } from '@/components/Cards';

export function generateStaticParams() { return PROPERTIES.map((p) => ({ id: p.id })); }

export default function PropertyDetail({ params }: { params: { id: string } }) {
  const p = PROPERTIES.find((x) => x.id === params.id);
  if (!p) notFound();
  const similar = PROPERTIES.filter((x) => x.id !== p.id && (x.city === p.city || x.bhk === p.bhk)).slice(0, 3);
  const coords = CITY_COORDS[p.city] || [20.5937, 78.9629];
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${coords[1] - 0.06}%2C${coords[0] - 0.04}%2C${coords[1] + 0.06}%2C${coords[0] + 0.04}&layer=mapnik&marker=${coords[0]}%2C${coords[1]}`;
  const isRental = p.listingType === 'Rent' || p.listingType === 'PG';
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/properties" className="text-sm font-medium text-brand hover:underline">← All properties</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.img} alt={p.title} className="h-80 w-full rounded-2xl object-cover" />
          <h1 className="mt-5 text-3xl font-bold">{p.title}</h1>
          <p className="mt-1 text-gray-600">{p.locality}, {p.city} · {p.type}</p>
          <p className="mt-3 text-3xl font-bold text-brand">{p.priceLabel}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-brand px-3 py-1 text-sm font-semibold text-white">{p.listingType}</span>            {p.bhk ? <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{p.bhk} BHK</span> : null}
            {p.baths ? <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{p.baths} Bath</span> : null}
            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{p.area.toLocaleString('en-IN')} sqft</span>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{p.furnishing}</span>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">{p.postedBy}</span>
            {p.rera && <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">RERA Approved</span>}
          </div>
          <h2 className="mt-8 text-xl font-bold">About this property</h2>
          <p className="mt-2 leading-relaxed text-gray-700">{p.desc}</p>
          <h2 className="mt-8 text-xl font-bold">Amenities</h2>
          <div className="mt-3 flex flex-wrap gap-2">{p.amenities.map((a) => <span key={a} className="rounded-full border border-gray-200 px-3 py-1 text-sm">{a}</span>)}</div>
          <h2 className="mt-8 text-xl font-bold">Locality</h2>
          <p className="mt-2 text-gray-700">{p.locality}, {p.city} — well connected by road and metro, with schools, hospitals and markets within 2 km. ★ {p.rating} from {p.views.toLocaleString('en-IN')} views.</p>
          <div className="mt-4 overflow-hidden rounded-2xl border border-gray-100">
            <iframe title={`Map of ${p.locality}, ${p.city}`} src={mapSrc} className="h-72 w-full border-0" loading="lazy" />
            <p className="bg-gray-50 px-4 py-2 text-xs text-gray-500">Map: © OpenStreetMap contributors — {p.locality}, {p.city}.</p>
          </div>
          <h2 className="mt-8 text-xl font-bold">Similar listings</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{similar.map((s) => <PropertyCard key={s.id} p={s} />)}</div>
        </div>
        <div className="space-y-5">
          {isRental ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <h3 className="font-semibold">{p.listingType === 'PG' ? 'PG charges' : 'Rental summary'}</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-gray-500">{p.listingType === 'PG' ? 'Monthly charge' : 'Monthly rent'}</dt><dd className="font-bold text-brand">{p.priceLabel}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-500">Deposit</dt><dd className="font-medium">{p.listingType === 'PG' ? '1 month' : '2 months rent'}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-500">Available</dt><dd className="font-medium">Immediately</dd></div>
              </dl>
              <p className="mt-3 text-xs text-gray-500">No brokerage on owner listings. Deposit terms are agreed directly with the owner.</p>
            </div>
          ) : <EmiCalculator price={p.price} />}
          <ContactForm postedBy={p.postedBy} itemTitle={p.title} />
        </div>
      </div>
    </div>
  );
}
