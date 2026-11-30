import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RUN = join(process.cwd(), '.claude/scripts/workspacify-expand/run.mjs');

test('the documented material subcommand prints hashed material and exits 0', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-material-cli-'));
  const file = join(root, 'brief.md');
  writeFileSync(file, 'Material body.\n');
  const run = spawnSync(process.execPath, [RUN, 'material', file], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0);
  const result = JSON.parse(run.stdout);
  assert.equal(result.ok, true);
  assert.equal(result.materials[0].path, file);
  assert.match(result.digest, /^[0-9a-f]{64}$/);
});

test('the material subcommand exits 1 and names a missing path', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-material-cli-'));
  const run = spawnSync(process.execPath, [RUN, 'material', 'absent.md'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 1);
  const result = JSON.parse(run.stdout);
  assert.equal(result.ok, false);
  assert.equal(result.findings[0].code, 'MATERIAL_NOT_FOUND');
});

test('non-material subcommands refuse an ignored argument', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-material-cli-'));
  const run = spawnSync(process.execPath, [RUN, 'status', 'stray.md'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /only the material subcommand accepts arguments/);
});
