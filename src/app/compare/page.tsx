import Link from 'next/link';
import { PROPERTIES, inr } from '@/lib/data';

export default function ComparePage() {
  const [a, b] = [PROPERTIES[0], PROPERTIES[1]];
  const rows: [string, string, string][] = [
    ['Price', a.priceLabel, b.priceLabel],
    ['BHK / Bath', `${a.bhk} / ${a.baths}`, `${b.bhk} / ${b.baths}`],
    ['Area', `${a.area.toLocaleString('en-IN')} sqft`, `${b.area.toLocaleString('en-IN')} sqft`],
    ['Furnishing', a.furnishing, b.furnishing],
    ['Posted by', a.postedBy, b.postedBy],
    ['RERA', a.rera ? 'Yes' : 'No', b.rera ? 'Yes' : 'No'],
    ['Rating', `★ ${a.rating}`, `★ ${b.rating}`],
    ['EMI (20% down, 8.5%, 20y)', inr(197864) + '/mo', inr(86600) + '/mo'],
  ];
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">Compare Properties</h1>
      <p className="mt-1 text-gray-600">Side-by-side comparison of two popular listings (demo). Save more properties to compare them here.</p>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-gray-100">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="bg-gray-50"><th className="p-4 text-left"></th><th className="p-4 text-left"><Link href={`/properties/${a.id}`} className="font-semibold text-brand hover:underline">{a.title}</Link><p className="font-normal text-gray-500">{a.locality}, {a.city}</p></th><th className="p-4 text-left"><Link href={`/properties/${b.id}`} className="font-semibold text-brand hover:underline">{b.title}</Link><p className="font-normal text-gray-500">{b.locality}, {b.city}</p></th></tr></thead>
          <tbody>{rows.map(([label, x, y]) => (<tr key={label} className="border-t border-gray-100"><td className="p-4 font-medium text-gray-500">{label}</td><td className="p-4">{x}</td><td className="p-4">{y}</td></tr>))}</tbody>
        </table>
      </div>
      <p className="mt-4"><Link href="/wishlist" className="font-semibold text-brand hover:underline">← Back to wishlist</Link></p>
    </div>
  );
}
