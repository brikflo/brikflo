'use client';
import { useState } from 'react';
import { submitEnquiry, ApiError } from '@/lib/api';

/** Indian mobile: 10 digits starting 6–9, optional +91 / 91 prefix and spaces/dashes. */
function validPhone(raw: string): boolean {
  const digits = raw.replace(/[\s-]/g, '');
  const stripped = digits.replace(/^\+?91/, '');
  return /^[6-9]\d{9}$/.test(stripped) && (digits === stripped || digits === `+91${stripped}` || digits === `91${stripped}`);
}

export default function ContactForm({ postedBy, itemTitle, itemId }: { postedBy: string; itemTitle?: string; itemId?: string }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState('');
  const [sent, setSent] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validPhone(phone)) {
      setError('Please enter a valid 10-digit Indian mobile number (e.g. 98100 12345).');
      return;
    }
    setError('');
    try {
      // The enquiry is filed against the listing (itemId) so the owner can
      // tell which property it is about — title text alone is ambiguous.
      const res = await submitEnquiry({ kind: 'visit', item: itemTitle || 'Property', itemId: itemId || undefined, name, phone, date: date || new Date().toISOString().slice(0, 10) });
      setOffline(res.offline);
      setSent(true);
    } catch (err) {
      // API rejected the request (4xx/5xx): show the error, never a success.
      setError(err instanceof ApiError ? err.message : 'Could not send your visit request. Please try again.');
    }
  };

  return (
    <div className="bf-card rounded-2xl p-5">
      <h3 className="font-semibold">Contact {postedBy}</h3>
      <p className="mt-1 text-sm text-dim">Your request goes straight to the {postedBy === 'Owner' ? 'owner' : postedBy.toLowerCase()}.</p>
      {sent ? (
        <div className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">
          <p className="font-semibold">✓ Visit request sent</p>
          <p className="mt-1">{name}, the {postedBy.toLowerCase()} will call you back on {phone}{date ? ` to confirm ${date}` : ''}. Your request is {offline ? 'saved on this device' : 'sent and saved in your dashboard enquiries'}.</p>
          <button onClick={() => setSent(false)} className="mt-3 font-semibold text-brand hover:underline">Send another request</button>
        </div>
      ) : (
        <form className="mt-4 space-y-3" onSubmit={submit}>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="w-full rounded-lg border border-line px-3 py-2 text-sm" />
          <input required type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setError(''); }} placeholder="Phone number (10 digits)" className="w-full rounded-lg border border-line px-3 py-2 text-sm" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-lg border border-line px-3 py-2 text-sm" aria-label="Visit date" />
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          <button className="w-full rounded-xl bg-coral py-2.5 font-semibold text-white hover:bg-coral-dark">Schedule a visit</button>
        </form>
      )}
    </div>
  );
}
