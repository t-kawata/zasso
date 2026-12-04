// The skill must run from its own snapshot: docs/fiveos is a build-time source
// for sync-assets.mjs only, never a runtime dependency.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = join(fileURLToPath(new URL('..', import.meta.url)));
const scripts = join(skillRoot, 'scripts');
const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: skillRoot, encoding: 'utf8' }).trim();

test('runtime scripts never reach into the repository docs tree', () => {
  // sync-assets.mjs is the build-time snapshotter; every other script must
  // resolve assets from the skill snapshot at runtime.
  const buildTimeOnly = new Set(['sync-assets.mjs']);
  for (const name of readdirSync(scripts).filter((entry) => entry.endsWith('.mjs'))) {
    if (buildTimeOnly.has(name)) continue;
    const text = readFileSync(join(scripts, name), 'utf8');
    assert.doesNotMatch(text, /docs\/fiveos/, `${name} must not reference docs/fiveos`);
  }
});

test('the skill snapshot carries every runtime entry point', () => {
  for (const name of ['5os-up.sh', '5os-down.sh', 'lib/state.sh', 'lib/validate.sh', 'wav/sample.wav']) {
    assert.ok(existsSync(join(skillRoot, 'fiveos', name)), name);
  }
});

test('the companion OKF skill and its CLI are tracked by git', () => {
  const tracked = execFileSync('git', ['ls-files', '.claude/skills/fiveos-on-mac-okf'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.match(tracked, /fiveos-on-mac-okf\/SKILL\.md/m);
  assert.match(tracked, /fiveos-on-mac-okf\/dist\/skill\.mjs/m);
  assert.match(tracked, /fiveos-on-mac-okf\/source\/manifest\.toml/m);
});

test('the runtime snapshot is tracked by git, including the audio fixture', () => {
  // A missing snapshot makes the skill unusable after cloning; the build cache
  // under probes/audio/target stays ignored because cargo regenerates it.
  const tracked = execFileSync('git', ['ls-files', '.claude/skills/fiveos-on-mac/fiveos'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.match(tracked, /fiveos-on-mac\/fiveos\/5os-up\.sh/m);
  assert.match(tracked, /fiveos-on-mac\/fiveos\/lib\/validate\.sh/m);
  assert.match(tracked, /fiveos-on-mac\/fiveos\/wav\/sample\.wav/m);
});
