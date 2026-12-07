import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runRegisteredScan, detectorIds, scanFiles } from '../scripts/lib/implementation-scan.mjs';

test('detector registry exposes the implementation detectors', () => {
  assert.ok(detectorIds().includes('scan/forbidden-dependency'));
  assert.ok(detectorIds().includes('scan/unbounded-channel'));
});

test('C003 a detector with findings fails instead of passing', () => {
  const result = runRegisteredScan('scan/forbidden-dependency', {
    text: 'actix-web = "=4.0.0"',
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 'failed');
  assert.equal(result.findings[0].kind, 'forbidden-dependency');
});

test('a clean source passes every detector', () => {
  const result = runRegisteredScan('scan/unbounded-channel', {
    text: 'let (tx, rx) = tokio::sync::mpsc::channel(64);',
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, 'passed');
  assert.deepEqual(result.findings, []);
});

// The rules constrain the adapter's implementation. A test encoder that builds
// request frames, or a test that collects, is not the implementation the law
// governs, so the scanner must not read a #[cfg(test)] module as production.
// [::TICKET::] PX-488 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-488 --for-spec --no-implementation-order`.
test('a finding inside a #[cfg(test)] module does not fail the implementation scan', () => {
  const root = mkdtempSync(join(tmpdir(), 'law-scan-'));
  try {
    writeFileSync(
      join(root, 'adapter.rs'),
      'pub fn run() {}\n\n#[cfg(test)]\nmod tests {\n    fn request() -> String {\n        r#"{"jsonrpc": "2.0"}"#.to_owned()\n    }\n}\n',
    );
    const result = scanFiles({ root, paths: ['adapter.rs'] });
    assert.equal(result.ok, true);
    assert.deepEqual(result.findings, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a finding before the test module still fails the implementation scan', () => {
  const root = mkdtempSync(join(tmpdir(), 'law-scan-'));
  try {
    writeFileSync(
      join(root, 'adapter.rs'),
      'pub fn run() -> String {\n    r#"{"jsonrpc": "2.0"}"#.to_owned()\n}\n',
    );
    const result = scanFiles({ root, paths: ['adapter.rs'] });
    assert.equal(result.ok, false);
    assert.equal(result.findings[0].kind, 'manual-jsonrpc');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an integration test binary under tests/ is not implementation source', () => {
  const root = mkdtempSync(join(tmpdir(), 'law-scan-'));
  try {
    mkdirSync(join(root, 'tests'));
    writeFileSync(
      join(root, 'tests', 'frames.rs'),
      'fn request() -> String {\n    r#"{"jsonrpc": "2.0"}"#.to_owned()\n}\n',
    );
    const result = scanFiles({ root, paths: ['tests/frames.rs'] });
    assert.equal(result.ok, true);
    assert.deepEqual(result.findings, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
