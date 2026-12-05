import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadBundle, resolveReference } from '../okf-core/index.mjs';

const OKF = fileURLToPath(new URL('../okf', import.meta.url));

test('a reference that escapes the bundle root is blocked', async () => {
  const bundle = await loadBundle(OKF);
  const result = resolveReference({
    fromPath: bundle.concepts[0].path,
    rawTarget: '../../../../etc/passwd',
    root: OKF,
    files: bundle.files,
  });
  assert.equal(result.state, 'blocked');
});

test('a sibling reference inside the bundle resolves', async () => {
  const bundle = await loadBundle(OKF);
  const result = resolveReference({
    fromPath: 'pages/assets/5os-down-sh.md',
    rawTarget: '../fiveos-readme/shutdown.md',
    root: OKF,
    files: bundle.files,
  });
  assert.equal(result.state, 'resolved');
  assert.equal(result.to, 'pages/fiveos-readme/shutdown');
});
