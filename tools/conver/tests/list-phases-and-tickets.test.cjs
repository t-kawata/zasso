// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
/**
 * list-phases-and-tickets.test.cjs — Tests for list-phases-and-tickets.js
 *
 * Verifies:
 * 1. resolveCheckbox renders '[R<N>]' for round-aware statuses (R1, R2, R99)
 * 2. resolveCheckbox keeps existing checkbox mapping for ALLOWED statuses
 * 3. resolveCheckbox falls back to '[ ]' for unknown statuses
 * 4. Full rendering outputs '- [R1]' for a ticket with status R1
 * 5. orderPhasesPxFirst moves the PX phase (id === -1) to the front only when needed
 * 6. listing a PX-not-first document renders PX first without writing Tickets.json
 */

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  resolveCheckbox,
  renderTicketLines,
  orderPhasesPxFirst
} = require('../.claude/scripts/tickets/list-phases-and-tickets.js');

const LIST_SCRIPT = path.resolve(__dirname, '../.claude/scripts/tickets/list-phases-and-tickets.js');

// ============================================================
// Unit tests: resolveCheckbox
// ============================================================

// Round-aware status renders '[R<N>]'
assert.strictEqual(resolveCheckbox('R1'), '[R1]', 'R1 -> [R1]');
assert.strictEqual(resolveCheckbox('R2'), '[R2]', 'R2 -> [R2]');
assert.strictEqual(resolveCheckbox('R99'), '[R99]', 'R99 -> [R99]');

// Existing ALLOWED mapping preserved
assert.strictEqual(resolveCheckbox('todo'), '[ ]', 'todo -> [ ]');
assert.strictEqual(resolveCheckbox('made'), '[_]', 'made -> [_]');
assert.strictEqual(resolveCheckbox('planned'), '[|]', 'planned -> [|]');
assert.strictEqual(resolveCheckbox('done'), '[/]', 'done -> [/]');
assert.strictEqual(resolveCheckbox('reviewed'), '[x]', 'reviewed -> [x]');
assert.strictEqual(resolveCheckbox('remanded'), '[!]', 'remanded -> [!]');

// Unknown / malformed round status falls back to '[ ]'
assert.strictEqual(resolveCheckbox('R'), '[ ]', 'R -> fallback [ ]');
assert.strictEqual(resolveCheckbox('R0'), '[ ]', 'R0 -> fallback [ ]');
assert.strictEqual(resolveCheckbox('unknown'), '[ ]', 'unknown -> fallback [ ]');

// ============================================================
// Rendering test: full markdown line for an R-status ticket
// ============================================================

const lines = renderTicketLines({
  phases: [
    { id: 0, name: 'P0', tickets: [{ id: 1, phaseId: 0, status: 'R1', title: 'Ticket A' }] }
  ]
});

const renderedLine = lines.find(function(l) { return l.includes('P0-1'); });
assert.ok(renderedLine, 'P0-1 must appear in rendered output');
assert.ok(renderedLine.includes('[R1]'), 'Rendered line must show [R1], got: ' + renderedLine);
assert.strictEqual(renderedLine, '    - [R1] P0-1: Ticket A');

// ============================================================
// Unit tests: orderPhasesPxFirst
// ============================================================

function phaseIds(phases) {
  return phases.map(function (p) { return p.id; });
}

// PX in the middle -> moved to front, others keep relative order
{
  const input = [{ id: 0 }, { id: -1 }, { id: 1 }, { id: 2 }];
  const out = orderPhasesPxFirst(input);
  assert.deepStrictEqual(phaseIds(out), [-1, 0, 1, 2], 'PX moves to front');
  assert.notStrictEqual(out, input, 'reorder returns a new array');
  assert.deepStrictEqual(phaseIds(input), [0, -1, 1, 2], 'input array is not mutated');
}

// PX already first -> unchanged (same reference, no reorder)
{
  const input = [{ id: -1 }, { id: 0 }, { id: 1 }];
  assert.strictEqual(orderPhasesPxFirst(input), input, 'already first -> same reference');
}

// PX absent -> unchanged
{
  const input = [{ id: 0 }, { id: 1 }];
  assert.strictEqual(orderPhasesPxFirst(input), input, 'no PX -> same reference');
}

// Empty array -> unchanged
{
  const input = [];
  assert.strictEqual(orderPhasesPxFirst(input), input, 'empty -> same reference');
}

// Only PX -> unchanged
{
  const input = [{ id: -1 }];
  assert.strictEqual(orderPhasesPxFirst(input), input, 'only PX -> same reference');
}

// undefined / null -> unchanged
assert.strictEqual(orderPhasesPxFirst(undefined), undefined, 'undefined -> unchanged');
assert.strictEqual(orderPhasesPxFirst(null), null, 'null -> unchanged');

// ============================================================
// Listing purity: PX first on stdout, file bytes and mtime untouched
// ============================================================

function writeTempTickets(phases) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-test-'));
  const fp = path.join(dir, 'Tickets.json');
  fs.writeFileSync(fp, JSON.stringify({ phases: phases }, null, 2) + '\n', 'utf8');
  return fp;
}

function removeTempFile(fp) {
  fs.rmSync(path.dirname(fp), { recursive: true, force: true });
}

// PX in the middle -> stdout is PX first, file is never written
{
  const fp = writeTempTickets([
    { id: 0, name: 'P0', tickets: [{ id: 1, phaseId: 0, status: 'todo', title: 'zero' }] },
    { id: -1, name: 'PX', tickets: [{ id: 1, phaseId: -1, status: 'todo', title: 'independent' }] },
    { id: 1, name: 'P1', tickets: [] }
  ]);
  try {
    const beforeRaw = fs.readFileSync(fp, 'utf8');
    const beforeMtime = fs.statSync(fp).mtimeMs;
    const first = spawnSync(process.execPath, [LIST_SCRIPT, fp], { encoding: 'utf8' });
    assert.strictEqual(first.status, 0, first.stderr);
    assert.ok(first.stdout.indexOf('PX-1') < first.stdout.indexOf('P0-1'), 'stdout lists PX first');
    assert.strictEqual(fs.readFileSync(fp, 'utf8'), beforeRaw, 'file bytes unchanged');
    assert.strictEqual(fs.statSync(fp).mtimeMs, beforeMtime, 'file mtime unchanged');
    const second = spawnSync(process.execPath, [LIST_SCRIPT, fp], { encoding: 'utf8' });
    assert.strictEqual(second.status, 0, second.stderr);
    assert.strictEqual(second.stdout, first.stdout, 'repeated listing is idempotent');
    assert.strictEqual(fs.statSync(fp).mtimeMs, beforeMtime, 'repeated listing never writes');
  } finally {
    removeTempFile(fp);
  }
}
