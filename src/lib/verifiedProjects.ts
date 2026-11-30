// Shared shapes + metro grouping for the Verified RERA Projects section.
// Lives here (not in a route.ts) because Next.js route files may only
// export route handlers and a small allowlist — value exports such as
// METRO_DISTRICTS break `next build` route-type validation.
// HONESTY: RERA records carry NO sale prices and NO photos — this module
// never reads, computes or returns a price.

export interface ApiVerifiedProject {
  id: string; state: string; district: string; taluka: string; locality: string;
  pincode: string | null; reraId: string; projectName: string; promoterName: string;
  projectType: string; status: string; registrationDate: string | null;
  proposedCompletion: string | null; totalUnits: number | null;
  source: string; sourceUrl: string | null; lastSyncedAt: string;
}

// Metro grouping is by district, with one exception: a project whose
// locality/taluka contains "Navi Mumbai" counts under Navi Mumbai,
// because Navi Mumbai spans Thane and Raigad districts and the district
// alone cannot place it. District names are matched exactly as imported.
// Delhi NCR here is the Delhi districts plus Faridabad and Ghaziabad
// (NCR districts); Noida (Gautam Buddha Nagar) and Gurugram are kept as
// their own metros because the section lists them separately.
export const METRO_DISTRICTS: Record<string, string[]> = {
  Mumbai: ['Mumbai', 'Mumbai Suburban', 'Mumbai City'],
  'Delhi NCR': [
    'Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi',
    'North East Delhi', 'North West Delhi', 'South Delhi',
    'South East Delhi', 'South West Delhi', 'West Delhi', 'Shahdara',
    'Faridabad', 'Ghaziabad',
  ],
  Bengaluru: ['Bengaluru Urban', 'Bengaluru Rural', 'Bangalore Urban', 'Bangalore Rural', 'Bengaluru'],
  Chennai: ['Chennai', 'Chengalpattu', 'Kanchipuram', 'Tiruvallur'],
  Hyderabad: ['Hyderabad', 'Medchal-Malkajgiri', 'Rangareddy', 'Sangareddy'],
  Pune: ['Pune'],
  Kolkata: ['Kolkata', 'North 24 Parganas', 'South 24 Parganas', 'Howrah', 'Hooghly'],
  Ahmedabad: ['Ahmedabad', 'Gandhinagar'],
  Jaipur: ['Jaipur'],
  Lucknow: ['Lucknow'],
  Noida: ['Gautam Buddha Nagar', 'Gautam Buddh Nagar'],
  Gurugram: ['Gurugram', 'Gurgaon'],
  Thane: ['Thane'],
  Nagpur: ['Nagpur'],
  Nashik: ['Nashik'],
  Surat: ['Surat'],
  Vadodara: ['Vadodara'],
  Indore: ['Indore'],
  Bhopal: ['Bhopal'],
  Kochi: ['Ernakulam'],
  Coimbatore: ['Coimbatore'],
};

/** Valid ?metro= values: every district-mapped metro plus Navi Mumbai,
 *  which the CASE produces from the locality/taluka override rather than
 *  from a district key. */
export const METRO_NAMES: string[] = [...Object.keys(METRO_DISTRICTS), 'Navi Mumbai'];

/** SQL CASE mapping a row to its metro city (or NULL when it is none).
 *  NOTE: Raigarh (Raigad) district is deliberately NOT mapped to a
 *  metro — it holds Navi Mumbai nodes (Panvel, Uran) and non-metro
 *  towns (Karjat, Khopoli) alike, and no locality in the current import
 *  says "Navi Mumbai", so forcing it under one metro would mislabel
 *  rows. Those rows are still counted in byState/byDistrict and are
 *  browsable by district. */
export function metroCaseSql(): string {
  const whens = Object.entries(METRO_DISTRICTS)
    .map(([metro, districts]) => {
      const list = districts.map((d) => `'${d.replace(/'/g, "''")}'`).join(', ');
      return `WHEN district IN (${list}) THEN '${metro}'`;
    })
    .join(' ');
  return `CASE WHEN locality ILIKE '%navi mumbai%' OR taluka ILIKE '%navi mumbai%' THEN 'Navi Mumbai' ${whens} ELSE NULL END`;
}

type Row = Record<string, unknown>;
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const dateStr = (v: unknown): string | null => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = str(v);
  return s ? s.slice(0, 10) : null;
};
const isoStr = (v: unknown): string => {
  if (v instanceof Date) return v.toISOString();
  return str(v);
};

export function mapVerifiedProject(r: Row): ApiVerifiedProject {
  return {
    id: str(r.id), state: str(r.state), district: str(r.district),
    taluka: str(r.taluka), locality: str(r.locality),
    pincode: (r.pincode as string | null) ?? null,
    reraId: str(r.rera_id), projectName: str(r.project_name),
    promoterName: str(r.promoter_name), projectType: str(r.project_type),
    status: str(r.status),
    registrationDate: dateStr(r.registration_date),
    proposedCompletion: dateStr(r.proposed_completion),
    totalUnits: r.total_units == null ? null : Number(r.total_units),
    source: str(r.source), sourceUrl: (r.source_url as string | null) ?? null,
    lastSyncedAt: isoStr(r.last_synced_at),
  };
}
