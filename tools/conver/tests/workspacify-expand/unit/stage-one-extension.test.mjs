// @verifies C004
// [::TICKET::] PX-463 changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mergeTreeExtensionDecisions } from '../../../.claude/scripts/workspacify-expand/lib/stage-one-adapter.mjs';

test('C004 tree decisions receive the derived package, edge, boundary and approval', () => {
  const decisions = {
    workspace: [],
    tree: [{ name: 'crates', path: 'crates', kind: 'dir', children: [] }],
    dependencies: [],
    boundaries: [],
    approvals: [],
  };
  const plan = {
    additions: [{ id: 'pkg-0010', name: 'demo-observer', path: 'crates/demo-observer', kind: 'adapter' }],
    derivedBoundaries: [{
      id: 'boundary-013',
      consumer_package: 'pkg-0010',
      provider_package: 'pkg-0009',
      connection_kind: 'value_only',
      dependency_reason_code: 'canonical-object',
    }],
  };
  const next = mergeTreeExtensionDecisions({ decisions, plan });
  assert.deepEqual(next.workspace.map((pkg) => pkg.id), ['pkg-0010']);
  assert.ok(next.tree[0].children.some((child) => child.path === 'crates/demo-observer'));
  assert.deepEqual(next.dependencies.map((edge) => [edge.from, edge.to]), [['pkg-0010', 'pkg-0009']]);
  assert.deepEqual(next.boundaries.map((boundary) => [boundary.consumer, boundary.provider]), [['pkg-0010', 'pkg-0009']]);
  assert.deepEqual(next.approvals.map((approval) => approval.decisionId), ['pkg-0010']);
  assert.deepEqual(next.adapters.ports.map((port) => port.id), ['port-pkg-0010']);
  assert.equal(next.semantic_review.status, 'APPROVED');
});
