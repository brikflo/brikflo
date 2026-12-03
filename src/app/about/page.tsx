import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'About Brikflo',
  description: 'Brikflo is an Indian property platform — buy, sell and rent verified homes, check RERA-registered projects and explore localities, all in one place.',
  path: '/about',
});

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold">About Brikflo</h1>
      <div className="bf-card mt-4 rounded-2xl p-6">
      <p className="leading-relaxed text-dim">Brikflo is a premium India-focused super-app that brings together three everyday needs: finding a home, buying and selling things, and booking a stay. Instead of three separate apps, one search covers properties, marketplace and stays — with the same account, the same saved items and the same chat.</p>
      <p className="mt-4 leading-relaxed text-dim">We started with a simple idea: Indians already buy homes, sell used phones and book Goa trips on their phones. They should not have to juggle a dozen apps, pay hidden brokerage, or wonder whether a seller is genuine. So Brikflo verifies sellers, shows RERA status on properties, and keeps pricing transparent.</p>
      <h2 className="mt-8 text-xl font-bold">What we stand for</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-dim">
        <li>Free to list — owners and sellers should not pay to be found.</li>
        <li>Verified first — badges and checks before a deal, not after.</li>
        <li>Transparent pricing — EMI, taxes and fees shown up front.</li>
      </ul>
      <p className="mt-6 text-sm text-faint">This build is a demo with realistic mock data. No real money moves on this site.</p>
      </div>
    </div>
  );
}
