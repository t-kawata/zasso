// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
// @verifies C001
//
// Interface evidence is the only activation condition for the nine roles. It
// cannot be turned off by a missing profile, and a second run is a no-op.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  detectMandatoryRolePolicy,
  evaluateMandatoryRoles,
} from '../../../.claude/scripts/workspacify-expand/lib/policy.mjs';
import { enforceMandatoryRoles } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';

test('C001 precondition: the catalog and optional profile and units are readable; every role suffix is known', () => {
  const packages = [{ id: 'pkg-0001', name: 'demo-rest', path: 'crates/demo-rest', layer: 'adapters' }];
  const policy = detectMandatoryRolePolicy({ profile: null, units: [], packages });
  assert.equal(policy.enabled, true);
  assert.deepEqual(evaluateMandatoryRoles({ packages, prefix: 'demo' }).present, ['rest']);
});

test('C001 one interface-suffixed package enables the nine-role policy', () => {
  const policy = detectMandatoryRolePolicy({
    profile: null,
    units: [],
    packages: [{ id: 'pkg-0001', name: 'demo-rest', path: 'crates/interfaces/demo-rest', layer: 'interfaces' }],
  });
  assert.equal(policy.enabled, true);
  assert.deepEqual(policy.evidence, ['package:interface-suffix']);
});

test('C001 a workspace without interface evidence stays disabled', () => {
  const policy = detectMandatoryRolePolicy({
    profile: null,
    units: [],
    packages: [{ id: 'pkg-0001', name: 'demo-library', path: 'crates/demo-library', layer: 'core' }],
  });
  assert.equal(policy.enabled, false);
  assert.deepEqual(policy.evidence, []);
});

test('C001 the missing set is exactly the eight other roles', () => {
  const evaluation = evaluateMandatoryRoles({
    packages: [{ id: 'pkg-0001', name: 'demo-rest', path: 'crates/interfaces/demo-rest', layer: 'interfaces' }],
    prefix: 'demo',
  });
  assert.equal(evaluation.applied, true);
  assert.deepEqual(evaluation.missing, [
    'core', 'operation', 'websocket', 'cli', 'grpc', 'mcp', 'a2a', 'conformance',
  ]);
});

test('C001 the self-heal adds every missing role and the second run is a no-op', () => {
  let packages = [{ id: 'pkg-0001', name: 'demo-rest', path: 'crates/demo-rest', layer: 'adapters', kind: 'adapter' }];
  let allocated = 0;
  const apply = (plan) => {
    allocated += plan.additions.length;
    packages = [...packages, ...plan.additions];
    return packages;
  };
  const reload = () => packages;

  const first = enforceMandatoryRoles({
    packages,
    prefix: 'demo',
    apply,
    reload,
  });
  assert.equal(first.status, 'SELF_HEALED');
  assert.equal(allocated, 8);
  assert.deepEqual(
    packages.map((pkg) => pkg.name).sort(),
    ['demo-a2a', 'demo-cli', 'demo-conformance', 'demo-core', 'demo-grpc', 'demo-mcp', 'demo-operation', 'demo-rest', 'demo-websocket'],
  );

  const second = enforceMandatoryRoles({ packages, prefix: 'demo', apply, reload });
  assert.equal(second.status, 'PASS');
  assert.equal(allocated, 8);
});
