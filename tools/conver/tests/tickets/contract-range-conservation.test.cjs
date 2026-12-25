'use strict';

// @verifies C002 @verifies C005
/**
 * PX-533 — oversized ticket contract-range split, information conservation and
 * reference-integrity audits.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeContractRange,
  auditConservedInformation,
  auditReferenceIntegrity,
} = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');
const { collectKeyTokens } = require('../../.claude/scripts/tickets/lib/ticket-identity-renumber.js');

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
function oversizedTicket(count) {
  return {
    id: 1,
    phaseId: 0,
    status: 'todo',
    title: 'Oversized',
    background: 'background prose',
    scope: ['scope item'],
    notes: 'notes prose',
    invariants: 'invariant prose',
    investigation: 'investigation prose',
    boyScoutPlan: 'boy scout prose',
    instrumentation: 'instrumentation prose',
    testUnit: ['UT: @verifies C001'],
    testIntegration: ['IT: C001'],
    testExceptions: [],
    acceptanceCriteria: ['C001 accepted'],
    nodeIds: ['N0001', 'ctr-boundary-001'],
    default_files: ['src/a.rs'],
    relatedTicketIds: [],
    prerequisites: [{ package: 'pkg-0002', kind: 'implementation', source: 'boundary:boundary-001' }],
    contracts: Array.from({ length: count }, (_, index) => ({
      id: `C${String(index + 1).padStart(3, '0')}`,
      sourceEdge: 'N0001→N0002',
      precondition: 'p',
      postcondition: 'q',
      invariant: 'r',
    })),
  };
}

test('C002: a 67-contract todo ticket splits into 8..16 chunks without losing any contract or field', () => {
  const source = oversizedTicket(67);
  const result = normalizeContractRange(
    { phases: [{ id: 0, name: 'P0', tickets: [source] }] },
    { minContracts: 8, maxContracts: 16, mergeStatusPolicy: 'todo', budget: V5_BUDGET, components: V5_COMPONENTS },
  );
  const tickets = result.document.phases[0].tickets;
  assert.ok(tickets.length >= 5);
  assert.ok(tickets.every((entry) => entry.contracts.length >= 8 && entry.contracts.length <= 16));
  const allContracts = tickets.flatMap((entry) => entry.contracts.map((contract) => contract.id));
  assert.equal(new Set(allContracts).size, 67);
  assert.equal(allContracts.length, 67);
  assert.equal(tickets.flatMap((entry) => entry.testUnit).includes('UT: @verifies C001'), true);
  assert.equal(tickets.flatMap((entry) => entry.testIntegration).includes('IT: C001'), true);
  assert.ok(tickets.some((entry) => entry.splitFrom !== undefined));
  assert.equal(result.conservation.ok, true);
});

test('C005: conservation audit detects lost test plan and prose', () => {
  const before = { phases: [{ id: 0, tickets: [oversizedTicket(10)] }] };
  const lostTest = structuredClone(before);
  lostTest.phases[0].tickets[0].testUnit = [];
  const testAudit = auditConservedInformation(before, lostTest);
  assert.equal(testAudit.ok, false);
  assert.ok(testAudit.findings.some((finding) => finding.code === 'CONDENSE_INFORMATION_LOST'));

  const lostProse = structuredClone(before);
  lostProse.phases[0].tickets[0].background = '';
  const proseAudit = auditConservedInformation(before, lostProse);
  assert.equal(proseAudit.ok, false);
  assert.ok(proseAudit.findings.some((finding) => finding.code === 'CONDENSE_INFORMATION_LOST'));

  const kept = structuredClone(before);
  assert.equal(auditConservedInformation(before, kept).ok, true);
});

test('C002/C005: reference integrity resolves split aliases and rejects dangling ticket references', () => {
  const source = oversizedTicket(17);
  const result = normalizeContractRange(
    { phases: [{ id: 0, name: 'P0', tickets: [source, {
      id: 2,
      phaseId: 0,
      status: 'todo',
      contracts: [],
      testUnit: ['UT neighbor'],
      testIntegration: [],
      prerequisites: [{ ticket: 'P0-1', kind: 'implementation', source: 'edge' }],
    }] }] },
    { minContracts: 8, maxContracts: 16, mergeStatusPolicy: 'todo', budget: V5_BUDGET, components: V5_COMPONENTS },
  );
  assert.equal(result.referenceAudit.ok, true);
  const document = result.document;
  const liveKeys = new Set(document.phases.flatMap((phase) => (
    phase.tickets.map((ticket) => `P${phase.id}-${ticket.id}`)
  )));
  for (const token of collectKeyTokens(document.phases, '$.phases', [], false)) {
    const split = document.identity?.splitAliases?.[token.key];
    const alias = document.identity?.aliases?.[`${token.key}@g${document.identity?.generation ?? 0}`];
    assert.ok(liveKeys.has(token.key)
      || Array.isArray(split) && split.every((key) => liveKeys.has(key))
      || typeof alias === 'string' && liveKeys.has(alias), token.key);
  }
  const broken = structuredClone(document);
  broken.phases[0].tickets[0].prerequisites = [{ ticket: 'P9-99', kind: 'implementation', source: 'broken' }];
  const audit = auditReferenceIntegrity(broken);
  assert.equal(audit.ok, false);
  assert.ok(audit.findings.some((finding) => finding.code === 'CONDENSE_REFERENCE_DANGLING'));
});

test('C002: the YAML-style contract chunk preserves all contract ids and refs under a bounded apply plan', () => {
  const source = oversizedTicket(17);
  const result = normalizeContractRange(
    { phases: [{ id: 0, name: 'P0', tickets: [source] }] },
    { minContracts: 8, maxContracts: 16, mergeStatusPolicy: 'todo', budget: V5_BUDGET, components: V5_COMPONENTS },
  );
  const tickets = result.document.phases[0].tickets;
  assert.deepEqual(tickets.map((entry) => entry.contracts.length).sort((a, b) => a - b), [8, 9]);
  assert.ok(tickets.every((entry) => entry.splitFrom?.sourceKey === 'P0-1'));
});

test('C002: a 130-contract todo ticket splits into balanced 32..64 chunks without loss', () => {
  const source = oversizedTicket(130);
  const result = normalizeContractRange(
    { phases: [{ id: 0, name: 'P0', tickets: [source] }] },
    {
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      budget: { ...V5_BUDGET, testUnit: 384, contractCount: 64 },
      components: V5_COMPONENTS,
    },
  );
  const tickets = result.document.phases[0].tickets;
  assert.deepEqual(tickets.map((entry) => entry.contracts.length), [44, 43, 43]);
  assert.equal(new Set(tickets.flatMap((entry) => entry.contracts.map((contract) => contract.id))).size, 130);
  assert.equal(result.conservation.ok, true);
});
