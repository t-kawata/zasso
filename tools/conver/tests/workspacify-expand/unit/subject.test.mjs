import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkDrift, findWorkspaceRoot, checkGitBaseline } from '../../../.claude/scripts/workspacify-expand/lib/subject.mjs';
import { makeManifest, completePackages } from '../helpers/fixtures.mjs';

test('C001 the subject root is discovered upward from the manifest', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-subject-'));
  mkdirSync(join(root, 'crates', 'doors-core'), { recursive: true });
  writeFileSync(join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), '{}\n');
  assert.equal(findWorkspaceRoot(join(root, 'crates', 'doors-core')), root);
});

test('C003 drift between the manifest and its self-hash is refused', () => {
  const manifest = makeManifest(completePackages());
  const verdict = checkDrift({ manifest, expectedManifestHash: 'not-the-hash' });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.findings[0].code, 'DRIFT_REFUSED');
});

test('C009 a dirty workspace is refused without a baseline', () => {
  assert.equal(checkGitBaseline({ statusPorcelain: ' M src/a.rs', baseline: null }).ok, false);
  assert.equal(checkGitBaseline({ statusPorcelain: ' M src/a.rs', baseline: 'abc' }).ok, true);
  assert.equal(checkGitBaseline({ statusPorcelain: '', baseline: null }).ok, true);
});
