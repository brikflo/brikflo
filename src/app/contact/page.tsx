'use client';
import { useState } from 'react';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('General question');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: `[${subject}] ${message.trim()}` }),
      });
      const data = await res.json().catch(() => ({} as { error?: string }));
      if (!res.ok) throw new Error(data.error || `Could not send your message (${res.status}). Please try again.`);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-bold">Contact Us</h1>
      <p className="mt-1 text-dim">We reply within one business day.</p>
      {sent ? (
        <p className="mt-8 rounded-2xl bg-green-50 p-6 text-green-800">Thanks — your message has been received (demo). We will get back to you soon.</p>
      ) : (
        <form className="bf-card mt-6 space-y-4 rounded-2xl p-5" onSubmit={submit}>
          <div><label className="text-sm font-medium" htmlFor="c-name">Name</label><input id="c-name" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          <div><label className="text-sm font-medium" htmlFor="c-email">Email</label><input id="c-email" required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          <div><label className="text-sm font-medium" htmlFor="c-subject">Subject</label><select id="c-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2"><option>General question</option><option>Property listing</option><option>Marketplace order</option><option>Stay booking</option><option>Report a problem</option></select></div>
          <div><label className="text-sm font-medium" htmlFor="c-msg">Message</label><textarea id="c-msg" required rows={5} value={message} onChange={(e) => setMessage(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></div>
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          <button disabled={sending} className="w-full rounded-xl bg-coral py-2.5 font-semibold text-white disabled:opacity-50">{sending ? 'Sending…' : 'Send message'}</button>
        </form>
      )}
      <div className="bf-card mt-8 rounded-2xl p-5 text-sm text-dim">
        <p><strong>Email:</strong> hello@brikflo.in (demo)</p>
        <p className="mt-1"><strong>Hours:</strong> Mon–Sat, 9 AM – 7 PM IST</p>
      </div>
    </div>
  );
}
