import { test } from 'node:test';
import assert from 'node:assert/strict';

import { enforcePersistenceMatrix } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';
import {
  buildPersistenceAdditions,
  buildPersistencePlan,
  evaluatePersistenceMatrix,
} from '../../../.claude/scripts/workspacify-expand/lib/persistence-policy.mjs';
import { createIdAllocator } from '../../../.claude/scripts/workspacify-expand/lib/plan.mjs';
import { verifyOrderAgainstStage1 } from '../../../.claude/scripts/workspacify-allocate/lib/implementation-order.mjs';
import { makeManifest, relationalPolicy } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
test('C003 the persistence self-heal adds every missing entry in one iteration', () => {
  let packages = [];
  const result = enforcePersistenceMatrix({
    packages,
    databasePolicy: relationalPolicy(),
    apply: (plan) => {
      packages = [...packages, ...plan.additions];
      return packages;
    },
    reload: () => packages,
  });
  assert.equal(result.status, 'SELF_HEALED');
  assert.equal(result.iterations, 1);
  assert.equal(packages.filter((pkg) => pkg.name === 'doors-store').length, 1);
  assert.deepEqual(
    ['memory', 'sqlite', 'postgres', 'mysql'].map((suffix) => packages.some((pkg) => pkg.name === `doors-${suffix}`)),
    [true, true, true, true],
  );
  assert.equal(packages.some((pkg) => pkg.kind === 'conformance'), true);
});

test('C003 a self-heal that never converges is reported at the budget', () => {
  const result = enforcePersistenceMatrix({
    packages: [],
    databasePolicy: relationalPolicy(),
    apply: () => {},
    reload: () => [],
    maxIterations: 2,
  });
  assert.equal(result.status, 'SELF_HEAL_INCOMPLETE');
  assert.equal(result.iterations, 2);
});

test('C004 additions carry the fixed shapes and next-free ids', () => {
  const plan = buildPersistenceAdditions({
    missing: ['port', 'memory'],
    portPackage: 'doors-store',
    backendPrefix: 'doors',
    packages: [],
    databasePolicy: relationalPolicy(),
  });
  const port = plan.additions.find((addition) => addition.name === 'doors-store');
  const memory = plan.additions.find((addition) => addition.name === 'doors-memory');
  assert.deepEqual({ layer: port.layer, kind: port.kind }, { layer: 'core', kind: 'production-library' });
  assert.deepEqual({ layer: memory.layer, kind: memory.kind }, { layer: 'adapters', kind: 'adapter' });
  assert.equal(plan.additions.every((addition) => /^pkg-\d{4}$/.test(addition.id)), true);
  assert.equal(new Set(plan.additions.map((addition) => addition.id)).size, plan.additions.length);
});

test('C008 stage-one and stage-two plans keep the same order', () => {
  const stageOne = buildPersistencePlan({ manifest: makeManifest([]), databasePolicy: relationalPolicy() });
  const stageTwo = buildPersistencePlan({ manifest: stageOne.manifest, databasePolicy: relationalPolicy() });
  assert.deepEqual(stageTwo.order, stageOne.order);
  assert.equal(stageTwo.additions.length, 0);
  assert.equal(verifyOrderAgainstStage1({ derived: stageTwo.order, manifest: stageTwo.manifest }).ok, true);
});

test('C009 boundary id capacity fails closed', () => {
  const allocator = createIdAllocator({ boundaryIds: ['boundary-999'] });
  assert.throws(() => allocator.nextBoundary(), /ID_CAPACITY_EXCEEDED/);
  const next = createIdAllocator({ packageIds: ['pkg-0009'] });
  assert.equal(next.nextPackage(), 'pkg-0010');
});

test('C010 identical input produces an identical plan', () => {
  const first = buildPersistencePlan({ manifest: makeManifest([]), databasePolicy: relationalPolicy() });
  const second = buildPersistencePlan({ manifest: makeManifest([]), databasePolicy: relationalPolicy() });
  assert.equal(first.planHash, second.planHash);
  assert.deepEqual(second.actions, first.actions);
  assert.equal(second.newPackageIds.length, first.newPackageIds.length);
});

test('C010 an unbound port is a refusal', () => {
  const matrix = evaluatePersistenceMatrix({
    packages: [],
    databasePolicy: relationalPolicy({ port_package: undefined }),
  });
  assert.equal(matrix.findings.some((finding) => finding.code === 'PORT_NOT_BOUND'), true);
});
