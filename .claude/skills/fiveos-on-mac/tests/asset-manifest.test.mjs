// @verifies C007
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { syncAssets } from '../scripts/sync-assets.mjs';
import { verifyManifest } from '../scripts/verify-assets.mjs';
import { summarizeSelfCheck } from '../scripts/verify.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-assets-'));
  const source = join(root, 'docs/fiveos');
  mkdirSync(join(source, 'probes/audio/target/release'), { recursive: true });
  mkdirSync(join(source, 'keys'), { recursive: true });
  writeFileSync(join(source, '5os-up.sh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  writeFileSync(join(source, 'README.md'), '# FiveOS\n');
  writeFileSync(join(source, 'null'), 'PRIVATE KEY\n', { mode: 0o600 });
  writeFileSync(join(source, 'keys/id_ed25519_fiveos'), 'PRIVATE KEY\n', { mode: 0o600 });
  writeFileSync(join(source, 'probes/audio/target/release/fiveos-audio-probe'), 'binary\n', { mode: 0o755 });
  return { root, source, target: join(root, 'skill/fiveos'), manifest: join(root, 'skill/fiveos.manifest.json') };
}

// @verifies C007/precondition
test('sync records every immutable file and excludes mutable build output', () => {
  const { root, source, target, manifest } = fixture();
  try {
    const result = syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    assert.equal(result.entries.length, 4);
    const record = JSON.parse(readFileSync(manifest, 'utf8'));
    assert.equal(record.schema, 'fiveos-asset-snapshot/v1');
    assert.deepEqual(record.mutable_roots, ['probes/audio/target']);
    assert.equal(record.entries.length, 4);
    assert.equal(record.entries.some((entry) => entry.path.includes('probes/audio/target')), false);
    const script = record.entries.find((entry) => entry.path === '5os-up.sh');
    assert.ok(script.sha256);
    assert.equal(script.mode & 0o111, 0o111);
    const key = record.entries.find((entry) => entry.path === 'null');
    assert.equal(key.sensitive, true);
    const managedKey = record.entries.find((entry) => entry.path === 'keys/id_ed25519_fiveos');
    assert.equal(managedKey.sensitive, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('verify passes a clean snapshot and fails a tampered file', () => {
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    assert.equal(verifyManifest({ targetRoot: target, manifestPath: manifest }).ok, true);
    writeFileSync(join(target, 'README.md'), '# changed\n');
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, false);
    assert.ok(verdict.findings.some((finding) => finding.code === 'ASSET_HASH_MISMATCH'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('T01: an extra file under a mutable root is ignored', () => {
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    writeFileSync(join(target, 'probes/audio/target/release/extra.rcgu.o'), 'object\n');
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, true);
    assert.ok(verdict.mutableExtraIgnored >= 1);
    assert.equal(verdict.findings.some((finding) => finding.code === 'ASSET_EXTRA'), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('T02: an extra file outside mutable roots still fails verification', () => {
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    writeFileSync(join(target, 'unexpected.txt'), 'extra\n');
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, false);
    assert.ok(verdict.findings.some((finding) => finding.code === 'ASSET_EXTRA'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('T03: deleting mutable build output does not fail verification', () => {
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    rmSync(join(target, 'probes/audio/target'), { recursive: true, force: true });
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, true);
    assert.equal(verdict.mutableMissingIgnored, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('T04: a live rebuild under the mutable root does not fail verification', () => {
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    writeFileSync(
      join(target, 'probes/audio/target/release/fiveos-audio-probe'),
      'a rebuilt binary with a different size\n',
      { mode: 0o755 },
    );
    mkdirSync(join(target, 'probes/audio/target/release/deps'), { recursive: true });
    writeFileSync(join(target, 'probes/audio/target/release/deps/probe-abc.rcgu.o'), 'object\n');
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, true);
    assert.ok(verdict.mutableExtraIgnored >= 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a legacy manifest without mutable_roots derives them from mutable entries', () => {
  // Backward compatibility: the previous manifest carried mutable files as
  // entries. Verification must still ignore rebuilt bytes and missing files.
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    const legacy = JSON.parse(readFileSync(manifest, 'utf8'));
    delete legacy.mutable_roots;
    legacy.entries.push({
      path: 'probes/audio/target/release/fiveos-audio-probe',
      size: 7,
      mode: 0o755,
      sha256: 'stale',
      mutable: true,
      sensitive: false,
    });
    writeFileSync(manifest, `${JSON.stringify(legacy, null, 2)}\n`);
    writeFileSync(join(target, 'probes/audio/target/release/fiveos-audio-probe'), 'rebuilt\n');
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, true);
    assert.deepEqual(verdict.mutable_roots, ['probes/audio/target']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a real asset mismatch requests a repair, a mutable rebuild does not', () => {
  const clean = summarizeSelfCheck([
    { id: 'mode', ok: true },
    { id: 'assets', ok: true, detail: 'ok' },
  ]);
  assert.equal(clean.ok, true);
  assert.equal(clean.repair_required, false);
  const mismatch = summarizeSelfCheck([
    { id: 'mode', ok: true },
    { id: 'assets', ok: false, detail: 'ASSET_HASH_MISMATCH' },
  ]);
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.repair_required, true);
});

test('git preserves only the executable bit, not private-file permissions', () => {
  // A checkout turns 0600 keys into 0644; the runtime restores 0600.
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    chmodSync(join(target, 'keys/id_ed25519_fiveos'), 0o644);
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a lost executable bit is still a verification failure', () => {
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    chmodSync(join(target, '5os-up.sh'), 0o644);
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, false);
    assert.ok(verdict.findings.some((finding) => finding.code === 'ASSET_MODE_MISMATCH'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
