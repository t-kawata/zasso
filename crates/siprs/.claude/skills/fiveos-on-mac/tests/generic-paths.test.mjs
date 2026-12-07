// Shipped runtime and test files must not encode a repository-specific path,
// project name, or ticket id. Provenance comments are the one allowed place
// that may name a ticket key because the harness requires them.
//
// @verifies C006
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));
const PROVENANCE_LINE = /^\s*\/\/ .*(?:\[::TICKET::\]|--ticket-key=PX-\d+)/;

function listTextFiles(root) {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (statSync(path).size <= 2_000_000) {
        files.push(path);
      }
    }
  };
  walk(root);
  return files;
}

function executableLines(root) {
  return listTextFiles(root)
    .flatMap((path) => {
      try {
        return readFileSync(path, 'utf8').split('\n');
      } catch {
        return [];
      }
    })
    .filter((line) => !PROVENANCE_LINE.test(line))
    .join('\n');
}

test('C006: shipped scripts and tests carry no repository literal', () => {
  const shipped = [
    executableLines(join(skillRoot, 'scripts')),
    executableLines(join(skillRoot, 'tests')),
  ].join('\n');
  assert.doesNotMatch(shipped, /\/Users\//);
  assert.doesNotMatch(shipped, /\bdoors\b/);
  assert.doesNotMatch(shipped, /PX-\d+/);
});
