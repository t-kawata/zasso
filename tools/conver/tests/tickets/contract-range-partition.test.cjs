'use strict';

// @verifies C001 @verifies C006
/**
 * PX-533 — inclusive 8..16 contract-range partition and version 5 budget.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  parseWorkBudget,
  analyzeTicketWorkload,
  CALIBRATED_WORKLOAD_COMPONENTS,
} = require('../../.claude/scripts/tickets/lib/ticket-workload.js');
const {
  minimumContiguousPartition,
  condensePlan,
  partitionDigest,
} = require('../../.claude/scripts/tickets/lib/ticket-partition.js');
const { normalizeContractRange } = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');

const V5_DOCUMENT = Object.freeze({
  version: 5,
  components: [...CALIBRATED_WORKLOAD_COMPONENTS],
  budget: {
    operations: 8,
    sequenceSteps: 8,
    ownedContracts: 4,
    files: 15,
    testUnit: 96,
    testIntegration: 6,
    modules: 4,
    contractCount: 16,
  },
  provenance: 'fixture v5',
  partitionPolicy: 'contiguous-contract-range',
  minContracts: 8,
  maxContracts: 16,
  splitReasons: ['budget', 'ownership-boundary'],
});

const V5_32_64_DOCUMENT = Object.freeze({
  ...V5_DOCUMENT,
  budget: { ...V5_DOCUMENT.budget, testUnit: 384, contractCount: 64 },
  minContracts: 32,
  maxContracts: 64,
});

// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function ticket(id, contractCount, overrides = {}) {
  return {
    id,
    phaseId: 0,
    status: 'todo',
    title: `T${id}`,
    nodeIds: [],
    default_files: [],
    contracts: Array.from({ length: contractCount }, (_, index) => ({
      id: `C${id}-${index}`,
      precondition: 'p',
      postcondition: 'q',
      invariant: 'r',
    })),
    testUnit: [`UT ${id}`],
    testIntegration: [],
    ...overrides,
  };
}

test('C001: version 5 parse exposes inclusive minContracts 8 and maxContracts 16', () => {
  const parsed = parseWorkBudget(V5_DOCUMENT);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.policy, 'contiguous-contract-range');
  assert.equal(parsed.minContracts, 8);
  assert.equal(parsed.maxContracts, 16);
  assert.equal(parsed.budget.contractCount, 16);
  assert.equal(parsed.budget.testUnit, 96);
});

test('C001: bounded partition merges into 8..16 and leaves only a trailing remainder below 8', () => {
  const parsed = parseWorkBudget(V5_DOCUMENT);
  const tickets = [5, 4, 5, 5, 4, 4, 6, 8, 4, 4, 3, 6, 6, 8, 7, 8, 6, 6, 7, 8, 7, 8, 6, 8, 1]
    .map((count, index) => ticket(index + 1, count));
  const plan = minimumContiguousPartition(tickets, {}, parsed.budget, {
    components: parsed.components,
    mergeStatusPolicy: 'todo',
    minContracts: 8,
    maxContracts: 16,
  });

  assert.equal(plan.feasible, true);
  assert.ok(plan.count <= tickets.length);
  plan.groups.forEach((group, index) => {
    assert.ok(group.workload.contractCount <= 16);
    if (index < plan.groups.length - 1) assert.ok(group.workload.contractCount >= 8);
  });
  const last = plan.groups[plan.groups.length - 1];
  assert.ok(last.workload.contractCount <= 16);
});

test('C001: non-todo locked tickets remain singleton barriers outside the range requirement', () => {
  const parsed = parseWorkBudget(V5_DOCUMENT);
  const tickets = [
    ticket(1, 3, { status: 'reviewed' }),
    ticket(2, 4),
    ticket(3, 4),
    ticket(4, 3, { status: 'planned' }),
  ];
  const plan = minimumContiguousPartition(tickets, {}, parsed.budget, {
    components: parsed.components,
    mergeStatusPolicy: 'todo',
    minContracts: 8,
    maxContracts: 16,
  });
  const survivorGroups = plan.groups.filter((group) => !group.locked);
  assert.equal(plan.groups.filter((group) => group.locked).length, 2);
  for (const group of survivorGroups) {
    assert.equal(group.members.length, 2);
    assert.equal(group.workload.contractCount, 8);
  }
});

test('C001: condensePlan is deterministic and reports before/after', () => {
  const parsed = parseWorkBudget(V5_DOCUMENT);
  const phase = { id: 0, tickets: [ticket(1, 8), ticket(2, 8), ticket(3, 8)] };
  const options = {
    components: parsed.components,
    mergeStatusPolicy: 'todo',
    minContracts: 8,
    maxContracts: 16,
  };
  const first = condensePlan(phase, {}, parsed.budget, options);
  const second = condensePlan(phase, {}, parsed.budget, options);
  assert.equal(first.before, 3);
  assert.equal(first.after, 2);
  assert.equal(partitionDigest(first), partitionDigest(second));
  assert.equal(first.tickets.length, 2);
});

test('C006: versions 1 through 4 keep their old policy and reject invalid v5 bounds', () => {
  const v4 = parseWorkBudget({
    version: 4,
    components: [...CALIBRATED_WORKLOAD_COMPONENTS],
    budget: { ...V5_DOCUMENT.budget, contractCount: 8, testUnit: 24 },
    provenance: 'fixture v4',
    partitionPolicy: 'contiguous-minimum',
  });
  assert.equal(v4.valid, true);
  assert.equal(v4.policy, 'contiguous-minimum');
  assert.equal(v4.minContracts, null);
  assert.equal(v4.maxContracts, null);

  const shipped = JSON.parse(fs.readFileSync(
    path.resolve(__dirname, '../../.claude/scripts/tickets/ticket-work-budget.json'),
    'utf8',
  ));
  const parsedShipped = parseWorkBudget(shipped);
  assert.equal(parsedShipped.valid, true);
  assert.equal(shipped.version, 5);
  assert.equal(parsedShipped.minContracts, 32);
  assert.equal(parsedShipped.maxContracts, 64);
  assert.equal(parsedShipped.budget.contractCount, 64);
  assert.equal(parsedShipped.budget.testUnit, 384);

  const invalid = parseWorkBudget({ ...V5_32_64_DOCUMENT, minContracts: 65 });
  assert.equal(invalid.valid, false);
});

test('C001: 32..64 partition leaves short todo runs isolated by locked barriers as trailing remainders', () => {
  const parsed = parseWorkBudget(V5_32_64_DOCUMENT);
  const tickets = [
    ticket(1, 20, { splitReason: 'budget', default_files: ['a.rs'] }),
    ticket(2, 10, { status: 'reviewed', default_files: ['b.rs'] }),
    ticket(3, 20, { splitReason: 'budget', default_files: ['c.rs'] }),
  ];
  const plan = minimumContiguousPartition(tickets, {}, parsed.budget, {
    components: parsed.components,
    mergeStatusPolicy: 'todo',
    minContracts: 32,
    maxContracts: 64,
  });
  assert.equal(plan.feasible, true);
  assert.deepEqual(plan.groups.map((group) => group.workload.contractCount), [20, 10, 20]);
  assert.equal(plan.groups[1].locked, true);

  const phase = { id: 0, tickets };
  const analysis = analyzeTicketWorkload(phase, parsed.budget, {}, {
    policy: 'contiguous-contract-range',
    components: parsed.components,
    mergeStatusPolicy: 'todo',
    minContracts: 32,
    maxContracts: 64,
  });
  assert.equal(analysis.findings.some((finding) => finding.code === 'TICKET_CONTRACT_RANGE_INVALID'), false);

  const normalized = normalizeContractRange(
    { phases: [phase] },
    {
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      budget: parsed.budget,
      components: parsed.components,
    },
  );
  assert.equal(normalized.changed, false);
  assert.deepEqual(normalized.document.phases[0].tickets.map((entry) => entry.contracts.length), [20, 10, 20]);
});

test('C001: 32..64 partition merges four 8-contract todo tickets into one 32-contract ticket', () => {
  const parsed = parseWorkBudget(V5_32_64_DOCUMENT);
  const tickets = [1, 2, 3, 4].map((id) => ticket(id, 8));
  const plan = minimumContiguousPartition(tickets, {}, parsed.budget, {
    components: parsed.components,
    mergeStatusPolicy: 'todo',
    minContracts: 32,
    maxContracts: 64,
  });
  assert.equal(plan.count, 1);
  assert.equal(plan.groups[0].workload.contractCount, 32);
});
