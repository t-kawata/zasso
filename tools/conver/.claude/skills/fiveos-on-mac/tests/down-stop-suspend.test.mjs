import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));
const downScript = join(skillRoot, 'fiveos/5os-down.sh');

// @verifies C003
// @verifies C004
// @verifies C005
// @verifies C001
// @verifies C002
// @verifies C006
// @verifies C007

function shellScript(path, body) {
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
}

function fixture({ suspendSucceeds = true, encrypted = true, slowStop = false, stopSucceeds = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-down-fixture-'));
  const home = join(root, 'home');
  mkdirSync(join(home, 'state'), { recursive: true });
  const vmx = join(root, 'Windows.vmx');
  writeFileSync(vmx, encrypted ? 'encryption.keySafe = "fixture"\n' : 'guestOS = "windows11-64"\n');
  writeFileSync(join(home, 'state/manifest.json'), JSON.stringify({
    vms: { windows: { path: vmx }, ubuntu: { path: '' } },
    ssh: { aliases: {} },
  }));
  const running = join(root, 'running');
  writeFileSync(running, '1');
  const calls = join(root, 'calls.log');
  writeFileSync(calls, '');
  const hard = join(root, 'hard-used');
  const vmrun = join(root, 'vmrun.sh');
  shellScript(vmrun, [
    'echo "vmrun $*" >> "$FAKE_CALLS"',
    'case "$*" in',
    '  *" list"*)',
    '    if [ -f "$FAKE_RUNNING" ]; then',
    '      echo "Total running VMs: 1"',
    '      echo "$FAKE_VMX"',
    '    else',
    '      echo "Total running VMs: 0"',
    '    fi',
    '    exit 0 ;;',
    `  *" suspend "*) ${suspendSucceeds ? 'rm -f "$FAKE_RUNNING"; exit 0' : 'exit 1'} ;;`,
    '  *" stop "*)',
    '    if echo "$*" | grep -q " hard"; then echo hard >> "$FAKE_HARD"; fi',
    `    if [ "${slowStop ? '1' : '0'}" = "1" ]; then /bin/sleep 30; fi`,
    `    if [ "${stopSucceeds ? '1' : '0'}" = "1" ]; then rm -f "$FAKE_RUNNING"; exit 0; fi`,
    '    exit 1 ;;',
    '  *) exit 1 ;;',
    'esac',
  ].join('\n'));
  const security = join(root, 'security.sh');
  shellScript(security, 'echo fake-password\nexit 0');
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  shellScript(join(bin, 'sleep'), 'exec /bin/sleep 0.01');
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    FIVEOS_HOME: home,
    FIVEOS_VMRUN: vmrun,
    FIVEOS_KEYCHAIN_SECURITY: security,
    FIVEOS_KEYCHAIN_TIMEOUT_SECONDS: '10',
    FIVEOS_STOP_WAIT_SECONDS: '2',
    FIVEOS_SSH_WAIT_SECONDS: '2',
    FIVEOS_SUSPEND_WAIT_SECONDS: '2',
    FAKE_RUNNING: running,
    FAKE_CALLS: calls,
    FAKE_VMX: vmx,
    FAKE_HARD: hard,
  };
  return { root, env, calls, hard, running };
}

function runDown(env) {
  return spawnSync('bash', [downScript, '--noninteractive', '--graceful-stop'], {
    encoding: 'utf8',
    env,
    timeout: 120000,
  });
}

test('encrypted VM falls back to a state-preserving suspend when Tools cannot stop it', () => {
  const fixtureState = fixture({ suspendSucceeds: true });
  try {
    const result = runDown(fixtureState.env);
    assert.equal(result.status, 0, result.stderr);
    const calls = readFileSync(fixtureState.calls, 'utf8');
    assert.match(calls, /suspend/);
    assert.equal(existsSync(fixtureState.hard), false);
    assert.equal(existsSync(fixtureState.running), false);
    assert.doesNotMatch(result.stdout + result.stderr, /fake-password/);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('stop and suspend both failing leaves the VM running and reports incomplete', () => {
  const fixtureState = fixture({ suspendSucceeds: false });
  try {
    const result = runDown(fixtureState.env);
    assert.notEqual(result.status, 0);
    const calls = readFileSync(fixtureState.calls, 'utf8');
    assert.match(calls, /suspend/);
    assert.equal(existsSync(fixtureState.hard), false);
    assert.equal(existsSync(fixtureState.running), true);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('an encrypted VM suspends first and never calls a soft stop', () => {
  const fixtureState = fixture({ suspendSucceeds: true });
  try {
    const result = runDown(fixtureState.env);
    assert.equal(result.status, 0, result.stderr);
    const calls = readFileSync(fixtureState.calls, 'utf8');
    assert.match(calls, /suspend/);
    assert.doesNotMatch(calls, / stop /);
    assert.equal(existsSync(fixtureState.hard), false);
    assert.equal(existsSync(fixtureState.running), false);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('a slow soft stop is bounded by FIVEOS_SOFT_STOP_SECONDS', () => {
  const fixtureState = fixture({ encrypted: false, slowStop: true });
  try {
    fixtureState.env.FIVEOS_SOFT_STOP_SECONDS = '1';
    fixtureState.env.FIVEOS_STOP_WAIT_SECONDS = '1';
    const started = Date.now();
    const result = runDown(fixtureState.env);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(Date.now() - started < 5000, `elapsed ${Date.now() - started}ms`);
    assert.match(readFileSync(fixtureState.calls, 'utf8'), /suspend/);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('a cooperative non-encrypted VM stops by soft stop and is not suspended', () => {
  const fixtureState = fixture({ encrypted: false, stopSucceeds: true });
  try {
    const result = runDown(fixtureState.env);
    assert.equal(result.status, 0, result.stderr);
    const calls = readFileSync(fixtureState.calls, 'utf8');
    assert.match(calls, / stop /);
    assert.doesNotMatch(calls, /suspend/);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});
