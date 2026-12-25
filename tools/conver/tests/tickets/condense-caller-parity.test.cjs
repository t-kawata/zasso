'use strict';

/**
 * PX-534 C008 — every condensation entry point is catalogued and generic.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const SCRIPT_INVENTORY = Object.freeze([
  '.claude/scripts/amend-rfc-up/apply.js',
  '.claude/scripts/conver/assist/lib/cycle-repair.mjs',
  '.claude/scripts/conver/conver.js',
  '.claude/scripts/drill-rfc-down/split-step.js',
  '.claude/scripts/rfc-graph/phasify-omissions.js',
  '.claude/scripts/tickets/apply-omission-findings.js',
  '.claude/scripts/tickets/check-ticket-set.js',
  '.claude/scripts/tickets/condense-tickets.js',
  '.claude/scripts/tickets/consolidate-phase-tickets.js',
  '.claude/scripts/tickets/lib/condense-after-write.js',
  '.claude/scripts/tickets/lib/omission-plan-gate.js',
  '.claude/scripts/tickets/lib/owner-metadata-refresh.js',
  '.claude/scripts/tickets/lib/ticket-contract-range.js',
  '.claude/scripts/tickets/lib/ticket-partition.js',
  '.claude/scripts/tickets/lib/ticket-workload.js',
  '.claude/scripts/tickets/lib/ticket-derived-repair.js',
  '.claude/scripts/tickets/repair-ticket-derived-state.js',
  '.claude/scripts/spec-formula/refresh-ledger-digests.mjs',
  '.claude/scripts/spec-formula/refresh-ledger-digests.js',
]);
const COMMAND_INVENTORY = Object.freeze([
  '.claude/commands/amend-rfc-up.md',
  '.claude/commands/condense-tickets.md',
  '.claude/commands/condense-workspace.md',
  '.claude/commands/drill-rfc-down.md',
  '.claude/commands/find-omissions.md',
  '.claude/commands/split-to-tickets.md',
]);
const ENTRY_PATTERN = /condense-tickets\.js|condenseAfterWrite|condenseAfterMerge|condensePlan\s*\(|minimumContiguousPartition\s*\(|normalizeContractRange\s*\(|condense-rebase\.js|repairTicketDerivedState|refreshLedgerDigests/;

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function walk(directory, predicate, output = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full, predicate, output);
    else if (predicate(full)) output.push(full);
  }
  return output;
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function relative(file) {
  return path.relative(REPO_ROOT, file).split(path.sep).join('/');
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function scanScriptCallers() {
  const files = walk(
    path.join(REPO_ROOT, '.claude', 'scripts'),
    (file) => !file.includes(`${path.sep}tests${path.sep}`)
      && !/\.test\.(js|cjs|mjs)$/.test(file)
      && /\.(js|cjs|mjs)$/.test(file),
  );
  return files
    .filter((file) => ENTRY_PATTERN.test(fs.readFileSync(file, 'utf8')))
    .map(relative)
    .sort();
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function scanCommandCallers() {
  return walk(path.join(REPO_ROOT, '.claude', 'commands'), (file) => file.endsWith('.md'))
    .filter((file) => ENTRY_PATTERN.test(fs.readFileSync(file, 'utf8')))
    .map(relative)
    .sort();
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('C008: every condensation caller is listed in the static inventory', () => {
  assert.deepEqual(scanScriptCallers().filter((file) => !SCRIPT_INVENTORY.includes(file)), []);
  assert.deepEqual(scanCommandCallers().filter((file) => !COMMAND_INVENTORY.includes(file)), []);
  for (const file of SCRIPT_INVENTORY) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, file)), true, file);
  }
  for (const file of COMMAND_INVENTORY) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, file)), true, file);
  }
});

test('C008: production callers contain no workspace-specific branch names', () => {
  const names = /\b(gaia|crystal|doors|rtx|loom|p2pbx|lowma)\b/;
  for (const file of SCRIPT_INVENTORY) {
    if (file === '.claude/scripts/conver/conver.js') continue; // bundled upstream CLI text, not a condense branch.
    const code = stripComments(fs.readFileSync(path.join(REPO_ROOT, file), 'utf8'));
    assert.equal(names.test(code), false, file);
  }
});

test('C008: condense command docs describe the same 32..64, excluded-phase and repair semantics', () => {
  for (const file of ['.claude/commands/condense-tickets.md', '.claude/commands/condense-workspace.md']) {
    const text = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
    assert.match(text, /32\s*(?:to|~|-|\.\.)\s*64/i, file);
    assert.match(text, /excludedPhases|excluded phase|excluded PX/i, file);
    assert.match(text, /derived|repair/i, file);
  }
});
