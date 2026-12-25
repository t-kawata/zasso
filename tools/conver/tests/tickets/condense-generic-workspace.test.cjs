'use strict';

/**
 * PX-534 C009 — a generic multi-package workspace converges and is idempotent.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { runWorkspace } = require('../../.claude/scripts/tickets/condense-tickets.js');
const {
  createWorkspace,
  ticket,
  writeJson,
  writePackage,
} = require('./fixtures/manifest-workspace.cjs');

const BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 15,
  testUnit: 384,
  testIntegration: 6,
  modules: 4,
  contractCount: 64,
});
const COMPONENTS = Object.freeze([
  'operations', 'sequenceSteps', 'ownedContracts', 'files',
  'testUnit', 'testIntegration', 'modules', 'contractCount',
]);

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function contractList(owner, count) {
  return Array.from({ length: count }, (_, index) => ({
    id: `C${String(owner * 100 + index + 1).padStart(3, '0')}`,
    sourceEdge: 'N0001->N0002',
    precondition: 'p',
    postcondition: 'q',
    invariant: 'r',
  }));
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function packageDocument(tickets, identity = {}) {
  return {
    title: 'fixture',
    round: 1,
    metadata: { source: 'fixture', generatedAt: '2026-12-25' },
    identity: { excludedPhases: [-1], generation: 0, aliases: {}, ...identity },
    phases: [
      { id: -1, name: 'PX', nodeIds: [], tickets: [ticket(1, { phaseId: -1, contracts: contractList(9, 17), title: 'PX retained' })] },
      { id: 0, name: 'P0', nodeIds: ['N0001', 'N0002'], tickets },
    ],
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function createDriftWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px534-workspace-'));
  createWorkspace(root, {
    packages: [
      { id: 'pkg-alpha', path: 'crates/alpha' },
      { id: 'pkg-beta', path: 'crates/beta' },
    ],
  });
  const alphaDir = path.join(root, 'crates', 'alpha');
  const betaDir = path.join(root, 'crates', 'beta');
  writeJson(path.join(alphaDir, 'Tickets.json'), packageDocument([
    { ...ticket(1), phaseId: 0, contracts: contractList(0, 20), nodeIds: ['N0001'] },
    { ...ticket(2), phaseId: 0, contracts: contractList(1, 20), nodeIds: ['N0002'] },
  ]));
  writeJson(path.join(alphaDir, 'RFC-GRAPH.json'), {
    sourceFile: 'RFC.md',
    nodes: [
      { id: 'N0001', title: '§1 Node one', unitIds: [] },
      { id: 'N0002', title: '§2 Node two', unitIds: [] },
    ],
    edges: [],
  });
  writeJson(path.join(alphaDir, 'RFC-Dirs-Tree.json'), { distribution: { digest: 'a', units: {} } });
  const reviewed = {
    ...ticket(2),
    phaseId: 0,
    status: 'reviewed',
    title: 'reviewed record',
    testUnit: ['UT: reviewed'],
    testIntegration: [],
    nodeIds: ['N0002'],
    default_files: [],
  };
  delete reviewed.contracts;
  const betaDocument = packageDocument([
    { ...ticket(1), phaseId: 0, contracts: contractList(2, 32), nodeIds: ['N0001'] },
    reviewed,
  ]);
  betaDocument.phases.find((phase) => phase.id === 0).nodeIds = ['N0002'];
  writeJson(path.join(betaDir, 'Tickets.json'), betaDocument);
  writeJson(path.join(betaDir, 'RFC-GRAPH.json'), {
    sourceFile: 'RFC.md',
    nodes: [
      { id: 'N0001', title: '§1 Node one', unitIds: [] },
      { id: 'N0002', title: '§2 Node two', unitIds: [] },
    ],
    edges: [],
  });
  writeJson(path.join(betaDir, 'RFC-Dirs-Tree.json'), { distribution: { digest: 'b', units: {} } });
  return { root, alphaDir, betaDir };
}

test('C009: generic repair plus condense converges all packages and second run is NO_CHANGE', async () => {
  const workspace = createDriftWorkspace();
  try {
    const options = {
      workspace: workspace.root,
      apply: true,
      mergeStatusPolicy: 'todo',
      budget: BUDGET,
      components: COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
      verify: () => ({ ok: true }),
      writeWorkspaceOrder: () => ({ ok: true }),
    };
    const beforeAlphaPx = JSON.stringify(JSON.parse(fs.readFileSync(path.join(workspace.alphaDir, 'Tickets.json'), 'utf8')).phases[0]);
    const first = await runWorkspace(options);
    assert.equal(first.failed.length, 0, JSON.stringify(first.failed));
    assert.equal(first.applied, 2);
    const afterAlpha = JSON.parse(fs.readFileSync(path.join(workspace.alphaDir, 'Tickets.json'), 'utf8'));
    assert.equal(JSON.stringify(afterAlpha.phases.find((phase) => phase.id === -1)), beforeAlphaPx);
    assert.equal(afterAlpha.phases.find((phase) => phase.id === 0).tickets.length, 1);
    assert.equal(afterAlpha.phases.find((phase) => phase.id === 0).tickets[0].contracts.length, 40);

    const second = await runWorkspace(options);
    assert.equal(second.failed.length, 0, JSON.stringify(second.failed));
    assert.equal(second.applied, 0);
    assert.equal(second.noChange, 2);
  } finally {
    fs.rmSync(workspace.root, { recursive: true, force: true });
  }
});

test('C009 error: a failing package restores its archive and the workspace continues', async () => {
  const workspace = createDriftWorkspace();
  try {
    const betaPath = path.join(workspace.betaDir, 'Tickets.json');
    const originalBeta = fs.readFileSync(betaPath, 'utf8');
    const result = await runWorkspace({
      workspace: workspace.root,
      apply: true,
      mergeStatusPolicy: 'todo',
      budget: BUDGET,
      components: COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
      verify: ({ artifacts }) => {
        if (artifacts.directory === workspace.betaDir) throw new Error('synthetic gate failure');
        return { ok: true };
      },
      writeWorkspaceOrder: () => ({ ok: true }),
    });
    assert.equal(result.failed.length, 1);
    assert.equal(result.failed[0].directory, workspace.betaDir);
    assert.equal(fs.readFileSync(betaPath, 'utf8'), originalBeta);
    const alpha = JSON.parse(fs.readFileSync(path.join(workspace.alphaDir, 'Tickets.json'), 'utf8'));
    assert.equal(alpha.phases.find((phase) => phase.id === 0).tickets.length, 1);
  } finally {
    fs.rmSync(workspace.root, { recursive: true, force: true });
  }
});
