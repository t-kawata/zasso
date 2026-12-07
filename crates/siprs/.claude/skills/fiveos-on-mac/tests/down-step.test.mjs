// Down must verify that no managed VM is still running, because a GUI-side
// power-on can race the guest shutdown.
// @verifies C003
// @verifies C004
// @verifies C009
// @verifies C011
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillRoot = fileURLToPath(new URL('..', import.meta.url));
const WINDOWS_VMX = '/tmp/vms/Windows.vmx';
const UBUNTU_VMX = '/tmp/vms/Ubuntu.vmx';

function shellScript(path, body) {
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
}

// A list script whose output changes between calls models the race where a VM
// is restarted right after it stops.
function vmrunFixture(root, lists, { fail = false } = {}) {
  const path = join(root, 'vmrun.sh');
  lists.forEach((entries, index) => {
    writeFileSync(join(root, `list-${index + 1}.txt`), `${entries.join('\n')}${entries.length ? '\n' : ''}`);
  });
  shellScript(path, [
    'dir=$(dirname "$0")',
    `if [ "${fail ? 1 : 0}" = "1" ]; then exit 1; fi`,
    'n=$(( $(cat "$dir/.count" 2>/dev/null || echo 0) + 1 ))',
    'echo "$n" > "$dir/.count"',
    `last=${lists.length}`,
    'if [ "$n" -gt "$last" ]; then n="$last"; fi',
    'file="$dir/list-$n.txt"',
    'count=$(grep -c . "$file" 2>/dev/null || echo 0)',
    'echo "Total running VMs: $count"',
    'cat "$file" 2>/dev/null',
  ].join('\n'));
  return path;
}

function fixture({ stopStatus = 0, lists = [[], []], listFails = false, hang = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-down-'));
  const assets = join(root, 'fiveos');
  mkdirSync(join(root, 'state'), { recursive: true });
  mkdirSync(join(assets), { recursive: true });
  writeFileSync(join(root, 'state', 'manifest.json'), JSON.stringify({
    vms: { windows: { path: WINDOWS_VMX }, ubuntu: { path: UBUNTU_VMX } },
  }));
  const calls = join(root, 'calls.log');
  shellScript(join(assets, '5os-down.sh'), [
    `echo "$@" >> "${calls}"`,
    'case "$1" in',
    '  --status) echo \'{"schema":"fiveos-down-status/v1"}\'; exit 0 ;;',
    'esac',
    `${hang ? '/bin/sleep 1.2; exit 0' : `exit ${stopStatus}`}`,
  ].join('\n'));
  const vmrun = vmrunFixture(root, lists, { fail: listFails });
  return { root, assets, calls, vmrun, home: root };
}

function runDown(fixtureState, extraEnv = {}) {
  const payload = execFileSync(process.execPath, [join(skillRoot, 'scripts', 'down-step.mjs')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      FIVEOS_ASSETS: fixtureState.assets,
      FIVEOS_HOME: fixtureState.home,
      FIVEOS_AGENT_STATE: join(fixtureState.root, 'agent'),
      FIVEOS_VMRUN: fixtureState.vmrun,
      FIVEOS_DOWN_SETTLE_MS: '0',
      ...extraEnv,
    },
  });
  return JSON.parse(payload);
}

function stopCalls(fixtureState) {
  return readFileSync(fixtureState.calls, 'utf8').trim().split('\n')
    .filter((line) => line.includes('--graceful-stop'));
}

test('down reports done only when no managed VM remains running', () => {
  const fixtureState = fixture({ lists: [[]] });
  try {
    const payload = runDown(fixtureState);
    assert.equal(payload.action, 'done');
    assert.deepEqual(payload.residual, []);
    assert.equal(stopCalls(fixtureState).length, 1);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('down stops once more when a managed VM restarted after the first stop', () => {
  const fixtureState = fixture({ lists: [[WINDOWS_VMX], []] });
  try {
    const payload = runDown(fixtureState);
    assert.equal(payload.action, 'done');
    assert.equal(payload.recovered, true);
    assert.deepEqual(payload.residual, []);
    assert.equal(stopCalls(fixtureState).length, 2);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('down reports incomplete with the residual paths when the VM keeps returning', () => {
  const fixtureState = fixture({ lists: [[WINDOWS_VMX], [WINDOWS_VMX]] });
  try {
    const payload = runDown(fixtureState);
    assert.equal(payload.action, 'incomplete');
    assert.deepEqual(payload.residual, [WINDOWS_VMX]);
    assert.equal(payload.recovered, false);
    assert.equal(stopCalls(fixtureState).length, 2);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('down treats Unicode-normalization variants of a managed path as the same VM', () => {
  const composed = '/tmp/vms/ビット.vmx';
  const decomposed = composed.normalize('NFD');
  const fixtureState = fixture({ lists: [[decomposed], []] });
  try {
    writeFileSync(join(fixtureState.root, 'state', 'manifest.json'), JSON.stringify({
      vms: { windows: { path: composed }, ubuntu: { path: UBUNTU_VMX } },
    }));
    const payload = runDown(fixtureState);
    assert.equal(payload.action, 'done');
    assert.equal(payload.recovered, true);
    assert.equal(stopCalls(fixtureState).length, 2);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('down reports done with verification unavailable when the VM list cannot be read', () => {
  const fixtureState = fixture({ listFails: true });
  try {
    const payload = runDown(fixtureState);
    assert.equal(payload.action, 'done');
    assert.equal(payload.verification, 'unavailable');
    assert.equal(stopCalls(fixtureState).length, 1);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('down never invokes a start or power-on command', () => {
  const fixtureState = fixture({ lists: [[WINDOWS_VMX], []] });
  try {
    runDown(fixtureState);
    for (const call of stopCalls(fixtureState)) {
      assert.match(call, /--graceful-stop/);
      assert.doesNotMatch(call, /\bstart\b|powerOn/);
    }
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('down passes the configured budget to the lifecycle', () => {
  const fixtureState = fixture({ lists: [[]] });
  try {
    const payload = runDown(fixtureState, {
      FIVEOS_DOWN_TIMEOUT_SECONDS: '42',
      FIVEOS_DOWN_MAX_SECONDS: '21',
    });
    assert.match(readFileSync(fixtureState.calls, 'utf8'), /--max-seconds 21/);
    assert.equal(payload.action, 'done');
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('a timed-out lifecycle reports the real residual VM', () => {
  const fixtureState = fixture({ hang: true, lists: [[WINDOWS_VMX]] });
  try {
    const payload = runDown(fixtureState, { FIVEOS_DOWN_TIMEOUT_SECONDS: '1' });
    assert.equal(payload.action, 'incomplete');
    assert.equal(payload.verification, 'timeout');
    assert.deepEqual(payload.residual, [WINDOWS_VMX]);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('a second down on a stopped environment returns done with no residual', () => {
  const fixtureState = fixture({ lists: [[]] });
  try {
    assert.equal(runDown(fixtureState).action, 'done');
    const second = runDown(fixtureState);
    assert.equal(second.action, 'done');
    assert.deepEqual(second.residual, []);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});

test('an unreadable vmrun list never reports verification=ok', () => {
  const fixtureState = fixture({ listFails: true });
  try {
    const payload = runDown(fixtureState);
    assert.equal(payload.action, 'done');
    assert.equal(payload.verification, 'unavailable');
    assert.deepEqual(payload.residual, []);
  } finally {
    rmSync(fixtureState.root, { recursive: true, force: true });
  }
});
