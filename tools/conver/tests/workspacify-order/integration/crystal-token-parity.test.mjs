// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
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
import { writeCrystalPackage } from '../helpers/crystal-package.mjs';
import { buildModel } from '../../../.claude/scripts/workspacify-order/lib/levels.mjs';
import { readCrystalDisplayToken } from '../../../.claude/scripts/workspacify-order/lib/crystal-completion.mjs';
import { readStageTokens } from '../../../src/progress/stage-progress.ts';

const COMPLETED_AT = '2026-12-02T00:00:00.000Z';

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C001 the plan token equals the eleventh header token for every package', (t) => {
  const packages = ['pkg-0001', 'pkg-0002', 'pkg-0003', 'pkg-0004'];
  const workspace = materializeOrderWorkspace({
    packages,
    edges: [['pkg-0002', 'pkg-0001'], ['pkg-0003', 'pkg-0001'], ['pkg-0004', 'pkg-0001']],
    levels: [['pkg-0001'], ['pkg-0002', 'pkg-0003', 'pkg-0004']],
  });
  t.after(() => workspace.remove());
  writeCrystalPackage(workspace.directoryOf('pkg-0001'), { readme: '# Package\n', completedAt: COMPLETED_AT });
  writeCrystalPackage(workspace.directoryOf('pkg-0002'), {
    readme: '<::README-RESIDUE::>\n',
    runs: 3,
    completedAt: COMPLETED_AT,
  });
  writeCrystalPackage(workspace.directoryOf('pkg-0003'), {
    readme: '# Package\n<::TEMPLATE-README::>\n',
    completedAt: COMPLETED_AT,
  });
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
    assert.equal(readCrystalDisplayToken(join(workspace.root, path)), expected.get(id), path);
  }
});

test('C006 amend-pending and raw-complete stale packages agree on C? across all display surfaces', (t) => {
  const packages = ['pkg-0001', 'pkg-0002'];
  const workspace = materializeOrderWorkspace({
    packages,
    edges: [['pkg-0002', 'pkg-0001']],
    levels: [['pkg-0001'], ['pkg-0002']],
  });
  t.after(() => workspace.remove());
  writeCrystalPackage(workspace.directoryOf('pkg-0001'), {
    readme: '# Package\n',
    ticketStatus: 'todo',
    completedAt: COMPLETED_AT,
  });
  writeCrystalPackage(workspace.directoryOf('pkg-0002'), {
    readme: '# Package\n',
    staleAfterDigest: true,
    completedAt: COMPLETED_AT,
  });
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
  for (const id of packages) {
    const path = workspace.pathOf.get(id);
    assert.equal(headerTokens.get(path)?.at(-1), 'C?', path);
    assert.equal(model.crystalTokens.get(id), 'C?', path);
    assert.equal(readCrystalDisplayToken(join(workspace.root, path)), 'C?', path);
  }
});
