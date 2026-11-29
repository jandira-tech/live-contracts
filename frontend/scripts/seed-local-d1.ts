#!/usr/bin/env node
/**
 * Seed the LOCAL miniflare D1 that `astro dev` actually reads (the Cloudflare
 * adapter binds `DB` to .wrangler/state, not to a better-sqlite3 file). Applies
 * every migration, then inserts a few rows so each page renders on a fresh clone.
 *
 *   pnpm db:setup
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { WRANGLER_BIN } from './wrangler.ts';

const dir = join(import.meta.dirname, '../migrations');
function wrangler(...a: string[]): void {
  const p = spawnSync(process.execPath, [WRANGLER_BIN, 'd1', 'execute', 'sec-ex10', '--local', ...a], {
    stdio: 'inherit',
  });
  if (p.error) throw p.error;
  if (p.status !== 0) throw new Error(`wrangler failed: ${a.join(' ')}`);
}
for (const f of readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  console.log(`migration ${f}`);
  wrangler('--file', join(dir, f));
}

// Fixture rows, in the column order of `cols` below (JSON keeps the data out of the code).
const rows = JSON.parse(readFileSync(join(import.meta.dirname, 'seed-rows.json'), 'utf8')) as unknown[][];
const esc = (v: unknown) =>
  v == null ? 'NULL' : `'${(typeof v === 'string' ? v : JSON.stringify(v)).replace(/'/g, "''")}'`;
const cols =
  'id,accession,cik,form_type,doc_type,filename,description,filing_url,found_at,filed_at,markdown_status,filing_metadata,image_urls,markdown';
const sql = rows
  .map((r) => {
    const v = [...r.slice(0, 11), JSON.stringify(r[11]), JSON.stringify(r[12]), r[13]];
    return `INSERT OR REPLACE INTO exhibits (${cols}) VALUES (${v.map(esc).join(',')});`;
  })
  .join('\n');
const tmp = mkdtempSync(join(tmpdir(), 'live-contracts-seed-'));
try {
  const file = join(tmp, 'seed.sql');
  writeFileSync(file, sql);
  wrangler('--file', file);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`seeded ${rows.length} exhibits into the local D1`);
