import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { sha256Hex } from '../../../.claude/scripts/workspacify-tree/lib/hash.mjs';
import { resolveMaterials } from '../../../.claude/scripts/workspacify-expand/lib/material.mjs';

function makeRoot() {
  return mkdtempSync(join(tmpdir(), 'workspacify-expand-material-'));
}

test('resolves a relative material file against the invocation base and hashes it', () => {
  const root = makeRoot();
  writeFileSync(join(root, 'brief.md'), 'Design brief.\n');
  const result = resolveMaterials({
    materialArgs: ['brief.md'],
    bases: [{ name: 'invocation', dir: root }],
    instructionText: null,
  });
  assert.equal(result.ok, true);
  assert.equal(result.materials.length, 1);
  assert.equal(result.materials[0].path, join(root, 'brief.md'));
  assert.equal(result.materials[0].sha256, sha256Hex('Design brief.\n'));
  assert.equal(result.materials[0].bytes, 'Design brief.\n'.length);
  assert.match(result.digest, /^[0-9a-f]{64}$/);
});

test('walks a directory in sorted order, de-duplicates and keeps nested files', () => {
  const root = makeRoot();
  mkdirSync(join(root, 'materials', 'nested'), { recursive: true });
  writeFileSync(join(root, 'materials', 'b.md'), 'b\n');
  writeFileSync(join(root, 'materials', 'a.md'), 'a\n');
  writeFileSync(join(root, 'materials', 'nested', 'c.md'), 'c\n');
  const result = resolveMaterials({
    materialArgs: ['materials', 'materials/a.md'],
    bases: [{ name: 'invocation', dir: root }],
    instructionText: null,
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.materials.map((entry) => entry.path), [
    join(root, 'materials', 'a.md'),
    join(root, 'materials', 'b.md'),
    join(root, 'materials', 'nested', 'c.md'),
  ]);
});

test('refuses a missing material with every base it tried', () => {
  const root = makeRoot();
  const result = resolveMaterials({
    materialArgs: ['absent.md'],
    bases: [{ name: 'invocation', dir: root }, { name: 'subject', dir: join(root, 'subject') }],
    instructionText: null,
  });
  assert.equal(result.ok, false);
  assert.equal(result.findings[0].code, 'MATERIAL_NOT_FOUND');
  assert.ok(result.findings[0].triedBases.length >= 1);
  assert.match(result.findings[0].fix, /pass an existing file or directory/);
});

test('refuses an empty material directory', () => {
  const root = makeRoot();
  mkdirSync(join(root, 'empty'));
  const result = resolveMaterials({
    materialArgs: ['empty'],
    bases: [{ name: 'invocation', dir: root }],
    instructionText: null,
  });
  assert.equal(result.ok, false);
  assert.equal(result.findings[0].code, 'MATERIAL_EMPTY_DIRECTORY');
});

test('requires material or a free instruction', () => {
  const absent = resolveMaterials({ materialArgs: [], bases: [], instructionText: '   ' });
  assert.equal(absent.ok, false);
  assert.equal(absent.findings[0].code, 'MATERIAL_REQUIRED');

  const instructed = resolveMaterials({ materialArgs: [], bases: [], instructionText: 'Add an observer.' });
  assert.equal(instructed.ok, true);
  assert.deepEqual(instructed.materials, []);
  assert.equal(instructed.digest, null);
});

test('refuses a symlink instead of following it outside the material set', (t) => {
  const root = makeRoot();
  const target = join(root, 'target.md');
  writeFileSync(target, 'target\n');
  try {
    symlinkSync(target, join(root, 'link.md'));
  } catch {
    t.skip('symlinks are not available on this platform');
    return;
  }
  const result = resolveMaterials({
    materialArgs: ['link.md'],
    bases: [{ name: 'invocation', dir: root }],
    instructionText: null,
  });
  assert.equal(result.ok, false);
  assert.equal(result.findings[0].code, 'MATERIAL_SYMLINK_REFUSED');
  assert.match(result.findings[0].fix, /pass the target path/);
});
