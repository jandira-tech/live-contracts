/**
 * Absolute path of the project's own wrangler CLI. The scripts run it with
 * `process.execPath` instead of resolving `pnpm` or `wrangler` through PATH, so a
 * binary planted earlier on PATH cannot be picked up (Sonar S4036).
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const pkgPath = require.resolve('wrangler/package.json');
const pkg = require(pkgPath) as { bin: Record<string, string> };

/** Run as `spawnSync(process.execPath, [WRANGLER_BIN, ...args])`. */
export const WRANGLER_BIN = join(dirname(pkgPath), pkg.bin.wrangler);
