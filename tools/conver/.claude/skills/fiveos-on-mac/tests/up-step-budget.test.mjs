import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));

function budgetFixture(stage, argsFile) {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-budget-'));
  const assets = join(root, 'fiveos');
  const state = join(root, 'state');
  mkdirSync(assets, { recursive: true });
  mkdirSync(state, { recursive: true });
  writeFileSync(join(assets, 'gates.json'), JSON.stringify({ schema: 'fiveos-gates/v1', steps: [] }));
  writeFileSync(join(state, 'manifest.json'), JSON.stringify({ windows: { short_url: 'http://127.0.0.1:1/b' } }));
  const script = `#!/bin/sh
case "$1" in
  --plan) echo '{"schema":"fiveos-plan/v1","resume":{"stage":"${stage}"}}'; exit 0 ;;
  --resume) echo '{"schema":"fiveos-resume/v1","stage":"${stage}"}'; exit 0 ;;
  --noninteractive) printf '%s' "$*" > "${argsFile}"; exit 0 ;;
  --check) exit 6 ;;
  *) exit 0 ;;
esac
`;
  writeFileSync(join(assets, '5os-up.sh'), script);
  chmodSync(join(assets, '5os-up.sh'), 0o755);
  return { root, assets, state, session: join(state, 'session.json') };
}

function runStep(fixtureState) {
  return JSON.parse(execFileSync(process.execPath, [join(skillRoot, 'scripts', 'up-step.mjs')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      FIVEOS_ASSETS: fixtureState.assets,
      FIVEOS_HOME: fixtureState.root,
      FIVEOS_AGENT_STATE: fixtureState.state,
      FIVEOS_AGENT_SESSION: fixtureState.session,
    },
  }));
}

test('stage S11 receives the long toolchain budget', () => {
  const argsFile = join(tmpdir(), `fiveos-s11-args-${process.pid}-${Date.now()}`);
  const fixtureState = budgetFixture('S11', argsFile);
  try {
    runStep(fixtureState);
    assert.match(readFileSync(argsFile, 'utf8'), /--max-seconds 7200/);
  } finally {
    rmSync(argsFile, { force: true });
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('stage S13 receives the standard gate budget', () => {
  const argsFile = join(tmpdir(), `fiveos-s13-args-${process.pid}-${Date.now()}`);
  const fixtureState = budgetFixture('S13', argsFile);
  try {
    runStep(fixtureState);
    assert.match(readFileSync(argsFile, 'utf8'), /--max-seconds 1800/);
  } finally {
    rmSync(argsFile, { force: true });
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});
