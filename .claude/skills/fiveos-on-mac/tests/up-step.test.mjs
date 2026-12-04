// @verifies C003 C006
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));

const gate = {
  id: 'M11',
  stage: 'S09',
  class: 'consent',
  title: { en: 'Run the bootstrap' },
  why: { en: 'Windows has no SSH yet.' },
  actions: [{ en: 'Open Terminal (Admin).', command: 'iwr -UseBasicParsing http://host:1/b | iex', expected: 'bootstrap.json exists.' }],
  verify: { kind: 'internal', name: 'manual_check_M11' },
  timeout_seconds: 1800,
  fallbacks: ['ISO'],
  safety: ['No UAC bypass.'],
};

function fixture(rc = 3, pending = [{ id: 'M11' }]) {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-step-'));
  const assets = join(root, 'fiveos');
  const state = join(root, 'state');
  mkdirSync(assets, { recursive: true });
  mkdirSync(state, { recursive: true });
  writeFileSync(join(assets, 'gates.json'), JSON.stringify({ schema: 'fiveos-gates/v1', steps: [gate] }));
  const script = join(assets, '5os-up.sh');
  writeFileSync(script, `#!/bin/sh
case "$1" in
  --plan) echo '{"schema":"fiveos-plan/v1"}'; exit 0 ;;
  --noninteractive) exit ${rc} ;;
  --pending) echo '${JSON.stringify({ schema: 'fiveos-pending/v1', pending })}'; exit 0 ;;
  --gate-check) echo '{"schema":"fiveos-gate-check/v1","status":"pending","evidence":"pending"}'; exit 3 ;;
  --auto-step) echo '{"status":"human-required"}'; exit 3 ;;
  --check) exit 6 ;;
  *) exit 0 ;;
esac
`);
  chmodSync(script, 0o755);
  return { root, assets, state, session: join(state, 'session.json') };
}

function run(script, fixtureState) {
  return JSON.parse(execFileSync(process.execPath, [join(skillRoot, 'scripts', script)], {
    encoding: 'utf8',
    env: { ...process.env, FIVEOS_ASSETS: fixtureState.assets, FIVEOS_AGENT_STATE: fixtureState.state, FIVEOS_AGENT_SESSION: fixtureState.session },
  }));
}

test('up-step returns a gate action and card for a consent gate', () => {
  const fixtureState = fixture(3);
  try {
    const payload = run('up-step.mjs', fixtureState);
    assert.equal(payload.action, 'gate');
    assert.equal(payload.gate.id, 'M11');
    assert.match(payload.card, /M11/);
    assert.match(payload.card, /Open Terminal/);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('gate-answer re-instructs when the predicate is still pending', () => {
  const fixtureState = fixture(3);
  try {
    run('up-step.mjs', fixtureState);
    const payload = run('gate-answer.mjs', fixtureState);
    assert.equal(payload.action, 'reinstruct');
    assert.equal(payload.gate, 'M11');
    assert.match(payload.card, /Still not verified/);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('gate-answer returns none without an active session', () => {
  const fixtureState = fixture(3);
  try {
    const payload = run('gate-answer.mjs', fixtureState);
    assert.equal(payload.action, 'none');
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('up-step blocks instead of looping when exit 3 reports no pending gate', () => {
  const fixtureState = fixture(3, []);
  try {
    const payload = run('up-step.mjs', fixtureState);
    assert.equal(payload.action, 'block');
    assert.equal(payload.reason, 'PENDING_UNCLASSIFIED');
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});
