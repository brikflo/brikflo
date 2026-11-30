import Link from 'next/link';
import SupportLinks from '@/components/SupportLinks';

const COLS: { title: string; links: [string, string][] }[] = [
  { title: 'Properties', links: [['Buy a home', '/properties?type=Buy'], ['Rent a home', '/properties?type=Rent'], ['PG & Co-living', '/properties?type=PG'], ['Plots & Land', '/properties?type=Plot'], ['Commercial', '/properties?type=Commercial']] },
  { title: 'Marketplace', links: [['Electronics', '/marketplace?cat=Electronics'], ['Furniture', '/marketplace?cat=Furniture'], ['Vehicles', '/marketplace?cat=Vehicles'], ['Fashion', '/marketplace?cat=Fashion'], ['Post an Ad', '/marketplace/post']] },
  { title: 'Stays', links: [['Hotels', '/stays?type=Hotel'], ['Homestays', '/stays?type=Homestay'], ['Resorts', '/stays?type=Resort'], ['Houseboats', '/stays?type=Houseboat'], ['Book a stay', '/stays']] },
  { title: 'Company', links: [['About Us', '/about'], ['Blog', '/blog'], ['Help & FAQ', '/help'], ['Contact', '/contact'], ['Terms', '/terms'], ['Privacy Policy', '/privacy']] },
];

export default function Footer() {
  return (
    <footer className="mt-16 bg-navy text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div>
          <p className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-coral text-white">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
              </svg>
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight">Brikflo</span>
          </p>
          <p className="mt-3 max-w-xs text-[13.5px] leading-relaxed text-white/60">India&apos;s home for homes, pre-loved finds and getaways. Buy, rent, sell and stay — verified, transparent, and all in one app.</p>
          <p className="mt-3 text-[12.5px] text-white/45">Made in India · Bengaluru · Mumbai · Delhi</p>
          <SupportLinks />
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="text-[13px] font-bold uppercase text-white/85">{c.title}</p>
            <ul className="mt-3 space-y-2 text-[13.5px] text-white/60">
              {c.links.map(([label, href]) => (
                <li key={label}><Link className="hover:text-white" href={href}>{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 pb-24 pt-6 text-[12.5px] text-white/45 md:pb-6">
          <p>© 2026 Brikflo Technologies Pvt. Ltd. All rights reserved.</p>
          <p>Properties · Marketplace · Stays — one app.</p>
        </div>
      </div>
    </footer>
  );
}
