// PX-323 @verifies C001 C003
// The display names the order it actually has: the stage-1 DAG order is the build order,
// and the artifact-derived sidecar is the implementation order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';


import { materializeOrderWorkspace } from './helpers/order-workspace.mjs';
import { buildModel } from '../../.claude/scripts/workspacify-order/lib/levels.mjs';
import { renderPlan } from '../../.claude/scripts/workspacify-order/lib/render.mjs';
import { digestValue } from '../../.claude/scripts/sequences-slice/lib/digest.mjs';

// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
// [::TICKET::] PX-393 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-393 --for-spec --no-implementation-order`.
function fixture({ rootCounters } = {}) {
  return materializeOrderWorkspace({
    packages: ['pkg-0001', 'pkg-0002', 'pkg-0003'],
    edges: [
      ['pkg-0002', 'pkg-0001'],
      ['pkg-0003', 'pkg-0001'],
    ],
    levels: [['pkg-0001'], ['pkg-0002', 'pkg-0003']],
    rootCounters,
  });
}

// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function modelOf(workspace) {
  return buildModel({
    root: workspace.root,
    treeManifest: workspace.treeManifest,
    allocateManifest: workspace.allocateManifest,
  });
}

/** A non-empty view is implementation evidence; an empty one is not. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function writeEvidence(workspace, packageIds) {
  for (const id of packageIds) {
    writeFileSync(join(workspace.directoryOf(id), 'SEQUENCES.json'), JSON.stringify({
      packageId: id,
      ownedOperationUnits: [],
      ownedSequenceUnits: [{ unitId: `seq-${id}` }],
      crossBoundarySequenceUnits: [],
      obligationUnits: [],
    }));
  }
}

test('C001 without a sidecar the display says build order', (t) => {
  const workspace = fixture();
  t.after(() => workspace.remove());
  const model = modelOf(workspace);
  assert.equal(model.orderSource, 'build');
  const text = renderPlan(model);
  assert.match(text, /build order —/);
  assert.doesNotMatch(text, /implementation order —/);
});

// The state right after /educe-sequences: the root artifact declares a distribution, but
// no package view has been projected yet because /grill-me-for-rfc has not run. Zero views
// is "not yet derived", not a partial projection, so the display must fall back to the
// build order and still report the root pipeline counter instead of refusing the workspace.
test('C001 an artifact with no projected view still displays the build order', (t) => {
  const workspace = fixture({ rootCounters: { educe: 1 } });
  t.after(() => workspace.remove());
  writeFileSync(join(workspace.root, 'DESIGN-sequences.json'), JSON.stringify({
    sequences: [{ id: 'S', outcome: 'direct' }],
    steps: [{ id: 's1', sequence: 'S', operation: 'Do', order: 1 }],
    operations: [{ id: 'Do', disposition: 'active' }],
  }));

  const model = modelOf(workspace);
  assert.equal(model.orderSource, 'build');
  assert.equal(model.orderSourceDetail, 'none');
  const text = renderPlan(model);
  assert.match(text, /build order —/);
  assert.match(text, /🟤 EDU:1/);
});

test('C001 with a sidecar the implementation order is primary and the build order is preserved', (t) => {
  const workspace = fixture();
  t.after(() => workspace.remove());
  writeEvidence(workspace, ['pkg-0001', 'pkg-0002', 'pkg-0003']);
  writeFileSync(join(workspace.root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json'), JSON.stringify({
    schemaVersion: 1,
    buildOrder: { serial: ['pkg-0001', 'pkg-0002', 'pkg-0003'], levels: [['pkg-0001'], ['pkg-0002', 'pkg-0003']] },
    implementationOrder: { serial: ['pkg-0001', 'pkg-0003', 'pkg-0002'], levels: [['pkg-0001'], ['pkg-0003'], ['pkg-0002']] },
    prerequisites: [],
  }));
  const model = modelOf(workspace);
  assert.equal(model.orderSource, 'implementation');
  assert.deepEqual(model.implementationSerial, ['pkg-0001', 'pkg-0003', 'pkg-0002']);
  assert.deepEqual(model.buildSerial, ['pkg-0001', 'pkg-0002', 'pkg-0003']);
  const text = renderPlan(model);
  assert.match(text, /implementation order —/);
});

test('C001 without a sidecar the artifact-derived order is used and the build order is preserved', (t) => {
  const workspace = fixture();
  t.after(() => workspace.remove());
  writeFileSync(join(workspace.root, 'DESIGN-sequences.json'), JSON.stringify({ sequences: [], steps: [] }));
  for (const id of ['pkg-0001', 'pkg-0002', 'pkg-0003']) {
    writeFileSync(join(workspace.directoryOf(id), 'SEQUENCES.json'), JSON.stringify({
      packageId: id,
      ownedOperationUnits: [],
      ownedSequenceUnits: [{ unitId: `seq-${id}` }],
      crossBoundarySequenceUnits: [],
      obligationUnits: [],
    }));
  }
  const allocateManifest = {
    ...workspace.allocateManifest,
    contract_registry: [{ boundary_id: 'boundary-001', provider_package: 'pkg-0003', consumer_package: 'pkg-0002', clauses: {} }],
  };
  const model = buildModel({ root: workspace.root, treeManifest: workspace.treeManifest, allocateManifest });
  assert.equal(model.orderSource, 'implementation');
  assert.equal(model.orderSourceDetail, 'derived');
  assert.deepEqual(model.implementationSerial, ['pkg-0001', 'pkg-0003', 'pkg-0002']);
  const text = renderPlan(model);
  assert.match(text, /implementation order —/);
});

// [::TICKET::] PX-467 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-467 --for-spec --no-implementation-order`.
test('C003 a stale sidecar is ignored and the build order names its reason', (t) => {
  const workspace = fixture();
  t.after(() => workspace.remove());
  const artifact = {
    sequences: [{ id: 'S', outcome: 'direct' }],
    steps: [{ id: 's1', sequence: 'S', operation: 'Do', order: 1 }],
    operations: [{ id: 'Do', disposition: 'active' }],
  };
  const view = (packageId) => ({
    packageId,
    ownedOperationUnits: [],
    ownedSequenceUnits: [],
    crossBoundarySequenceUnits: [],
    obligationUnits: [],
  });
  const view1 = view('pkg-0001');
  const view2 = view('pkg-0002');
  writeFileSync(join(workspace.root, 'DESIGN-sequences.json'), JSON.stringify(artifact));
  writeFileSync(join(workspace.directoryOf('pkg-0001'), 'SEQUENCES.json'), JSON.stringify(view1));
  writeFileSync(join(workspace.directoryOf('pkg-0002'), 'SEQUENCES.json'), JSON.stringify(view2));
  writeFileSync(join(workspace.root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json'), JSON.stringify({
    schemaVersion: 1,
    buildOrder: { serial: ['pkg-0001', 'pkg-0002', 'pkg-0003'], levels: [['pkg-0001'], ['pkg-0002', 'pkg-0003']] },
    implementationOrder: { serial: ['pkg-0003', 'pkg-0001', 'pkg-0002'], levels: [['pkg-0003'], ['pkg-0001'], ['pkg-0002']] },
    sourceDigests: {
      artifact: digestValue(artifact),
      views: { 'pkg-0001': digestValue(view1), 'pkg-0002': digestValue(view2) },
      registry: digestValue(workspace.allocateManifest.contract_registry ?? []),
      treeManifest: 'stale-tree-manifest',
    },
  }));

  const model = modelOf(workspace);
  assert.equal(model.orderSource, 'build');
  assert.deepEqual(model.implementationSerial, ['pkg-0001', 'pkg-0002', 'pkg-0003']);
  assert.match(model.orderNotes.join('\n'), /tree manifest changed/);
  assert.match(model.orderNotes.join('\n'), /pkg-0003/);
  const text = renderPlan(model);
  assert.match(text, /build order —/);
  assert.doesNotMatch(text, /implementation order —/);
  assert.match(text, /tree manifest changed/);
  assert.match(text, /pkg-0003/);
});

// @verifies C004
// [::TICKET::] PX-467 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-467 --for-spec --no-implementation-order`.
test('C004 a partial projection falls back to the build order and names the missing view', (t) => {
  const workspace = fixture();
  t.after(() => workspace.remove());
  const artifact = {
    sequences: [{ id: 'S', outcome: 'direct' }],
    steps: [{ id: 's1', sequence: 'S', operation: 'Do', order: 1 }],
    operations: [{ id: 'Do', disposition: 'active' }],
  };
  const view = (packageId) => ({
    packageId,
    ownedOperationUnits: [],
    ownedSequenceUnits: [],
    crossBoundarySequenceUnits: [],
    obligationUnits: [],
  });
  writeFileSync(join(workspace.root, 'DESIGN-sequences.json'), JSON.stringify(artifact));
  writeFileSync(join(workspace.directoryOf('pkg-0001'), 'SEQUENCES.json'), JSON.stringify(view('pkg-0001')));
  writeFileSync(join(workspace.directoryOf('pkg-0002'), 'SEQUENCES.json'), JSON.stringify(view('pkg-0002')));

  const model = modelOf(workspace);
  assert.equal(model.orderSource, 'build');
  assert.match(model.orderNotes.join('\n'), /pkg-0003/);
  const text = renderPlan(model);
  assert.match(text, /build order —/);
  assert.doesNotMatch(text, /implementation order —/);
  assert.match(text, /pkg-0003/);
});

test('C003 an implementation sidecar that omits a package is refused', (t) => {
  const workspace = fixture();
  t.after(() => workspace.remove());
  writeEvidence(workspace, ['pkg-0001', 'pkg-0002', 'pkg-0003']);
  writeFileSync(join(workspace.root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json'), JSON.stringify({
    implementationOrder: { serial: ['pkg-0001', 'pkg-0002'], levels: [['pkg-0001'], ['pkg-0002']] },
  }));
  assert.throws(() => modelOf(workspace), /omits pkg-0003/);
});

// PX-328 @verifies C002 — a framework operation does not block the derived display.
// [::TICKET::] PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-328 --for-spec --no-implementation-order`.
test('C002 an artifact with only a framework claim still derives an order', () => {
  const workspace = materializeOrderWorkspace({
    packages: ['pkg-0001', 'pkg-0002'],
    edges: [],
    levels: [['pkg-0001', 'pkg-0002']],
  });
  try {
    writeFileSync(join(workspace.root, 'DESIGN-sequences.json'), JSON.stringify({
      operations: [{ id: 'Shared', disposition: 'framework' }],
      sequences: [],
      steps: [],
    }));
    for (const id of ['pkg-0001', 'pkg-0002']) {
      writeFileSync(workspace.viewPathOf(id), JSON.stringify({
        packageId: id,
        ownedOperationUnits: [{
          unitId: 'op-Shared',
          operationId: 'Shared',
          ownerPackageIds: ['pkg-0001', 'pkg-0002'],
          roleCandidate: 'undecided',
        }],
        ownedSequenceUnits: [],
        crossBoundarySequenceUnits: [],
        obligationUnits: [],
      }));
    }
    const model = modelOf(workspace);
    assert.equal(model.orderSource, 'implementation');
    assert.equal(model.orderSourceDetail, 'derived');
  } finally {
    workspace.remove();
  }
});
