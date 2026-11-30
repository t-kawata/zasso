// @verifies C003 C004 C005 C006 C007
// @verifies C003/invariant
// @verifies C004/postcondition
// @verifies C005/postcondition
// @verifies C006/precondition
// @verifies C007/postcondition
// @verifies C007/invariant
// [::TICKET::] PX-463 changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { sha256Hex } from '../../../.claude/scripts/workspacify-tree/lib/hash.mjs';
import { normalizeTextBytes } from '../../../.claude/scripts/workspacify-tree/lib/normalization.mjs';
import { computeSelfHash } from '../../../.claude/scripts/workspacify-tree/lib/render.mjs';
import { readJournal } from '../../../.claude/scripts/workspacify-expand/lib/transaction.mjs';
import { applyExpansion } from '../../../.claude/scripts/workspacify-expand/run.mjs';
import { makePackage, makeWorkspace, readyProbes } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function prepare({ request, failAt = -1 } = {}) {
  const workspace = makeWorkspace({
    packages: [makePackage('pkg-0001', 'demo-core', { path: 'crates/demo-core', layer: 'core', kind: 'production-library' })],
  });
  const manifestPath = join(workspace.root, 'WORKSPACIFY-TREE-MANIFEST.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.semantic_review = { status: 'APPROVED', statement: 'old', approver: 'ai-session' };
  manifest.attestation = { sealed: 'never-touch' };
  manifest.integrity.manifest_hash = computeSelfHash(manifest);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const requestBody = request ?? {
    schema_version: 1,
    request_id: 'req-001',
    design_changes: [{ anchor: 'Interfaces', mode: 'append', content: 'Add the observer interface.\n', packages: ['demo-observer'] }],
    packages: [{ name: 'demo-observer', path: 'crates/demo-observer', kind: 'adapter', layer: 'adapters', responsibilities: ['own the observer read model'] }],
    boundaries: [],
    provenance: { ticket: 'PX-463', source: 'test' },
  };
  mkdirSync(join(workspace.root, 'workspacify', 'expand'), { recursive: true });
  writeFileSync(join(workspace.root, 'workspacify', 'expand', 'REQUEST.json'), `${JSON.stringify(requestBody, null, 2)}\n`);
  return { ...workspace, request: requestBody, failAt };
}

test('C004/C005 apply edits the specification and derives packages with authoritative hashes', () => {
  const workspace = prepare();
  const result = applyExpansion({
    workspaceRoot: workspace.root,
    readinessProbes: readyProbes(),
  });
  assert.equal(result.ok, true);
  const specText = readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8');
  assert.match(specText, /Add the observer interface\./);
  const manifest = JSON.parse(readFileSync(join(workspace.root, 'WORKSPACIFY-TREE-MANIFEST.json'), 'utf8'));
  assert.deepEqual(manifest.workspace.packages.map((pkg) => pkg.id), ['pkg-0001', 'pkg-0002']);
  assert.equal(manifest.input.source_hash, sha256Hex(normalizeTextBytes(Buffer.from(specText)).bytes));
  assert.equal(manifest.integrity.manifest_hash, computeSelfHash(manifest));
  assert.deepEqual(manifest.attestation, { sealed: 'never-touch' });
  assert.equal(manifest.semantic_review.status, 'REVIEW_REQUIRED');
  assert.equal(readJournal(workspace.root).state, 'committed');
  assert.equal(existsSync(join(workspace.root, 'workspacify', 'expand', 'EXTENSION-PLAN.json')), true);
  assert.equal(existsSync(join(workspace.root, 'workspacify', 'expand', 'READINESS.json')), true);
});

test('C004/C006 apply prepares allocate seed decisions for the new package', () => {
  const workspace = prepare();
  applyExpansion({ workspaceRoot: workspace.root, readinessProbes: readyProbes() });
  const decisions = JSON.parse(readFileSync(join(workspace.root, 'workspacify', 'allocate', 'DECISIONS.json'), 'utf8'));
  assert.ok(decisions.seeds.some((seed) => seed.packageId === 'pkg-0002'));
  const derivedSeed = decisions.seeds.find((seed) => seed.packageId === 'pkg-0002');
  assert.equal(derivedSeed.aiSections[4], 'own the observer read model');
  assert.equal(decisions.semantic_review.status, 'APPROVED');
});

test('C005/C007 a second identical apply is a no-op', () => {
  const workspace = prepare();
  const first = applyExpansion({ workspaceRoot: workspace.root, readinessProbes: readyProbes() });
  assert.equal(first.ok, true);
  const specAfterFirst = readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8');
  const manifestAfterFirst = readFileSync(join(workspace.root, 'WORKSPACIFY-TREE-MANIFEST.json'), 'utf8');
  const second = applyExpansion({ workspaceRoot: workspace.root, readinessProbes: readyProbes() });
  assert.equal(second.ok, true);
  assert.equal(second.status, 'PASS_NOOP');
  assert.equal(readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8'), specAfterFirst);
  assert.equal(readFileSync(join(workspace.root, 'WORKSPACIFY-TREE-MANIFEST.json'), 'utf8'), manifestAfterFirst);
});

test('C003 an injected write failure restores the specification and manifest byte-for-byte', () => {
  const workspace = prepare();
  const specBefore = readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8');
  const manifestBefore = readFileSync(join(workspace.root, 'WORKSPACIFY-TREE-MANIFEST.json'), 'utf8');
  assert.throws(
    () => applyExpansion({ workspaceRoot: workspace.root, readinessProbes: readyProbes(), failAt: 1 }),
    /INJECTED_WRITE_FAILURE/,
  );
  assert.equal(readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8'), specBefore);
  assert.equal(readFileSync(join(workspace.root, 'WORKSPACIFY-TREE-MANIFEST.json'), 'utf8'), manifestBefore);
  assert.equal(readJournal(workspace.root).state, 'rolledback');
});

test('C002 plan mode computes the edit without writing', () => {
  const workspace = prepare();
  const specBefore = readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8');
  const result = applyExpansion({
    workspaceRoot: workspace.root,
    mode: 'plan',
    readinessProbes: readyProbes(),
  });
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'plan');
  assert.match(result.specEdit.editedText, /Add the observer interface\./);
  assert.equal(readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8'), specBefore);
  assert.equal(existsSync(join(workspace.root, 'workspacify', 'expand', 'EXTENSION-PLAN.json')), false);
});

test('C004 apply refuses a live non-empty package path before writing', () => {
  const workspace = prepare();
  mkdirSync(join(workspace.root, 'crates', 'demo-observer'), { recursive: true });
  writeFileSync(join(workspace.root, 'crates', 'demo-observer', 'main.rs'), 'fn main() {}\n');
  const specBefore = readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8');
  const result = applyExpansion({
    workspaceRoot: workspace.root,
    readinessProbes: readyProbes(),
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'PACKAGE_PATH_OCCUPIED');
  assert.equal(readFileSync(join(workspace.root, 'SYSTEM-DESIGN.md'), 'utf8'), specBefore);
});
