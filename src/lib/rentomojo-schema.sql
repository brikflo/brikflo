-- Rentomojo rental listings (Brikflo marketplace feature).
-- Applied by scripts/seed-rentomojo.ts (idempotent: CREATE IF NOT EXISTS
-- plus ON CONFLICT (slug) DO NOTHING, so re-runs change nothing).
-- All rents are INDICATIVE only, labelled as such wherever shown.
-- Titles and descriptions below are original Brikflo copy, never copied
-- from Rentomojo. No scraped photos, text or prices are stored here.
-- image_url is NULL in every seed row: the UI falls back to a category
-- placeholder (src/components/rentomojo/fallbackImages.ts) until a real
-- Unsplash URL is supplied per listing. Never store a scraped photo URL.
-- rentomojo_url points at a verified rentomojo.com category page
-- (city-scoped paths, verified 200 on 30 Nov 2026). The generic paths
-- /furniture-rental, /appliances-rental and /packages all 404, so they
-- are not used. monthly_rent_from is the lowest indicative monthly rent
-- across tenures (the 36-month value in the seeds below).

CREATE TABLE IF NOT EXISTS rentomojo_listings (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('furniture', 'appliances', 'packages')),
  subcategory TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  monthly_rent_from INTEGER NOT NULL CHECK (monthly_rent_from > 0),
  rent_by_tenure JSONB NOT NULL DEFAULT '{}'::jsonb,
  deposit_months INTEGER NOT NULL DEFAULT 1 CHECK (deposit_months >= 0),
  cities TEXT[] NOT NULL DEFAULT '{}'::text[],
  image_url TEXT,
  rentomojo_url TEXT NOT NULL DEFAULT 'https://www.rentomojo.com',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rentomojo_listings_category ON rentomojo_listings (category);
CREATE INDEX IF NOT EXISTS idx_rentomojo_listings_active ON rentomojo_listings (is_active);
CREATE INDEX IF NOT EXISTS idx_rentomojo_listings_cities ON rentomojo_listings USING GIN (cities);

-- Furniture (6)
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-queen-bed', 'queen-bed-with-storage', 'Queen Bed with Storage', 'furniture', 'Beds',
   'A sturdy queen-size bed with under-bed storage drawers, sized for couples and guest rooms. Delivered and assembled free, with free maintenance for the whole rental.',
   419, '{"3": 789, "6": 689, "12": 589, "24": 489, "36": 419}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/furniture/bedroom-furniture-on-rent', TRUE, 1)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-sofa-3-seater', 'three-seater-fabric-sofa', 'Three-Seater Fabric Sofa', 'furniture', 'Sofas',
   'A roomy three-seat fabric sofa with washable covers and solid wooden legs. A comfortable centrepiece for living rooms in shared flats and family homes.',
   599, '{"3": 919, "6": 819, "12": 729, "24": 659, "36": 599}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/furniture/bedroom-furniture-on-rent', TRUE, 2)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-single-bed', 'single-bed-with-mattress', 'Single Bed with Mattress', 'furniture', 'Beds',
   'A compact single bed supplied with a coir and foam mattress, ready to sleep on from day one. Ideal for paying-guest rooms, hostels and kids rooms.',
   259, '{"3": 429, "6": 379, "12": 329, "24": 289, "36": 259}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/furniture/bedroom-furniture-on-rent', TRUE, 3)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-wardrobe-double', 'double-door-wardrobe', 'Double-Door Wardrobe', 'furniture', 'Wardrobes',
   'A double-door wardrobe with hanging space, shelves and a mirror panel. Keeps clothes organised in bedrooms where built-in storage is missing.',
   329, '{"3": 549, "6": 489, "12": 429, "24": 379, "36": 329}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/furniture/bedroom-furniture-on-rent', TRUE, 4)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-dining-4-seater', 'four-seater-dining-set', 'Four-Seater Dining Table Set', 'furniture', 'Dining Sets',
   'A four-seat dining table with cushioned chairs in a wipe-clean finish. Seats a small family comfortably and folds away the chore of buying outright.',
   389, '{"3": 649, "6": 579, "12": 499, "24": 439, "36": 389}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/furniture/bedroom-furniture-on-rent', TRUE, 5)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-study-table', 'study-table-with-chair', 'Study Table with Chair', 'furniture', 'Tables',
   'A study table with drawers plus an ergonomic chair, sized for laptops and books. A simple work-from-home setup without the upfront cost of new furniture.',
   159, '{"3": 299, "6": 259, "12": 219, "24": 189, "36": 159}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/furniture/bedroom-furniture-on-rent', TRUE, 6)
