// @verifies C012
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { FIVEOS_TARGETS, describeTargets, readRunState } from '../scripts/status.mjs';

const skillRoot = join(fileURLToPath(new URL('..', import.meta.url)));

test('the status payload enumerates all five targets in a fixed order', () => {
  assert.deepEqual(
    FIVEOS_TARGETS.map((target) => target.name),
    ['macOS ARM64', 'Windows 11 ARM64', 'Windows AMD64', 'Ubuntu 26.04 ARM64', 'Ubuntu 26.04 AMD64'],
  );
});

test('the host is always running because it runs the status step', () => {
  // The macOS host cannot be stopped from itself, so status always reports it running.
  const targets = describeTargets(readRunState(''));
  const host = targets.find((target) => target.id === 'macos-arm64');
  assert.equal(host.running, true);
});

test('Windows AMD64 follows the Windows VM because it shares that VM', () => {
  const running = describeTargets(readRunState('Windows VM:   running\nUbuntu VM:    stopped or unknown\nContainer:    fiveos-amd64-dev stopped\n'));
  const stopped = describeTargets(readRunState('Windows VM:   stopped or unknown\nUbuntu VM:    running\nContainer:    unreachable (Ubuntu SSH unavailable)\n'));
  const runningById = Object.fromEntries(running.map((target) => [target.id, target.running]));
  const stoppedById = Object.fromEntries(stopped.map((target) => [target.id, target.running]));
  assert.equal(runningById['windows-arm64'], true);
  assert.equal(runningById['windows-amd64'], true);
  assert.equal(runningById['ubuntu-arm64'], false);
  assert.equal(runningById['ubuntu-amd64'], false);
  assert.equal(stoppedById['windows-arm64'], false);
  assert.equal(stoppedById['windows-amd64'], false);
  assert.equal(stoppedById['ubuntu-arm64'], true);
  assert.equal(stoppedById['ubuntu-amd64'], false);
});

test('the container is reported only when its own line says running', () => {
  const targets = describeTargets(readRunState('Windows VM:   running\nUbuntu VM:    running\nContainer:    fiveos-amd64-dev running\n'));
  const container = targets.find((target) => target.id === 'ubuntu-amd64');
  assert.equal(container.running, true);
});

test('path lines above the state lines do not mask a running runtime', () => {
  // `5os-down.sh --status` prints the recorded path before the state line, both
  // with the same label.
  const text = [
    'Installation: test',
    'Windows VM:   ~/vms/win.vmx',
    'Ubuntu VM:    ~/vms/ubuntu.vmx',
    'Windows VM:   running',
    'Ubuntu VM:    running',
    'Container:    fiveos-amd64-dev running',
  ].join('\n');
  const runningById = Object.fromEntries(describeTargets(readRunState(text)).map((target) => [target.id, target.running]));
  assert.equal(runningById['windows-arm64'], true);
  assert.equal(runningById['windows-amd64'], true);
  assert.equal(runningById['ubuntu-arm64'], true);
  assert.equal(runningById['ubuntu-amd64'], true);
});

test('the manual requires the status report to name all five targets', () => {
  const text = readFileSync(join(skillRoot, 'SKILL.md'), 'utf8');
  const section = text.split('### `status`')[1] ?? '';
  assert.ok(section, 'the manual has a status report section');
  assert.match(section, /all five targets/i);
  for (const name of ['macOS ARM64', 'Windows 11 ARM64', 'Windows AMD64', 'Ubuntu 26.04 ARM64', 'Ubuntu 26.04 AMD64']) {
    assert.match(section, new RegExp(name.replace('.', '\\.')));
  }
});
