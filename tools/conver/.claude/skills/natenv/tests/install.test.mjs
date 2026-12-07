import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { installSkill, verifyGateFacts } from '../scripts/install.mjs';
import { tempDir, writeFiles } from './support.mjs';

function sourceSkill() {
  const root = tempDir('natenv-install-src-');
  writeFiles(root, {
    'SKILL.md': '# natenv\n',
    'scripts/natenv.mjs': 'export {};\n',
    'natenv/natenv/MANIFEST.json': '{}\n',
  });
  return root;
}

test('install creates the four gate facts and the install record', () => {
  const skillRoot = sourceSkill();
  const home = tempDir('natenv-install-home-');
  const prefix = join(home, 'bin');
  const verdict = installSkill({
    skillRoot,
    targetHome: home,
    sources: {
      repoRoot: '/repo',
      okfSource: '/repo/.claude/skills/natenv-okf',
      fiveosSource: '/repo/.claude/skills/fiveos-on-mac',
    },
    install: { prefix, pathEnv: [prefix] },
  });
  assert.equal(verdict.ok, true);
  assert.equal(existsSync(join(home, '.claude/skills/natenv/SKILL.md')), true);
  assert.equal(existsSync(join(home, '.claude/skills/natenv/natenv/natenv/MANIFEST.json')), true);
  assert.equal(existsSync(join(home, '.natenv/state/lab.json')), true);
  assert.equal(existsSync(join(prefix, 'natenv')), true);
  const install = JSON.parse(readFileSync(join(home, '.natenv/state/install.json'), 'utf8'));
  assert.equal(install.okf_source, '/repo/.claude/skills/natenv-okf');
  assert.equal(install.fiveos_source, '/repo/.claude/skills/fiveos-on-mac');
  assert.deepEqual(verifyGateFacts({ targetHome: home, prefix, pathEnv: [prefix] }), {
    skillManifest: true,
    assetMirror: true,
    labState: true,
    cli: true,
  });
});

test('a foreign natenv is refused unless forced', () => {
  const skillRoot = sourceSkill();
  const home = tempDir('natenv-install-foreign-');
  writeFiles(home, { '.claude/skills/natenv/SKILL.md': 'foreign\n' });
  assert.throws(
    () => installSkill({
      skillRoot,
      targetHome: home,
      install: { prefix: join(home, 'bin'), pathEnv: [join(home, 'bin')] },
    }),
    /FOREIGN_NATENV/,
  );
  const forced = installSkill({
    skillRoot,
    targetHome: home,
    install: { prefix: join(home, 'bin'), pathEnv: [join(home, 'bin')], force: true },
  });
  assert.equal(forced.ok, true);
  assert.equal(existsSync(join(home, '.claude/skills/natenv/SKILL.md')), true);
});

test('the seeded lab state is NOT_RUN and never claims readiness', () => {
  const skillRoot = sourceSkill();
  const home = tempDir('natenv-install-seed-');
  installSkill({
    skillRoot,
    targetHome: home,
    install: { prefix: join(home, 'bin'), pathEnv: [join(home, 'bin')] },
  });
  const state = JSON.parse(readFileSync(join(home, '.natenv/state/lab.json'), 'utf8'));
  assert.equal(state.status, 'NOT_RUN');
  assert.equal(state.wan_vm.running, false);
});
