// @verifies C002
// @verifies C004
//
// The legacy declaration and the self-heal are one path: normalize first, then
// add exactly the missing entries. A non-relational workspace is untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { enforcePersistenceMatrix } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';
import { resolvePersistenceDeclaration } from '../../../.claude/scripts/workspacify-expand/lib/persistence-policy.mjs';

// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function doorsLikePackages() {
  return [
    { id: 'pkg-0001', name: 'doors-core', path: 'crates/doors-core', layer: 'core', kind: 'production-library' },
    { id: 'pkg-0007', name: 'doors-conformance', path: 'crates/doors-conformance', layer: 'conformance', kind: 'conformance' },
  ];
}

// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function heal({ databasePolicy, packages }) {
  const resolution = resolvePersistenceDeclaration({ databasePolicy, packages });
  if (!resolution.enabled) return { resolution, packages, status: 'SKIPPED' };
  let current = packages;
  const apply = (plan) => {
    current = [...current, ...plan.additions];
    return current;
  };
  const result = enforcePersistenceMatrix({
    packages: current,
    databasePolicy: resolution.databasePolicy,
    apply,
    reload: () => current,
  });
  if (result.status === 'PASS') {
    apply({ additions: [] });
  }
  return { resolution, packages: current, status: result.status };
}

test('C004 precondition: the normalized declaration is enabled and the catalog carries ids', () => {
  const packages = doorsLikePackages();
  const resolution = resolvePersistenceDeclaration({
    databasePolicy: { applicable: true, engine: 'sqlite' },
    packages,
  });
  assert.equal(resolution.enabled, true);
  assert.equal(packages.every((pkg) => typeof pkg.id === 'string'), true);
});

test('C002 C004 a legacy engine declaration heals the five entries', () => {
  const result = heal({
    databasePolicy: { applicable: true, engine: 'sqlite', orm: 'sea-orm-2.x' },
    packages: doorsLikePackages(),
  });
  assert.equal(result.resolution.enabled, true);
  assert.equal(result.status, 'SELF_HEALED');
  const names = result.packages.map((pkg) => pkg.name).sort();
  assert.deepEqual(names.filter((name) => /-store-(memory|sqlite|postgres|mysql)$/.test(name)), [
    'doors-store-memory', 'doors-store-mysql', 'doors-store-postgres', 'doors-store-sqlite',
  ]);
  assert.ok(names.includes('doors-store-port'));
});

test('C004 the second self-heal is a no-op', () => {
  const first = heal({
    databasePolicy: { applicable: true, engine: 'sqlite' },
    packages: doorsLikePackages(),
  });
  const second = heal({
    databasePolicy: first.resolution.databasePolicy,
    packages: first.packages,
  });
  assert.equal(second.status, 'PASS');
  assert.deepEqual(second.packages.map((pkg) => pkg.id), first.packages.map((pkg) => pkg.id));
});

test('C002 a non-relational declaration is skipped and the catalog is unchanged', () => {
  const packages = doorsLikePackages();
  const result = heal({
    databasePolicy: { applicable: true, rawSqlProhibited: true },
    packages,
  });
  assert.equal(result.resolution.enabled, false);
  assert.equal(result.status, 'SKIPPED');
  assert.deepEqual(result.packages.map((pkg) => pkg.id), packages.map((pkg) => pkg.id));
});
