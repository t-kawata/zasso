// @verifies C004
// @verifies C004/precondition
// @verifies C004/postcondition
// @verifies C004/invariant
// [::TICKET::] PX-463 changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildDerivedExtensionPlan } from '../../../.claude/scripts/workspacify-expand/lib/package-derivation.mjs';
import { assertAdditivePlan } from '../../../.claude/scripts/workspacify-expand/lib/plan.mjs';
import { makeManifest, makePackage, makeRequest } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function baseManifest() {
  const manifest = makeManifest([
    makePackage('pkg-0009', 'demo-core', { path: 'crates/demo-core', layer: 'core', kind: 'production-library' }),
  ]);
  manifest.dependencies.boundaries = [{
    id: 'boundary-012',
    consumer_package: 'pkg-0009',
    provider_package: 'pkg-0009',
    connection_kind: 'value_only',
    dependency_reason_code: 'canonical-object',
  }];
  return manifest;
}

test('C004 derives next-free package and boundary ids without renumbering', () => {
  const manifest = baseManifest();
  const plan = buildDerivedExtensionPlan({
    manifest,
    prefix: 'demo',
    request: makeRequest({
      packages: [{
        name: 'demo-observer',
        path: 'crates/demo-observer',
        kind: 'adapter',
        layer: 'adapters',
        consumes: [{ to: 'demo-core', connection_kind: 'typed_protocol_input', reason_code: 'operation-envelope' }],
      }],
    }),
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.packages.at(-1).id, 'pkg-0010');
  assert.deepEqual(plan.newPackageIds, ['pkg-0010']);
  assert.equal(plan.boundaries.at(-1).id, 'boundary-013');
  assert.equal(plan.boundaries.at(-1).consumer_package, 'pkg-0010');
  assert.equal(plan.boundaries.at(-1).provider_package, 'pkg-0009');
  assert.equal(plan.boundaries[0].id, 'boundary-012');
  assert.ok(plan.manifest.dependencies.dag.canonical_edges.some(
    (edge) => edge.from === 'pkg-0010' && edge.to === 'pkg-0009',
  ));
  assert.equal(assertAdditivePlan({ plan, manifest }), true);
  assert.deepEqual(plan.manifest.workspace.packages.map((pkg) => pkg.id), ['pkg-0009', 'pkg-0010']);
});

test('C004 appends the tree node and one approval per derived package', () => {
  const plan = buildDerivedExtensionPlan({
    manifest: baseManifest(),
    prefix: 'demo',
    request: makeRequest({ packages: [{ name: 'demo-observer', path: 'crates/demo-observer' }] }),
  });
  assert.equal(plan.ok, true);
  const crates = plan.manifest.workspace.tree.find((node) => node.path === 'crates');
  assert.ok(crates.children.some((child) => child.path === 'crates/demo-observer'));
  assert.deepEqual(plan.approvals.map((approval) => approval.decisionId), ['pkg-0010']);
});

test('C004 refuses a duplicate existing package name or path', () => {
  const duplicateName = buildDerivedExtensionPlan({
    manifest: baseManifest(),
    prefix: 'demo',
    request: makeRequest({ packages: [{ name: 'demo-core', path: 'crates/demo-other' }] }),
  });
  assert.equal(duplicateName.ok, false);
  assert.equal(duplicateName.findings[0].code, 'PACKAGE_REFERENCE_INVALID');

  const duplicatePath = buildDerivedExtensionPlan({
    manifest: baseManifest(),
    prefix: 'demo',
    request: makeRequest({ packages: [{ name: 'demo-new', path: 'crates/demo-core' }] }),
  });
  assert.equal(duplicatePath.ok, false);
  assert.match(duplicatePath.findings[0].fix, /rename or add the missing package/);
});

test('C004 refuses a dependency that names an unknown package', () => {
  const plan = buildDerivedExtensionPlan({
    manifest: baseManifest(),
    prefix: 'demo',
    request: makeRequest({
      packages: [{
        name: 'demo-observer',
        path: 'crates/demo-observer',
        consumes: [{ to: 'demo-missing', connection_kind: 'typed_protocol_input', reason_code: 'operation-envelope' }],
      }],
    }),
  });
  assert.equal(plan.ok, false);
  assert.equal(plan.findings[0].code, 'PACKAGE_REFERENCE_INVALID');
  assert.equal(plan.findings[0].field, 'packages[0].consumes[0].to');
});

test('C004 refuses an explicit boundary whose provider is unknown', () => {
  const plan = buildDerivedExtensionPlan({
    manifest: baseManifest(),
    prefix: 'demo',
    request: makeRequest({
      packages: [{ name: 'demo-observer', path: 'crates/demo-observer' }],
      boundaries: [{
        consumer: 'demo-observer',
        provider: 'demo-missing',
        connection_kind: 'typed_protocol_input',
        reason_code: 'operation-envelope',
      }],
    }),
  });
  assert.equal(plan.ok, false);
  assert.equal(plan.findings[0].field, 'boundaries[0].provider');
});

test('C004 reports an unknown tree root as a finding instead of throwing', () => {
  const plan = buildDerivedExtensionPlan({
    manifest: baseManifest(),
    prefix: 'demo',
    request: makeRequest({ packages: [{ name: 'demo-observer', path: 'src/demo-observer' }] }),
  });
  assert.equal(plan.ok, false);
  assert.equal(plan.findings[0].code, 'PACKAGE_PATH_INVALID');
  assert.equal(plan.findings[0].field, 'packages[0].path');
  assert.match(plan.findings[0].fix, /existing tree root/);
});
