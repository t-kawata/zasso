// Down must verify that no managed VM is still running, because a GUI-side
// power-on can race the guest shutdown.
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

function fixture({ stopStatus = 0, lists = [[], []], listFails = false } = {}) {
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
    `exit ${stopStatus}`,
  ].join('\n'));
  const vmrun = vmrunFixture(root, lists, { fail: listFails });
  return { root, assets, calls, vmrun, home: root };
}

function runDown(f) {
  const payload = execFileSync(process.execPath, [join(skillRoot, 'scripts', 'down-step.mjs')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      FIVEOS_ASSETS: f.assets,
      FIVEOS_HOME: f.home,
      FIVEOS_AGENT_STATE: join(f.root, 'agent'),
      FIVEOS_VMRUN: f.vmrun,
      FIVEOS_DOWN_SETTLE_MS: '0',
    },
  });
  return JSON.parse(payload);
}

function stopCalls(f) {
  return readFileSync(f.calls, 'utf8').trim().split('\n')
    .filter((line) => line.includes('--graceful-stop'));
}

test('down reports done only when no managed VM remains running', () => {
  const f = fixture({ lists: [[]] });
  try {
    const payload = runDown(f);
    assert.equal(payload.action, 'done');
    assert.deepEqual(payload.residual, []);
    assert.equal(stopCalls(f).length, 1);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('down stops once more when a managed VM restarted after the first stop', () => {
  const f = fixture({ lists: [[WINDOWS_VMX], []] });
  try {
    const payload = runDown(f);
    assert.equal(payload.action, 'done');
    assert.equal(payload.recovered, true);
    assert.deepEqual(payload.residual, []);
    assert.equal(stopCalls(f).length, 2);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('down reports incomplete with the residual paths when the VM keeps returning', () => {
  const f = fixture({ lists: [[WINDOWS_VMX], [WINDOWS_VMX]] });
  try {
    const payload = runDown(f);
    assert.equal(payload.action, 'incomplete');
    assert.deepEqual(payload.residual, [WINDOWS_VMX]);
    assert.equal(payload.recovered, false);
    assert.equal(stopCalls(f).length, 2);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('down treats Unicode-normalization variants of a managed path as the same VM', () => {
  const composed = '/tmp/vms/ビット.vmx';
  const decomposed = composed.normalize('NFD');
  const f = fixture({ lists: [[decomposed], []] });
  try {
    writeFileSync(join(f.root, 'state', 'manifest.json'), JSON.stringify({
      vms: { windows: { path: composed }, ubuntu: { path: UBUNTU_VMX } },
    }));
    const payload = runDown(f);
    assert.equal(payload.action, 'done');
    assert.equal(payload.recovered, true);
    assert.equal(stopCalls(f).length, 2);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('down reports done with verification unavailable when the VM list cannot be read', () => {
  const f = fixture({ listFails: true });
  try {
    const payload = runDown(f);
    assert.equal(payload.action, 'done');
    assert.equal(payload.verification, 'unavailable');
    assert.equal(stopCalls(f).length, 1);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('down never invokes a start or power-on command', () => {
  const f = fixture({ lists: [[WINDOWS_VMX], []] });
  try {
    runDown(f);
    for (const call of stopCalls(f)) {
      assert.match(call, /--graceful-stop/);
      assert.doesNotMatch(call, /\bstart\b|powerOn/);
    }
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});
