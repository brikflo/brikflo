'use client';
import { useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { LEADS, PROPERTIES, PRODUCTS, STAYS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import { useSaved } from '@/lib/saved';

const ROLE_META: Record<string, { title: string; kpis: [string, string][]; rows: [string, string, string][] }> = {
  user: { title: 'My Dashboard', kpis: [['Saved items', '12'], ['Enquiries sent', '8'], ['Bookings', '4'], ['Offers made', '3']], rows: [['Casa Palmera, Goa', 'Booking · BF-ST-8842', 'Confirmed'], ['Lakeview 2 BHK', 'Enquiry', 'Owner replied'], ['iPhone 13', 'Offer ₹31,000', 'Accepted']] },
  seller: { title: 'Seller / Agent Dashboard', kpis: [['Active listings', '24'], ['Leads this month', '57'], ['Visits scheduled', '14'], ['Deals closed', '6']], rows: LEADS.map((l) => [l.name, `${l.item} · ${l.budget}`, l.stage]) },
  host: { title: 'Hotel Host Dashboard', kpis: [['Occupancy', '78%'], ['Bookings', '132'], ['Payout this month', '₹2.4 L'], ['Avg rating', '4.7']], rows: [['Casa Palmera — Deluxe Room', 'Dec 12–15 · 2 guests', 'Confirmed'], ['Lake Palace Inn — Suite', 'Dec 18–20 · 3 guests', 'Confirmed'], ['Coorg Estate — Cottage', 'Dec 22–24 · 4 guests', 'Pending']] },
  builder: { title: 'Builder Dashboard', kpis: [['Projects', '5'], ['Units available', '86'], ['Units sold', '142'], ['Site visits', '38']], rows: [['Sunrise Heights', '3 BHK · ₹2.85 Cr', '12 units left'], ['Hill Crest', '3 BHK · ₹1.68 Cr', '8 units left'], ['Tech Park Residences', '2 BHK · ₹1.10 Cr', 'Sold out']] },
  admin: { title: 'Admin Dashboard', kpis: [['KYC pending', '23'], ['Listings flagged', '7'], ['Open tickets', '11'], ['Users', '1,24,580']], rows: [['KYC — Rajesh Kumar', 'Aadhaar + PAN', 'Pending review'], ['Listing — Luxury Villa ₹9 Cr', 'Price mismatch', 'Flagged'], ['Ticket #4821', 'Refund request', 'Open']] },
};

function BarChart({ data }: { data: [string, number][] }) {
  const max = Math.max(...data.map((d) => d[1]));
  return (
    <div className="space-y-3">
      {data.map(([label, v]) => (
        <div key={label} className="flex items-center gap-3">
          <span className="w-12 text-xs text-gray-500">{label}</span>
          <div className="h-6 flex-1 overflow-hidden rounded bg-gray-100"><div className="h-full bg-brand" style={{ width: `${Math.round((v / max) * 100)}%` }} /></div>
          <span className="w-10 text-right text-sm font-semibold">{v}</span>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage({ params }: { params: { role: string } }) {
  const meta = ROLE_META[params.role];
  const { count: savedCount } = useSaved();
  const [bookings] = useState(() => store.getBookings());
  const [offers] = useState(() => store.getOffers());
  const [enquiries] = useState(() => store.getEnquiries());
  const [myListings, setMyListings] = useState(() => store.getListings());
  const [adminMsg, setAdminMsg] = useState('');
  if (!meta) notFound();

  const kpis: [string, string][] = [...meta.kpis];
  if (params.role === 'user') {
    kpis[0] = ['Saved items', String(savedCount)];
    kpis[1] = ['Enquiries sent', String(enquiries.length)];
    kpis[2] = ['Bookings', String(bookings.length || 4)];
    kpis[3] = ['Offers made', String(offers.length || 3)];
  }
  if (params.role === 'seller') {
    kpis[0] = ['Active listings', String(24 + myListings.length)];
  }

  const userRows: [string, string, string][] = params.role === 'user'
    ? [
        ...bookings.map((b): [string, string, string] => [`${b.stay}, ${b.city}`, `Booking · ${b.code}`, 'Confirmed']),
        ...offers.map((o): [string, string, string] => [o.title, `Offer ${inr(o.amount)}`, 'Sent']),
        ...enquiries.map((e): [string, string, string] => [e.item, `Visit enquiry · ${e.date}`, 'Requested']),
        ...meta.rows,
      ].slice(0, 6)
    : params.role === 'seller'
      ? [
          ...myListings.map((l): [string, string, string] => [l.title, `${l.category} · ${inr(l.price)}`, 'Your ad — Live']),
          ...meta.rows,
        ]
      : meta.rows;
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{meta.title}</h1>
        <div className="flex gap-2 text-sm">
          <Link href="/dashboard/user" className="rounded-full bg-gray-100 px-3 py-1.5 font-medium">User</Link>
          <Link href="/dashboard/seller" className="rounded-full bg-gray-100 px-3 py-1.5 font-medium">Seller/Agent</Link>
          <Link href="/dashboard/host" className="rounded-full bg-gray-100 px-3 py-1.5 font-medium">Host</Link>
          <Link href="/dashboard/builder" className="rounded-full bg-gray-100 px-3 py-1.5 font-medium">Builder</Link>
          <Link href="/dashboard/admin" className="rounded-full bg-gray-100 px-3 py-1.5 font-medium">Admin</Link>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"><p className="text-sm text-gray-500">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>
        ))}
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Activity — last 6 weeks</h2>
          <div className="mt-4"><BarChart data={[['W1', 12], ['W2', 19], ['W3', 15], ['W4', 24], ['W5', 21], ['W6', 28]]} /></div>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Recent activity</h2>
          <table className="mt-4 w-full text-sm">
            <tbody>
              {userRows.map((r) => (
                <tr key={r[0]} className="border-t border-gray-100">
                  <td className="py-3 pr-2 font-medium">{r[0]}</td>
                  <td className="py-3 pr-2 text-gray-600">{r[1]}</td>
                  <td className="py-3"><span className="rounded-full bg-brand-light px-2.5 py-1 text-xs font-semibold text-brand">{r[2]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {params.role === 'seller' && (
            <div className="mt-4">
              <h3 className="font-semibold">Leads pipeline</h3>
              <div className="mt-2 flex flex-wrap gap-2">{['New (18)', 'Contacted (16)', 'Visit Scheduled (12)', 'Negotiation (7)', 'Closed (6)'].map((s) => <span key={s} className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium">{s}</span>)}</div>
              <Link href="/marketplace/post" className="mt-4 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">+ New listing</Link>
              {myListings.length > 0 && (
                <div className="mt-4">
                  <h3 className="font-semibold">My ads</h3>
                  <ul className="mt-2 space-y-2 text-sm">
                    {myListings.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
                        <span><Link href={`/marketplace/${l.id}`} className="font-medium text-brand hover:underline">{l.title}</Link> · {inr(l.price)}</span>
                        <button onClick={() => { store.removeListing(l.id); setMyListings(store.getListings()); }} className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold hover:border-brand hover:text-brand">Remove</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {params.role === 'admin' && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button onClick={() => setAdminMsg('KYC approved (demo) — Rajesh Kumar is now verified.')} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">Approve KYC</button>
              <button onClick={() => setAdminMsg('Ticket #4821 assigned to the support team (demo).')} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold">Assign ticket</button>
              {adminMsg && <p className="w-full rounded-lg bg-green-50 p-3 text-sm text-green-800">{adminMsg}</p>}
            </div>
          )}
        </div>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Link href="/properties" className="rounded-2xl border border-gray-100 p-5 hover:border-brand"><p className="font-semibold">Browse properties</p><p className="text-sm text-gray-500">{PROPERTIES.length} demo listings</p></Link>
        <Link href="/marketplace" className="rounded-2xl border border-gray-100 p-5 hover:border-brand"><p className="font-semibold">Browse marketplace</p><p className="text-sm text-gray-500">{PRODUCTS.length} demo products</p></Link>
        <Link href="/stays" className="rounded-2xl border border-gray-100 p-5 hover:border-brand"><p className="font-semibold">Browse stays</p><p className="text-sm text-gray-500">{STAYS.length} demo stays</p></Link>
      </div>
    </div>
  );
}
