import Link from 'next/link';
import { JsonLd, faqJsonLd, pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Help & FAQ — Brikflo',
  description: 'Answers to common Brikflo questions — posting a property, the EMI calculator, and how the site works.',
  path: '/help',
  keywords: ['Brikflo help', 'Brikflo FAQ', 'how to post property Brikflo'],
});

const FAQS = [
  { q: 'Is Brikflo free to use?', a: 'Yes. Browsing, posting ads and creating an account are free. There are no paid plans in this version.' },
  { q: 'How do I post a property or product?', a: 'Go to Post FREE Ad, pick a category, add details and photos, and publish. It takes under 2 minutes.' },
  { q: 'How does the EMI calculator work?', a: 'Enter the property price and adjust down payment, rate and tenure. The EMI is indicative — your lender confirms the final figure.' },
  { q: 'How do stay bookings work?', a: 'Pick a room, choose nights and guests, apply coupon BRIK10 for 10% off, and confirm. This demo does not charge real money.' },
  { q: 'Is my data safe?', a: 'This is a demo. Forms you fill in — bookings, offers, enquiries, reviews, listings and contact messages — are sent to Brikflo\u2019s demo API and stored in its demo database. Saved items stay in your browser (localStorage) and demo sign-in is local-only. No real payments are processed.' },
  { q: 'Who do I contact for help?', a: 'Write to us from the Contact page, or check the guides in the Blog.' },
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">Help &amp; FAQ</h1>
      <div className="mt-6 space-y-4">
        {FAQS.map((f) => (
          <details key={f.q} className="bf-card rounded-2xl p-5">
            <summary className="cursor-pointer font-semibold">{f.q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-dim">{f.a}</p>
          </details>
        ))}
      </div>
      <JsonLd data={faqJsonLd(FAQS)} />
      <p className="mt-8 text-sm text-dim">Still stuck? <Link href="/contact" className="font-semibold text-brand hover:underline">Contact us →</Link></p>
    </div>
  );
}
