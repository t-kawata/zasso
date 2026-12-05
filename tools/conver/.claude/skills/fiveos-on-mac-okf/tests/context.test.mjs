import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const CLI = join(SKILL, 'scripts/cli.mjs');
const ENTRY = 'pages/fiveos-readme/files';

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
}

test('the required closure is transitive, not a single node', () => {
  const result = run(['required', '--entry', ENTRY, '--format', 'json']);
  assert.equal(result.status, 0, result.stderr);
  const closure = JSON.parse(result.stdout);
  assert.ok(closure.required.includes('pages/fiveos-readme/preamble'));
  assert.ok(closure.required.length > 20);
});

test('an over-budget context refuses instead of truncating', () => {
  const result = run(['context', '--entry', ENTRY, '--budget', '1']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /BUDGET_EXCEEDED/);
  assert.equal(result.stdout, '');
});

test('a sufficient budget delivers the whole closure', () => {
  const result = run(['context', '--entry', ENTRY, '--budget', '1000000', '--format', 'json']);
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.ok(payload.artifact.concepts.length >= 20);
});
