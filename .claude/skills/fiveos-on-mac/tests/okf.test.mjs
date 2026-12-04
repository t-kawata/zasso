// @verifies C008
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { assertKnowledgeFresh, resolveOkfSkill, runOkfQuery } from '../scripts/okf.mjs';

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-okf-test-'));
  const okf = join(root, 'fiveos-on-mac-okf');
  mkdirSync(join(okf, 'dist'), { recursive: true });
  mkdirSync(join(okf, 'source'), { recursive: true });
  writeFileSync(join(okf, 'dist/skill.mjs'), 'export {};\n');
  return { root, okf };
}

test('resolves the sibling fiveos-on-mac-okf skill', () => {
  const { root, okf } = fixture();
  try {
    assert.equal(resolveOkfSkill({ env: {}, skillRoot: root }).path, okf);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fails with OKF_UNAVAILABLE when no skill exists', () => {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-okf-none-'));
  try {
    assert.throws(() => resolveOkfSkill({ env: {}, skillRoot: root }), /OKF_UNAVAILABLE/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('accepts a matching README hash and rejects a stale one', () => {
  const { root, okf } = fixture();
  try {
    const readme = join(root, 'README.md');
    const text = '# FiveOS\n';
    writeFileSync(readme, text);
    const digest = createHash('sha256').update(text).digest('hex');
    const manifest = join(okf, 'source/manifest.toml');
    const manifestText = (fileHash) => [
      `source_set_sha256 = "${'f'.repeat(64)}"`,
      '[[file]]',
      'path = "sources/fiveos-readme.md"',
      `sha256 = "${fileHash}"`,
      '',
    ].join('\n');
    writeFileSync(manifest, manifestText(digest));
    assert.equal(assertKnowledgeFresh({ snapshotReadmePath: readme, okfManifestPath: manifest }).sha256, digest);

    writeFileSync(manifest, manifestText('0'.repeat(64)));
    assert.throws(() => assertKnowledgeFresh({ snapshotReadmePath: readme, okfManifestPath: manifest }), /KNOWLEDGE_STALE/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// @verifies C008/postcondition
test('every factual query goes through the OKF CLI', () => {
  let seen = null;
  const fakeExec = (command, args) => {
    seen = { command, args };
    return 'ok\n';
  };
  const output = runOkfQuery({ okfPath: '/tmp/okf', args: ['list'], execFileSync: fakeExec });
  assert.equal(output, 'ok\n');
  assert.equal(seen.command, process.execPath);
  assert.match(seen.args[0], /dist\/skill\.mjs$/);
  assert.deepEqual(seen.args.slice(1), ['list']);
});
