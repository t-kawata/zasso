import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));
const forbidden = ['', 'Users', ''].join('/');

function walk(directory, files = []) {
  for (const entry of readdirSync(directory)) {
    if (entry === 'node_modules' || entry === 'target') continue;
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

test('no skill file hardcodes a user home path', () => {
  const hits = walk(skillRoot).filter((path) => readFileSync(path, 'utf8').includes(forbidden));
  assert.deepEqual(hits, []);
});
