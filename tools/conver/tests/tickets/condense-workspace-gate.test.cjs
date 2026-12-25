'use strict';

/**
 * Postcondition gate scope and v5 range parity tests.
 *
 * The workspace gate must inspect only manifest targets, and the read-only gate
 * must run the same in-memory range normalization as plan and apply.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { gateTickets, applyPlan, runWorkspace } = require('../../.claude/scripts/tickets/condense-tickets.js');
const { checkTicketSet, renderReport } = require('../../.claude/scripts/tickets/check-ticket-set.js');
const { normalizeContractRange } = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');
const {
  createWorkspace,
  ticket,
  writeJson,
  writePackage,
} = require('./fixtures/manifest-workspace.cjs');

const V5_BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 15,
  testUnit: 384,
  testIntegration: 6,
  modules: 4,
  contractCount: 64,
});
const V5_COMPONENTS = Object.freeze([
  'operations', 'sequenceSteps', 'ownedContracts', 'files',
  'testUnit', 'testIntegration', 'modules', 'contractCount',
]);

/** Write a package that passes the read-only gate with no distribution view. */
function writeCleanPackage(directory) {
  writePackage(directory, [ticket(1)]);
  writeJson(path.join(directory, 'RFC-GRAPH.json'), {
    nodes: [{ id: 'N0001', unitIds: [] }],
    edges: [],
  });
  writeJson(path.join(directory, 'RFC-Dirs-Tree.json'), { distribution: { units: {} } });
}

/** A package whose phase.nodeIds omit a ticket-owned node, so gateTickets needs derived repair. */
function writeBrokenBackup(directory) {
  const document = {
    phases: [{
      id: 0,
      tickets: [{ ...ticket(1), nodeIds: ['N0001'] }],
      nodeIds: [],
    }],
  };
  writeJson(path.join(directory, 'Tickets.json'), document);
  writeJson(path.join(directory, 'RFC-GRAPH.json'), {
    nodes: [{ id: 'N0001', unitIds: [] }],
    edges: [],
  });
  writeJson(path.join(directory, 'RFC-Dirs-Tree.json'), { distribution: { units: {} } });
}

/** A phase of one oversized ticket that needs range normalization before planning. */
function v5OversizedPackage(directory) {
  const contracts = Array.from({ length: 67 }, (_, index) => ({
    id: `C${String(index + 1).padStart(3, '0')}`,
    precondition: 'p',
    postcondition: 'q',
    invariant: 'r',
  }));
  const document = {
    title: 'v5 fixture',
    round: 1,
    phases: [{
      id: 0,
      name: 'P0',
      nodeIds: [],
      tickets: [{
        id: 1,
        status: 'todo',
        title: 'Oversized',
        nodeIds: [],
        default_files: ['src/a.rs'],
        contracts,
        testUnit: ['UT: oversized'],
        testIntegration: [],
        testExceptions: [],
        acceptanceCriteria: ['AC'],
      }],
    }],
  };
  writeJson(path.join(directory, 'Tickets.json'), document);
}

