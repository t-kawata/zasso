// @verifies C007
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const start = readme.indexOf('- ICOD (title-bar token/cost readout)');
const end = readme.indexOf('\n## ', start);
const icodSection = start === -1 ? '' : readme.slice(start, end === -1 ? undefined : end);

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
test('C007 README ICOD section documents ledger v2, conversion on read and RATE', () => {
  assert.match(icodSection, /conver-usage-ledger-v2/);
  assert.match(icodSection, /RATE/);
  assert.match(icodSection, /earlier schema/i);
  assert.equal(/conver-usage-ledger-v1/.test(icodSection), false);
});
