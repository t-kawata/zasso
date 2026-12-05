import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const CLI = join(SKILL, 'scripts/cli.mjs');

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
}

test('list exits zero and prints the root directory', () => {
  const result = run(['list']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /pages/);
});

test('an unknown command is a non-zero error', () => {
  const result = run(['frobnicate']);
  assert.notEqual(result.status, 0);
});

test('an absent concept id exits two with candidates', () => {
  const result = run(['show', 'pages/fiveos-readme/absent']);
  assert.equal(result.status, 2);
  assert.match(`${result.stdout}${result.stderr}`, /candidate/i);
});

test('show in JSON carries the one-hop payload fields', () => {
  const result = run(['show', 'pages/fiveos-readme/preamble', '--format', 'json']);
  assert.equal(result.status, 0, result.stderr);
  const page = JSON.parse(result.stdout);
  for (const key of ['body', 'outgoing', 'incoming', 'sources', 'trustTier', 'freshness']) {
    assert.ok(Object.hasOwn(page, key), key);
  }
});
