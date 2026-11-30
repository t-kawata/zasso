// @verifies C002
// @verifies C003
//
// Legacy relational declarations must enable the persistence matrix without a
// new explicit field, and the inferred port and prefix must be persisted so a
// second run is byte-identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  inferBackendFamily,
  resolvePersistenceDeclaration,
} from '../../../.claude/scripts/workspacify-expand/lib/persistence-policy.mjs';

// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function gaiaLikePackages() {
  return [
    {
      id: 'pkg-0015',
      name: 'gaia-ports',
      path: 'crates/ports/gaia-ports',
      layer: 'ports',
      kind: 'production-library',
      responsibilities: ['owns StorePort and every external capability trait'],
    },
    { id: 'pkg-0025', name: 'gaia-store-memory', path: 'crates/adapters/storage/gaia-store-memory', layer: 'adapters', kind: 'adapter' },
    { id: 'pkg-0026', name: 'gaia-store-sqlite', path: 'crates/adapters/storage/gaia-store-sqlite', layer: 'adapters', kind: 'adapter' },
    { id: 'pkg-0027', name: 'gaia-store-postgres', path: 'crates/adapters/storage/gaia-store-postgres', layer: 'adapters', kind: 'adapter' },
    { id: 'pkg-0028', name: 'gaia-store-mysql', path: 'crates/adapters/storage/gaia-store-mysql', layer: 'adapters', kind: 'adapter' },
  ];
}

test('C002 required_engines and orm are relational evidence', () => {
  const resolution = resolvePersistenceDeclaration({
    databasePolicy: {
      applicable: true,
      rawSqlProhibited: true,
      orm: 'SeaORM 2.x',
      required_engines: ['SQLite', 'PostgreSQL', 'MySQL'],
    },
    packages: gaiaLikePackages(),
  });
  assert.equal(resolution.enabled, true);
  assert.equal(resolution.reason, 'RELATIONAL_LEGACY_EVIDENCE');
  assert.equal(resolution.backendPrefix, 'gaia-store');
  assert.equal(resolution.portPackage, 'gaia-ports');
});

test('C003 required engines determine required backend status', () => {
  const resolution = resolvePersistenceDeclaration({
    databasePolicy: {
      applicable: true,
      required_engines: ['SQLite', 'PostgreSQL', 'MySQL'],
    },
    packages: gaiaLikePackages(),
  });
  assert.equal(resolution.databasePolicy.backend_status.memory, 'required');
  assert.equal(resolution.databasePolicy.backend_status.sqlite, 'required');
  assert.equal(resolution.databasePolicy.backend_status.postgres, 'required');
  assert.equal(resolution.databasePolicy.backend_status.mysql, 'required');
});

test('C002 an engine declaration enables the matrix and defaults other backends to deferred', () => {
  const resolution = resolvePersistenceDeclaration({
    databasePolicy: { applicable: true, engine: 'sqlite', orm: 'sea-orm-2.x' },
    packages: [{ id: 'pkg-0001', name: 'doors-core', path: 'crates/doors-core', layer: 'core', kind: 'production-library' }],
  });
  assert.equal(resolution.enabled, true);
  assert.equal(resolution.reason, 'RELATIONAL_LEGACY_EVIDENCE');
  assert.equal(resolution.backendPrefix, 'doors-store');
  assert.equal(resolution.portPackage, 'doors-store-port');
  assert.equal(resolution.databasePolicy.backend_status.memory, 'required');
  assert.equal(resolution.databasePolicy.backend_status.sqlite, 'required');
  assert.equal(resolution.databasePolicy.backend_status.postgres, 'deferred');
  assert.equal(resolution.databasePolicy.backend_status.mysql, 'deferred');
  assert.ok(resolution.databasePolicy.backend_status_reason.postgres.length > 0);
  assert.ok(resolution.databasePolicy.backend_status_reason.mysql.length > 0);
});

test('C002 applicability without relational evidence stays disabled', () => {
  const resolution = resolvePersistenceDeclaration({
    databasePolicy: { applicable: true, rawSqlProhibited: true },
    packages: [{ id: 'pkg-0001', name: 'crystal-core', path: 'crates/crystal-core', layer: 'core', kind: 'production-library' }],
  });
  assert.equal(resolution.enabled, false);
  assert.equal(resolution.reason, 'LEGACY_APPLICABLE_WITHOUT_MATRIX');
});

test('C002 a non-relational store never enables the SQL matrix', () => {
  const resolution = resolvePersistenceDeclaration({
    databasePolicy: { applicable: true, domain_store: 'non-relational', operational_store: 'external', engine: 'sqlite' },
    packages: [{ id: 'pkg-0001', name: 'doors-store', path: 'crates/doors-store', layer: 'adapters', kind: 'adapter' }],
  });
  assert.equal(resolution.enabled, false);
  assert.equal(resolution.reason, 'NON_RELATIONAL_SCOPE');
});

test('C003 the inferred declaration is stable across runs', () => {
  const first = resolvePersistenceDeclaration({
    databasePolicy: { applicable: true, engine: 'sqlite' },
    packages: [{ id: 'pkg-0001', name: 'doors-core', path: 'crates/doors-core', layer: 'core', kind: 'production-library' }],
  });
  const second = resolvePersistenceDeclaration({
    databasePolicy: first.databasePolicy,
    packages: [],
  });
  assert.deepEqual(second.databasePolicy, first.databasePolicy);
  assert.equal(second.backendPrefix, first.backendPrefix);
  assert.equal(second.portPackage, first.portPackage);
});

test('C003 inferBackendFamily returns the unique backend family', () => {
  assert.equal(inferBackendFamily(gaiaLikePackages()), 'gaia-store');
  assert.equal(inferBackendFamily([{ name: 'doors-core' }]), null);
  assert.equal(inferBackendFamily([
    { name: 'alpha-store-sqlite' },
    { name: 'alpha-store-mysql' },
    { name: 'beta-store-sqlite' },
  ]), 'alpha-store');
});
