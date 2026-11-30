import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { enforcePersistenceMatrix } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';
import { applyTreePersistencePlan } from '../../../.claude/scripts/workspacify-expand/lib/stage-one-adapter.mjs';
import { applyAllocatePersistencePlan } from '../../../.claude/scripts/workspacify-expand/lib/stage-two-adapter.mjs';
import {
  makePersistenceDecisions,
  makePersistenceManifest,
  makeSeedDecisions,
  relationalPolicy,
} from '../helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
test('C003 C004 stage one self-heals packages, ports, contracts and boundaries', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-persistence-tree-'));
  const decisionsPath = join(root, 'DECISIONS.json');
  const decisions = makePersistenceDecisions([], relationalPolicy());
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);

  const result = enforcePersistenceMatrix({
    packages: decisions.workspace,
    databasePolicy: decisions.adapters.databasePolicy,
    apply: (plan) => applyTreePersistencePlan({
      decisions,
      decisionsPath,
      plan,
      portPackage: 'doors-store',
      backendPrefix: 'doors',
    }),
    reload: () => decisions.workspace,
  });

  assert.equal(result.status, 'SELF_HEALED');
  const written = JSON.parse(readFileSync(decisionsPath, 'utf8'));
  assert.equal(written.workspace.some((pkg) => pkg.name === 'doors-store'), true);
  assert.equal(written.workspace.some((pkg) => pkg.name === 'doors-memory'), true);
  assert.equal(written.adapters.ports.some((port) => port.engine_model === 'relational'), true);
  assert.equal(Object.keys(written.adapters.store_contract).length >= 4, true);
  assert.equal(written.boundaries.some((boundary) => boundary.connectionKind === 'store_adapter'), true);
  assert.equal(written.boundaries.some((boundary) => boundary.connectionKind === 'conformance'), true);
});

test('C005 C006 stage two self-heals packages, boundaries, seeds and contracts', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-persistence-allocate-'));
  const manifestPath = join(root, 'WORKSPACIFY-TREE-MANIFEST.json');
  const decisionsPath = join(root, 'workspacify', 'allocate', 'DECISIONS.json');
  mkdirSync(join(root, 'workspacify', 'allocate'), { recursive: true });
  const manifest = makePersistenceManifest([], relationalPolicy());
  const decisions = makeSeedDecisions();
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);

  const result = enforcePersistenceMatrix({
    packages: manifest.workspace.packages,
    databasePolicy: manifest.adapters.database_policy,
    apply: (plan) => {
      const applied = applyAllocatePersistencePlan({
        manifest,
        plan,
        decisions,
        portPackage: 'doors-store',
        backendPrefix: 'doors',
        manifestPath,
        decisionsPath,
      });
      manifest.workspace = applied.manifest.workspace;
      manifest.dependencies = applied.manifest.dependencies;
      manifest.integrity = applied.manifest.integrity;
      manifest.adapters = applied.manifest.adapters;
      manifest.law_scope = applied.manifest.law_scope;
      return applied.packages;
    },
    reload: () => manifest.workspace.packages,
  });

  assert.equal(result.status, 'SELF_HEALED');
  const writtenManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.equal(writtenManifest.workspace.packages.length, 6);
  assert.equal(writtenManifest.dependencies.boundaries.some((boundary) => boundary.connection_kind === 'store_adapter'), true);
  assert.equal(writtenManifest.dependencies.boundaries.some((boundary) => boundary.connection_kind === 'conformance'), true);
  assert.equal(Object.keys(writtenManifest.adapters.store_contract).length >= 4, true);

  const writtenDecisions = JSON.parse(readFileSync(decisionsPath, 'utf8'));
  assert.equal(writtenDecisions.seeds.length >= 6, true);
  const newSeed = writtenDecisions.seeds.find((seed) => seed.packageId === writtenManifest.workspace.packages.find((pkg) => pkg.name === 'doors-postgres').id);
  assert.equal(newSeed.aiSections[4].includes('StorePort'), true);
  assert.equal(newSeed.aiSections[10].includes('from_connection'), true);
});
