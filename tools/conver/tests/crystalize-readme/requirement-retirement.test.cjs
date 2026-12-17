// requirement-retirement.test.cjs — strict requirement retirement records and no generic completion waiver.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SCRIPT = path.resolve(__dirname, '../../.claude/scripts/crystalize-readme/update-step-status.js');
const {
  createDefaultStatus,
  executeRecordRequirementRetirement,
  validateStoredRetirements,
  executeResolveSection,
  executeReconcileResidues,
} = require(SCRIPT);

const GRAPH = {
  sourceFile: path.join(os.tmpdir(), 'conver-retirement-RFC.md'),
  nodes: [{ id: 'N0160' }, { id: 'N0999' }],
  edges: [{ from: 'N0999', to: 'N0160', type: 'supersedes' }],
};

const RETIREMENT = {
  residueId: 'RSD-2dcc52583d7b',
  requirementNodeIds: ['N0160'],
  contractIds: ['C994'],
  supersededByNodeIds: ['N0999'],
  amendmentId: 'PX-9-1',
  amendmentPath: 'amendments/PX-9-1.json',
  condition: { kind: 'file-text', path: 'Cargo.toml', pattern: 'iroh', expected: true },
  retainedInvariantTests: ['src/tests/pinned_ecn_guard.rs'],
};

// @verifies C003
// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
describe('record-requirement-retirement', () => {
  it('stores a validated retirement record on the status document', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conver-retirement-'));
    try {
      const graphPath = path.join(tmp, 'RFC-GRAPH.json');
      fs.writeFileSync(graphPath, JSON.stringify(GRAPH));
      const status = createDefaultStatus(graphPath);
      executeRecordRequirementRetirement(status, {
        retirement: RETIREMENT,
        graph: GRAPH,
        evaluatePredicate: () => true,
      });
      assert.equal(status.grill.requirementRetirements.length, 1);
      assert.equal(status.grill.requirementRetirements[0].residueId, 'RSD-2dcc52583d7b');
      assert.equal(typeof status.grill.requirementRetirements[0].recordedAt, 'string');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('rejects a stale predicate and a missing graph supersedes linkage', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conver-retirement-'));
    try {
      const graphPath = path.join(tmp, 'RFC-GRAPH.json');
      fs.writeFileSync(graphPath, JSON.stringify(GRAPH));
      const status = createDefaultStatus(graphPath);
      assert.throws(
        () => executeRecordRequirementRetirement(status, {
          retirement: RETIREMENT,
          graph: GRAPH,
          evaluatePredicate: () => false,
        }),
        /stale/,
      );
      assert.throws(
        () => executeRecordRequirementRetirement(status, {
          retirement: RETIREMENT,
          graph: { nodes: GRAPH.nodes, edges: [] },
          evaluatePredicate: () => true,
        }),
        /supersedes/,
      );
      assert.equal(status.grill.requirementRetirements, undefined);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// @verifies C007
describe('crystalize strict completion and stale reopening', () => {
  it('rejects a generic completion waiver on resolve-section', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conver-retirement-'));
    try {
      const graphPath = path.join(tmp, 'RFC-GRAPH.json');
      fs.writeFileSync(graphPath, JSON.stringify(GRAPH));
      const status = createDefaultStatus(graphPath);
      assert.throws(
        () => executeResolveSection(status, {
          id: 'H3-6',
          heading: 'L4S ECN marking and CE observation',
          waiver: true,
        }),
        /waiver/i,
      );
      assert.equal((status.grill.sections || []).length, 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('validates stored retirements and reopens a residue when the predicate is stale', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conver-retirement-'));
    try {
      const graphPath = path.join(tmp, 'RFC-GRAPH.json');
      fs.writeFileSync(graphPath, JSON.stringify(GRAPH));
      const status = createDefaultStatus(graphPath);
      status.grill.requirementRetirements = [RETIREMENT];
      status.grill.residues = [{
        id: 'RSD-2dcc52583d7b',
        state: 'resolved',
        sectionIds: ['H3-6'],
      }];
      status.grill.sections = [{ id: 'H3-6', heading: 'L4S ECN', state: 'complete' }];

      const ok = validateStoredRetirements(status, { graph: GRAPH, evaluatePredicate: () => true });
      assert.equal(ok.ok, true);
      const stale = validateStoredRetirements(status, { graph: GRAPH, evaluatePredicate: () => false });
      assert.equal(stale.ok, false);
      assert.equal(stale.failures[0].reopened, true);

      executeReconcileResidues(status, { sections: status.grill.sections }, {
        graph: GRAPH,
        evaluatePredicate: () => false,
      });
      assert.equal(status.grill.sections.find((section) => section.id === 'H3-6').state, 'residue');
      assert.equal(status.grill.residues.find((residue) => residue.id === 'RSD-2dcc52583d7b').state, 'persisting');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
