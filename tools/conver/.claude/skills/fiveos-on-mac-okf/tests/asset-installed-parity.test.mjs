import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');

test('every included asset root and file survives installation', () => {
  const target = mkdtempSync(join(tmpdir(), 'okf-assets-'));
  try {
    const install = spawnSync(process.execPath, [join(SKILL, 'install.js'), target], { encoding: 'utf8' });
    assert.equal(install.status, 0, install.stderr);
    const installed = join(target, '.claude/skills/fiveos-on-mac-okf');
    const inventory = JSON.parse(readFileSync(join(SKILL, 'source/asset-inventory.json'), 'utf8'));
    for (const entry of inventory.entries) {
      const path = join(installed, entry.asset);
      assert.ok(existsSync(path), entry.asset);
      assert.equal(sha(readFileSync(path)), entry.sha256, entry.asset);
    }
    const coverage = JSON.parse(readFileSync(join(SKILL, 'source/asset-coverage.json'), 'utf8'));
    for (const root of coverage.asset_roots) {
      assert.ok(existsSync(join(installed, root)), root);
    }
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});

test('the installed bundle exposes the same asset concepts', () => {
  const target = mkdtempSync(join(tmpdir(), 'okf-assets-'));
  try {
    assert.equal(spawnSync(process.execPath, [join(SKILL, 'install.js'), target], { encoding: 'utf8' }).status, 0);
    const installed = join(target, '.claude/skills/fiveos-on-mac-okf');
    const result = spawnSync(process.execPath, [join(installed, 'dist/skill.mjs'), 'list', '--path', 'pages/assets'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const inventory = JSON.parse(readFileSync(join(SKILL, 'source/asset-inventory.json'), 'utf8'));
    for (const entry of inventory.entries) {
      assert.ok(result.stdout.includes(entry.concept.split('/').pop()), entry.concept);
    }
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});
