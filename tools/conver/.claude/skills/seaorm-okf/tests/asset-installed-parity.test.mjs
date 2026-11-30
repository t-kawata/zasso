import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const COVERAGE = JSON.parse(readFileSync(join(SKILL, 'source/asset-coverage.json'), 'utf8'));

function listFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) files.push(...listFiles(path));
    else files.push(path);
  }
  return files.sort();
}

function assetDigest(root) {
  const hash = createHash('sha256');
  for (const assetRoot of COVERAGE.asset_roots) {
    const absolute = join(root, assetRoot);
    for (const file of listFiles(absolute)) {
      hash.update(relative(root, file));
      hash.update('\0');
      hash.update(readFileSync(file));
      hash.update('\0');
    }
  }
  return hash.digest('hex');
}

test('zero asset roots install to zero asset bytes', () => {
  const target = mkdtempSync(join(tmpdir(), 'okf-asset-parity-'));
  try {
    const result = spawnSync(process.execPath, [join(SKILL, 'install.js'), target], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const installed = join(target, '.claude/skills/seaorm-okf');
    assert.equal(COVERAGE.asset_roots.length, 0);
    assert.equal(assetDigest(installed), assetDigest(SKILL));
    assert.equal(readdirSync(installed).includes('EXEC_ASSETS'), false);
    assert.ok(readFileSync(join(installed, 'source/asset-coverage.json'), 'utf8').includes('"files": 0'));
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});

test('the installed skill refuses a tampered asset ledger', () => {
  const target = mkdtempSync(join(tmpdir(), 'okf-asset-parity-'));
  try {
    const result = spawnSync(process.execPath, [join(SKILL, 'install.js'), target], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const installed = join(target, '.claude/skills/seaorm-okf');
    const coverage = JSON.parse(readFileSync(join(installed, 'source/asset-coverage.json'), 'utf8'));
    assert.equal(coverage.counts.files, coverage.counts.concepts);
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});
