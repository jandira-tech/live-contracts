#!/usr/bin/env node
/**
 * One-off, resumable backfill of the FTS5 index (migration 0003) for rows that
 * existed before the triggers did. Runs through wrangler so it works against the
 * local miniflare D1 and the remote database alike, in chunks small enough for
 * D1's per-statement limits. Re-running is safe: it only indexes missing ids.
 *
 *   pnpm db:fts-backfill            # local
 *   pnpm db:fts-backfill --remote
 *   pnpm db:fts-backfill --remote --env staging
 */
import { spawnSync } from 'node:child_process';

import { WRANGLER_BIN } from './wrangler.ts';

const args = process.argv.slice(2);
const remote = args.includes('--remote');
const envIdx = args.indexOf('--env');
const env = envIdx >= 0 ? args[envIdx + 1] : undefined;
const CHUNK = Number(process.env.FTS_CHUNK ?? 250);
const DB = env === 'staging' ? 'sec-ex10-staging' : 'sec-ex10';

const SQL = `INSERT INTO exhibits_fts(id, description, markdown)
  SELECT e.id, coalesce(e.description, ''), coalesce(e.markdown, '')
  FROM exhibits e WHERE NOT EXISTS (SELECT 1 FROM exhibits_fts f WHERE f.id = e.id)
  ORDER BY e.id LIMIT ${CHUNK}`;

type D1Result = { results?: Record<string, unknown>[] };

function exec(sql: string): D1Result[] {
  const cmd = [WRANGLER_BIN, 'd1', 'execute', DB, remote ? '--remote' : '--local', '--json', '--command', sql];
  if (env) cmd.push('--env', env);
  const proc = spawnSync(process.execPath, cmd, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (proc.error) throw proc.error;
  const out = proc.stdout;
  const err = proc.stderr;
  if (proc.status !== 0) throw new Error(err || out);
  return JSON.parse(out.slice(out.indexOf('[')));
}

// Progress is measured as the number of exhibits still missing from the index,
// not from `meta.changes` (local `wrangler --json` omits it) and not from the
// total FTS row count (concurrent trigger writes would skew that and end or
// extend the loop wrongly). Stop when nothing is missing; fail if a chunk
// makes no progress instead of spinning.
const MISSING = `SELECT count(*) AS n FROM exhibits e
  WHERE NOT EXISTS (SELECT 1 FROM exhibits_fts f WHERE f.id = e.id)`;

function missingRows(): number {
  const n = Number(exec(MISSING)[0]?.results?.[0]?.n);
  if (!Number.isFinite(n)) throw new Error('could not count exhibits missing from exhibits_fts');
  return n;
}

let missing = missingRows();
const start = missing;
console.log(`missing ${missing}`);
while (missing > 0) {
  exec(SQL);
  const next = missingRows();
  if (next >= missing) throw new Error(`no progress: ${next} exhibits still missing from exhibits_fts`);
  console.log(`indexed ${missing - next}, missing ${next}`);
  missing = next;
}
console.log(`done: ${start} exhibits were missing, 0 remain`);
