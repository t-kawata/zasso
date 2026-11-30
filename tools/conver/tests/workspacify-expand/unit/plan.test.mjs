import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  assertAdditivePlan,
  buildExtensionPlan,
  createIdAllocator,
} from '../../../.claude/scripts/workspacify-expand/lib/plan.mjs';
import { completePackages, makeManifest, makePackage } from '../helpers/fixtures.mjs';

test('C010 ids are next-free and boundary capacity is enforced', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const ids = createIdAllocator({ packageIds: ['pkg-0008'], boundaryIds: ['boundary-012'] });
  assert.equal(ids.nextPackage(), 'pkg-0009');
  assert.equal(ids.nextBoundary(), 'boundary-013');
  const full = createIdAllocator({ packageIds: [], boundaryIds: ['boundary-999'] });
  assert.throws(() => full.nextBoundary(), /ID_CAPACITY_EXCEEDED/);
});

test('C004 plan appends packages, tree nodes, edges and boundaries only', () => {
  const packages = completePackages().filter((pkg) => pkg.name !== 'doors-mcp' && pkg.name !== 'doors-a2a');
  const manifest = makeManifest(packages);
  const plan = buildExtensionPlan({
    manifest,
    prefix: 'doors',
    additions: [makePackage('pkg-0010', 'doors-mcp'), makePackage('pkg-0011', 'doors-a2a')],
  });
  assert.equal(plan.actions.every((action) => action.kind === 'create'), true);
  assert.deepEqual(plan.existingPackageIds, packages.map((pkg) => pkg.id));
  assert.deepEqual(plan.packages.filter((pkg) => !plan.existingPackageIds.includes(pkg.id)).map((pkg) => pkg.id), ['pkg-0010', 'pkg-0011']);
  assert.equal(plan.boundaries.length > 0, true);
  assert.equal(plan.manifest.workspace.tree[0].children.length, packages.length + 2);
});

test('C004 a non-additive change is rejected with the exact field', () => {
  const packages = completePackages();
  const manifest = makeManifest(packages);
  assert.throws(
    () => assertAdditivePlan({
      manifest,
      plan: { actions: [{ kind: 'delete', path: 'crates/doors-rest' }], existingPackageIds: packages.map((pkg) => pkg.id) },
    }),
    /NON_ADDITIVE_CHANGE: actions\[0\]/,
  );
  assert.throws(
    () => assertAdditivePlan({
      manifest,
      plan: { actions: [], existingPackageIds: [packages[0].id], packages: packages.map((pkg) => (pkg.id === packages[0].id ? { ...pkg, path: 'crates/moved' } : pkg)) },
    }),
    /NON_ADDITIVE_CHANGE: pkg-0001.path/,
  );
});
