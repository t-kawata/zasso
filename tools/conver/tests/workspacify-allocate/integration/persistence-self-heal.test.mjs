import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ensureAllocatePersistence } from '../../../.claude/scripts/workspacify-allocate/run.mjs';
import {
  makePersistenceManifest,
  makeSeedDecisions,
  relationalPolicy,
} from '../../workspacify-expand/helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
test('C005 C006 C008 the allocate gate self-heals boundaries, contracts and seeds', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-allocate-persistence-integration-'));
  const manifestPath = join(root, 'WORKSPACIFY-TREE-MANIFEST.json');
  const decisionsPath = join(root, 'workspacify', 'allocate', 'DECISIONS.json');
  mkdirSync(join(root, 'workspacify', 'allocate'), { recursive: true });
  const manifest = makePersistenceManifest([], relationalPolicy());
  const decisions = makeSeedDecisions();
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);

  const packages = ensureAllocatePersistence({
    manifest,
    manifestPath,
    manifestDir: root,
    decisions,
    decisionsPath,
  });
  assert.equal(packages.length, 6);

  const writtenManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const writtenDecisions = JSON.parse(readFileSync(decisionsPath, 'utf8'));
  assert.equal(writtenManifest.dependencies.boundaries.filter((boundary) => boundary.connection_kind === 'store_adapter').length, 4);
  assert.equal(writtenManifest.dependencies.boundaries.filter((boundary) => boundary.connection_kind === 'conformance').length, 3);
  assert.equal(writtenManifest.dependencies.boundaries.every((boundary) => /^boundary-\d{3}$/.test(boundary.id)), true);
  assert.equal(writtenManifest.dependencies.dag.implementation_order.serial.length, 6);
  assert.equal(Object.values(writtenManifest.adapters.store_contract).every((contract) => contract.open === true), true);

  const postgres = writtenManifest.workspace.packages.find((pkg) => pkg.name === 'doors-postgres');
  const seed = writtenDecisions.seeds.find((entry) => entry.packageId === postgres.id);
  assert.equal(seed.aiSections[4].includes('StorePort'), true);
  assert.equal(seed.aiSections[10].includes('from_connection'), true);
  assert.equal(seed.aiSections[13].includes('conformance'), true);

  const firstManifestBytes = readFileSync(manifestPath, 'utf8');
  ensureAllocatePersistence({ manifest, manifestPath, manifestDir: root, decisions, decisionsPath });
  assert.equal(readFileSync(manifestPath, 'utf8'), firstManifestBytes);
});
