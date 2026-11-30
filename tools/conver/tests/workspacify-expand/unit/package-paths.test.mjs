import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkNewPackagePaths } from '../../../.claude/scripts/workspacify-expand/lib/package-paths.mjs';

function makeRoot() {
  return mkdtempSync(join(tmpdir(), 'workspacify-expand-paths-'));
}

test('accepts an absent path and an existing empty directory', () => {
  const root = makeRoot();
  mkdirSync(join(root, 'crates', 'empty'), { recursive: true });
  const result = checkNewPackagePaths({
    root,
    packages: [
      { id: 'pkg-0002', name: 'demo-observer', path: 'crates/demo-observer' },
      { id: 'pkg-0003', name: 'demo-empty', path: 'crates/empty' },
    ],
  });
  assert.equal(result.ok, true);
});

test('refuses a non-empty directory and a file at the package path', () => {
  const root = makeRoot();
  mkdirSync(join(root, 'crates', 'occupied'), { recursive: true });
  writeFileSync(join(root, 'crates', 'occupied', 'main.rs'), 'fn main() {}\n');
  writeFileSync(join(root, 'crates', 'file'), 'not a directory\n');
  const result = checkNewPackagePaths({
    root,
    packages: [
      { id: 'pkg-0002', name: 'demo-occupied', path: 'crates/occupied' },
      { id: 'pkg-0003', name: 'demo-file', path: 'crates/file' },
    ],
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.findings.map((entry) => entry.code), ['PACKAGE_PATH_OCCUPIED', 'PACKAGE_PATH_OCCUPIED']);
});

test('refuses a symlink ancestor and a path outside the workspace', () => {
  const root = makeRoot();
  const outside = makeRoot();
  mkdirSync(join(root, 'crates'));
  try {
    symlinkSync(outside, join(root, 'crates', 'linked'));
  } catch {
    return;
  }
  const symlinked = checkNewPackagePaths({
    root,
    packages: [{ id: 'pkg-0002', name: 'demo-linked', path: 'crates/linked/demo' }],
  });
  assert.equal(symlinked.ok, false);
  assert.equal(symlinked.findings[0].code, 'PACKAGE_PATH_SYMLINK');

  const outsidePath = checkNewPackagePaths({
    root,
    packages: [{ id: 'pkg-0003', name: 'demo-escape', path: '../escape' }],
  });
  assert.equal(outsidePath.ok, false);
  assert.equal(outsidePath.findings[0].code, 'PACKAGE_PATH_UNSAFE');
});
