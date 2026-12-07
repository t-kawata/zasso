import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));
const scripts = join(skillRoot, 'scripts');
const buildTimeOnly = new Set(['sync-assets.mjs']);

test('runtime scripts never reach into the canonical OKF asset root', () => {
  for (const name of readdirSync(scripts).filter((entry) => entry.endsWith('.mjs'))) {
    if (buildTimeOnly.has(name)) continue;
    const text = readFileSync(join(scripts, name), 'utf8');
    assert.doesNotMatch(text, /natenv-okf\/EXEC_ASSETS/, name);
    assert.doesNotMatch(text, /natenv-okf\/okf/, name);
  }
});

test('the snapshot carries the lab assets the control invokes', () => {
  for (const relative of ['natenv/lab', 'natenv/wan-vm/bootstrap.sh', 'natenv/tests/matrix.json', 'natenv/evidence/schema.json']) {
    assert.ok(readFileSync(join(skillRoot, relative)).length >= 0, relative);
  }
});
