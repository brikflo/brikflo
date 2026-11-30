import type { RentomojoListing } from '@/lib/rentomojo';

/**
 * Fallback photos for listings without their own image_url.
 * All URLs are generic Unsplash photos (NOT Rentomojo imagery) and were
 * verified to return HTTP 200 before use. Never hotlink rentomojo.com.
 */
const U = (id: string) => `https://images.unsplash.com/${id}?q=80&w=1200&auto=format&fit=crop`;

const FALLBACKS: { match: RegExp; src: string }[] = [
  { match: /bed|mattress/i, src: U('photo-1505693416388-ac5ce068fe85') },
  { match: /sofa|couch/i, src: U('photo-1555041469-a586c61ea9bc') },
  { match: /chair|recliner|armchair/i, src: U('photo-1592078615290-033ee584e267') },
  { match: /dining/i, src: U('photo-1519710164239-da123dc03ef4') },
  { match: /desk|table|study|work/i, src: U('photo-1524758631624-e2822e304c36') },
  { match: /tv|television/i, src: U('photo-1593359677879-a4bb92f829d1') },
  { match: /wash/i, src: U('photo-1626806787461-102c1bfaaea1') },
  { match: /fridge|refrigerator/i, src: U('photo-1571175443880-49e1d25b2bc5') },
  { match: /kitchen|microwave|chimney/i, src: U('photo-1550581190-9c1c48d21d6c') },
  { match: /bedroom/i, src: U('photo-1567016432779-094069958ea5') },
  { match: /living|package|combo|home|bundle/i, src: U('photo-1586023492125-27b2c045efd7') },
];

const CATEGORY_DEFAULT: Record<string, string> = {
  furniture: U('photo-1555041469-a586c61ea9bc'),
  appliances: U('photo-1593359677879-a4bb92f829d1'),
  packages: U('photo-1586023492125-27b2c045efd7'),
};

/** Resolve the photo to show for a listing: its own image, else a
 * category/subcategory-matched generic Unsplash fallback. */
export function rentomojoImage(listing: RentomojoListing): string {
  if (listing.image_url && listing.image_url.trim() !== '') return listing.image_url;
  const hay = `${listing.subcategory} ${listing.title}`;
  const hit = FALLBACKS.find((f) => f.match.test(hay));
  if (hit) return hit.src;
  return CATEGORY_DEFAULT[listing.category] ?? U('photo-1493663284031-b7e3aefcae8e');
}
