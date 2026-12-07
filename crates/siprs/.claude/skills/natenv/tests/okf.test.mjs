import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { assertKnowledgeFresh, resolveOkfSkill, runOkfQuery } from '../scripts/okf.mjs';
import { tempDir } from './support.mjs';

function fixture() {
  const root = tempDir('natenv-okf-');
  const okf = join(root, 'natenv-okf');
  mkdirSync(join(okf, 'dist'), { recursive: true });
  mkdirSync(join(okf, 'source'), { recursive: true });
  writeFileSync(join(okf, 'dist/skill.mjs'), 'export {};\n');
  return { root, okf };
}

test('resolution follows env, install record, sibling order', () => {
  const { root, okf } = fixture();
  assert.equal(resolveOkfSkill({ env: { NATENV_OKF_SKILL: okf }, skillRoot: root }).path, okf);
  const sibling = join(root, 'natenv');
  mkdirSync(sibling, { recursive: true });
  const siblingOkf = join(root, 'natenv-okf');
  assert.equal(resolveOkfSkill({ env: {}, skillRoot: sibling, installRecord: null }).path, siblingOkf);
});

test('a missing bundle is OKF_UNAVAILABLE', () => {
  const root = tempDir('natenv-okf-none-');
  assert.throws(() => resolveOkfSkill({ env: {}, skillRoot: root, installRecord: null }), /OKF_UNAVAILABLE/);
});

test('freshness accepts the recorded hash and rejects a stale one', () => {
  const root = tempDir('natenv-fresh-');
  const manifest = join(root, 'manifest.toml');
  const digest = 'a'.repeat(64);
  writeFileSync(manifest, `source_set_sha256 = "${digest}"\n`);
  assert.equal(assertKnowledgeFresh({ manifestPath: manifest, recordedHash: digest }).sha256, digest);
  assert.throws(() => assertKnowledgeFresh({ manifestPath: manifest, recordedHash: 'b'.repeat(64) }), /KNOWLEDGE_STALE/);
});

test('a query runs the OKF CLI', () => {
  let seen = null;
  const fake = (command, args) => {
    seen = { command, args };
    return 'ok\n';
  };
  assert.equal(runOkfQuery({ okfPath: '/tmp/okf', args: ['list'], execFileSync: fake }), 'ok\n');
  assert.equal(seen.command, process.execPath);
  assert.match(seen.args[0], /dist\/skill\.mjs$/);
});
