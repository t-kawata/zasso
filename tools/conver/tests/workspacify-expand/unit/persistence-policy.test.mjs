import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  PERSISTENCE_SUFFIXES,
  STORE_CONTRACT_FIELDS,
  detectPersistencePolicy,
  evaluatePersistenceMatrix,
  persistenceRoleShape,
  derivePersistenceBoundaries,
  validateStoreContract,
  validateDeferredIsolation,
  scanStorePortPurity,
} from '../../../.claude/scripts/workspacify-expand/lib/persistence-policy.mjs';
import {
  completePersistencePackages,
  makePackage,
  nonRelationalWorkspace,
  relationalPolicy,
} from '../helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
test('C001 a relational domain store enables the policy', () => {
  const policy = detectPersistencePolicy({
    databasePolicy: relationalPolicy({ domain_store: 'relational', operational_store: 'none' }),
    packages: [],
  });
  assert.equal(policy.enabled, true);
  assert.equal(policy.reason, 'RELATIONAL_DOMAIN_STORE');
  assert.deepEqual(policy.requiredEntries, ['port', ...PERSISTENCE_SUFFIXES]);
});

test('C001 a required operational store enables the policy', () => {
  const policy = detectPersistencePolicy({
    databasePolicy: relationalPolicy({ domain_store: 'external', operational_store: 'required' }),
    packages: [],
  });
  assert.equal(policy.enabled, true);
  assert.equal(policy.reason, 'RELATIONAL_OPERATIONAL_STORE');
});

test('C001 a non-relational workspace is skipped', () => {
  const { packages, databasePolicy } = nonRelationalWorkspace();
  const policy = detectPersistencePolicy({ databasePolicy, packages });
  assert.equal(policy.enabled, false);
  assert.equal(policy.reason, 'NO_RELATIONAL_STORE');
});

test('C001 applicable true with a non-relational store is refused as a contradiction', () => {
  const policy = detectPersistencePolicy({
    databasePolicy: relationalPolicy({ applicable: true, domain_store: 'non-relational', operational_store: 'external' }),
    packages: [],
  });
  assert.equal(policy.enabled, false);
  assert.equal(policy.reason, 'NON_RELATIONAL_SCOPE');
});

test('C001 a KVS -memory package is not counted as the SQL memory backend', () => {
  const { packages, databasePolicy } = nonRelationalWorkspace();
  const matrix = evaluatePersistenceMatrix({ packages, databasePolicy });
  assert.equal(matrix.applied, false);
  assert.deepEqual(matrix.present, []);
  assert.deepEqual(matrix.missing, []);
});

test('C002 the five entries partition present and missing', () => {
  const matrix = evaluatePersistenceMatrix({
    packages: completePersistencePackages(),
    databasePolicy: relationalPolicy(),
  });
  assert.equal(matrix.ok, true);
  assert.equal(matrix.present.length, 5);
  assert.deepEqual(matrix.missing, []);
  assert.deepEqual(matrix.present, ['port', 'memory', 'sqlite', 'postgres', 'mysql']);
});

test('C002 a missing postgres backend is reported by suffix', () => {
  const packages = completePersistencePackages().filter((pkg) => pkg.name !== 'doors-postgres');
  const matrix = evaluatePersistenceMatrix({ packages, databasePolicy: relationalPolicy() });
  assert.deepEqual(matrix.missing, ['postgres']);
  assert.equal(matrix.ok, false);
});

test('C002 a suffixed variant is refused', () => {
  const packages = [...completePersistencePackages(), makePackage('pkg-0099', 'doors-postgresql')];
  const matrix = evaluatePersistenceMatrix({ packages, databasePolicy: relationalPolicy() });
  assert.equal(matrix.findings.some((finding) => finding.code === 'INVALID_BACKEND_SUFFIX'), true);
});

test('C002 duplicate suffixes are reported with both package ids', () => {
  const packages = [...completePersistencePackages(), makePackage('pkg-0099', 'doors-sqlite')];
  const matrix = evaluatePersistenceMatrix({ packages, databasePolicy: relationalPolicy() });
  const duplicate = matrix.duplicates.find((entry) => entry.suffix === 'sqlite');
  assert.equal(duplicate.packageIds.includes('pkg-0099'), true);
  assert.equal(matrix.ok, false);
});

test('C002 a port name ending in an interface role suffix is refused', () => {
  const port = makePackage('pkg-0001', 'doors-core', { layer: 'core', kind: 'production-library' });
  const packages = [port, ...completePersistencePackages().filter((pkg) => pkg.name !== 'doors-store')];
  const matrix = evaluatePersistenceMatrix({
    packages,
    databasePolicy: relationalPolicy({ port_package: 'doors-core' }),
  });
  assert.equal(matrix.findings.some((finding) => finding.code === 'PORT_ROLE_COLLISION'), true);
});

test('C002 an invalid backend status is refused', () => {
  const matrix = evaluatePersistenceMatrix({
    packages: completePersistencePackages(),
    databasePolicy: relationalPolicy({
      backend_status: { memory: 'required', sqlite: 'required', postgres: 'unused', mysql: 'deferred' },
    }),
  });
  assert.equal(matrix.findings.some((finding) => finding.code === 'INVALID_BACKEND_STATUS'), true);
});

