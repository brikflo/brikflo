import type { MetadataRoute } from 'next';
import { PROPERTIES, PRODUCTS, STAYS, BLOG_POSTS } from '@/lib/data';

const BASE = 'https://brikflo-eight.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticRoutes = ['', '/properties', '/properties/post', '/marketplace', '/marketplace/post', '/stays', '/stays/host', '/blog', '/auth', '/help', '/contact', '/about', '/terms', '/privacy', '/wishlist', '/compare', '/chat', '/notifications'];
  const entries: MetadataRoute.Sitemap = staticRoutes.map((r) => ({ url: `${BASE}${r}`, lastModified: now, changeFrequency: 'daily' as const, priority: r === '' ? 1 : 0.8 }));
  for (const p of PROPERTIES) entries.push({ url: `${BASE}/properties/${p.id}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.6 });
  for (const m of PRODUCTS) entries.push({ url: `${BASE}/marketplace/${m.id}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.6 });
  for (const s of STAYS) entries.push({ url: `${BASE}/stays/${s.id}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.6 });
  for (const b of BLOG_POSTS) entries.push({ url: `${BASE}/blog/${b.id}`, lastModified: now, changeFrequency: 'monthly' as const, priority: 0.5 });
  return entries;
}
