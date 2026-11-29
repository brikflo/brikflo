// GET /api/stays — list with filters q / city / type / max (per-night price).
// POST /api/stays — host a stay (status 'pending', source 'user').
// Rooms are returned inline on each stay.
import { getSql, isDbConfigured, mapRoom, mapStay, newId } from '@/lib/db';
import { fail, firstError, ok, optStr, parseBody, parseLimit, reqNum, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STAY_TYPES = ['Hotel', 'Resort', 'Homestay', 'Houseboat', 'Camp'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const city = sp.get('city') || null;
    const type = sp.get('type') || null;
    const maxRaw = sp.get('max');
    const max = maxRaw !== null && /^\d+$/.test(maxRaw) ? Number(maxRaw) : null;
    const includeAll = sp.get('status') === 'all';
    const limit = parseLimit(sp);
    if (type && !STAY_TYPES.includes(type)) return fail('Unknown stay type', 400);
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM stays
      WHERE (${q}::text IS NULL OR name ILIKE '%' || ${q} || '%' OR city ILIKE '%' || ${q} || '%' OR area ILIKE '%' || ${q} || '%')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${type}::text IS NULL OR type = ${type})
        AND (${max}::bigint IS NULL OR price <= ${max})
        AND (${includeAll}::boolean OR status NOT IN ('hidden', 'rejected'))
      ORDER BY created_at ASC
      LIMIT ${limit}`;
    const roomRows = await sql`SELECT * FROM rooms ORDER BY id ASC`;
    const roomsByStay = new Map<string, ReturnType<typeof mapRoom>[]>();
    for (const r of roomRows) {
      const room = mapRoom(r);
      const list = roomsByStay.get(String(r.stay_id)) ?? [];
      list.push(room);
      roomsByStay.set(String(r.stay_id), list);
    }
    const items = rows.map((r) => mapStay(r, roomsByStay.get(String(r.id)) ?? []));
    return ok({ items, count: items.length });
  } catch (err) {
    return serverError(err);
  }
}

const TYPE_IMG: Record<string, string> = {
  Hotel: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80',
  Resort: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800&q=80',
  Homestay: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&q=80',
  Houseboat: 'https://images.unsplash.com/photo-1548013146-72479768bada?w=800&q=80',
  Camp: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=800&q=80',
};

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const name = reqStr(body, 'name', 200);
    const city = reqStr(body, 'city', 100);
    const area = reqStr(body, 'area', 200);
    const price = reqNum(body, 'price');
    const type = reqStr(body, 'type', 50) || 'Homestay';
    const err = firstError([
      !name ? 'name is required' : null,
      !city ? 'city is required' : null,
      !area ? 'area is required' : null,
      price === null || price <= 0 ? 'price must be above 0' : null,
      !STAY_TYPES.includes(type) ? 'type must be Hotel, Resort, Homestay, Houseboat or Camp' : null,
    ]);
    if (err) return fail(err, 400);
    // Rooms: either a rooms[] array or a single roomName/sleeps pair.
    type RoomInput = { name: string; price: number; sleeps: number };
    let rooms: RoomInput[] = [];
    if (Array.isArray(body.rooms)) {
      for (const r of body.rooms as Record<string, unknown>[]) {
        const rn = typeof r.name === 'string' ? r.name.trim() : '';
        const rp = typeof r.price === 'number' ? r.price : Number(r.price);
        const rs = typeof r.sleeps === 'number' ? r.sleeps : Number(r.sleeps ?? 2);
        if (!rn || !Number.isFinite(rp) || rp <= 0 || !Number.isFinite(rs) || rs < 1) {
          return fail('each room needs a name, a price above 0 and sleeps of at least 1', 400);
        }
        rooms.push({ name: rn, price: rp, sleeps: Math.min(12, Math.floor(rs)) });
      }
    }
    if (rooms.length === 0) {
      rooms = [{
        name: reqStr(body, 'roomName', 200) || 'Standard Room',
        price: price as number,
        sleeps: Math.max(1, Math.min(12, reqNum(body, 'sleeps') ?? 2)),
      }];
    }
    if (rooms.length > 10) return fail('at most 10 rooms', 400);
    const amenitiesRaw = body.amenities;
    const amenities = Array.isArray(amenitiesRaw) ? amenitiesRaw.map(String).slice(0, 20) : ['Free WiFi'];
    const img = optStr(body, 'img', 2000) || TYPE_IMG[type] || TYPE_IMG.Homestay;
    const desc = optStr(body, 'desc', 5000) || 'Listed on Brikflo.';
    const sql = getSql();
    const id = newId('us');
    const rows = await sql`INSERT INTO stays
      (id, name, city, area, price, rating, reviews, type, img, description,
       amenities, available, status, source)
      VALUES (${id}, ${name}, ${city}, ${area}, ${price}, 5, 0, ${type}, ${img},
        ${desc}, ${JSON.stringify(amenities)}, true, 'pending', 'user')
      RETURNING *`;
    const insertedRooms = [];
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      const roomRows = await sql`INSERT INTO rooms (id, stay_id, name, price, sleeps)
        VALUES (${`${id}-r${i}`}, ${id}, ${r.name}, ${r.price}, ${r.sleeps}) RETURNING *`;
      insertedRooms.push(mapRoom(roomRows[0]));
    }
    return ok({ item: mapStay(rows[0], insertedRooms) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