test('C002 a deferred backend without a reason is refused', () => {
  const matrix = evaluatePersistenceMatrix({
    packages: completePersistencePackages(),
    databasePolicy: relationalPolicy({ backend_status_reason: {} }),
  });
  assert.equal(matrix.findings.some((finding) => finding.code === 'DEFERRED_REASON_REQUIRED'), true);
});

test('C002 a missing port binding is refused', () => {
  const matrix = evaluatePersistenceMatrix({
    packages: completePersistencePackages(),
    databasePolicy: relationalPolicy({ port_package: undefined }),
  });
  assert.equal(matrix.findings.some((finding) => finding.code === 'PORT_NOT_BOUND'), true);
});

test('C002 a missing backend prefix is refused', () => {
  const packages = completePersistencePackages().filter((pkg) => pkg.name !== 'doors-conformance');
  const matrix = evaluatePersistenceMatrix({
    packages,
    databasePolicy: relationalPolicy({ backend_prefix: undefined }),
  });
  assert.equal(matrix.findings.some((finding) => finding.code === 'BACKEND_PREFIX_NOT_BOUND'), true);
});

test('C004 persistence package shapes are fixed by entry', () => {
  assert.deepEqual(persistenceRoleShape('port'), { layer: 'core', kind: 'production-library' });
  assert.deepEqual(persistenceRoleShape('memory'), { layer: 'adapters', kind: 'adapter' });
  assert.deepEqual(persistenceRoleShape('sqlite'), { layer: 'adapters', kind: 'adapter' });
  assert.deepEqual(persistenceRoleShape('postgres'), { layer: 'adapters', kind: 'adapter' });
  assert.deepEqual(persistenceRoleShape('mysql'), { layer: 'adapters', kind: 'adapter' });
  assert.deepEqual(persistenceRoleShape('suite'), { layer: 'conformance', kind: 'conformance' });
});

test('C005 backend to port and suite to backend boundaries are derived', () => {
  const boundaries = derivePersistenceBoundaries({
    port: { id: 'pkg-0001', name: 'doors-store' },
    backends: [
      { id: 'pkg-0002', name: 'doors-memory', status: 'required' },
      { id: 'pkg-0003', name: 'doors-postgres', status: 'deferred' },
    ],
    suite: { id: 'pkg-0006', name: 'doors-conformance' },
  });
  assert.equal(boundaries.filter((boundary) => boundary.connection_kind === 'store_adapter').length, 2);
  assert.equal(boundaries.filter((boundary) => boundary.connection_kind === 'conformance').length, 1);
  assert.equal(boundaries.some((boundary) => boundary.consumer_package === 'pkg-0001'), false);
  assert.equal(boundaries.some((boundary) => boundary.provider_package === 'pkg-0003' && boundary.connection_kind === 'conformance'), false);
  const storeAdapter = boundaries.find((boundary) => boundary.connection_kind === 'store_adapter');
  for (const clause of ['construction', 'connection_ownership', 'engine_validation', 'migration', 'error_mapping']) {
    assert.equal(storeAdapter.stage2_contract_scope.includes(clause), true);
  }
});

test('C006 the injection contract requires every field', () => {
  const contract = Object.fromEntries(STORE_CONTRACT_FIELDS.map((field) => [field, true]));
  assert.equal(validateStoreContract(contract).ok, true);
  const broken = { ...contract, from_connection: false };
  assert.deepEqual(validateStoreContract(broken).missing, ['from_connection']);
  assert.equal(validateStoreContract(broken).ok, false);
});

test('C006 StorePort purity rejects engine types', () => {
  assert.equal(scanStorePortPurity('fn save(connection: DatabaseConnection)').ok, false);
  assert.equal(scanStorePortPurity('fn save(tx: DatabaseTransaction)').ok, false);
  assert.equal(scanStorePortPurity('use sea_orm::Entity;').ok, false);
  assert.equal(scanStorePortPurity('use sqlx::Row;').ok, false);
  assert.equal(scanStorePortPurity('fn save(value: DomainValue)').ok, true);
});

test('C007 deferred isolation reports product dependency, default binary and ticket reference', () => {
  const findings = validateDeferredIsolation({
    deferred: ['pkg-0004'],
    packages: [
      { id: 'pkg-0001', name: 'doors-store', kind: 'production-library' },
      { id: 'pkg-0002', name: 'doors-rest', kind: 'adapter' },
      { id: 'pkg-0004', name: 'doors-postgres', kind: 'adapter' },
      { id: 'pkg-0006', name: 'doors-conformance', kind: 'conformance' },
    ],
    boundaries: [{ consumer_package: 'pkg-0002', provider_package: 'pkg-0004', connection_kind: 'store_adapter' }],
    defaultBinaries: ['pkg-0004'],
    tickets: [{ title: 'implement doors-postgres', scope: ['pkg-0004'] }],
  });
  assert.deepEqual(
    findings.map((finding) => finding.code).sort(),
    ['DEFERRED_DEFAULT_BINARY', 'DEFERRED_PRODUCT_DEPENDENCY', 'DEFERRED_TICKET_REFERENCE'],
  );
});
