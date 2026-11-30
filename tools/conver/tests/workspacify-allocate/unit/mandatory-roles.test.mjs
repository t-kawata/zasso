import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { enforceMandatoryRoles } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';
import { ensureAllocateRoles } from '../../../.claude/scripts/workspacify-allocate/run.mjs';
import { completePackages, makeManifest } from '../../workspacify-expand/helpers/fixtures.mjs';

test('C002 stage two enforces the same nine roles', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const result = enforceMandatoryRoles({ packages: completePackages(), prefix: 'doors', profile: { rust: true } });
  assert.equal(result.status, 'PASS');
});

test('C002 stage two reports every missing role by suffix', () => {
  const packages = completePackages().filter((pkg) => pkg.name !== 'doors-grpc' && pkg.name !== 'doors-a2a');
  const result = enforceMandatoryRoles({ packages, prefix: 'doors', profile: { rust: true }, apply: () => packages, reload: () => packages });
  assert.deepEqual(result.before.missing.sort(), ['a2a', 'grpc']);
});

test('C003 allocate self-heal appends the missing role and its seed', () => {
  const existing = completePackages().filter((pkg) => pkg.name !== 'doors-mcp');
  const manifest = makeManifest(existing);
  const decisions = {
    seeds: existing.map((pkg) => ({ packageId: pkg.id, aiSections: { 4: 'a', 5: 'b', 6: 'c', 7: 'd', 8: 'e', 9: 'f', 10: 'g', 11: 'h', 12: 'i', 13: 'j' }, contractEdges: [] })),
    self_grill: {},
    semantic_review: { status: 'APPROVED', statement: 'fixture', approver: 'test' },
  };
  const root = mkdtempSync(join(tmpdir(), 'workspacify-allocate-role-'));
  const manifestPath = join(root, 'WORKSPACIFY-TREE-MANIFEST.json');
  const decisionsPath = join(root, 'workspacify', 'allocate', 'DECISIONS.json');
  mkdirSync(join(root, 'workspacify', 'allocate'), { recursive: true });
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(decisionsPath, `${JSON.stringify(decisions, null, 2)}\n`);

  const packages = ensureAllocateRoles({ manifest, manifestPath, manifestDir: root, decisions, decisionsPath });
  const added = packages.find((pkg) => pkg.name === 'doors-mcp');
  assert.equal(added !== undefined, true);
  assert.equal(decisions.seeds.some((seed) => seed.packageId === added.id), true);
  assert.equal(['0', '3'].includes(String(manifest.law_scope.exitCode)), true);
});
