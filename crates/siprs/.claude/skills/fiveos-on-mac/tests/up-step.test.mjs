// @verifies C003 C006
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  writeFileSync(join(state, 'manifest.json'), JSON.stringify({ windows: { short_url: 'http://127.0.0.1:1/b' } }));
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

function run(script, fixtureState, extraEnv = {}) {
  return JSON.parse(execFileSync(process.execPath, [join(skillRoot, 'scripts', script)], {
    encoding: 'utf8',
    env: { ...process.env, FIVEOS_ASSETS: fixtureState.assets, FIVEOS_HOME: fixtureState.root, FIVEOS_AGENT_STATE: fixtureState.state, FIVEOS_AGENT_SESSION: fixtureState.session, ...extraEnv },
  }));
}

const m08Gate = {
  id: 'M08',
  stage: 'S13',
  class: 'consent',
  title: { en: 'Install the virtual audio loopback' },
  why: { en: 'This host has no physical microphone.' },
  actions: [{ en: 'Install BlackHole.', command: 'brew install --cask blackhole-2ch', expected: 'BlackHole is present.' }],
  verify: { kind: 'internal', name: 'manual_check_M08' },
  timeout_seconds: 1200,
  fallbacks: ['M16'],
  safety: ['Use the vendor package.'],
};

function customFixture({ gates = [m08Gate], upScript, manifest = null }) {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-step-'));
  const assets = join(root, 'fiveos');
  const state = join(root, 'state');
  mkdirSync(assets, { recursive: true });
  mkdirSync(state, { recursive: true });
  writeFileSync(join(assets, 'gates.json'), JSON.stringify({ schema: 'fiveos-gates/v1', steps: gates }));
  writeFileSync(join(assets, '5os-up.sh'), upScript);
  chmodSync(join(assets, '5os-up.sh'), 0o755);
  if (manifest) writeFileSync(join(state, 'manifest.json'), JSON.stringify(manifest));
  return { root, assets, state, session: join(state, 'session.json') };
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

test('up-step recovers the exact gate from manual state when the queue is empty', () => {
  const upScript = `#!/bin/sh
case "$1" in
  --plan) echo '{"schema":"fiveos-plan/v1","resume":{"stage":"S13"}}'; exit 0 ;;
  --noninteractive) exit 3 ;;
  --pending) echo '{"schema":"fiveos-pending/v1","pending":[]}'; exit 0 ;;
  --gate-check) echo '{"schema":"fiveos-gate-check/v1","status":"pending"}'; exit 3 ;;
  --check) exit 6 ;;
  *) exit 0 ;;
esac
`;
  const readyStages = Object.fromEntries(
    ['S00', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'S12']
      .map((stage) => [stage, { state: 'ready' }]),
  );
  const fixtureState = customFixture({
    upScript,
    manifest: {
      stages: { ...readyStages, S13: { state: 'absent' } },
      manual_steps: { M08: { state: 'awaiting_user', updated_at: '2026-12-07T00:00:00Z' } },
      windows: { short_url: 'http://127.0.0.1:1/b' },
    },
  });
  try {
    const payload = run('up-step.mjs', fixtureState);
    assert.equal(payload.action, 'gate');
    assert.equal(payload.gate.id, 'M08');
    assert.match(payload.card, /BlackHole/);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('up-step terminates the whole process group when the step budget expires', async () => {
  const pidFile = join(tmpdir(), `fiveos-step-child-${process.pid}-${Date.now()}.pid`);
  const upScript = `#!/bin/sh
case "$1" in
  --plan) echo '{"schema":"fiveos-plan/v1","resume":{"stage":"S13"}}'; exit 0 ;;
  --noninteractive)
    sleep 30 &
    echo $! > "${pidFile}"
    wait
    exit 0
    ;;
  --pending) echo '{"schema":"fiveos-pending/v1","pending":[]}'; exit 0 ;;
  --check) exit 6 ;;
  *) exit 0 ;;
esac
`;
  const fixtureState = customFixture({
    upScript,
    manifest: { stages: { S13: { state: 'absent' } }, windows: { short_url: 'http://127.0.0.1:1/b' } },
  });
  try {
    const payload = run('up-step.mjs', fixtureState, { FIVEOS_STEP_MAX_SECONDS: '1' });
    assert.equal(payload.action, 'wait');
    const childPid = Number(readFileSync(pidFile, 'utf8').trim());
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.throws(() => process.kill(childPid, 0));
  } finally {
    rmSync(pidFile, { force: true });
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});
