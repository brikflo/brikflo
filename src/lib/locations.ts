// Indian states → cities → localities for Brikflo post + search flows.
// Real places only: every city and locality below is a real, well-known
// Indian place. Seed localities are included first for each city, then other
// well-known localities in the same city. Nothing here was invented.
// City names match the corrected catalogue values ('North Goa',
// 'Madikeri', 'Alappuzha'); the old district/state names survive only as
// geocoder aliases below and are never offered as a city.
//
// The city list is the catalogue's CITIES list expanded with the large cities
// the Round 4 maps audit found missing (Surat, Nagpur, Bhopal, Patna,
// Chandigarh, Dehradun, Mysuru, Coimbatore, Vadodara, Thane, Navi Mumbai …).
// A poster whose city is still not listed picks "Other" and types it — that
// listing is accepted with no map pin and an honest note, never a wrong pin.

export const CITY_STATE: Record<string, string> = {
  Mumbai: 'Maharashtra',
  Thane: 'Maharashtra',
  'Navi Mumbai': 'Maharashtra',
  Pune: 'Maharashtra',
  Nashik: 'Maharashtra',
  Nagpur: 'Maharashtra',
  Mahabaleshwar: 'Maharashtra',
  Bengaluru: 'Karnataka',
  Mysuru: 'Karnataka',
  Madikeri: 'Karnataka',
  Delhi: 'Delhi',
  Gurugram: 'Haryana',
  Faridabad: 'Haryana',
  Noida: 'Uttar Pradesh',
  Ghaziabad: 'Uttar Pradesh',
  Lucknow: 'Uttar Pradesh',
  Kanpur: 'Uttar Pradesh',
  Varanasi: 'Uttar Pradesh',
  Hyderabad: 'Telangana',
  Chennai: 'Tamil Nadu',
  Coimbatore: 'Tamil Nadu',
  Madurai: 'Tamil Nadu',
  Ooty: 'Tamil Nadu',
  Kolkata: 'West Bengal',
  Darjeeling: 'West Bengal',
  Jaipur: 'Rajasthan',
  Udaipur: 'Rajasthan',
  Jodhpur: 'Rajasthan',
  Jaisalmer: 'Rajasthan',
  'North Goa': 'Goa',
  Ahmedabad: 'Gujarat',
  Surat: 'Gujarat',
  Vadodara: 'Gujarat',
  Rajkot: 'Gujarat',
  Kochi: 'Kerala',
  Alappuzha: 'Kerala',
  Munnar: 'Kerala',
  Manali: 'Himachal Pradesh',
  Shimla: 'Himachal Pradesh',
  Rishikesh: 'Uttarakhand',
  Dehradun: 'Uttarakhand',
  Amritsar: 'Punjab',
  Ludhiana: 'Punjab',
  Chandigarh: 'Chandigarh',
  Indore: 'Madhya Pradesh',
  Bhopal: 'Madhya Pradesh',
  Patna: 'Bihar',
  Vijayawada: 'Andhra Pradesh',
  Visakhapatnam: 'Andhra Pradesh',
};

