/**
 * Guard the ws security floor (Dependabot alerts #48–#51, GHSA fixes in 8.23.2
 * and 8.23.4). miniflare pins ws exactly, so the workspace override is what
 * actually lifts the resolved version. A lockfile-only bump can be rewritten
 * back on the next install if the override still stops at 8.23.0.
 *
 * Usage: node test/ws-override.mjs
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FLOOR = [8, 23, 4];
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const workspace = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
const lockfile = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');

let failures = 0;
function assert(cond, msg) {
  if (cond) console.log(`✓ ${msg}`);
  else {
    failures += 1;
    console.error(`✗ ${msg}`);
  }
}

function parseVersion(v) {
  const m = String(v).trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function gte(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return true;
}

function cmpLabel(v) {
  return v ? v.join('.') : '(unparsed)';
}

// Workspace override: the selector must cover every 8.x below 8.23.4, and the
// replacement must be at least 8.23.4.
const overrideMatch = workspace.match(/["']ws@>=8 <(\d+\.\d+\.\d+)["']:\s*\^?(\d+\.\d+\.\d+)/);
assert(Boolean(overrideMatch), 'pnpm-workspace.yaml overrides ws@>=8 <floor');
if (overrideMatch) {
  const ceiling = parseVersion(overrideMatch[1]);
  const target = parseVersion(overrideMatch[2]);
  assert(
    ceiling && gte(ceiling, FLOOR),
    `workspace override ceiling ${overrideMatch[1]} is at least 8.23.4`,
  );
  assert(
    target && gte(target, FLOOR),
    `workspace override target ${overrideMatch[2]} is at least 8.23.4`,
  );
}

assert(
  !/["']ws@>=8 <8\.23\.[0-3]["']/.test(workspace),
  'workspace override does not stop below 8.23.4',
);

const lockOverride = lockfile.match(/^\s+ws@>=8 <(\d+\.\d+\.\d+):\s*\^?(\d+\.\d+\.\d+)\s*$/m);
assert(Boolean(lockOverride), 'pnpm-lock.yaml records the ws override');
if (lockOverride) {
  const ceiling = parseVersion(lockOverride[1]);
  const target = parseVersion(lockOverride[2]);
  assert(
    ceiling && gte(ceiling, FLOOR) && target && gte(target, FLOOR),
    `lockfile override lifts ws to ${lockOverride[2]} (ceiling ${lockOverride[1]})`,
  );
}

const resolved = [...lockfile.matchAll(/^\s{2}ws@(\d+\.\d+\.\d+):/gm)].map((m) => m[1]);
assert(resolved.length > 0, 'lockfile resolves at least one ws package');
for (const version of resolved) {
  const parsed = parseVersion(version);
  assert(parsed && gte(parsed, FLOOR), `lockfile ws@${version} is at least 8.23.4`);
}
assert(!resolved.includes('8.23.1'), 'lockfile does not resolve the vulnerable ws@8.23.1');

const installedPkg = join(root, 'node_modules/ws/package.json');
if (existsSync(installedPkg)) {
  const installed = parseVersion(JSON.parse(readFileSync(installedPkg, 'utf8')).version);
  assert(installed && gte(installed, FLOOR), `installed ws ${cmpLabel(installed)} is at least 8.23.4`);
} else {
  const pnpmDir = join(root, 'node_modules/.pnpm');
  if (existsSync(pnpmDir)) {
    const dirs = readdirSync(pnpmDir).filter((n) => n.startsWith('ws@'));
    assert(dirs.length > 0, 'node_modules/.pnpm contains an installed ws package');
    for (const dir of dirs) {
      const version = dir.slice(3).split('_')[0];
      const parsed = parseVersion(version);
      assert(parsed && gte(parsed, FLOOR), `installed ${dir} is at least 8.23.4`);
    }
  } else {
    assert(false, 'ws is installed (run pnpm install before this guard)');
  }
}

if (failures) {
  console.error(`\n${failures} ws override check(s) failed`);
  process.exit(1);
}
console.log('\nws override floor holds at 8.23.4');
