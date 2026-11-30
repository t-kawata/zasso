import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const read = (relativePath) => JSON.parse(readFileSync(join(SKILL, relativePath), 'utf8'));

function listFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) files.push(...listFiles(path));
    else files.push(path);
  }
  return files.sort();
}

test('the build declares zero execution assets', () => {
  const coverage = read('source/asset-coverage.json');
  assert.equal(coverage.schema, 'okf-asset-coverage/v1');
  assert.deepEqual(coverage.asset_roots, []);
  assert.deepEqual(coverage.records, []);
  assert.equal(coverage.counts.files, 0);
  assert.equal(coverage.counts.concepts, 0);
  assert.equal(coverage.counts.unmappedFiles, 0);
  assert.equal(coverage.counts.unmappedLines, 0);
});

test('the asset manifest, inventory, and discovery agree on zero', () => {
  const manifest = readFileSync(join(SKILL, 'source/asset-manifest.toml'), 'utf8');
  assert.match(manifest, /^spec_version = "okf-asset-manifest\/v1"$/m);
  assert.doesNotMatch(manifest, /^\[\[file\]\]$/m);
  const inventory = read('source/asset-inventory.json');
  assert.equal(inventory.schema, 'okf-asset-inventory/v1');
  assert.deepEqual(inventory.entries, []);
  const discovery = read('source/asset-discovery.json');
  assert.equal(discovery.mode, 'none');
  assert.deepEqual(discovery.roots, []);
  assert.deepEqual(discovery.included, []);
});

test('no asset directory or asset concept exists', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  assert.equal(bundle.concepts.filter((concept) => concept.id.startsWith('pages/assets/')).length, 0);
  assert.equal(existsSync(join(SKILL, 'okf/pages/assets')), false);
  const files = listFiles(join(SKILL, 'okf'));
  assert.equal(files.filter((file) => file.includes('/assets/')).length, 0);
});

test('the installer reads the zero root list instead of a fixed name', () => {
  const installer = readFileSync(join(SKILL, 'install.js'), 'utf8');
  assert.match(installer, /asset_roots/);
  assert.match(installer, /source\/asset-coverage\.json/);
});
