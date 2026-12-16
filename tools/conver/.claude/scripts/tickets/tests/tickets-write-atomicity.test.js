// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// @verifies C001 — JS atomic Tickets.json writer regression gate
// @verifies C002 — every Tickets.json writer routes through the atomic helper
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ticketsDirectory = path.resolve(__dirname, '..');
const packageRoot = path.resolve(__dirname, '../../../..');

const WRITER_FILES = [
  'update-ticket.js',
  'add-ticket.js',
  'delete-ticket.js',
  'add-phase.js',
  'add-px-phase.js',
  'bulk-add-tickets.js',
  'bulk-update-tickets.js',
  'bulk-delete-tickets.js',
  'enumerate-ticket-targets.js',
  'merge-formulas-to-tickets.js',
  'get-next-check-target-ticket.js',
  'create-resolving-ticket.js',
  'create-deferral-ticket.js',
  'create-crime-deferral-ticket.js',
  'restore-condensed-history.js',
  'list-phases-and-tickets.js',
];

const DIRECT_WRITE_PATTERN =
  /\bfs\.writeFileSync\s*\(\s*(rp|resolvedPath|resolvedTicketsPath|ticketsPath|filePath)\b/;

describe('Tickets.json writer atomicity', () => {
  it('every listed writer calls writeTemporaryThenRename and avoids direct writes', () => {
    for (const fileName of WRITER_FILES) {
      const source = fs.readFileSync(path.join(ticketsDirectory, fileName), 'utf8');
      assert.match(source, /writeTemporaryThenRename/, `${fileName} must import the atomic writer`);
      assert.doesNotMatch(source, DIRECT_WRITE_PATTERN, `${fileName} still writes Tickets.json directly`);
    }
  });

  it('TypeScript Tickets.json writers use writeFileAtomically', () => {
    const source = fs.readFileSync(path.join(packageRoot, 'src/tickets.ts'), 'utf8');
    assert.match(source, /writeFileAtomically/);
    assert.doesNotMatch(source, /\bwriteFileSync\s*\(\s*ticketsPath\b/);
  });
});
