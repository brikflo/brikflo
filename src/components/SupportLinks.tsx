// Footer support links, driven by remote config (Admin → App Settings →
// Support). Nothing renders until the admin fills a value in — no contact
// details are invented here. Email/phone/WhatsApp come from app config;
// the Help link falls back to /help.
'use client';
import Link from 'next/link';
import { useAppConfig } from '@/lib/useAppConfig';

export default function SupportLinks() {
  const cfg = useAppConfig();
  const { email, phone, whatsappUrl, helpUrl } = cfg.support;
  if (!email && !phone && !whatsappUrl) return null;
  return (
    <div className="mt-4 space-y-1.5 text-[13.5px] text-white/60">
      <p className="text-[13px] font-bold uppercase text-white/85">Support</p>
      {email && (
        <p><a className="hover:text-white" href={`mailto:${email}`}>{email}</a></p>
      )}
      {phone && (
        <p><a className="hover:text-white" href={`tel:${phone.replace(/[^+0-9]/g, '')}`}>{phone}</a></p>
      )}
      {whatsappUrl && (
        <p><a className="hover:text-white" href={whatsappUrl} target="_blank" rel="noreferrer">Chat on WhatsApp</a></p>
      )}
      <p><Link className="hover:text-white" href={helpUrl || '/help'}>Help &amp; FAQ</Link></p>
    </div>
  );
}
