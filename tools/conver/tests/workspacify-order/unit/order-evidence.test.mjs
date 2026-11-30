// @verifies C009
//
// An empty view is not implementation evidence. The display falls back to the
// build order and names the package, so the implementation-order label is never
// applied to a package with no implementation unit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { materializeOrderWorkspace } from '../helpers/order-workspace.mjs';
import { buildModel } from '../../../.claude/scripts/workspacify-order/lib/levels.mjs';
import { renderPlan } from '../../../.claude/scripts/workspacify-order/lib/render.mjs';

// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function writeArtifact(root) {
  writeFileSync(join(root, 'DESIGN-sequences.json'), JSON.stringify({
    sequences: [{ id: 'S', outcome: 'direct' }],
    steps: [{ id: 's1', sequence: 'S', operation: 'Do', order: 1 }],
    operations: [{ id: 'Do', disposition: 'active' }],
  }));
}

// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function writeView(workspace, id, units) {
  writeFileSync(join(workspace.directoryOf(id), 'SEQUENCES.json'), JSON.stringify({
    packageId: id,
    ownedOperationUnits: [],
    ownedSequenceUnits: units,
    crossBoundarySequenceUnits: [],
    obligationUnits: [],
  }));
}

test('C009 an empty view makes the implementation order unavailable', (t) => {
  const workspace = materializeOrderWorkspace({
    packages: ['pkg-0001', 'pkg-0002'],
    edges: [],
    levels: [['pkg-0001', 'pkg-0002']],
  });
  t.after(() => workspace.remove());
  writeArtifact(workspace.root);
  writeView(workspace, 'pkg-0001', [{ unitId: 'seq-1' }]);
  writeView(workspace, 'pkg-0002', []);

  const model = buildModel({
    root: workspace.root,
    treeManifest: workspace.treeManifest,
    allocateManifest: workspace.allocateManifest,
  });
  assert.equal(model.orderSource, 'build');
  assert.match(model.orderNotes.join('\n'), /pkg-0002/);
  const text = renderPlan(model);
  assert.match(text, /build order —/);
  assert.doesNotMatch(text, /implementation order —/);
});

test('C009 every evidenced package allows the implementation order', (t) => {
  const workspace = materializeOrderWorkspace({
    packages: ['pkg-0001', 'pkg-0002'],
    edges: [],
    levels: [['pkg-0001', 'pkg-0002']],
  });
  t.after(() => workspace.remove());
  writeArtifact(workspace.root);
  writeView(workspace, 'pkg-0001', [{ unitId: 'seq-1' }]);
  writeView(workspace, 'pkg-0002', [{ unitId: 'seq-2' }]);

  const model = buildModel({
    root: workspace.root,
    treeManifest: workspace.treeManifest,
    allocateManifest: workspace.allocateManifest,
  });
  assert.equal(model.orderSource, 'implementation');
  assert.equal(model.orderSourceDetail, 'derived');
});
