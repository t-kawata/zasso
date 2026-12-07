import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { reportEvidence, validateEvidence, writeEvidenceIndex } from '../scripts/evidence.mjs';
import { tempDir, writeFiles } from './support.mjs';

function evidence(overrides = {}) {
  return {
    run_id: 'run-1',
    scenario: 'p2p-01',
    targets: [{ id: 'macos-arm64', rust_triple: 'aarch64-apple-darwin', pjsip_triple: 'aarch64-apple-darwin', emulation: 'none' }],
    status: 'PASS',
    assertions: [{ name: 'exchange', status: 'PASS', expected: true, observed: true }],
    ...overrides,
  };
}

test('a complete PASS evidence validates', () => {
  assert.equal(validateEvidence(evidence()).ok, true);
});

test('missing evidence is NOT_RUN and a non-PASS assertion fails the report', () => {
  assert.equal(validateEvidence({}).ok, false);
  const failed = reportEvidence(evidence({ assertions: [{ name: 'exchange', status: 'FAIL', expected: true, observed: false }] }));
  assert.equal(failed.status, 'FAIL');
  assert.equal(failed.failures.length, 1);
});

test('the evidence index hashes every file and excludes secrets', () => {
  const root = tempDir('natenv-evidence-');
  writeFiles(root, { 'a.txt': 'alpha\n', 'private/key.pem': 'secret\n' });
  const out = join(tempDir('natenv-evidence-out-'), 'index.json');
  const index = writeEvidenceIndex({ root, out, exclude: ['private/'] });
  assert.equal(index.files.length, 1);
  assert.equal(index.files[0].path, 'a.txt');
  assert.match(index.files[0].sha256, /^[0-9a-f]{64}$/);
  assert.equal(existsSync(out), true);
  assert.equal(readFileSync(out, 'utf8').includes('secret'), false);
});