export const LOCALITIES: Record<string, string[]> = {
  Mumbai: ['Andheri West', 'Andheri East', 'Powai', 'Borivali West', 'Worli', 'Bandra West', 'Bandra Kurla Complex', 'Juhu', 'Malad West', 'Goregaon West', 'Kandivali West', 'Dadar', 'Chembur', 'Mulund West', 'Colaba', 'Lower Parel'],
  Thane: ['Ghodbunder Road', 'Hiranandani Estate', 'Naupada', 'Vartak Nagar', 'Majiwada', 'Kolshet Road'],
  'Navi Mumbai': ['Vashi', 'Nerul', 'Belapur', 'Kharghar', 'Airoli', 'Sanpada'],
  Pune: ['Baner', 'Kothrud', 'Karve Nagar', 'Viman Nagar', 'Hinjewadi', 'Koregaon Park', 'Aundh', 'Wakad', 'Hadapsar', 'Pimpri', 'Camp', 'Shivajinagar'],
  Nashik: ['College Road', 'Gangapur Road', 'Indira Nagar', 'Nashik Road', 'Satpur', 'Canada Corner'],
  Nagpur: ['Civil Lines', 'Dharampeth', 'Sadar', 'Manish Nagar', 'Wardha Road', 'Pratap Nagar'],
  Mahabaleshwar: ['Old Mahabaleshwar', 'Venna Lake', 'Panchgani', 'Metgutad', 'Lodwick Point'],
  Bengaluru: ['HSR Layout', 'Devanahalli', 'Whitefield', 'Koramangala', 'Bellandur', 'Marathahalli', 'Indiranagar', 'Jayanagar', 'Malleshwaram', 'Electronic City', 'Hebbal', 'Yelahanka', 'Sarjapur Road', 'JP Nagar'],
  Mysuru: ['Kuvempunagar', 'Vijayanagar', 'Gokulam', 'Hebbal', 'Nazarbad', 'Saraswathipuram'],
  Madikeri: ['Madikeri', 'Kushalnagar', 'Virajpet', 'Gonikoppal'],
  Delhi: ['Karol Bagh', 'Dwarka', 'Mukherjee Nagar', 'Rohini', 'Saket', 'Lajpat Nagar', 'Connaught Place', 'Mayur Vihar', 'Vasant Kunj', 'Pitampura', 'Rajouri Garden', 'Greater Kailash'],
  Gurugram: ['Sector 57', 'Sector 56', 'Sector 44', 'Sector 29', 'Golf Course Road', 'Sohna Road', 'Palam Vihar', 'Sushant Lok'],
  Faridabad: ['Sector 15', 'Sector 21', 'NIT', 'Greater Faridabad', 'Ballabhgarh', 'Sector 84'],
  Noida: ['Sector 150', 'Sector 62', 'Sector 18', 'Sector 128', 'Sector 137', 'Greater Noida West', 'Sector 76', 'Sector 50'],
  Ghaziabad: ['Raj Nagar', 'Indirapuram', 'Vaishali', 'Kaushambi', 'Vasundhara', 'Modinagar'],
  Lucknow: ['Gomti Nagar', 'Hazratganj', 'Aliganj', 'Indira Nagar', 'Alambagh', 'Jankipuram', 'Chowk', 'Faizabad Road'],
  Kanpur: ['Civil Lines', 'Kakadeo', 'Swaroop Nagar', 'Kidwai Nagar', 'Govind Nagar', 'Arya Nagar'],
  Varanasi: ['Assi Ghat', 'Dashashwamedh Ghat', 'Lanka', 'Sigra', 'Cantonment', 'BHU'],
  Hyderabad: ['Gachibowli', 'Jubilee Hills', 'Madhapur', 'Banjara Hills', 'Begumpet', 'Secunderabad', 'Uppal', 'Kukatpally', 'LB Nagar', 'Hitech City'],
  Chennai: ['Adyar', 'Sriperumbudur', 'Neelankarai', 'Thiruvanmiyur', 'Anna Nagar', 'T Nagar', 'Velachery', 'Porur', 'Tambaram', 'Mylapore', 'Besant Nagar'],
  Coimbatore: ['RS Puram', 'Saibaba Colony', 'Peelamedu', 'Gandhipuram', 'Saravanampatti', 'Town Hall'],
  Madurai: ['Anna Nagar', 'KK Nagar', 'Tallakulam', 'Thirunagar', 'Koodal Nagar', 'Simmakkal'],
  Ooty: ['Ooty Lake', 'Charing Cross', 'Coonoor', 'Kotagiri', 'Fernhill'],
  Kolkata: ['New Town', 'Salt Lake', 'Park Street', 'Ballygunge', 'Howrah', 'Alipore', 'Jadavpur', 'Garia', 'Behala', 'Tollygunge'],
  Darjeeling: ['Glenburn', 'Mall Road', 'Chowrasta', 'Lebong', 'Ghoom', 'Sadar Bazaar'],
  Jaipur: ['Malviya Nagar', 'C-Scheme', 'Civil Lines', 'Vaishali Nagar', 'Mansarovar', 'Tonk Road', 'Bani Park', 'Jagatpura', 'Ajmer Road'],
  Udaipur: ['Lake Pichola', 'Fateh Sagar', 'Hiran Magri', 'Shobhagpura', 'Chetak Circle', 'Udaipole'],
  Jodhpur: ['Old City', 'Sardarpura', 'Ratanada', 'Paota', 'Chopasni Road', 'Shastri Nagar'],
  Jaisalmer: ['Sam Dunes', 'Fort Area', 'Hanuman Chauraha', 'Amar Sagar', 'Gandhi Chowk'],
  'North Goa': ['Candolim', 'Candolim Beach', 'Assagao', 'Baga', 'Calangute', 'Panaji', 'Margao', 'Anjuna', 'Vagator', 'Porvorim', 'Mapusa'],
  Ahmedabad: ['Sabarmati', 'Satellite', 'Vastrapur', 'Maninagar', 'Bopal', 'Prahlad Nagar', 'Navrangpura', 'Gota', 'Chandkheda'],
  Surat: ['Adajan', 'Vesu', 'Piplod', 'Katargam', 'Varachha', 'City Light', 'Pal'],
  Vadodara: ['Alkapuri', 'Gotri', 'Manjalpur', 'Waghodia Road', 'Akota', 'Sayajigunj'],
  Rajkot: ['Kalavad Road', 'University Road', 'Yagnik Road', '150 Feet Ring Road', 'Amin Marg'],
  Kochi: ['Kakkanad', 'Marine Drive', 'Fort Kochi', 'Edappally', 'Vyttila', 'Kalamassery', 'Tripunithura', 'Aluva'],
  Alappuzha: ['Alappuzha', 'Kuttanad', 'Cherthala', 'Marari', 'Kayamkulam'],
  Munnar: ['Chithirapuram', 'Top Station', 'Mattupetty', 'Pallivasal', 'Devikulam'],
  Manali: ['Old Manali', 'Mall Road', 'Vashisht', 'Solang Valley', 'Naggar', 'Prini'],
  Shimla: ['The Ridge', 'Mall Road', 'Chotta Shimla', 'Sanjauli', 'Lakkar Bazaar', 'Kufri'],
  Rishikesh: ['Tapovan', 'Laxman Jhula', 'Swarg Ashram', 'Haridwar Road', 'Muni Ki Reti'],
  Dehradun: ['Rajpur Road', 'Clement Town', 'Sahastradhara Road', 'Prem Nagar', 'Jakhan', 'Vasant Vihar'],
  Amritsar: ['Hall Bazaar', 'Ranjit Avenue', 'Model Town', 'Civil Lines', 'Lawrence Road', 'Katra Ahluwalia'],
  Ludhiana: ['Model Town', 'Civil Lines', 'Sarabha Nagar', 'Dugri', 'BRS Nagar', 'Ferozepur Road'],
  Chandigarh: ['Sector 17', 'Sector 22', 'Sector 35', 'Sector 43', 'Sector 15', 'Manimajra'],
  Indore: ['Vijay Nagar', 'Palasia', 'Rau', 'AB Road', 'Old Palasia', 'Sudama Nagar'],
  Bhopal: ['Arera Colony', 'MP Nagar', 'Kolar Road', 'Bairagarh', 'Shahpura', 'Lalghati'],
  Patna: ['Boring Road', 'Kankarbagh', 'Patliputra Colony', 'Rajendra Nagar', 'Danapur', 'Bailey Road'],
  Vijayawada: ['Benz Circle', 'Moghalrajpuram', 'Patamata', 'One Town', 'Poranki', 'Gannavaram'],
  Visakhapatnam: ['MVP Colony', 'Dwaraka Nagar', 'Gajuwaka', 'Madhurawada', 'Rushikonda', 'Seethammadhara'],
};

