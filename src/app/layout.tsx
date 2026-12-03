import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MobileBar from '@/components/MobileBar';
import InstallPrompt from '@/components/InstallPrompt';
import PushNotificationsRegister from '@/components/PushNotificationsRegister';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';
import AppConfigApplier from '@/components/AppConfigApplier';
import RoutePrefetch from '@/components/RoutePrefetch';
import { PageTransition } from '@/components/Motion';
import { SavedProvider } from '@/lib/saved';

// Self-hosted fonts (Worker C): next/font downloads the woff2 files at build
// time and serves them from /_next/static — same faces, same weights, zero
// render-blocking Google Fonts request on first paint. display=swap keeps
// text visible while the font loads.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['500', '600', '700', '800'], display: 'swap', variable: '--font-jakarta' });

export const viewport: Viewport = { themeColor: '#D92323', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export const metadata: Metadata = {
  /* Hidden for now per Prince 3 Dec 2026 — title/description no longer
     mention Marketplace and Stays while they are hidden from public UI. */
  title: 'Brikflo — Properties in India',
  description: 'Buy, sell and rent homes across India. Verified properties — all in one app.',
  keywords: ['properties India', 'buy home India', 'rent home India', 'flats India'],
  metadataBase: new URL('https://brikflo-eight.vercel.app'),
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Brikflo', statusBarStyle: 'black-translucent' },
  icons: { icon: '/favicon.svg', apple: '/icons/apple-touch-icon.png' },
  openGraph: {
    title: 'Brikflo — Properties in India',
    description: 'India’s app for verified properties.',
    type: 'website',
    url: 'https://brikflo-eight.vercel.app',
    images: [{ url: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200&q=80', width: 1200, height: 630, alt: 'Mumbai skyline at dusk — Brikflo' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <head>
        {/* All listing photos come from Unsplash — warm the connection early
            so the first card images don't pay DNS+TLS setup on first paint. */}
        <link rel="preconnect" href="https://images.unsplash.com" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
      </head>
      <body>
        <SavedProvider>
          <Header />
          <main className="min-h-[60vh] pb-16 md:pb-0"><PageTransition>{children}</PageTransition></main>
          <Footer />
          <MobileBar />
          <InstallPrompt />
          <PushNotificationsRegister />
          <ServiceWorkerRegister />
          <AppConfigApplier />
          <RoutePrefetch />
        </SavedProvider>
      </body>
    </html>
  );
}
