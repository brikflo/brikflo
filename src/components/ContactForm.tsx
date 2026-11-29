'use client';
import { useState } from 'react';
import { store } from '@/lib/store';
import { submitEnquiry } from '@/lib/api';

export default function ContactForm({ postedBy, itemTitle }: { postedBy: string; itemTitle?: string }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState('');
  const [sent, setSent] = useState(false);
  const [showPhone, setShowPhone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitEnquiry({ kind: 'visit', item: itemTitle || 'Property', name, phone, date: date || new Date().toISOString().slice(0, 10) });
    setSent(true);
  };

  return (
    <div className="bf-card rounded-2xl p-5">
      <h3 className="font-semibold">Contact {postedBy}</h3>
      <p className="mt-1 text-sm text-dim">Response usually within 2 hours.</p>
      {sent ? (
        <div className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">
          <p className="font-semibold">✓ Visit request sent</p>
          <p className="mt-1">{name}, the {postedBy.toLowerCase()} will call you back on {phone}{date ? ` to confirm ${date}` : ''}. Your request is saved in your dashboard enquiries.</p>
          <button onClick={() => setSent(false)} className="mt-3 font-semibold text-brand hover:underline">Send another request</button>
        </div>
      ) : (
        <form className="mt-4 space-y-3" onSubmit={submit}>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="w-full rounded-lg border border-line px-3 py-2 text-sm" />
          <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className="w-full rounded-lg border border-line px-3 py-2 text-sm" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-lg border border-line px-3 py-2 text-sm" aria-label="Visit date" />
          <button className="w-full rounded-xl bg-coral py-2.5 font-semibold text-white hover:bg-coral-dark">Schedule a visit</button>
          <button type="button" onClick={() => setShowPhone(!showPhone)} className="w-full rounded-lg border border-line py-2.5 font-semibold hover:border-brand hover:text-brand">Get phone number</button>
          {showPhone && <p className="rounded-lg bg-bgsoft p-3 text-center text-sm font-semibold">+91 98765 43210 <span className="font-normal text-faint">(demo number)</span></p>}
        </form>
      )}
    </div>
  );
}
