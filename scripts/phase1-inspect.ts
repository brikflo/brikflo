// One-off inspection for Phase 1 (A6a/A6d/D5). Read-only. Never prints secrets.
import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

function loadEnvFile(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

const env = { ...loadEnvFile(path.resolve(process.cwd(), '.env.local')), ...process.env };
const url = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
if (!url) throw new Error('No DATABASE_URL in .env.local');
const sql = neon(url);

async function main() {
  const top = await sql`SELECT id, title, monthly_rent_from, rent_by_tenure FROM rentomojo_listings WHERE is_active ORDER BY sort_order ASC LIMIT 3`;
  console.log('TOP RENTOMOJO:', JSON.stringify(top));
  const notifs = await sql`SELECT id, title, body, created_at FROM notifications ORDER BY created_at DESC LIMIT 6`;
  console.log('NOTIFS:', JSON.stringify(notifs));
  const counts = await sql`SELECT (SELECT count(*) FROM verified_projects) AS vp, (SELECT count(*) FROM india_localities) AS loc, (SELECT count(*) FROM properties WHERE status='approved') AS props`;
  console.log('COUNTS:', JSON.stringify(counts));
  // City price ranges for the homepage city cards (approved properties only).
  const ranges = await sql`SELECT city, count(*) AS n, min(price) AS mn, max(price) AS mx FROM properties WHERE status='approved' GROUP BY city ORDER BY n DESC LIMIT 10`;
  console.log('CITY RANGES:', JSON.stringify(ranges));
}

main().catch((e) => { console.error('ERR', e instanceof Error ? e.message : e); process.exit(1); });