test('check-ticket-set gates manifest targets only and reports unlisted backups as information', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-manifest-gate-'));
  try {
    createWorkspace(root, {
      packages: [{ id: 'pkg-alpha', path: 'crates/alpha' }],
    });
    writeCleanPackage(path.join(root, 'crates/alpha'));
    writeBrokenBackup(path.join(root, '.conver/restore-backups/old/crates/alpha'));
    fs.mkdirSync(path.join(root, 'crates/alpha/backup-final'), { recursive: true });
    writeBrokenBackup(path.join(root, 'crates/alpha/backup-final'));

    const result = await checkTicketSet({ root });
    assert.equal(result.targets.length, 1);
    assert.deepEqual(result.failures, []);
    assert.ok(result.unlisted.length >= 2);
    const report = renderReport(result);
    assert.match(report, /OK 1 package\(s\)/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('gateTickets normalizes a v5 range document in memory instead of throwing CONDENSE_CONTRACT_RANGE_INFEASIBLE', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-gate-range-'));
  try {
    v5OversizedPackage(directory);
    const result = await gateTickets({
      cwd: directory,
      budget: V5_BUDGET,
      components: V5_COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
    });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'CONDENSE_REQUIRED');
    assert.ok((result.findings ?? []).some((finding) => /range normalization/i.test(String(finding))));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('gateTickets passes after the v5 range document is normalized', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-gate-range-ok-'));
  try {
    v5OversizedPackage(directory);
    const document = JSON.parse(fs.readFileSync(path.join(directory, 'Tickets.json'), 'utf8'));
    const normalized = normalizeContractRange(document, {
      minContracts: 32,
      maxContracts: 64,
      budget: V5_BUDGET,
      components: V5_COMPONENTS,
      mergeStatusPolicy: 'todo',
    });
    writeJson(path.join(directory, 'Tickets.json'), normalized.document);
    const result = await gateTickets({
      cwd: directory,
      budget: V5_BUDGET,
      components: V5_COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
    });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('a failing gate restores Tickets.json and removes the archive from the failed attempt', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-rollback-clean-'));
  try {
    writePackage(directory, [ticket(1, { fileCount: 2 }), ticket(2, { fileCount: 3 })]);
    const ticketsPath = path.join(directory, 'Tickets.json');
    const original = fs.readFileSync(ticketsPath, 'utf8');
    const result = await applyPlan({
      ticketsPath,
      budget: {
        operations: 8,
        sequenceSteps: 8,
        ownedContracts: 4,
        files: 10,
        testUnit: 100,
        testIntegration: 100,
        modules: 100,
      },
      verify: () => { throw new Error('gate failed'); },
    });
    assert.equal(result.ok, false);
    assert.equal(fs.readFileSync(ticketsPath, 'utf8'), original);
    const archives = fs.readdirSync(directory).filter((name) => name.startsWith('Tickets.pre-condense-'));
    assert.deepEqual(archives, []);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('a derived-only apply attaches graph prerequisites and stays gate-clean', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-derived-prereq-'));
  try {
    const boundaryUnit = {
      unitId: 'ctr-boundary-001',
      kind: 'contract',
      role: null,
      placement: { nodeIds: ['N0002'], paths: ['src/a.rs'] },
      obligation: { mode: 'obligation', relation: 'carries', subject: 'boundary-001', direction: 'consumes', counterpart: 'pkg-0002' },
      obligationDigest: 'x',
      specRefs: [{ path: 'RFC.md', line: 1, quote: 'boundary-001' }],
    };
    const ticketList = [
      {
        id: 1,
        status: 'reviewed',
        title: 'provider',
        nodeIds: ['N0001'],
        default_files: ['a.rs'],
        contracts: [{ id: 'C001', sourceEdge: 'N0001->N0002', precondition: 'p', postcondition: 'q', invariant: 'r' }],
        testUnit: ['UT1'],
        testIntegration: [],
        testExceptions: [],
        acceptanceCriteria: ['AC'],
        distribution: { sourceMapDigest: 'm', sourceViewDigest: 'v', units: [], digest: null },
      },
      {
        id: 2,
        status: 'todo',
        title: 'consumer',
        nodeIds: ['N0002'],
        default_files: ['b.rs'],
        contracts: [{ id: 'C002', sourceEdge: 'N0001->N0002', precondition: 'p', postcondition: 'q', invariant: 'r' }],
        testUnit: ['UT2'],
        testIntegration: [],
        testExceptions: [],
        acceptanceCriteria: ['AC'],
        distribution: { sourceMapDigest: 'm', sourceViewDigest: 'v', units: [boundaryUnit], digest: null },
      },
      {
        id: 3,
        status: 'reviewed',
        title: 'locked consumer',
        nodeIds: ['N0003'],
        default_files: ['c.rs'],
        contracts: [{ id: 'C003', sourceEdge: 'N0001->N0003', precondition: 'p', postcondition: 'q', invariant: 'r' }],
        testUnit: ['UT3'],
        testIntegration: [],
        testExceptions: [],
        acceptanceCriteria: ['AC'],
        distribution: { sourceMapDigest: 'm', sourceViewDigest: 'v', units: [], digest: null },
      },
    ];
    const document = {
      title: 'fixture',
      round: 1,
      metadata: { source: 'fixture', generatedAt: '2026-12-25' },
      phases: [{ id: 0, name: 'P0', nodeIds: [], tickets: ticketList }],
    };
    writeJson(path.join(directory, 'Tickets.json'), document);
    writeJson(path.join(directory, 'RFC-GRAPH.json'), {
      nodes: [
        { id: 'N0001', unitIds: [] },
        { id: 'N0002', unitIds: ['ctr-boundary-001'] },
        { id: 'N0003', unitIds: [] },
      ],
      edges: [
        { from: 'N0002', to: 'N0001', type: 'depends_on', attributes: { strength: 'hard' } },
        { from: 'N0003', to: 'N0001', type: 'depends_on', attributes: { strength: 'hard' } },
      ],
    });
    writeJson(path.join(directory, 'RFC-Dirs-Tree.json'), {
      distribution: { units: { 'ctr-boundary-001': { nodeIds: ['N0002'], filePaths: ['src/a.rs'] } } },
    });
    writeJson(path.join(directory, 'SEQUENCES.json'), {
      packageId: 'pkg-alpha',
      ownedOperationUnits: [],
      ownedSequenceUnits: [],
      obligationUnits: [],
      crossBoundarySequenceUnits: [],
    });

    let seen = null;
    const result = await applyPlan({
      cwd: directory,
      budget: {
        operations: 8,
        sequenceSteps: 8,
        ownedContracts: 4,
        files: 10,
        testUnit: 100,
        testIntegration: 100,
        modules: 100,
      },
      verify: ({ document: verified }) => {
        seen = verified.phases[0].tickets.find((ticket) => ticket.id === 2)?.prerequisites;
        return { ok: true };
      },
    });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.ok(result.repairedDerived >= 2);
    assert.ok(Array.isArray(seen), JSON.stringify(seen));
    assert.ok(seen.some((entry) => entry.ticket === 'P0-1'), JSON.stringify(seen));
    const current = JSON.parse(fs.readFileSync(path.join(directory, 'Tickets.json'), 'utf8'));
    const locked = current.phases[0].tickets.find((ticket) => ticket.id === 3);
    assert.deepEqual(locked.prerequisites, ticketList[2].prerequisites);
    const second = await applyPlan({
      cwd: directory,
      budget: {
        operations: 8,
        sequenceSteps: 8,
        ownedContracts: 4,
        files: 10,
        testUnit: 100,
        testIntegration: 100,
        modules: 100,
      },
      verify: () => ({ ok: true }),
    });
    assert.equal(second.ok, true, JSON.stringify(second));
    assert.equal(second.noChange, true);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


test('workspace apply stops before any package write when the declared chain is broken', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-chain-broken-'));
  try {
    createWorkspace(root, { packages: [{ id: 'pkg-alpha', path: 'crates/alpha' }] });
    const alpha = path.join(root, 'crates/alpha');
    writePackage(alpha, [ticket(1, { fileCount: 2 }), ticket(2, { fileCount: 3 })]);
    const ticketsPath = path.join(alpha, 'Tickets.json');
    const before = fs.readFileSync(ticketsPath, 'utf8');
    const summary = await runWorkspace({
      workspace: root,
      apply: true,
      budget: {
        operations: 8,
        sequenceSteps: 8,
        ownedContracts: 4,
        files: 10,
        testUnit: 100,
        testIntegration: 100,
        modules: 100,
      },
      ownerMetadataServices: {
        verifyChain: () => ({
          declared: true,
          ok: false,
          links: [{ link: 'spec->artifact', ok: false, code: 'ARTIFACT_SPEC_MISMATCH' }],
        }),
      },
    });
    assert.equal(summary.failed.length, 1);
    assert.equal(summary.failed[0].code, 'SMOOTH_CHAIN_BROKEN');
    assert.equal(summary.applied, 0);
    assert.equal(fs.readFileSync(ticketsPath, 'utf8'), before);
    assert.deepEqual(fs.readdirSync(alpha).filter((name) => name.startsWith('Tickets.pre-condense-')), []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a changed pass stamps aliases for the new generation and the next apply is NO_CHANGE', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-alias-generation-'));
  try {
    writePackage(directory, [ticket(1, { fileCount: 2 }), ticket(2, { fileCount: 3 })]);
    const ticketsPath = path.join(directory, 'Tickets.json');
    const document = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    document.identity = {
      generation: 2,
      aliases: { 'P0-1@g1': 'P0-1' },
      excludedPhases: [-1],
    };
    writeJson(ticketsPath, document);
    const budget = {
      operations: 8,
      sequenceSteps: 8,
      ownedContracts: 4,
      files: 10,
      testUnit: 100,
      testIntegration: 100,
      modules: 100,
    };
    const first = await applyPlan({ cwd: directory, budget, verify: () => ({ ok: true }) });
    assert.equal(first.ok, true, JSON.stringify(first));
    assert.equal(first.noChange, false);
    const condensed = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.equal(condensed.identity.generation, 3);
    assert.equal(condensed.identity.aliases['P0-1@g3'], 'P0-1');
    const second = await applyPlan({ cwd: directory, budget, verify: () => ({ ok: true }) });
    assert.equal(second.ok, true, JSON.stringify(second));
    assert.equal(second.noChange, true);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
