// Improvement-only guard.
//
// The remediation extends the two skills; it never replaces a working
// capability. The original test files are the contract for that promise.
//
// @verifies C016

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderGateCard, renderReinstruction, selectPendingGate } from '../scripts/gate.mjs';
import { resolveOkfSkill, assertKnowledgeFresh } from '../scripts/okf.mjs';
import { syncAssets, listFiles, isUnderMutableRoot } from '../scripts/sync-assets.mjs';
import { verifyManifest } from '../scripts/verify-assets.mjs';
import { runSelfCheck, summarizeSelfCheck } from '../scripts/verify.mjs';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));

const BASELINE_TESTS = [
  'asset-manifest.test.mjs',
  'contract.test.mjs',
  'down-step.test.mjs',
  'fresh-mac.test.mjs',
  'gate-card.test.mjs',
  'gate-state.test.mjs',
  'home-path.test.mjs',
  'independence.test.mjs',
  'mode.test.mjs',
  'okf.test.mjs',
  'preflight.test.mjs',
  'reinstruct.test.mjs',
  'resume.test.mjs',
  'status-report.test.mjs',
  'up-step.test.mjs',
];

test('C016: the original skill test files still pass', () => {
  const files = BASELINE_TESTS.map((name) => join(skillRoot, 'tests', name));
  const result = spawnSync(process.execPath, ['--test', ...files], {
    cwd: skillRoot,
    encoding: 'utf8',
    timeout: 120_000,
  });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test('C016: runtime exports and companion capabilities are preserved', () => {
  for (const exported of [
    renderGateCard,
    renderReinstruction,
    selectPendingGate,
    resolveOkfSkill,
    assertKnowledgeFresh,
    syncAssets,
    listFiles,
    isUnderMutableRoot,
    verifyManifest,
    runSelfCheck,
    summarizeSelfCheck,
  ]) {
    assert.equal(typeof exported, 'function');
  }
});
