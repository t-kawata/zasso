import { test } from 'node:test';
import assert from 'node:assert/strict';

import { evaluateMandatoryRoles } from '../../../.claude/scripts/workspacify-expand/lib/policy.mjs';
import { applyPlanToManifest, buildExtensionPlan } from '../../../.claude/scripts/workspacify-expand/lib/plan.mjs';
import { makeManifest, makePackage } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
function packageFor(prefix, role, index, path) {
  const layer = role === 'core' || role === 'operation' ? 'core' : role === 'conformance' ? 'conformance' : 'adapters';
  const kind = role === 'conformance' ? 'conformance' : role === 'core' || role === 'operation' ? 'production-library' : 'adapter';
  return makePackage(`pkg-${String(index).padStart(4, '0')}`, `${prefix}-${role}`, { path, layer, kind });
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
function fillMissing({ prefix, existing, pathFor }) {
  const manifest = makeManifest(existing);
  const before = evaluateMandatoryRoles({ packages: existing, prefix });
  const additions = before.missing.map((role, offset) => packageFor(prefix, role, existing.length + offset + 1, pathFor(role)));
  const plan = buildExtensionPlan({ manifest, prefix, additions });
  const next = applyPlanToManifest(manifest, plan);
  return { before, next, after: evaluateMandatoryRoles({ packages: next.workspace.packages, prefix }), plan };
}

test('doors flat shape completes missing mcp and a2a', () => {
  const existing = ['core', 'operation', 'rest', 'websocket', 'cli', 'grpc', 'conformance']
    .map((role, index) => packageFor('doors', role, index + 1, `crates/doors-${role}`));
  const { before, after, plan } = fillMissing({ prefix: 'doors', existing, pathFor: (role) => `crates/doors-${role}` });
  assert.deepEqual(before.missing, ['mcp', 'a2a']);
  assert.equal(after.ok, true);
  assert.equal(plan.packages.filter((pkg) => !plan.existingPackageIds.includes(pkg.id)).length, 2);
});

test('crystal nested shape completes missing mcp and a2a', () => {
  const existing = ['core', 'operation', 'rest', 'websocket', 'cli', 'grpc', 'conformance']
    .map((role, index) => packageFor('crystal', role, index + 1, role === 'core' || role === 'operation' || role === 'conformance'
      ? `crates/crystal-${role}`
      : `crates/transports/crystal-${role}`));
  const { before, after } = fillMissing({
    prefix: 'crystal',
    existing,
    pathFor: (role) => `crates/transports/crystal-${role}`,
  });
  assert.deepEqual(before.missing, ['mcp', 'a2a']);
  assert.equal(after.ok, true);
});

test('gaia layered shape completes missing grpc, mcp and a2a', () => {
  const existing = ['core', 'operation', 'rest', 'websocket', 'cli', 'conformance']
    .map((role, index) => packageFor('gaia', role, index + 1, role === 'core'
      ? 'crates/core/gaia-core'
      : role === 'conformance'
        ? 'crates/conformance/gaia-conformance'
        : `crates/interfaces/gaia-${role}`));
  const { before, after } = fillMissing({
    prefix: 'gaia',
    existing,
    pathFor: (role) => `crates/interfaces/gaia-${role}`,
  });
  assert.deepEqual(before.missing, ['grpc', 'mcp', 'a2a']);
  assert.equal(after.ok, true);
});
