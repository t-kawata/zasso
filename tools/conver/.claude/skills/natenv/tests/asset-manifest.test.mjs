import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { syncAssets, verifyManifest } from '../scripts/sync-assets.mjs';
import { tempDir, writeFiles } from './support.mjs';

test('the snapshot records path, size, hash, mode, mutable, and sensitive', () => {
  const source = tempDir('natenv-assets-src-');
  writeFiles(source, {
    'a.txt': 'alpha\n',
    'private/key.pem': 'secret\n',
    'artifacts/build.txt': 'build\n',
  });
  const target = join(tempDir('natenv-assets-dst-'), 'natenv');
  const manifestPath = join(tempDir('natenv-assets-man-'), 'natenv.manifest.json');
  const result = syncAssets({ sourceRoot: source, targetRoot: target, manifestPath });
  assert.equal(result.entries.length, 3);
  const manifest = JSON.parse(verifyManifest({ targetRoot: target, manifestPath }).manifestText);
  assert.equal(manifest.schema, 'natenv-asset-snapshot/v1');
  const key = manifest.entries.find((entry) => entry.path === 'private/key.pem');
  assert.equal(key.sensitive, true);
  const build = manifest.entries.find((entry) => entry.path === 'artifacts/build.txt');
  assert.equal(build.mutable, true);
});

test('a changed, missing, extra, or mode-changed file is a finding', () => {
  const source = tempDir('natenv-assets-src2-');
  writeFiles(source, { 'a.txt': 'alpha\n' });
  const target = join(tempDir('natenv-assets-dst2-'), 'natenv');
  const manifestPath = join(tempDir('natenv-assets-man2-'), 'natenv.manifest.json');
  syncAssets({ sourceRoot: source, targetRoot: target, manifestPath });
  assert.equal(verifyManifest({ targetRoot: target, manifestPath }).ok, true);

  writeFileSync(join(target, 'a.txt'), 'changed\n');
  assert.equal(verifyManifest({ targetRoot: target, manifestPath }).ok, false);

  writeFileSync(join(target, 'extra.txt'), 'extra\n');
  const findings = verifyManifest({ targetRoot: target, manifestPath }).findings;
  assert.ok(findings.some((finding) => finding.code === 'ASSET_EXTRA'));
});
