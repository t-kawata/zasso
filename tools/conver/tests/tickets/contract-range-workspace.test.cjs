'use strict';

// @verifies C007 @verifies C008
/**
 * PX-533 — whole-workspace range normalization shape and command/oracle alignment.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  normalizeContractRange,
} = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');

const V5_BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 15,
  testUnit: 96,
  testIntegration: 6,
  modules: 4,
  contractCount: 16,
});
const V5_COMPONENTS = Object.freeze([
  'operations', 'sequenceSteps', 'ownedContracts', 'files',
  'testUnit', 'testIntegration', 'modules', 'contractCount',
]);

// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function packagesFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px533-workspace-'));
  const packages = [];
  for (const [name, specs] of [
    ['alpha', [[6, 'reviewed'], [4, 'todo'], [4, 'todo']]],
    ['beta', [[3, 'todo'], [26, 'todo'], [5, 'todo']]],
    ['gamma', [[8, 'todo'], [8, 'todo'], [9, 'todo']]],
  ]) {
    const dir = path.join(root, 'crates', name);
    fs.mkdirSync(dir, { recursive: true });
    const tickets = specs.map(([contracts, status], index) => ({
      id: index + 1,
      phaseId: 0,
      status,
      title: `${name}-${index + 1}`,
      contracts: Array.from({ length: contracts }, (_, i) => ({ id: `C${name}${index}-${i}`, precondition: 'p', postcondition: 'q', invariant: 'r' })),
      testUnit: [`UT:${name}:${index}`],
      testIntegration: [],
      nodeIds: [],
      default_files: [],
    }));
    fs.writeFileSync(path.join(dir, 'Tickets.json'), JSON.stringify({ phases: [{ id: 0, name: 'P0', tickets }] }, null, 2) + '\n');
    packages.push({ name, dir });
  }
  return { root, packages };
}

test('C007: all mergeable workspace tickets end in 8..16 with trailing remainder only and non-todo fixed', () => {
  const { root, packages } = packagesFixture();
  try {
    for (const pkg of packages) {
      const document = JSON.parse(fs.readFileSync(path.join(pkg.dir, 'Tickets.json'), 'utf8'));
      const beforeNonTodo = JSON.stringify(document.phases[0].tickets.filter((t) => t.status !== 'todo'));
      const result = normalizeContractRange(document, {
        minContracts: 8,
        maxContracts: 16,
        mergeStatusPolicy: 'todo',
        budget: V5_BUDGET,
        components: V5_COMPONENTS,
      });
      const tickets = result.document.phases[0].tickets;
      const todo = tickets.filter((t) => t.status === 'todo');
      todo.forEach((ticket, index) => {
        assert.ok(ticket.contracts.length <= 16, `${pkg.name}/${ticket.id}`);
        if (index < todo.length - 1) assert.ok(ticket.contracts.length >= 8, `${pkg.name}/${ticket.id}`);
      });
      assert.equal(JSON.stringify(tickets.filter((t) => t.status !== 'todo')), beforeNonTodo);
      assert.equal(result.conservation.ok, true);
      const second = normalizeContractRange(result.document, {
        minContracts: 8,
        maxContracts: 16,
        mergeStatusPolicy: 'todo',
        budget: V5_BUDGET,
        components: V5_COMPONENTS,
      });
      assert.equal(second.document.phases[0].tickets.length, tickets.length);
      assert.equal(second.conservation.ok, true);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('C008: condense documentation states inclusive 32..64, trailing remainder, and lossless split', () => {
  for (const name of ['condense-tickets.md', 'condense-workspace.md']) {
    const text = fs.readFileSync(path.resolve(__dirname, '../../.claude/commands', name), 'utf8');
    assert.match(text, /32\s*(?:to|~|-)\s*64/i);
    assert.match(text, /trailing remainder/i);
    assert.match(text, /lossless/i);
    assert.match(text, /NO_CHANGE/);
  }
});

test('C007: 32..64 workspace range normalizes todo runs and keeps locked tickets fixed', () => {
  const { root, packages } = packagesFixture();
  const budget = { ...V5_BUDGET, testUnit: 384, contractCount: 64 };
  try {
    for (const pkg of packages) {
      const document = JSON.parse(fs.readFileSync(path.join(pkg.dir, 'Tickets.json'), 'utf8'));
      const beforeNonTodo = JSON.stringify(document.phases[0].tickets.filter((t) => t.status !== 'todo'));
      const result = normalizeContractRange(document, {
        minContracts: 32,
        maxContracts: 64,
        mergeStatusPolicy: 'todo',
        budget,
        components: V5_COMPONENTS,
      });
      const tickets = result.document.phases[0].tickets;
      const todo = tickets.filter((t) => t.status === 'todo');
      todo.forEach((ticket, index) => {
        assert.ok(ticket.contracts.length <= 64, `${pkg.name}/${ticket.id}`);
        if (index < todo.length - 1) assert.ok(ticket.contracts.length >= 32, `${pkg.name}/${ticket.id}`);
      });
      assert.equal(JSON.stringify(tickets.filter((t) => t.status !== 'todo')), beforeNonTodo);
      assert.equal(result.conservation.ok, true);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
