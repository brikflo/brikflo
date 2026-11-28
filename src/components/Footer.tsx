import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="mt-16 bg-ink text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <p className="text-xl font-bold">Brik<span className="text-brand">flo</span></p>
          <p className="mt-3 text-sm leading-relaxed text-gray-400">India&apos;s super-app for properties, marketplace and stays. Buy, sell, rent and travel — all in one place.</p>
        </div>
        <div>
          <p className="font-semibold">Explore</p>
          <ul className="mt-3 space-y-2 text-sm text-gray-400">
            <li><Link className="hover:text-white" href="/properties">Properties</Link></li>
            <li><Link className="hover:text-white" href="/marketplace">Marketplace</Link></li>
            <li><Link className="hover:text-white" href="/stays">Stays</Link></li>
            <li><Link className="hover:text-white" href="/blog">Blog</Link></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold">Account</p>
          <ul className="mt-3 space-y-2 text-sm text-gray-400">
            <li><Link className="hover:text-white" href="/auth">Sign In / Register</Link></li>
            <li><Link className="hover:text-white" href="/dashboard/user">My Dashboard</Link></li>
            <li><Link className="hover:text-white" href="/wishlist">Wishlist</Link></li>
            <li><Link className="hover:text-white" href="/chat">Messages</Link></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold">Company</p>
          <ul className="mt-3 space-y-2 text-sm text-gray-400">
            <li><Link className="hover:text-white" href="/about">About Us</Link></li>
            <li><Link className="hover:text-white" href="/contact">Contact</Link></li>
            <li><Link className="hover:text-white" href="/help">Help &amp; FAQ</Link></li>
            <li><Link className="hover:text-white" href="/terms">Terms</Link></li>
            <li><Link className="hover:text-white" href="/privacy">Privacy Policy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-gray-800 py-4 text-center text-xs text-gray-500">© 2026 Brikflo · Made in India · Demo data only — no real money moves on this site.</div>
    </footer>
  );
}