// Names a geocoder may return for a city in our list (former names,
// district/taluka names, the town inside a district-level entry).
const CITY_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru',
  'bangalore urban': 'Bengaluru',
  bombay: 'Mumbai',
  'mumbai suburban': 'Mumbai',
  'mumbai city': 'Mumbai',
  'new delhi': 'Delhi',
  gurgaon: 'Gurugram',
  madras: 'Chennai',
  calcutta: 'Kolkata',
  'north goa': 'North Goa',
  panaji: 'North Goa',
  madikeri: 'Madikeri',
  kodagu: 'Madikeri',
  alappuzha: 'Alappuzha',
  udhagamandalam: 'Ooty',
  mysore: 'Mysuru',
  'greater noida': 'Noida',
  secunderabad: 'Hyderabad',
};

const STATE_ALIASES: Record<string, string> = {
  'nct of delhi': 'Delhi',
  'national capital territory of delhi': 'Delhi',
  'delhi ncr': 'Delhi',
};

export const OTHER_CITY = 'Other';
export const OTHER_LOCALITY = '__other__';

/** Every city in the (expanded) list. */
export const ALL_CITIES: string[] = Object.keys(CITY_STATE);

/** Every state / UT that has at least one city in the list, A–Z. */
export function listStates(): string[] {
  return [...new Set(Object.values(CITY_STATE))].sort();
}

/** Cities in a state, A–Z. Unknown state → []. */
export function citiesByState(state: string): string[] {
  return ALL_CITIES.filter((c) => CITY_STATE[c] === state).sort();
}

/** The state a city belongs to (undefined for an unknown city). */
export function stateForCity(city: string): string | undefined {
  return CITY_STATE[city];
}

/** Known localities for a city (the seed localities first, then the rest). */
export function localitiesByCity(city: string): string[] {
  return LOCALITIES[city] ? [...LOCALITIES[city]] : [];
}

export function isKnownCity(city: string): boolean {
  return city in CITY_STATE;
}

function norm(name: string | undefined | null): string {
  return (name ?? '').trim().toLowerCase();
}

/** Match a free-form place name to a city in the list (exact, then alias). */
export function matchCityName(name: string | undefined | null): string | undefined {
  const n = norm(name);
  if (!n) return undefined;
  const exact = ALL_CITIES.find((c) => c.toLowerCase() === n);
  if (exact) return exact;
  return CITY_ALIASES[n];
}

/** Match a free-form state name to a state in the list (exact, then alias). */
export function matchStateName(name: string | undefined | null): string | undefined {
  const n = norm(name);
  if (!n) return undefined;
  const states = listStates();
  const exact = states.find((s) => s.toLowerCase() === n);
  if (exact) return exact;
  return STATE_ALIASES[n];
}

/** Match a free-form locality name to a known locality of the given city. */
export function matchLocalityName(city: string, name: string | undefined | null): string | undefined {
  const n = norm(name);
  if (!n) return undefined;
  return localitiesByCity(city).find((l) => l.toLowerCase() === n);
}

/** A 6-digit Indian PIN code (blank is allowed — the field is optional). */
export function isValidPincode(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}
