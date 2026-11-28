'use client';
import { useState } from 'react';

export default function ContactPage() {
  const [sent, setSent] = useState(false);
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">Contact Us</h1>
      <p className="mt-1 text-dim">We reply within one business day.</p>
      {sent ? (
        <p className="mt-8 rounded-2xl bg-green-50 p-6 text-green-800">Thanks — your message has been received (demo). We will get back to you soon.</p>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
          <div><label className="text-sm font-medium" htmlFor="c-name">Name</label><input id="c-name" required className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          <div><label className="text-sm font-medium" htmlFor="c-email">Email</label><input id="c-email" required type="email" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          <div><label className="text-sm font-medium" htmlFor="c-subject">Subject</label><select id="c-subject" className="mt-1 w-full rounded-lg border border-line px-3 py-2"><option>General question</option><option>Property listing</option><option>Marketplace order</option><option>Stay booking</option><option>Report a problem</option></select></div>
          <div><label className="text-sm font-medium" htmlFor="c-msg">Message</label><textarea id="c-msg" required rows={5} className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          <button className="w-full rounded-xl bg-coral py-2.5 font-semibold text-white">Send message</button>
        </form>
      )}
      <div className="mt-8 rounded-2xl bg-bgsoft p-5 text-sm text-dim">
        <p><strong>Email:</strong> hello@brikflo.in (demo)</p>
        <p className="mt-1"><strong>Hours:</strong> Mon–Sat, 9 AM – 7 PM IST</p>
      </div>
    </div>
  );
}
