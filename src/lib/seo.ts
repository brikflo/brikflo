// Shared SEO / AEO helpers (Dec 2026).
// Every title, description and count on this site must come from Brikflo's
// own data (live DB/API) or plain general knowledge — never invented.
// Canonicals always point at https://brikflo.com (SITE_URL), never a
// staging/preview subdomain. Marketplace / Stays are hidden from public
// UI per Prince (3 Dec 2026) — no SEO, sitemap entries or links to them.
import type { Metadata } from 'next';
import { createElement } from 'react';
import { SITE_URL } from './site';

export const SITE_NAME = 'Brikflo';

/** Absolute canonical URL for a public path (pass '/' for the homepage). */
export function canonical(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${p === '/' ? '' : p}`;
}

/** Standard metadata for a public page. `title` is the page-specific part;
 *  the root layout's title template appends " — Brikflo". */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  ogImage?: string;
}): Metadata {
  const ogTitle = opts.title.endsWith(' — Brikflo') ? opts.title : `${opts.title} — Brikflo`;
  return {
    title: opts.title,
    description: opts.description,
    keywords: opts.keywords,
    alternates: { canonical: canonical(opts.path) },
    openGraph: {
      title: ogTitle,
      description: opts.description,
      url: canonical(opts.path),
      siteName: SITE_NAME,
      type: 'website',
      images: opts.ogImage
        ? [{ url: opts.ogImage, width: 1200, height: 630 }]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: opts.description,
    },
  };
}

/** Render a JSON-LD <script> from a plain object. Safe: JSON.stringify
 *  escapes the closing tag sequence. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return createElement('script', {
    type: 'application/ld+json',
    dangerouslySetInnerHTML: { __html: json },
  });
}

/** Brikflo as an organisation (used once, in the root layout). */
export function organizationJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Brikflo',
    url: SITE_URL,
    description:
      'Brikflo is an Indian property platform: buy, sell and rent homes across India, with verified RERA project records and locality guides.',
    sameAs: [],
  };
}

/** WebSite with a SearchAction pointing at Brikflo's own search page. */
export function websiteJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Brikflo',
    url: SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

/** Breadcrumb trail for a page. Items: [label, path] (path null = current page). */
export function breadcrumbJsonLd(items: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: canonical(it.path),
    })),
  };
}

/** FAQPage JSON-LD. Only use when the same Q&As are visible on the page. */
export function faqJsonLd(faqs: { q: string; a: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

/** ItemList JSON-LD for index pages (localities, projects, posts). */
export function itemListJsonLd(items: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      url: canonical(it.path),
    })),
  };
}

/** RealEstateListing JSON-LD for one approved property. Only fields the
 *  listing actually has — no invented price history, agent or address. */
export function realEstateListingJsonLd(p: {
  id: string;
  title: string;
  desc?: string;
  price: number;
  priceLabel?: string;
  city: string;
  locality: string;
  bhk: number;
  baths: number;
  area: number;
  type: string;
  listingType: string;
  img?: string;
}): Record<string, unknown> {
  const offerType =
    p.listingType === 'Rent' || p.listingType === 'PG' ? 'https://schema.org/RentAction' : 'https://schema.org/BuyAction';
  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: p.title,
    description: p.desc || p.title,
    url: canonical(`/properties/${p.id}`),
    ...(p.img ? { image: p.img } : {}),
    address: {
      '@type': 'PostalAddress',
      addressLocality: p.locality,
      addressRegion: p.city,
      addressCountry: 'IN',
    },
    offers: {
      '@type': 'Offer',
      price: p.price,
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      category: offerType,
    },
    numberOfRooms: p.bhk || undefined,
    numberOfBathroomsTotal: p.baths || undefined,
    floorSize: p.area ? { '@type': 'QuantitativeValue', value: p.area, unitCode: 'FTK' } : undefined,
    additionalType: p.type,
  };
}

/** Capitalise a slug segment for display ("north-goa" -> "North Goa" is NOT
 *  attempted — city/locality names come from the DB/API, not slugs). */
export function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}
