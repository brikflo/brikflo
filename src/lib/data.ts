export type Property = {
  id: string; title: string; city: string; locality: string; price: number;
  priceLabel: string; bhk: number; baths: number; area: number; type: string;
  furnishing: 'Furnished' | 'Semi-Furnished' | 'Unfurnished';
  postedBy: 'Owner' | 'Agent' | 'Builder'; rera: boolean; img: string;
  amenities: string[]; desc: string; rating: number; views: number;
};

export const PROPERTIES: Property[] = [
  { id: 'p1', title: 'Sunrise Heights 3 BHK', city: 'Mumbai', locality: 'Andheri West', price: 28500000, priceLabel: '₹2.85 Cr', bhk: 3, baths: 2, area: 1450, type: 'Apartment', furnishing: 'Semi-Furnished', postedBy: 'Builder', rera: true, img: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80', amenities: ['Clubhouse', 'Pool', 'Gym', 'Parking', 'Power Backup'], desc: 'Sun-filled 3 BHK with a large deck, modular kitchen and sea breeze. Gated community with clubhouse, pool and 24x7 security.', rating: 4.6, views: 1284 },
  { id: 'p2', title: 'Lakeview 2 BHK', city: 'Bengaluru', locality: 'HSR Layout', price: 12500000, priceLabel: '₹1.25 Cr', bhk: 2, baths: 2, area: 1100, type: 'Apartment', furnishing: 'Furnished', postedBy: 'Owner', rera: true, img: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800&q=80', amenities: ['Pool', 'Gym', 'Parking', 'Lift'], desc: 'Lake-facing 2 BHK, fully furnished, walk to offices and cafes. Ideal for families and working couples.', rating: 4.8, views: 2140 },
  { id: 'p3', title: 'Green Acres Villa', city: 'Pune', locality: 'Baner', price: 42000000, priceLabel: '₹4.20 Cr', bhk: 4, baths: 4, area: 3200, type: 'Villa', furnishing: 'Furnished', postedBy: 'Agent', rera: true, img: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800&q=80', amenities: ['Garden', 'Pool', 'Parking', 'Home Theatre', 'Power Backup'], desc: 'Independent 4 BHK villa with private garden, home theatre and double-height living room.', rating: 4.9, views: 986 },
  { id: 'p4', title: 'Skyline 1 BHK', city: 'Mumbai', locality: 'Powai', price: 9800000, priceLabel: '₹98 L', bhk: 1, baths: 1, area: 650, type: 'Apartment', furnishing: 'Unfurnished', postedBy: 'Owner', rera: false, img: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&q=80', amenities: ['Lift', 'Parking', 'Power Backup'], desc: 'Compact 1 BHK with a great view of Powai lake. Perfect first home or rental investment.', rating: 4.3, views: 1730 },
  { id: 'p5', title: 'Heritage Row House', city: 'Jaipur', locality: 'Malviya Nagar', price: 18500000, priceLabel: '₹1.85 Cr', bhk: 3, baths: 3, area: 2100, type: 'Row House', furnishing: 'Semi-Furnished', postedBy: 'Agent', rera: true, img: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800&q=80', amenities: ['Garden', 'Parking', 'Power Backup'], desc: 'Traditional-meets-modern row house with courtyard, close to markets and schools.', rating: 4.5, views: 764 },
  { id: 'p6', title: 'Tech Park 2 BHK', city: 'Hyderabad', locality: 'Gachibowli', price: 11000000, priceLabel: '₹1.10 Cr', bhk: 2, baths: 2, area: 1150, type: 'Apartment', furnishing: 'Furnished', postedBy: 'Builder', rera: true, img: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800&q=80', amenities: ['Clubhouse', 'Gym', 'Pool', 'Parking'], desc: 'Ready-to-move 2 BHK minutes from the financial district. Rented out currently at ₹32,000/month.', rating: 4.4, views: 1532 },
  { id: 'p7', title: 'Riverside 3 BHK', city: 'Kolkata', locality: 'New Town', price: 14500000, priceLabel: '₹1.45 Cr', bhk: 3, baths: 2, area: 1500, type: 'Apartment', furnishing: 'Semi-Furnished', postedBy: 'Owner', rera: true, img: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800&q=80', amenities: ['Clubhouse', 'Pool', 'Parking', 'Lift'], desc: 'River-facing 3 BHK in a new township with wide roads, parks and metro connectivity.', rating: 4.7, views: 1108 },
  { id: 'p8', title: 'Palm Court 4 BHK', city: 'Chennai', locality: 'Adyar', price: 31000000, priceLabel: '₹3.10 Cr', bhk: 4, baths: 3, area: 2400, type: 'Apartment', furnishing: 'Furnished', postedBy: 'Agent', rera: true, img: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800&q=80', amenities: ['Pool', 'Gym', 'Parking', 'Power Backup', 'Clubhouse'], desc: 'Sea-breeze 4 BHK near Besant Nagar beach, with servant quarters and covered parking.', rating: 4.6, views: 892 },
  { id: 'p9', title: 'Meadow Plot 2400 sqft', city: 'Bengaluru', locality: 'Devanahalli', price: 7200000, priceLabel: '₹72 L', bhk: 0, baths: 0, area: 2400, type: 'Plot', furnishing: 'Unfurnished', postedBy: 'Builder', rera: true, img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80', amenities: ['Gated', 'Power Backup'], desc: 'Clear-title residential plot near the airport corridor. RERA approved, ready for construction.', rating: 4.2, views: 640 },
  { id: 'p10', title: 'Downtown Studio', city: 'Delhi', locality: 'Karol Bagh', price: 6500000, priceLabel: '₹65 L', bhk: 1, baths: 1, area: 520, type: 'Apartment', furnishing: 'Furnished', postedBy: 'Owner', rera: false, img: 'https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=800&q=80', amenities: ['Lift', 'Power Backup'], desc: 'Bright studio with a work nook, 2 minutes from the metro. Great rental yield.', rating: 4.1, views: 1980 },
  { id: 'p11', title: 'Hill Crest 3 BHK', city: 'Pune', locality: 'Kothrud', price: 16800000, priceLabel: '₹1.68 Cr', bhk: 3, baths: 2, area: 1350, type: 'Apartment', furnishing: 'Semi-Furnished', postedBy: 'Builder', rera: true, img: 'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?w=800&q=80', amenities: ['Clubhouse', 'Gym', 'Parking', 'Garden'], desc: 'Hill-view 3 BHK with a large balcony and cross ventilation throughout.', rating: 4.5, views: 721 },
  { id: 'p12', title: 'Coastal 2 BHK', city: 'Goa', locality: 'Candolim', price: 15500000, priceLabel: '₹1.55 Cr', bhk: 2, baths: 2, area: 1050, type: 'Apartment', furnishing: 'Furnished', postedBy: 'Agent', rera: true, img: 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?w=800&q=80', amenities: ['Pool', 'Parking', 'Garden'], desc: 'Holiday-ready 2 BHK a short walk from the beach. Strong short-stay rental demand.', rating: 4.7, views: 2410 },
];

export type Product = {
  id: string; title: string; category: string; price: number; mrp: number;
  condition: 'New' | 'Used — Like New' | 'Used — Good'; city: string;
  seller: string; verified: boolean; img: string; desc: string; rating: number;
};

export const PRODUCTS: Product[] = [
  { id: 'm1', title: 'iPhone 13 (128 GB) — Midnight', category: 'Electronics', price: 32999, mrp: 59900, condition: 'Used — Like New', city: 'Mumbai', seller: 'TechHub Mumbai', verified: true, img: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800&q=80', desc: 'Battery health 91%, bill and box available. No scratches, always used with a case.', rating: 4.8 },
  { id: 'm2', title: 'Wooden 6-Seater Dining Table', category: 'Furniture', price: 18500, mrp: 42000, condition: 'Used — Good', city: 'Bengaluru', seller: 'HomeKart', verified: true, img: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=800&q=80', desc: 'Solid sheesham wood dining set with 6 chairs. Minor wear on one leg, priced accordingly.', rating: 4.5 },
  { id: 'm3', title: 'Road Bicycle — 21 Gear', category: 'Sports', price: 12999, mrp: 24999, condition: 'New', city: 'Pune', seller: 'CycleWorks', verified: true, img: 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=800&q=80', desc: 'Brand-new 21-gear road bike, aluminium frame, free first service at our store.', rating: 4.7 },
  { id: 'm4', title: 'MacBook Air M2 (8/256)', category: 'Electronics', price: 74999, mrp: 99900, condition: 'Used — Like New', city: 'Delhi', seller: 'GadgetGuru', verified: true, img: 'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=800&q=80', desc: 'Barely used, 42 battery cycles, Apple warranty till March. Charger included.', rating: 4.9 },
  { id: 'm5', title: 'Queen Bed with Storage', category: 'Furniture', price: 14999, mrp: 32000, condition: 'Used — Good', city: 'Hyderabad', seller: 'HomeKart', verified: false, img: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=800&q=80', desc: 'Hydraulic storage queen bed, mattress not included. Pickup only.', rating: 4.2 },
  { id: 'm6', title: 'Canon EOS 1500D + 18-55mm', category: 'Electronics', price: 21999, mrp: 38995, condition: 'Used — Like New', city: 'Chennai', seller: 'LensPoint', verified: true, img: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80', desc: 'Shutter count under 8,000. Includes bag, 16GB card and extra battery.', rating: 4.6 },
  { id: 'm7', title: 'Royal Enfield Classic 350 (2021)', category: 'Vehicles', price: 145000, mrp: 195000, condition: 'Used — Good', city: 'Jaipur', seller: 'BikeBazaar', verified: true, img: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=800&q=80', desc: 'Single owner, 18,400 km, full service history. New tyres fitted last month.', rating: 4.4 },
  { id: 'm8', title: 'Designer Lehenga — Unworn', category: 'Fashion', price: 8999, mrp: 22000, condition: 'New', city: 'Kolkata', seller: 'Trends & Co', verified: false, img: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800&q=80', desc: 'Unworn designer lehenga, size M, with blouse and dupatta. Bought for a wedding that was postponed.', rating: 4.3 },
  { id: 'm9', title: 'Split AC 1.5 Ton — 5 Star', category: 'Appliances', price: 22999, mrp: 42990, condition: 'New', city: 'Noida', seller: 'CoolAir', verified: true, img: 'https://images.unsplash.com/photo-1631545806609-24040d63f93f?w=800&q=80', desc: 'Brand new with 5-year compressor warranty and free installation.', rating: 4.6 },
  { id: 'm10', title: 'Study Table + Chair Set', category: 'Furniture', price: 4999, mrp: 11999, condition: 'Used — Like New', city: 'Mumbai', seller: 'HomeKart', verified: true, img: 'https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=800&q=80', desc: 'Engineered-wood study table with bookshelf, barely used for 6 months.', rating: 4.5 },
  { id: 'm11', title: 'Yoga Mat + Resistance Kit', category: 'Sports', price: 1499, mrp: 3499, condition: 'New', city: 'Bengaluru', seller: 'FitStore', verified: true, img: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=800&q=80', desc: 'Anti-slip 6mm yoga mat with bands and a carry strap. Unopened box.', rating: 4.7 },
  { id: 'm12', title: 'Washing Machine 7kg Front Load', category: 'Appliances', price: 13999, mrp: 28990, condition: 'Used — Good', city: 'Pune', seller: 'CoolAir', verified: false, img: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?w=800&q=80', desc: 'Works perfectly, 3 years old, recently serviced. Buyer arranges transport.', rating: 4.1 },
];

export type Stay = {
  id: string; name: string; city: string; area: string; price: number;
  rating: number; reviews: number; type: string; img: string; desc: string;
  amenities: string[]; rooms: { name: string; price: number; sleeps: number }[];
};

export const STAYS: Stay[] = [
  { id: 's1', name: 'Casa Palmera Resort', city: 'Goa', area: 'Candolim Beach', price: 6499, rating: 4.7, reviews: 842, type: 'Resort', img: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800&q=80', desc: 'Beachfront resort with a lagoon pool, spa and Goan-Portuguese dining. 5 minutes walk to the sand.', amenities: ['Pool', 'Spa', 'Beach Access', 'Restaurant', 'Free WiFi'], rooms: [{ name: 'Deluxe Garden Room', price: 6499, sleeps: 2 }, { name: 'Sea View Suite', price: 10999, sleeps: 3 }, { name: 'Family Villa', price: 16999, sleeps: 5 }] },
  { id: 's2', name: 'The Himalayan Lodge', city: 'Manali', area: 'Old Manali', price: 3800, rating: 4.8, reviews: 512, type: 'Homestay', img: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&q=80', desc: 'Wood-and-stone lodge with mountain views, home-cooked meals and guided treks.', amenities: ['Mountain View', 'Bonfire', 'Home Food', 'Free WiFi'], rooms: [{ name: 'Valley View Room', price: 3800, sleeps: 2 }, { name: 'Family Cottage', price: 7200, sleeps: 4 }] },
  { id: 's3', name: 'Lake Palace Inn', city: 'Udaipur', area: 'Lake Pichola', price: 8900, rating: 4.6, reviews: 1204, type: 'Hotel', img: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80', desc: 'Heritage-style hotel on the lakefront with rooftop dining and sunset views.', amenities: ['Lake View', 'Rooftop Dining', 'Pool', 'Free WiFi'], rooms: [{ name: 'Lake View Room', price: 8900, sleeps: 2 }, { name: 'Royal Suite', price: 15900, sleeps: 3 }] },
  { id: 's4', name: 'Coorg Coffee Estate Stay', city: 'Coorg', area: 'Madikeri', price: 4500, rating: 4.9, reviews: 388, type: 'Homestay', img: 'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800&q=80', desc: 'Stay inside a working coffee estate — plantation walks, estate breakfast and birding.', amenities: ['Estate Walk', 'Breakfast', 'Bonfire', 'Free WiFi'], rooms: [{ name: 'Estate Room', price: 4500, sleeps: 2 }, { name: 'Plantation Cottage', price: 6800, sleeps: 4 }] },
  { id: 's5', name: 'City Centre Business Hotel', city: 'Mumbai', area: 'Bandra Kurla Complex', price: 7200, rating: 4.4, reviews: 2103, type: 'Hotel', img: 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=800&q=80', desc: 'Business hotel with fast WiFi, meeting rooms and a 24-hour coffee shop.', amenities: ['Gym', 'Meeting Rooms', 'Free WiFi', 'Airport Shuttle'], rooms: [{ name: 'Business Room', price: 7200, sleeps: 2 }, { name: 'Executive Suite', price: 12500, sleeps: 3 }] },
  { id: 's6', name: 'Backwater Houseboat', city: 'Alleppey', area: 'Alappuzha', price: 9500, rating: 4.8, reviews: 640, type: 'Houseboat', img: 'https://images.unsplash.com/photo-1548013146-72479768bada?w=800&q=80', desc: 'Private 2-bedroom houseboat with chef, sunset cruise and all meals included.', amenities: ['All Meals', 'Sunset Cruise', 'Private Deck'], rooms: [{ name: '2-Bedroom Houseboat', price: 9500, sleeps: 4 }] },
  { id: 's7', name: 'Desert Camp Jaisalmer', city: 'Jaisalmer', area: 'Sam Dunes', price: 4200, rating: 4.5, reviews: 455, type: 'Camp', img: 'https://images.unsplash.com/photo-1509316785289-025f5b846b35?w=800&q=80', desc: 'Swiss tents on the dunes with folk dance, camel safari and Rajasthani dinner.', amenities: ['Camel Safari', 'Folk Dance', 'Dinner Included'], rooms: [{ name: 'Swiss Tent', price: 4200, sleeps: 2 }, { name: 'Luxury Tent', price: 6800, sleeps: 3 }] },
  { id: 's8', name: 'Tea Garden Retreat', city: 'Darjeeling', area: 'Glenburn', price: 5900, rating: 4.7, reviews: 298, type: 'Homestay', img: 'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800&q=80', desc: 'Colonial-era bungalow amid tea gardens with Kanchenjunga views on clear mornings.', amenities: ['Tea Tasting', 'Mountain View', 'Home Food'], rooms: [{ name: 'Garden Room', price: 5900, sleeps: 2 }, { name: 'Bungalow Suite', price: 9800, sleeps: 4 }] },
];

export const CATEGORIES = ['Electronics', 'Furniture', 'Vehicles', 'Fashion', 'Sports', 'Appliances'];
export const CITIES = ['Mumbai', 'Bengaluru', 'Pune', 'Delhi', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur', 'Goa'];
export const ROLES = ['Buyer / Tenant', 'Seller / Owner', 'Agent / Broker', 'Builder', 'Hotel Host', 'Admin'] as const;

export const BLOG_POSTS = [
  { id: 'b1', title: 'Home loan rates in 2026: what first-time buyers should know', date: 'Nov 20, 2026', tag: 'Properties', excerpt: 'Rates, eligibility and the documents banks actually ask for — a plain-English guide before you apply.' },
  { id: 'b2', title: 'How to spot a genuine seller on a marketplace', date: 'Nov 14, 2026', tag: 'Marketplace', excerpt: 'Verified badges, price signals and the 5 checks to run before you pay for a used phone or bike.' },
  { id: 'b3', title: 'Goa in December: stays worth booking early', date: 'Nov 8, 2026', tag: 'Stays', excerpt: 'The best beachfront stays fill up by mid-November. Here is where to look — and what to pay.' },
  { id: 'b4', title: 'RERA, explained in 5 minutes', date: 'Oct 30, 2026', tag: 'Properties', excerpt: 'What RERA registration actually guarantees you, and how to check a project before you book.' },
];

export const NOTIFICATIONS = [
  { id: 'n1', title: 'Price drop on Lakeview 2 BHK', body: 'Down ₹5 L in HSR Layout, Bengaluru. Your saved search matched.', time: '2h ago', unread: true },
  { id: 'n2', title: 'Offer accepted on iPhone 13', body: 'TechHub Mumbai accepted your ₹31,000 offer. Chat to arrange pickup.', time: '5h ago', unread: true },
  { id: 'n3', title: 'Booking confirmed — Casa Palmera', body: '3 nights in Goa, Dec 12–15. Booking code BF-ST-8842.', time: 'Yesterday', unread: false },
  { id: 'n4', title: 'New 3 BHK in Andheri West', body: 'Sunrise Heights just listed. Matches your Mumbai budget.', time: 'Yesterday', unread: false },
];

export const CHATS = [
  { id: 'c1', name: 'TechHub Mumbai', item: 'iPhone 13 (128 GB)', last: 'Yes, bill and box both available.', time: '10:24 AM', unread: 2 },
  { id: 'c2', name: 'Rahul — Owner, Lakeview 2 BHK', item: 'Lakeview 2 BHK, HSR Layout', last: 'Visit possible this Saturday at 11 AM.', time: 'Yesterday', unread: 1 },
  { id: 'c3', name: 'Casa Palmera Resort', item: '3 nights, Dec 12–15', last: 'Early check-in is confirmed.', time: 'Yesterday', unread: 0 },
];

export const LEADS = [
  { name: 'Aarav Mehta', item: 'Sunrise Heights 3 BHK', stage: 'New', budget: '₹2.5–3 Cr', time: 'Today' },
  { name: 'Priya Nair', item: 'Lakeview 2 BHK', stage: 'Contacted', budget: '₹1.2 Cr', time: 'Today' },
  { name: 'Kabir Shah', item: 'Green Acres Villa', stage: 'Visit Scheduled', budget: '₹4 Cr', time: 'Yesterday' },
  { name: 'Ananya Iyer', item: 'Tech Park 2 BHK', stage: 'Negotiation', budget: '₹1.05 Cr', time: 'Yesterday' },
  { name: 'Rohan Das', item: 'Skyline 1 BHK', stage: 'Closed', budget: '₹95 L', time: '2 days ago' },
];

export const inr = (n: number) => '₹' + n.toLocaleString('en-IN');
export const emi = (principal: number, annualRate: number, years: number) => {
  const r = annualRate / 1200; const n = years * 12;
  return Math.round((principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
};