ON CONFLICT (slug) DO NOTHING;

-- Appliances (5)
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-fridge-single', 'single-door-fridge-190l', 'Single-Door Fridge (190L)', 'appliances', 'Refrigerators',
   'A 190-litre single-door fridge with a freezer compartment, suited to one or two people. Installed free and covered by free maintenance throughout the rental.',
   549, '{"3": 1179, "6": 999, "12": 849, "24": 679, "36": 549}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/appliances-on-rent', TRUE, 7)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-washer-top-load', 'top-load-washing-machine-7kg', 'Top-Load Washing Machine (7kg)', 'appliances', 'Washing Machines',
   'A 7kg fully automatic top-load washing machine that handles a weekly family wash. Free installation and free repairs for the full rental period.',
   689, '{"3": 1189, "6": 999, "12": 849, "24": 759, "36": 689}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/appliances-on-rent', TRUE, 8)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-tv-43', 'smart-led-tv-43-inch', '43-inch Smart LED TV', 'appliances', 'Televisions',
   'A 43-inch smart LED TV with built-in streaming apps and a wall-mount option. Turns a rented flat into a living room without buying a screen outright.',
   799, '{"3": 1399, "6": 1199, "12": 999, "24": 879, "36": 799}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/appliances-on-rent', TRUE, 9)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-microwave-convection', 'convection-microwave-20l', 'Convection Microwave Oven (20L)', 'appliances', 'Microwaves',
   'A 20-litre convection microwave for reheating, grilling and baking. A practical kitchen upgrade for renters who cook at home most days.',
   519, '{"3": 819, "6": 699, "12": 599, "24": 549, "36": 519}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/appliances-on-rent', TRUE, 10)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-purifier-ro', 'ro-water-purifier', 'RO Water Purifier', 'appliances', 'Water Purifiers',
   'An RO plus UF water purifier with mineral retention, fitted free at your kitchen tap. Filter changes and maintenance are included in the rental.',
   379, '{"3": 599, "6": 519, "12": 459, "24": 419, "36": 379}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/appliances-on-rent', TRUE, 11)
ON CONFLICT (slug) DO NOTHING;

-- Packages (4)
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-combo-minimal-home', 'minimal-home-combo', 'Minimal Home Combo', 'packages', 'Home Essentials',
   'A starter bundle for a one-bedroom home: bed, sofa, fridge, washing machine and water purifier in one rental. One delivery, one monthly bill, everything set up for you.',
   2999, '{"3": 4229, "6": 3899, "12": 3559, "24": 3299, "36": 2999}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/packages/2-bhk-furniture-on-rent', TRUE, 12)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-combo-appliance-pack', 'complete-appliance-pack', 'Complete Appliance Pack', 'packages', 'Appliance Packs',
   'The full appliance set for a new home: fridge, washing machine, television and microwave. Skip the showroom visits and pay a single monthly rent instead.',
   2399, '{"3": 3399, "6": 3099, "12": 2799, "24": 2599, "36": 2399}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/packages/2-bhk-furniture-on-rent', TRUE, 13)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-combo-home-essentials', 'home-essentials-combo', 'Home Essentials Combo', 'packages', '1 BHK',
   'A budget bundle for a first flat: single bed, study table, chair, fridge and washing machine. Covers the daily essentials for one person moving into a 1 BHK.',
   1549, '{"3": 2330, "6": 2099, "12": 1860, "24": 1699, "36": 1549}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/packages/2-bhk-furniture-on-rent', TRUE, 14)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO rentomojo_listings
  (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure, deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
VALUES
  ('rm-combo-wfh', 'work-from-home-essentials-combo', 'Work-From-Home Essentials Combo', 'packages', 'Work From Home',
   'A home-office bundle with a study table, ergonomic chair, fridge and washing machine. Built for remote workers setting up a flat that doubles as an office.',
   1249, '{"3": 1872, "6": 1699, "12": 1473, "24": 1349, "36": 1249}'::jsonb, 1,
   ARRAY['Bangalore', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad', 'Gurgaon', 'Noida'], NULL,
   'https://www.rentomojo.com/bangalore/packages/2-bhk-furniture-on-rent', TRUE, 15)
ON CONFLICT (slug) DO NOTHING;
