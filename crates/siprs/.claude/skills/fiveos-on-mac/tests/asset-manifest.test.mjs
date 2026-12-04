// @verifies C007
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { syncAssets } from '../scripts/sync-assets.mjs';
import { verifyManifest } from '../scripts/verify-assets.mjs';

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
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
test('sync records every file with size, mode, and sha256', () => {
  const { root, source, target, manifest } = fixture();
  try {
    const result = syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    assert.equal(result.entries.length, 5);
    const record = JSON.parse(readFileSync(manifest, 'utf8'));
    assert.equal(record.schema, 'fiveos-asset-snapshot/v1');
    assert.equal(record.entries.length, 5);
    const script = record.entries.find((entry) => entry.path === '5os-up.sh');
    assert.ok(script.sha256);
    assert.equal(script.mode & 0o111, 0o111);
    const probe = record.entries.find((entry) => entry.path.includes('fiveos-audio-probe'));
    assert.equal(probe.mutable, true);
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

test('a mutable build artifact may change size without failing verification', () => {
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    writeFileSync(
      join(target, 'probes/audio/target/release/fiveos-audio-probe'),
      'a rebuilt binary with a different size\n',
      { mode: 0o755 },
    );
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an absent mutable build artifact does not fail verification', () => {
  // A clone has no build cache; cargo recreates it on demand.
  const { root, source, target, manifest } = fixture();
  try {
    syncAssets({ sourceRoot: source, targetRoot: target, manifestPath: manifest });
    rmSync(join(target, 'probes/audio/target'), { recursive: true, force: true });
    const verdict = verifyManifest({ targetRoot: target, manifestPath: manifest });
    assert.equal(verdict.ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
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
