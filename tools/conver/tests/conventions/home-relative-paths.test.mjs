// A path that leaves the process must name no machine.
//
// Every conver workspace moves between PCs, so a committed absolute home prefix
// resolves to nothing on the next machine. A record stores `~` and every reader
// expands it through path-utils; this scan is the gate that keeps a new literal
// from entering the tracked tree.
//
// The needles are assembled at runtime, so this test's own source satisfies the
// rule it enforces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));

const HOME_PREFIXES = Object.freeze([
  ['', 'Users', ''].join('/'),
  ['C:', 'Users', ''].join('/'),
  ['C:', 'Users', ''].join('\\'),
]);

/** Every tracked file beneath the conver project, relative to it. */
function trackedFiles() {
  const listed = spawnSync('git', ['ls-files', '-z'], { cwd: PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(listed.status, 0, 'git must be able to list the tracked tree');
  return listed.stdout.split('\0').filter((path) => path !== '');
}

/** The home prefixes present in one text. */
function homePrefixesIn(text) {
  return HOME_PREFIXES.filter((prefix) => text.includes(prefix));
}

test('the scan recognizes a home prefix', () => {
  const planted = `written at ${['', 'Users', 'someone'].join('/')}/project`;
  assert.deepEqual(homePrefixesIn(planted), [HOME_PREFIXES[0]]);
});

test('no tracked file names a machine home directory', () => {
  const findings = [];
  for (const path of trackedFiles()) {
    let text;
    try {
      text = readFileSync(join(PROJECT_ROOT, path), 'utf8');
    } catch {
      continue;
    }
    if (text.includes('\0')) continue;
    const prefixes = homePrefixesIn(text);
    if (prefixes.length > 0) findings.push(`${path}: ${prefixes.join(', ')}`);
  }
  assert.deepEqual(findings, [], 'store ~ and expand it on read; never write an absolute home path');
});
