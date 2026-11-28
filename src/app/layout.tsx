import type { Metadata } from 'next';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MobileBar from '@/components/MobileBar';
import { SavedProvider } from '@/lib/saved';

export const metadata: Metadata = {
  title: 'Brikflo — Properties, Marketplace & Stays in India',
  description: 'Buy, sell, rent and travel across India. Properties, marketplace and stays — all in one super-app.',
  keywords: ['properties India', 'buy home India', 'marketplace India', 'hotels India', 'stays Goa'],
  openGraph: { title: 'Brikflo — Properties, Marketplace & Stays', description: 'India’s super-app for properties, marketplace and stays.', type: 'website' },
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
        </SavedProvider>
      </body>
    </html>
  );
}
