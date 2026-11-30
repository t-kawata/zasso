import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ensureAllocatePersistence } from '../../../.claude/scripts/workspacify-allocate/run.mjs';
import {
  completePersistencePackages,
  makePersistenceManifest,
  makeSeedDecisions,
  nonRelationalWorkspace,
  relationalPolicy,
} from '../../workspacify-expand/helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function workspace(packages, databasePolicy) {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-allocate-persistence-unit-'));
  const manifestPath = join(root, 'WORKSPACIFY-TREE-MANIFEST.json');
  const decisionsPath = join(root, 'workspacify', 'allocate', 'DECISIONS.json');
  mkdirSync(join(root, 'workspacify', 'allocate'), { recursive: true });
  const manifest = makePersistenceManifest(packages, databasePolicy);
  const decisions = makeSeedDecisions();
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);
  return { root, manifest, decisions, manifestPath, decisionsPath };
}

test('C003 the allocate persistence self-heal appends every missing entry', () => {
  const input = workspace([], relationalPolicy());
  const packages = ensureAllocatePersistence(input);
  assert.equal(packages.some((pkg) => pkg.name === 'doors-store'), true);
  assert.deepEqual(
    ['memory', 'sqlite', 'postgres', 'mysql'].map((suffix) => packages.some((pkg) => pkg.name === `doors-${suffix}`)),
    [true, true, true, true],
  );
  assert.equal(input.decisions.seeds.length >= 6, true);
});

test('C001 a non-RDB allocate workspace is skipped', () => {
  const { packages, databasePolicy } = nonRelationalWorkspace();
  const input = workspace(packages, databasePolicy);
  const result = ensureAllocatePersistence(input);
  assert.equal(result.length, packages.length);
});

test('C002 a missing port binding is inferred by allocate', () => {
  const input = workspace([], relationalPolicy({ port_package: undefined }));
  const result = ensureAllocatePersistence(input);
  assert.ok(result.some((pkg) => pkg.name === 'workspace-store-port'));
  assert.equal(input.manifest.adapters.database_policy.port_package, 'workspace-store-port');
});

test('C006 a complete package set repairs a missing injection contract without a new id', () => {
  const packages = completePersistencePackages();
  const input = workspace(packages, relationalPolicy());
  const result = ensureAllocatePersistence(input);
  assert.equal(result.length, packages.length);
  assert.equal(Object.keys(input.manifest.adapters.store_contract).length, 4);
  assert.equal(input.decisions.seeds.length >= 6, true);
});
