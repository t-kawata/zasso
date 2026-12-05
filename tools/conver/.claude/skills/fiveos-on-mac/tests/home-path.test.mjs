// A literal home directory is machine-specific. This skill must refer to a
// home path as `~` so it stays portable across Macs and across the projects it
// is installed into. The scan is scoped to the skill because the host project
// owns its own files and may legitimately carry machine paths. The needle is
// assembled at runtime so this file itself never contains the forbidden literal.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const skillRoot = fileURLToPath(new URL('../', import.meta.url));
const forbidden = ['', 'Users', ''].join('/');

test('no skill file hardcodes a user home path', () => {
  let hits = '';
  try {
    hits = execFileSync('git', ['-C', skillRoot, 'grep', '-l', forbidden, '--', '.'], { encoding: 'utf8' });
  } catch (error) {
    assert.equal(error.status, 1, `git grep failed: ${error.stderr ?? ''}`);
  }
  assert.equal(hits.trim(), '', `hardcoded home paths:\n${hits}`);
});
