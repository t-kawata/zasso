/**
 * The mandatory-role self-heal must leave a complete catalog untouched.
 *
 * A PASS means every interface role is already present, so there is nothing to
 * append. Rewriting the decisions document in that state replaces the authored
 * approval statement and makes an otherwise idempotent gate non-idempotent. Stale
 * dependency reviews are repaired later by the alignment step, which preserves the
 * authored rationale instead of regenerating the whole review set.
 *
 * Absorbed from gaia PR #8 (2026-11-30).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ensureMandatoryRolesForTree } from '../../../.claude/scripts/workspacify-tree/run.mjs';
import { completePackages } from '../../workspacify-expand/helpers/fixtures.mjs';

function treeDecisionsWithCompleteRoles() {
  const packages = completePackages();
  return {
    workspace: packages,
    tree: [{ name: 'crates', path: 'crates', kind: 'dir', children: packages.map((pkg) => ({ name: pkg.name, path: pkg.path, kind: 'dir', children: [] })) }],
    ownership: { entries: [] },
    dependencies: [],
    boundaries: [],
    adapters: { ports: [], databasePolicy: { applicable: false } },
    dependency_reviews: [],
    approvals: [],
    spec_defects: [],
    residual_questions: [],
    semantic_review: { status: 'APPROVED', statement: 'authored approval statement', approver: 'ai-session' },
    law_scope: { exitCode: 3 },
  };
}

test('a complete role catalog and its authored approval stay byte-identical', () => {
  const decisions = treeDecisionsWithCompleteRoles();
  const directory = mkdtempSync(join(tmpdir(), 'workspacify-tree-roles-'));
  const decisionsPath = join(directory, 'DECISIONS.json');
  const original = `${JSON.stringify(decisions, null, 2)}\n`;
  writeFileSync(decisionsPath, original);

  try {
    const result = ensureMandatoryRolesForTree({ decisions, decisionsPath });

    assert.equal(result.status, 'PASS');
    assert.equal(decisions.semantic_review.statement, 'authored approval statement');
    assert.deepEqual(decisions.law_scope, { exitCode: 3 });
    assert.equal(readFileSync(decisionsPath, 'utf8'), original);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
