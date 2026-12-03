/* Seed catalogue removed 30 Nov 2026 (dummy-data cleanup): the
 * PROPERTIES / PRODUCTS / STAYS / BLOG_POSTS / NOTIFICATIONS / CHATS /
 * LEADS arrays below are intentionally empty. The live Neon API is the
 * only source of listings now — the hardcoded fallback used to re-show
 * dummy listings in the initial render and whenever the API was
 * unreachable. Types, city lists, coordinates and helpers stay. */

export type ListingType = 'Buy' | 'Rent' | 'PG' | 'Commercial' | 'Plot';
export type Property = {
  id: string; title: string; city: string; locality: string; price: number;
  priceLabel: string; bhk: number; baths: number; area: number; type: string;
  furnishing: 'Furnished' | 'Semi-Furnished' | 'Unfurnished';
  postedBy: 'Owner' | 'Agent' | 'Builder'; rera: boolean; img: string;
  lat?: number; lng?: number;
  amenities: string[]; desc: string; rating?: number; views: number;
  listingType: ListingType;
};

export const PROPERTIES: Property[] = [];

export type Product = {
  id: string; title: string; category: string; price: number; mrp?: number | null;
  condition: 'New' | 'Used — Like New' | 'Used — Good'; city: string; locality?: string;
  seller: string; verified: boolean; img: string; desc: string; rating?: number;
};

export const PRODUCTS: Product[] = [];

export type Stay = {
  id: string; name: string; city: string; area: string; price: number;
  rating: number; reviews: number; type: string; img: string; desc: string;
  lat?: number; lng?: number;
  amenities: string[]; rooms: { name: string; price: number; sleeps: number }[];
};

export const STAYS: Stay[] = [];

export const CATEGORIES = ['Electronics', 'Furniture', 'Vehicles', 'Fashion', 'Sports', 'Appliances'];
// Every city present in the properties / stays / products catalogues, plus
// the cities stays come from. Post forms offer these + an "Other" free-text box.
export const CITIES = ['Mumbai', 'Bengaluru', 'Pune', 'Delhi', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur', 'North Goa', 'Gurugram', 'Noida', 'Ahmedabad', 'Lucknow', 'Kochi', 'Manali', 'Udaipur', 'Madikeri', 'Alappuzha', 'Jaisalmer', 'Darjeeling', 'Rishikesh', 'Shimla', 'Munnar', 'Ooty', 'Jodhpur', 'Varanasi', 'Mahabaleshwar', 'Amritsar', 'Indore', 'Surat', 'Nagpur', 'Bhopal', 'Patna', 'Kanpur', 'Ludhiana', 'Chandigarh', 'Dehradun', 'Mysuru', 'Vijayawada', 'Visakhapatnam', 'Coimbatore', 'Madurai', 'Nashik', 'Vadodara', 'Rajkot', 'Thane', 'Navi Mumbai', 'Faridabad', 'Ghaziabad'];
export const ROLES = ['Buyer / Tenant', 'Seller / Owner', 'Agent / Broker', 'Builder', 'Hotel Host', 'Admin'] as const;

export const BLOG_POSTS: { id: string; title: string; date: string; tag: string; excerpt: string; body: string[] }[] = [];

export const NOTIFICATIONS: { id: string; title: string; body: string; time: string; unread: boolean }[] = [];

export const CHATS: { id: string; name: string; item: string; last: string; time: string; unread: number }[] = [];

export const LEADS: { name: string; item: string; stage: string; budget: string; time: string }[] = [];

export const CITY_COORDS: Record<string, [number, number]> = {
  Mumbai: [19.076, 72.8777], Bengaluru: [12.9716, 77.5946], Pune: [18.5204, 73.8567],
  Delhi: [28.6139, 77.209], Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707],
  Kolkata: [22.5726, 88.3639], Jaipur: [26.9124, 75.7873], Goa: [15.499, 73.8282], 'North Goa': [15.499, 73.8282],
  Manali: [32.2396, 77.1887], Udaipur: [24.5854, 73.7125], Coorg: [12.3375, 75.8069],
  Alleppey: [9.4981, 76.3388], Jaisalmer: [26.9157, 70.9083], Darjeeling: [27.041, 88.2663], Noida: [28.5355, 77.391],
  Gurugram: [28.4595, 77.0266], Ahmedabad: [23.0225, 72.5714], Lucknow: [26.8467, 80.9462], Kochi: [9.9312, 76.2673],
  Rishikesh: [30.1087, 78.2916], Shimla: [31.104, 77.1708], Munnar: [10.087, 77.0601], Ooty: [11.4127, 76.7031],
  Jodhpur: [26.2968, 73.0351], Varanasi: [25.3356, 83.0076], Mahabaleshwar: [17.9243, 73.6576], Amritsar: [31.6357, 74.8787],
  Indore: [22.7204, 75.8682], Madikeri: [12.4215, 75.7388], Alappuzha: [9.4981, 76.3388],
};

export const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

/** Price label — the server uses this exact rule. Rent/PG are monthly, so
 *  they must NOT go through the Cr/L branches (₹32,000 rent is not "₹0 L"). */
export function priceLabel(price: number, listingType: ListingType): string {
  if (listingType === 'Rent' || listingType === 'PG') return `₹${price.toLocaleString('en-IN')}/mo`;
  // Sub-₹1L: exact rupees, matching the server computePriceLabel — the
  // old `Math.round(price / 1e5) L` branch showed "₹1 L" for ₹85,000
  // and "₹0 L" for ₹20,000.
  if (price < 100000) return `₹${price.toLocaleString('en-IN')}`;
  if (price >= 9950000) return `₹${(price / 1e7).toFixed(2)} Cr`;
  return `₹${Math.round(price / 1e5)} L`;
}

/** Merge the local (offline-mirror) items into the API rows, but only the
 *  ones the API knows about: a local item whose id is absent from apiItems
 *  is unapproved (or never synced) and must NOT surface on public lists.
 *  When apiItems is null the API is unreachable (offline) and the local
 *  mirror is all there is, so it is returned as-is. The local copy wins for
 *  ids present in both (it carries the poster's own edits). */
export function mergeLocalApproved<A extends { id: string }, L extends { id: string }>(apiItems: A[] | null, localItems: L[]): (A | L)[] {
  if (apiItems === null) return [...localItems];
  const apiIds = new Set(apiItems.map((x) => x.id));
  const knownLocal = localItems.filter((x) => apiIds.has(x.id));
  const knownLocalIds = new Set(knownLocal.map((x) => x.id));
  return [...knownLocal, ...apiItems.filter((x) => !knownLocalIds.has(x.id))];
}
export const emi = (principal: number, annualRate: number, years: number) => {
  const n = years * 12;
  // Guard the edge inputs a real user can reach by clearing a field (0):
  // a 0% rate is straight-line principal/n, a 0-year term has no EMI.
  if (!Number.isFinite(principal) || !Number.isFinite(annualRate) || !Number.isFinite(years) || principal <= 0 || n <= 0) return 0;
  const r = annualRate / 1200;
  if (r === 0) return Math.round(principal / n);
  return Math.round((principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
};
