// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
// PX-482 @verifies C003 @verifies C004
// The token is a column of its own: every line pads the token to the workspace
// maximum, the critical marker follows it, and the first pipeline field still
// starts at markColumn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { materializeOrderWorkspace } from '../helpers/order-workspace.mjs';
import { buildModel, displayWidth, markColumnFor } from '../../../.claude/scripts/workspacify-order/lib/levels.mjs';
import { renderPlan } from '../../../.claude/scripts/workspacify-order/lib/render.mjs';

const COMPLETED = { steps: { 0: 'pending', 1: 'done', 2: 'done', 3: 'done' }, completed_at: '2026-12-02T00:00:00.000Z' };

/** Write the two crystalize documents the token reader inspects. */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function writeCrystalDocuments(workspace, id, { readme, status }) {
  const directory = workspace.directoryOf(id);
  if (readme !== undefined) writeFileSync(join(directory, 'README.md'), readme);
  if (status !== undefined) writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify(status));
}

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function modelOf(workspace) {
  return buildModel({
    root: workspace.root,
    treeManifest: workspace.treeManifest,
    allocateManifest: workspace.allocateManifest,
  });
}

/** The display column where a needle starts. */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function columnOf(text, needle) {
  const index = text.indexOf(needle);
  assert.notEqual(index, -1, `missing ${needle}: ${text}`);
  return displayWidth(text.slice(0, index));
}

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C003 a two-column workspace prints the gem, C3 and -- before the path', (t) => {
  const workspace = materializeOrderWorkspace({
    packages: ['pkg-0001', 'pkg-0002', 'pkg-0003', 'pkg-0004'],
    edges: [['pkg-0002', 'pkg-0001'], ['pkg-0003', 'pkg-0001'], ['pkg-0004', 'pkg-0001']],
    levels: [['pkg-0001'], ['pkg-0002', 'pkg-0003', 'pkg-0004']],
  });
  t.after(() => workspace.remove());
  writeCrystalDocuments(workspace, 'pkg-0001', { readme: '# Package\n', status: COMPLETED });
  writeCrystalDocuments(workspace, 'pkg-0002', { readme: '# Package\n', status: COMPLETED });
  writeCrystalDocuments(workspace, 'pkg-0003', { readme: '<::README-RESIDUE::>\n', status: { ...COMPLETED, runs: 3 } });
  // pkg-0004 has no README, so its token is --.

  const model = modelOf(workspace);
  const lines = renderPlan(model).split('\n');
  const lineOf = (suffix) => lines.find((line) => line.includes(`crates/protocol/${suffix}`));

  assert.equal(model.crystalTokenWidth, 2);
  assert.match(lineOf('package-1'), /^ {2}💎 \* crates\/protocol\/package-1/);
  assert.match(lineOf('package-2'), /^ {2}💎 \* crates\/protocol\/package-2/);
  assert.match(lineOf('package-3'), /^ {2}C3 crates\/protocol\/package-3/);
  assert.doesNotMatch(lineOf('package-3'), /\* crates\/protocol\/package-3/);
  assert.match(lineOf('package-4'), /^ {2}-- crates\/protocol\/package-4/);

  for (const line of lines.filter((entry) => entry.includes('🔳'))) {
    assert.equal(columnOf(line, '🔳'), model.markColumn, line);
  }
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C003 C10 widens the token column for every package and keeps the fields aligned', (t) => {
  const workspace = materializeOrderWorkspace({
    packages: ['pkg-0001', 'pkg-0002'],
    edges: [['pkg-0002', 'pkg-0001']],
    levels: [['pkg-0001'], ['pkg-0002']],
  });
  t.after(() => workspace.remove());
  writeCrystalDocuments(workspace, 'pkg-0001', { readme: '# Package\n', status: COMPLETED });
  writeCrystalDocuments(workspace, 'pkg-0002', { readme: '<::README-RESIDUE::>\n', status: { ...COMPLETED, runs: 10 } });

  const model = modelOf(workspace);
  const lines = renderPlan(model).split('\n');
  const gemLine = lines.find((line) => line.includes('package-1'));
  const tenLine = lines.find((line) => line.includes('package-2'));

  assert.equal(model.crystalTokenWidth, 3);
  assert.match(gemLine, /^ {2}💎 {2}\* crates\/protocol\/package-1/);
  assert.match(tenLine, /^ {2}C10 \* crates\/protocol\/package-2/);
  for (const line of lines.filter((entry) => entry.includes('🔳'))) {
    assert.equal(columnOf(line, '🔳'), model.markColumn, line);
  }
  assert.equal(markColumnFor(10, 3), 19);
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C004 a non-critical package prints no star and the marker never precedes the token', (t) => {
  const workspace = materializeOrderWorkspace({
    packages: ['pkg-0001', 'pkg-0002', 'pkg-0003'],
    edges: [['pkg-0002', 'pkg-0001'], ['pkg-0003', 'pkg-0001']],
    levels: [['pkg-0001'], ['pkg-0002', 'pkg-0003']],
  });
  t.after(() => workspace.remove());

  const model = modelOf(workspace);
  const text = renderPlan(model);

  assert.equal(model.criticalChain.includes('pkg-0003'), false);
  assert.match(text, /^ {2}-- crates\/protocol\/package-3/m);
  assert.doesNotMatch(text, /\* crates\/protocol\/package-3/);
  assert.doesNotMatch(text, /crates\/protocol\/package-3 \*/);
});
