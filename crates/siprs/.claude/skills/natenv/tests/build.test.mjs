import assert from 'node:assert/strict';
import test from 'node:test';
import { buildArgs, buildTarget, recordProvenance } from '../scripts/build.mjs';

test('a build names one target, one product, and the revision', () => {
  assert.deepEqual(buildArgs({ target: 'windows-arm64', product: 'gaia-network', revision: 'abc123' }), [
    '--target', 'windows-arm64', '--product', 'gaia-network', '--revision', 'abc123',
  ]);
});

test('provenance records every required hash and label', () => {
  const record = recordProvenance({
    target: 'windows-arm64',
    emulation: 'none',
    provenance: { sourceSha: 'a'.repeat(40), lockHash: 'b'.repeat(64), toolchain: 'msvc-arm64' },
    artifact: { path: '/out/gaia.exe', hash: 'c'.repeat(64) },
  });
  assert.equal(record.schema, 'natenv-build/v1');
  assert.equal(record.target, 'windows-arm64');
  assert.equal(record.artifact_hash, 'c'.repeat(64));
});

test('a stopped target is a prerequisite block and no container substitutes', () => {
  const calls = [];
  const runner = (script, args) => {
    calls.push({ script, args });
    return { exitCode: 0, stdout: '{}', stderr: '' };
  };
  const result = buildTarget({
    target: { id: 'windows-arm64', running: false },
    product: 'gaia-network',
    runner,
    skillRoot: '/skill',
  });
  assert.equal(result.action, 'block');
  assert.equal(result.reason, 'TARGET_STOPPED');
  assert.equal(calls.length, 0);
});
