// Read-only status in one step. No mutation.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assets = process.env.FIVEOS_ASSETS || join(skillRoot, 'fiveos');
const home = process.env.FIVEOS_HOME || join(homedir(), '.fiveos');

// The five execution contexts this skill reports. Windows AMD64 shares the
// Windows VM through x64 emulation, so it has a target entry without its own VM.
export const FIVEOS_TARGETS = Object.freeze([
  { id: 'macos-arm64', name: 'macOS ARM64', kind: 'host' },
  { id: 'windows-arm64', name: 'Windows 11 ARM64', kind: 'vm' },
  { id: 'windows-amd64', name: 'Windows AMD64', kind: 'vm-userland' },
  { id: 'ubuntu-arm64', name: 'Ubuntu 26.04 ARM64', kind: 'vm' },
  { id: 'ubuntu-amd64', name: 'Ubuntu 26.04 AMD64', kind: 'container' },
]);

// `5os-down.sh --status` prints one path line and one state line per managed
// runtime, both under the same label. A label is running when any of its lines
// ends in the state word, so the path line cannot mask the state line.
export function readRunState(statusText) {
  const lineSaysRunning = (label) =>
    String(statusText ?? '')
      .split('\n')
      .some((candidate) => candidate.startsWith(label) && /\brunning\s*$/.test(candidate));
  return {
    windowsRunning: lineSaysRunning('Windows VM:'),
    ubuntuRunning: lineSaysRunning('Ubuntu VM:'),
    containerRunning: lineSaysRunning('Container:'),
  };
}

export function describeTargets(state) {
  const runningById = {
    'macos-arm64': true,
    'windows-arm64': state.windowsRunning,
    'windows-amd64': state.windowsRunning,
    'ubuntu-arm64': state.ubuntuRunning,
    'ubuntu-amd64': state.containerRunning,
  };
  return FIVEOS_TARGETS.map((target) => ({ ...target, running: runningById[target.id] }));
}

function run(program, args) {
  const result = spawnSync(program, args, { encoding: 'utf8', timeout: 600000, env: process.env });
  return { status: result.status, stdout: result.stdout ?? '', stderr: (result.stderr ?? '').slice(-2000) };
}

function json(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function collectStatus() {
  const readinessPath = join(home, 'state/readiness.json');
  const readiness = existsSync(readinessPath) ? json(readFileSync(readinessPath, 'utf8')) : null;
  const downStatus = run('bash', [join(assets, '5os-down.sh'), '--status']);
  return {
    schema: 'fiveos-status/v1',
    check: run('bash', [join(assets, '5os-up.sh'), '--check']),
    readiness,
    downStatus,
    targets: describeTargets(readRunState(downStatus.stdout)),
    pending: json(run('bash', [join(assets, '5os-up.sh'), '--pending', '--json']).stdout),
    resume: json(run('bash', [join(assets, '5os-up.sh'), '--resume', '--json']).stdout),
    plan: json(run('bash', [join(assets, '5os-up.sh'), '--plan', '--json']).stdout),
  };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  process.stdout.write(`${JSON.stringify(collectStatus())}\n`);
}
