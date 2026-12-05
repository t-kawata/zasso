import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';
import { validateConformance } from '../okf-core/validation/conformance.mjs';
import { lintBundle } from '../okf-core/validation/lint.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));

test('the shipped bundle conforms and lints clean', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  assert.deepEqual(validateConformance(bundle), []);
  assert.deepEqual(lintBundle(bundle, { now: new Date('2026-12-04T00:00:00Z') }), []);
});

test('conformance rejects a concept without frontmatter', async () => {
  const { makeTree, removeTree, INDEX_TEXT, LOG_TEXT } = await import('./helpers/tree.mjs');
  const root = makeTree({
    'index.md': INDEX_TEXT,
    'log.md': LOG_TEXT,
    'a.md': '# No frontmatter\n',
  });
  try {
    const bundle = await loadBundle(root);
    const findings = validateConformance(bundle);
    assert.ok(findings.some((finding) => finding.code === 'FRONTMATTER_MISSING'));
  } finally {
    removeTree(root);
  }
});

test('the CLI conformance mode exits zero', async () => {
  const { spawnSync } = await import('node:child_process');
  const result = spawnSync(process.execPath, [join(SKILL, 'scripts/cli.mjs'), 'validate', '--mode', 'conformance'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
