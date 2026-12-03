// GET /api/stays — list with filters q / city / type / max (per-night price).
//   ?status=all (or a single status) is admin-only; unknown ?status= and
//   non-numeric ?max= are 400s. LIKE wildcards in q are escaped.
// POST /api/stays — host a stay (status 'pending', source 'user').
//   Rooms are returned inline on each stay. Stay + rooms are inserted in
//   ONE statement (CTE) so a failed room insert can never leave a
//   roomless stay behind.
import { attachPriceSummary, attachRealRatings, getPartnerPriceSources, getSql, isDbConfigured, logAudit, mapRoom, mapStay, newId } from '@/lib/db';
import { fail, firstError, likePattern, ok, optStr, paged, parseBody, parsePage, reqInt, reqNum, reqStr, resolveStatusParam, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STAY_TYPES = ['Hotel', 'Resort', 'Homestay', 'Houseboat', 'Camp'];
const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const city = sp.get('city') || null;
    const type = sp.get('type') || null;
    const maxRaw = sp.get('max');
    if (maxRaw !== null && !/^\d+$/.test(maxRaw)) return fail('max must be a number', 400);
    const max = maxRaw !== null ? Number(maxRaw) : null;
    const gate = resolveStatusParam(req, STATUSES);
    if (gate.error) return gate.error;
    const { limit, offset } = parsePage(sp);
    const like = q ? likePattern(q) : null;
    if (type && !STAY_TYPES.includes(type)) return fail('Unknown stay type', 400);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM stays
      WHERE (${like}::text IS NULL OR name ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR area ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${type}::text IS NULL OR type = ${type})
        AND (${max}::bigint IS NULL OR price <= ${max})
        AND (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})`;
    const rows = await sql`
      SELECT * FROM stays
      WHERE (${like}::text IS NULL OR name ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR area ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${type}::text IS NULL OR type = ${type})
        AND (${max}::bigint IS NULL OR price <= ${max})
        AND (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})
      ORDER BY created_at ASC
      LIMIT ${limit} OFFSET ${offset}`;
    // Rooms only for the page of stays returned (not the whole table).
    const stayIds = rows.map((r) => String(r.id));
    const roomRows = stayIds.length > 0
      ? await sql.query(
          'SELECT * FROM rooms WHERE stay_id = ANY($1::text[]) ORDER BY id ASC',
          [stayIds],
        )
      : [];
    const roomsByStay = new Map<string, ReturnType<typeof mapRoom>[]>();
    for (const r of roomRows) {
      const room = mapRoom(r);
      const list = roomsByStay.get(String(r.stay_id)) ?? [];
      list.push(room);
      roomsByStay.set(String(r.stay_id), list);
    }
    // One query for the whole page's partner prices (bestPrice per stay).
    const priceByStay = await getPartnerPriceSources(stayIds);
    const items = rows.map((r) => {
      const stay = mapStay(r, roomsByStay.get(String(r.id)) ?? []);
      return attachPriceSummary(stay, priceByStay.get(String(r.id)) ?? [], false);
    });
    // Ratings come from real reviews only — never the stored seed totals.
    await attachRealRatings(items, 'stay');
    return ok(paged(items, Number(totalRows.total ?? 0), limit, offset));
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
    const price = reqInt(body, 'price');
    const type = reqStr(body, 'type', 50) || 'Homestay';
    // Round 4: optional coordinates (poster-supplied pin; never invented).
    // Absent stays NULL; present-but-invalid or out of range is a 400.
    const lat = body.lat === undefined || body.lat === null ? null : reqNum(body, 'lat');
    const lng = body.lng === undefined || body.lng === null ? null : reqNum(body, 'lng');
    const state = optStr(body, 'state', 100);
    const pincodeRaw = optStr(body, 'pincode', 10);
    const pincode = pincodeRaw ? pincodeRaw.trim() : null;
    const err = firstError([
      !name ? 'name is required' : null,
      !city ? 'city is required' : null,
      !area ? 'area is required' : null,
      price === null || price <= 0 ? 'price must be an integer above 0' : null,
      !STAY_TYPES.includes(type) ? 'type must be Hotel, Resort, Homestay, Houseboat or Camp' : null,
      (body.lat !== undefined && body.lat !== null && lat === null) ? 'lat must be a number' : null,
      (body.lng !== undefined && body.lng !== null && lng === null) ? 'lng must be a number' : null,
      lat !== null && (lat < -90 || lat > 90) ? 'lat must be between -90 and 90' : null,
      lng !== null && (lng < -180 || lng > 180) ? 'lng must be between -180 and 180' : null,
      pincode !== null && !/^\d{6}$/.test(pincode) ? 'pincode must be 6 digits' : null,
    ]);
    if (err) return fail(err, 400);
    // Rooms: either a rooms[] array or a single roomName/sleeps pair.
    // Every rooms[] entry must be a non-null object first — a null entry
    // used to 500 (reading .name of null); it is a 400 now.
    type RoomInput = { name: string; price: number; sleeps: number };
    let rooms: RoomInput[] = [];
    if (Array.isArray(body.rooms)) {
      for (const r of body.rooms as unknown[]) {
        if (r === null || typeof r !== 'object' || Array.isArray(r)) {
          return fail('each room must be an object with a name, price and sleeps', 400);
        }
        const rec = r as Record<string, unknown>;
        const rn = typeof rec.name === 'string' ? rec.name.trim() : '';
        const rp = typeof rec.price === 'number' ? rec.price : Number(rec.price);
        const rs = typeof rec.sleeps === 'number' ? rec.sleeps : Number(rec.sleeps ?? 2);
        if (!rn || !Number.isInteger(rp) || rp <= 0 || !Number.isInteger(rs) || rs < 1 || rs > 12) {
          return fail('each room needs a name, an integer price above 0 and integer sleeps of 1–12', 400);
        }
        rooms.push({ name: rn, price: rp, sleeps: rs });
      }
    }
    if (rooms.length === 0) {
      const sleepsRaw = body.sleeps === undefined ? 2 : reqInt(body, 'sleeps');
      if (sleepsRaw === null || sleepsRaw < 1 || sleepsRaw > 12) {
        return fail('sleeps must be an integer 1–12', 400);
      }
      rooms = [{
        name: reqStr(body, 'roomName', 200) || 'Standard Room',
        price: price as number,
        sleeps: sleepsRaw,
      }];
    }
    if (rooms.length > 10) return fail('at most 10 rooms', 400);
    const amenitiesRaw = body.amenities;
    const amenities = Array.isArray(amenitiesRaw) ? amenitiesRaw.map(String).slice(0, 20) : [];
    const img = optStr(body, 'img', 2000) || TYPE_IMG[type] || TYPE_IMG.Homestay;
    const desc = optStr(body, 'desc', 5000) || 'Listed on Brikflo.';
    // Gallery: up to 6 poster-uploaded photo data-URLs.
    const imagesRaw = body.images;
    const images = Array.isArray(imagesRaw)
      ? imagesRaw.map(String).filter((s) => s.startsWith('data:image/') || s.startsWith('http')).slice(0, 6)
      : [];
    const sql = getSql();
    const id = newId('us');
    // ONE statement: insert the stay and all its rooms atomically (CTE).
    // Either everything lands or nothing does — no roomless stay.
    const params: unknown[] = [
      id, name, city, area, price, type, img, desc, JSON.stringify(amenities),
    ];
    const roomSelects: string[] = [];
    rooms.forEach((r, i) => {
      const base = 10 + i * 4;
      params.push(`${id}-r${i}`, r.name, r.price, r.sleeps);
      roomSelects.push(`SELECT $${base}::text, s.id, $${base + 1}::text, $${base + 2}::bigint, $${base + 3}::int FROM s`);
    });
    const imagesIdx = 10 + rooms.length * 4;
    const latIdx = imagesIdx + 1;
    const lngIdx = imagesIdx + 2;
    const stateIdx = imagesIdx + 3;
    const pincodeIdx = imagesIdx + 4;
    params.push(images, lat, lng, state, pincode);
    await sql.query(
      `WITH s AS (
         INSERT INTO stays
           (id, name, city, area, price, rating, reviews, type, img, description,
            amenities, available, status, source, images, lat, lng, state, pincode)
         VALUES ($1, $2, $3, $4, $5, 0, 0, $6, $7, $8, $9, true, 'pending', 'user', $${imagesIdx}::text[], $${latIdx}::float8, $${lngIdx}::float8, $${stateIdx}::text, $${pincodeIdx}::text)
         RETURNING id
       )
       INSERT INTO rooms (id, stay_id, name, price, sleeps)
       ${roomSelects.join(' UNION ALL ')}`,
      params,
    );
    const stayRows = await sql`SELECT * FROM stays WHERE id = ${id}`;
    const roomRows = await sql`SELECT * FROM rooms WHERE stay_id = ${id} ORDER BY id ASC`;
    const item = mapStay(stayRows[0], roomRows.map(mapRoom));
    await logAudit('stay.created', 'stay', id, item.name, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
