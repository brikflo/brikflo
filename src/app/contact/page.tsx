import ContactClient from './ContactClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Contact Brikflo',
  description: 'Get in touch with Brikflo — questions about a listing, a RERA project record, or anything else on the site.',
  path: '/contact',
  keywords: ['contact Brikflo'],
});

export default function ContactPage() {
  return <ContactClient />;
}
