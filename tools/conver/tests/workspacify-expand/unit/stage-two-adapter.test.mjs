import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { computeSelfHash } from '../../../.claude/scripts/workspacify-tree/lib/render.mjs';
import { applyAllocateRolePlan, ensureSeedDecisions } from '../../../.claude/scripts/workspacify-expand/lib/stage-two-adapter.mjs';
import { buildExtensionPlan } from '../../../.claude/scripts/workspacify-expand/lib/plan.mjs';
import { completePackages, makeManifest, makePackage } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
function decisionsFor(packages) {
  return {
    seeds: packages.map((pkg) => ({ packageId: pkg.id, aiSections: { 4: 'a', 5: 'b', 6: 'c', 7: 'd', 8: 'e', 9: 'f', 10: 'g', 11: 'h', 12: 'i', 13: 'j' }, contractEdges: [] })),
    self_grill: {},
    semantic_review: { status: 'APPROVED', statement: 'fixture', approver: 'test' },
  };
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
function writeSubject(manifest, decisions) {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-stage2-'));
  const manifestPath = join(root, 'WORKSPACIFY-TREE-MANIFEST.json');
  const decisionsPath = join(root, 'workspacify', 'allocate', 'DECISIONS.json');
  mkdirSync(join(root, 'workspacify', 'allocate'), { recursive: true });
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);
  return { root, manifestPath, decisionsPath };
}

test('stage-two adapter appends packages, scoped boundaries and seed decisions', () => {
  const existing = completePackages().filter((pkg) => pkg.name !== 'doors-mcp');
  const manifest = makeManifest(existing);
  const decisions = decisionsFor(existing);
  const { manifestPath, decisionsPath } = writeSubject(manifest, decisions);
  const plan = buildExtensionPlan({ manifest, prefix: 'doors', additions: [makePackage('pkg-0010', 'doors-mcp')] });
  const result = applyAllocateRolePlan({ manifest, plan, decisions, prefix: 'doors', manifestPath, decisionsPath });

  assert.equal(result.manifest.workspace.packages.some((pkg) => pkg.name === 'doors-mcp'), true);
  const newBoundary = result.manifest.dependencies.boundaries.find((boundary) => boundary.consumer_package === 'pkg-0010');
  assert.equal(newBoundary.stage2_contract_scope.length >= 5, true);
  const seed = result.decisions.seeds.find((entry) => entry.packageId === 'pkg-0010');
  assert.equal(Object.keys(seed.aiSections).length, 10);
  assert.equal(seed.contractEdges.length > 0, true);
  assert.equal(result.manifest.integrity.manifest_hash, computeSelfHash(result.manifest));
});

test('ensureSeedDecisions preserves an existing seed and adds only missing ones', () => {
  const existing = completePackages().slice(0, 3);
  const manifest = makeManifest(existing);
  const decisions = decisionsFor(existing);
  const before = structuredClone(decisions.seeds[0]);
  ensureSeedDecisions({ manifest, decisions, prefix: 'doors' });
  assert.deepEqual(decisions.seeds[0], before);
  assert.equal(decisions.seeds.length, existing.length);
});
