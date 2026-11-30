// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkDatabasePolicy } from '../../../.claude/scripts/workspacify-tree/lib/database-policy.mjs';
import {
  buildAdaptersSection,
  buildPipelineAdapters,
  ensurePersistenceMatrixForTree,
} from '../../../.claude/scripts/workspacify-tree/run.mjs';
import {
  STORE_CONTRACT_FIELDS,
  evaluatePersistenceMatrix,
} from '../../../.claude/scripts/workspacify-expand/lib/persistence-policy.mjs';
import {
  completePersistencePackages,
  makePersistenceDecisions,
  nonRelationalWorkspace,
  relationalPolicy,
} from '../../workspacify-expand/helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
test('C003 the tree persistence self-heal appends every missing entry', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-tree-persistence-unit-'));
  const decisionsPath = join(root, 'DECISIONS.json');
  const decisions = makePersistenceDecisions([], relationalPolicy());
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);

  const result = ensurePersistenceMatrixForTree({ decisions, decisionsPath });
  assert.equal(result.status, 'SELF_HEALED');
  assert.equal(decisions.workspace.some((pkg) => pkg.name === 'doors-store'), true);
  assert.deepEqual(
    ['memory', 'sqlite', 'postgres', 'mysql'].map((suffix) => decisions.workspace.some((pkg) => pkg.name === `doors-${suffix}`)),
    [true, true, true, true],
  );
});

test('C001 a non-RDB tree decisions document is skipped', () => {
  const { packages, databasePolicy } = nonRelationalWorkspace();
  const decisions = makePersistenceDecisions(packages, databasePolicy);
  const result = ensurePersistenceMatrixForTree({ decisions, decisionsPath: join(tmpdir(), 'unused-decisions.json') });
  assert.equal(result.status, 'SKIPPED');
  assert.equal(decisions.workspace.length, packages.length);
});

test('C002 a missing port binding is inferred and persisted', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-tree-persistence-unit-'));
  const decisionsPath = join(root, 'DECISIONS.json');
  const decisions = makePersistenceDecisions([], relationalPolicy({ port_package: undefined }));
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);
  const result = ensurePersistenceMatrixForTree({ decisions, decisionsPath });
  assert.equal(result.status, 'SELF_HEALED');
  assert.equal(decisions.adapters.databasePolicy.port_package, 'workspace-store-port');
  assert.ok(decisions.workspace.some((pkg) => pkg.name === 'workspace-store-port'));
});

test('C002 the raw evaluator still refuses an unbound port', () => {
  const report = evaluatePersistenceMatrix({
    packages: [],
    databasePolicy: relationalPolicy({ port_package: undefined }),
  });
  assert.equal(report.ok, false);
  assert.ok(report.findings.some((finding) => finding.code === 'PORT_NOT_BOUND'));
});

test('C002 C006 G5 passes when the matrix and the injection contracts are complete', () => {
  const packages = completePersistencePackages();
  const storeContract = Object.fromEntries(
    packages
      .filter((pkg) => pkg.kind === 'adapter')
      .map((pkg) => [pkg.id, Object.fromEntries(STORE_CONTRACT_FIELDS.map((field) => [field, true]))]),
  );
  const report = checkDatabasePolicy({
    databasePolicy: relationalPolicy(),
    packages,
    storeContract,
  });
  assert.equal(report.persistence_ok, true);
  assert.deepEqual(report.persistence_findings, []);
});

test('C006 G5 fails when a required backend has no injection contract', () => {
  const report = checkDatabasePolicy({
    databasePolicy: relationalPolicy(),
    packages: completePersistencePackages(),
    storeContract: {},
  });
  assert.equal(report.persistence_ok, false);
  assert.equal(report.persistence_findings.some((finding) => finding.code === 'STORE_CONTRACT_INCOMPLETE'), true);
});

test('C007 G5 fails when a product depends on a deferred backend', () => {
  const packages = completePersistencePackages();
  const rest = { id: 'pkg-0100', name: 'doors-rest', layer: 'adapters', kind: 'adapter' };
  const mysql = packages.find((pkg) => pkg.name === 'doors-mysql');
  const storeContract = Object.fromEntries(
    packages
      .filter((pkg) => pkg.kind === 'adapter')
      .map((pkg) => [pkg.id, Object.fromEntries(STORE_CONTRACT_FIELDS.map((field) => [field, true]))]),
  );
  const report = checkDatabasePolicy({
    databasePolicy: relationalPolicy(),
    packages: [...packages, rest],
    storeContract,
    boundaries: [{ consumer_package: rest.id, provider_package: mysql.id, connection_kind: 'store_adapter' }],
  });
  assert.equal(report.persistence_ok, false);
  assert.equal(report.persistence_findings.some((finding) => finding.code === 'DEFERRED_PRODUCT_DEPENDENCY'), true);
});

test('C008 a legacy applicable policy without matrix fields keeps the old verdict', () => {
  const report = checkDatabasePolicy({ databasePolicy: { applicable: true }, packages: [] });
  assert.equal(report.raw_sql_count, 0);
  assert.equal(report.persistence_ok, true);
  assert.deepEqual(report.persistence_findings, []);
});

test('C006 the tree pipeline and manifest carry the injection contract', () => {
  const storeContract = {
    'pkg-0002': Object.fromEntries(STORE_CONTRACT_FIELDS.map((field) => [field, true])),
  };
  const decisions = {
    adapters: { ports: [], databasePolicy: relationalPolicy(), store_contract: storeContract },
  };
  assert.deepEqual(buildPipelineAdapters(decisions).store_contract, storeContract);
  assert.deepEqual(buildAdaptersSection(decisions).store_contract, storeContract);
});

test('C006 a complete package set repairs a missing injection contract without a new id', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-tree-persistence-repair-'));
  const decisionsPath = join(root, 'DECISIONS.json');
  const packages = completePersistencePackages();
  const decisions = makePersistenceDecisions(packages, relationalPolicy());
  decisions.adapters.store_contract = {};
  decisions.adapters.ports = [];
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);

  const result = ensurePersistenceMatrixForTree({ decisions, decisionsPath });
  assert.equal(result.status, 'PASS');
  assert.equal(decisions.workspace.length, packages.length);
  assert.equal(Object.keys(decisions.adapters.store_contract).length, 4);
  assert.equal(decisions.adapters.ports.some((entry) => entry.engine_model === 'relational'), true);
});
