/**
 * Guard the production smoke helper that reads the first search-result id.
 * Exhibit ids are UUIDv7 strings; a digits-only data-id pattern reports empty
 * ids and fails AC 3.3 even when pagination is correct.
 *
 * Usage: node test/smoke-prod-ids.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const smoke = readFileSync(join(here, 'smoke-prod.sh'), 'utf8');

let failures = 0;
function assert(cond, msg) {
  if (cond) console.log(`✓ ${msg}`);
  else {
    failures += 1;
    console.error(`✗ ${msg}`);
  }
}

const firstidLine = smoke.split('\n').find((line) => line.startsWith('firstid()'));
assert(Boolean(firstidLine), 'smoke-prod.sh defines firstid()');

const patternMatch = firstidLine?.match(/grep -o -m1 '([^']+)'/);
assert(Boolean(patternMatch), 'firstid() greps a single data-id pattern');

const pattern = patternMatch ? new RegExp(patternMatch[1]) : null;
const uuidCard = '<article class="sl-doc" data-id="01a2ce39-1394-757d-9592-d92301997991">';
const nextCard = '<article class="sl-doc" data-id="01a2ce38-cab6-7a84-abd4-76b094990f34">';
const legacyCard = '<article class="sl-doc" data-id="19554">';

assert(pattern?.test(uuidCard), 'firstid() matches a UUIDv7 data-id');
assert(pattern?.test(legacyCard), 'firstid() still matches a numeric data-id');
assert(
  uuidCard.match(pattern ?? /$^/)?.[0] !== nextCard.match(pattern ?? /$/)?.[0],
  'firstid() distinguishes two different result ids',
);
assert(
  !/data-id="\[0-9\]\*"/.test(smoke),
  'smoke-prod.sh does not require numeric-only data-id values',
);

if (failures) {
  console.error(`\n${failures} smoke-prod id check(s) failed`);
  process.exit(1);
}
console.log('\nsmoke-prod firstid() accepts UUID exhibit ids');
