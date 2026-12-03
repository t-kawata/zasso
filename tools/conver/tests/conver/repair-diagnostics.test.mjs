// repair-diagnostics.test.mjs — every gate failure carries the five fields, and
// the conver command set keeps only invocation-contract stops.
//
// C002: the diagnostic block. C006: the command document boundary. C007: the
// gate script output.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMANDS = join(ROOT, '.claude', 'commands');

// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function assertDiagnostic(output, code) {
  assert.match(output, new RegExp(`^\\[ERROR\\] ${code}`, 'm'));
  assert.match(output, /^Problem:/m);
  assert.match(output, /^Cause:/m);
  assert.match(output, /^Why:/m);
  assert.match(output, /^Remedy:/m);
  assert.match(output, /^Recheck:/m);
}

test('C007: verify-ticket-closure prints the five fields for a missing ticket set', () => {
  const directory = mkdtempSync(join(tmpdir(), 'px484-gate-'));
  try {
    const graphPath = join(directory, 'RFC-GRAPH.json');
    writeFileSync(graphPath, '{}');
    const result = spawnSync('node', [
      join(ROOT, '.claude', 'scripts', 'tickets', 'verify-ticket-closure.js'),
      `--tickets=${join(directory, 'Tickets.json')}`,
      `--graph=${graphPath}`,
    ], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assertDiagnostic(result.stdout, 'MISSING_TICKETS');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('C007: verify-chain prints the five fields for missing layers', () => {
  const directory = mkdtempSync(join(tmpdir(), 'px484-chain-'));
  try {
    const result = spawnSync('node', [
      join(ROOT, '.claude', 'scripts', 'sequences-slice', 'verify-chain.mjs'),
      `--package=${directory}`,
    ], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assertDiagnostic(result.stdout, 'MISSING_LAYER');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('C006: the command set keeps entry-gate and invocation-contract stops', () => {
  const makeTicket = readFileSync(join(COMMANDS, 'make-ticket.md'), 'utf8');
  const planTicket = readFileSync(join(COMMANDS, 'plan-ticket.md'), 'utf8');
  const reviewTicket = readFileSync(join(COMMANDS, 'review-ticket.md'), 'utf8');
  const startTicket = readFileSync(join(COMMANDS, 'start-ticket.md'), 'utf8');
  const split = readFileSync(join(COMMANDS, 'split-to-tickets.md'), 'utf8');

  assert.doesNotMatch(makeTicket, /is interrupted\.` Stop\./);
  assert.match(planTicket, /does not exist, so \/plan-ticket is interrupted\.`; stop/);
  assert.match(reviewTicket, /does not exist, so \/review-ticket is interrupted/);
  assert.match(reviewTicket, /exit 1 → stop/);
  assert.match(startTicket, /exit 1 → stop/);
  assert.match(startTicket, /run `\/plan-ticket \$ARGUMENT_LINE`/);
  assert.doesNotMatch(split, /interrupt split/i);
  assert.match(split, /repair the named cause/);

  // The invocation-contract stops remain: a bad argument still stops.
  assert.match(planTicket, /missing, numeric-only, or other format → error; stop/);
  assert.match(split, /UNEXPECTED_ARGUMENT/);
});
