'use strict';

// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
/**
 * A condensed ticket can exceed the 1 MB execFileSync default when a script reads
 * it through get-ticket.js. The read must be bounded but generous, so the script
 * reports or writes instead of dying with ENOBUFS.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPTS_DIR = path.resolve(__dirname, '../../.claude/scripts/tickets');
const OVERSIZED_TITLE = 'x'.repeat(1_200_000);

/** One ticket whose serialized form exceeds the 1 MB child default. */
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
function oversizedTicket() {
  return {
    id: 1,
    phaseId: -1,
    status: 'todo',
    title: OVERSIZED_TITLE,
    background: 'goal',
    scope: ['change'],
    invariants: 'invariant',
    testUnit: ['UT: behaviour'],
    testIntegration: [],
    testExceptions: [],
    acceptanceCriteria: ['happy'],
    investigation: 'evidence',
    boyScoutPlan: 'plan',
    instrumentation: 'none',
    notes: 'notes',
  };
}

/** Run one script in its own temp workspace with a >1 MB ticket. */
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
function runAgainstOversizedTicket(scriptName) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px491-context-'));
  try {
    const ticketsPath = path.join(root, 'Tickets.json');
    fs.writeFileSync(
      ticketsPath,
      JSON.stringify({
        round: 1,
        title: 'test',
        metadata: { source: 'test', generatedAt: '2026-12-08' },
        phases: [{ id: -1, name: '[X] Test', tickets: [oversizedTicket()] }],
      }),
    );
    const result = spawnSync(
      process.execPath,
      [path.join(SCRIPTS_DIR, scriptName), ticketsPath, 'PX-1'],
      { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    return { result, root };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('C002: the density check reads a >1 MB ticket instead of aborting with ENOBUFS', () => {
  const { result } = runAgainstOversizedTicket('check-field-density.js');
  const output = JSON.parse(result.stdout.trim());
  assert.equal(result.status, 0);
  assert.equal(output.ok, true);
  assert.ok(!String(result.stderr).includes('ENOBUFS'));
});

test('C002: template insertion reads and writes a >1 MB ticket', () => {
  const { result } = runAgainstOversizedTicket('insert-field-template.js');
  const output = JSON.parse(result.stdout.trim());
  assert.equal(result.status, 0);
  assert.equal(output.ok, true);
  assert.ok(!String(result.stderr).includes('ENOBUFS'));
});

test('C002: the stub sweep reads a >1 MB ticket', () => {
  const { result } = runAgainstOversizedTicket('list-remaining-stubs.js');
  assert.ok([0, 1].includes(result.status), `normal exit family, got ${result.status}`);
  assert.ok(result.stdout.trim().length > 0, 'the sweep must produce its report');
  assert.ok(!String(result.stdout).includes('Failed to get ticket'));
  assert.ok(!String(result.stderr).includes('ENOBUFS'));
});
