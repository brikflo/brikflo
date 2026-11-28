'use client';

export default function ContactForm({ postedBy }: { postedBy: string }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <h3 className="font-semibold">Contact {postedBy}</h3>
      <p className="mt-1 text-sm text-gray-600">Response usually within 2 hours.</p>
      <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); alert('Request sent (demo). The owner will call you back.'); }}>
        <input required placeholder="Your name" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" />
        <input required type="tel" placeholder="Phone number" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" />
        <input type="date" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" aria-label="Visit date" />
        <button className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white hover:bg-brand-dark">Schedule a visit</button>
        <button type="button" onClick={() => alert('Phone number revealed (demo): +91 98765 43210')} className="w-full rounded-lg border border-gray-200 py-2.5 font-semibold hover:border-brand hover:text-brand">Get phone number</button>
      </form>
    </div>
  );
}
