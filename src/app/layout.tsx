import type { Metadata } from 'next';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MobileBar from '@/components/MobileBar';
import InstallPrompt from '@/components/InstallPrompt';
import PushNotificationsRegister from '@/components/PushNotificationsRegister';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';
import AppConfigApplier from '@/components/AppConfigApplier';
import { SavedProvider } from '@/lib/saved';

export const metadata: Metadata = {
  title: 'Brikflo — Properties, Marketplace & Stays in India',
  description: 'Buy, sell, rent and travel across India. Properties, marketplace and stays — all in one super-app.',
  keywords: ['properties India', 'buy home India', 'marketplace India', 'hotels India', 'stays Goa'],
  metadataBase: new URL('https://brikflo-eight.vercel.app'),
  manifest: '/manifest.webmanifest',
  themeColor: '#D92323',
  appleWebApp: { capable: true, title: 'Brikflo', statusBarStyle: 'black-translucent' },
  icons: { icon: '/favicon.svg', apple: '/icons/apple-touch-icon.png' },
  openGraph: {
    title: 'Brikflo — Properties, Marketplace & Stays',
    description: 'India’s super-app for properties, marketplace and stays.',
    type: 'website',
    url: 'https://brikflo-eight.vercel.app',
    images: [{ url: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200&q=80', width: 1200, height: 630, alt: 'Mumbai skyline at dusk — Brikflo' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SavedProvider>
          <Header />
          <main className="min-h-[60vh] pb-16 md:pb-0">{children}</main>
          <Footer />
          <MobileBar />
          <InstallPrompt />
          <PushNotificationsRegister />
          <ServiceWorkerRegister />
          <AppConfigApplier />
        </SavedProvider>
      </body>
    </html>
  );
}
