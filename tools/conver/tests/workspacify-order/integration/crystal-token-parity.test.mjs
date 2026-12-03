// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
// PX-482 @verifies C001
// One workspace, two surfaces: conver's header token and the plan token must be
// the same string because they are the same reader. This test is the parity that
// makes "shared, not copied" falsifiable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { materializeOrderWorkspace } from '../helpers/order-workspace.mjs';
import { buildModel } from '../../../.claude/scripts/workspacify-order/lib/levels.mjs';
import { readCrystalToken } from '../../../.claude/scripts/workspacify-order/lib/crystal-token.mjs';
import { readStageTokens } from '../../../src/progress/stage-progress.ts';

const COMPLETED = { steps: { 0: 'pending', 1: 'done', 2: 'done', 3: 'done' }, completed_at: '2026-12-02T00:00:00.000Z' };

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function writeCrystalDocuments(workspace, id, { readme, status }) {
  const directory = workspace.directoryOf(id);
  if (readme !== undefined) writeFileSync(join(directory, 'README.md'), readme);
  if (status !== undefined) writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify(status));
}

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C001 the plan token equals the eleventh header token for every package', (t) => {
  const packages = ['pkg-0001', 'pkg-0002', 'pkg-0003', 'pkg-0004'];
  const workspace = materializeOrderWorkspace({
    packages,
    edges: [['pkg-0002', 'pkg-0001'], ['pkg-0003', 'pkg-0001'], ['pkg-0004', 'pkg-0001']],
    levels: [['pkg-0001'], ['pkg-0002', 'pkg-0003', 'pkg-0004']],
  });
  t.after(() => workspace.remove());
  writeCrystalDocuments(workspace, 'pkg-0001', { readme: '# Package\n', status: COMPLETED });
  writeCrystalDocuments(workspace, 'pkg-0002', { readme: '<::README-RESIDUE::>\n', status: { ...COMPLETED, runs: 3 } });
  writeCrystalDocuments(workspace, 'pkg-0003', { readme: '# Package\n<::TEMPLATE-README::>\n', status: COMPLETED });
  // pkg-0004 has no README, so its token is --.

  const source = {
    root: workspace.root,
    packages: packages.map((id) => ({ path: workspace.pathOf.get(id) })),
  };
  const headerTokens = readStageTokens(source);
  const model = buildModel({
    root: workspace.root,
    treeManifest: workspace.treeManifest,
    allocateManifest: workspace.allocateManifest,
  });

  const expected = new Map([
    ['pkg-0001', '💎'],
    ['pkg-0002', 'C3'],
    ['pkg-0003', 'C?'],
    ['pkg-0004', '--'],
  ]);
  for (const id of packages) {
    const path = workspace.pathOf.get(id);
    const tokens = headerTokens.get(path);
    assert.equal(tokens.length, 11, path);
    assert.equal(tokens.at(-1), expected.get(id), path);
    assert.equal(model.crystalTokens.get(id), expected.get(id), path);
    assert.equal(readCrystalToken(join(workspace.root, path)), expected.get(id), path);
  }
});
