import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { materializeSeedFixture, makeDecisions } from '../helpers/build-valid-manifest.mjs';
import { stageAllocateDecisions } from '../helpers/stage-allocate-decisions.mjs';

const RUN = fileURLToPath(new URL('../../../.claude/scripts/workspacify-allocate/run.mjs', import.meta.url));

function runCli(args, cwd) {
  return spawnSync(process.execPath, [RUN, ...args], { cwd, encoding: 'utf8' });
}

test('extend adds missing package directories and seeds without rewriting existing content', () => {
  const { dir, manifest } = materializeSeedFixture();
  try {
    const alpha = join(dir, 'crates', 'protocol', 'alpha');
    mkdirSync(alpha, { recursive: true });
    writeFileSync(join(alpha, 'marker.txt'), 'existing content\n');
    stageAllocateDecisions(dir, makeDecisions(manifest));

    const first = runCli(['extend'], dir);
    assert.equal(first.status, 0, first.stderr);
    assert.ok(first.stdout.includes('"status":"COMPLETE"'));
    assert.ok(first.stdout.includes('"addedPackageCount":1'));
    assert.ok(first.stdout.includes('"createdSeedCount":2'));

    assert.equal(readFileSync(join(alpha, 'marker.txt'), 'utf8'), 'existing content\n');
    assert.ok(existsSync(join(alpha, 'RFC-SEED.md')));
    assert.ok(existsSync(join(dir, 'crates', 'protocol', 'beta', 'RFC-SEED.md')));
    const receipt = JSON.parse(readFileSync(join(dir, 'WORKSPACIFY-ALLOCATE-EXTENSION.json'), 'utf8'));
    assert.equal(receipt.status, 'COMPLETE');
    assert.deepEqual(receipt.added_packages, ['pkg-b']);

    const second = runCli(['extend'], dir);
    assert.equal(second.status, 0, second.stderr);
    assert.ok(second.stdout.includes('"addedPackageCount":0'));
    assert.ok(second.stdout.includes('"createdSeedCount":0'));
    assert.equal(readFileSync(join(alpha, 'marker.txt'), 'utf8'), 'existing content\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
