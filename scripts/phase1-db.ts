// Phase 1 DB work (3 Dec 2026). Run: `npx tsx scripts/phase1-db.ts`
//  1. Adds settings.rentomojo_affiliate_template (A6a) — idempotent.
//  2. Deletes the 4 seeded demo notifications n1–n4 (A6d) — bulk-seeded
//     29 Nov 2026, they reference demo data deleted in the 30 Nov cleanup
//     (Casa Palmera booking BF-ST-8842, iPhone offer). Real broadcasts
//     are never touched: only these four seed ids are removed.
// Never prints the connection string.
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

async function main() {
  const env = { ...loadEnvFile(path.resolve(process.cwd(), '.env.local')), ...process.env };
  const url = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
  if (!url) throw new Error('No DATABASE_URL in .env.local');
  const sql = neon(url);

  await sql`ALTER TABLE settings ADD COLUMN IF NOT EXISTS rentomojo_affiliate_template TEXT`;
  console.log('settings.rentomojo_affiliate_template: OK');

  const deleted = await sql`DELETE FROM notifications WHERE id IN ('n1', 'n2', 'n3', 'n4') RETURNING id`;
  console.log('demo notifications removed:', deleted.map((r) => String(r.id)).join(', ') || 'none (already gone)');

  const left = await sql`SELECT count(*)::int AS n FROM notifications`;
  console.log('notifications remaining:', Number(left[0].n));
  const col = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'rentomojo_affiliate_template'`;
  console.log('column present:', col.length === 1);
}

main().catch((e) => { console.error('ERR', e instanceof Error ? e.message : e); process.exit(1); });
