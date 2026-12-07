// Five-target adapter.
//
// natenv calls fiveos-on-mac for target status, up/down, and operate. It never
// reimplements fiveos provisioning.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SkillError, parseJson } from './lib/core.mjs';

export function resolveFiveos({ env = process.env, skillRoot, installRecord = null, exists = existsSync }) {
  const candidates = [];
  if (env.NATENV_FIVEOS_SKILL) candidates.push(env.NATENV_FIVEOS_SKILL);
  if (installRecord?.fiveos_source) candidates.push(installRecord.fiveos_source);
  candidates.push(join(skillRoot, '..', 'fiveos-on-mac'));
  candidates.push(join(skillRoot, 'fiveos-on-mac'));
  if (installRecord?.repo_root) candidates.push(join(installRecord.repo_root, '.claude', 'skills', 'fiveos-on-mac'));
  for (const candidate of candidates) {
    if (exists(join(candidate, 'scripts', 'status.mjs'))) return { path: candidate };
  }
  throw new SkillError('NOT_RUN: fiveos-on-mac', 'the fiveos-on-mac skill was not found');
}

export function callFiveos({ fiveosPath, script, args = [], exec }) {
  return exec(process.execPath, [join(fiveosPath, 'scripts', script), ...args]);
}

export function callStatus({ fiveosPath, exec }) {
  const result = callFiveos({ fiveosPath, script: 'status.mjs', exec });
  const payload = parseJson(result.stdout, null);
  if (result.exitCode !== 0 || payload === null) {
    throw new SkillError('FIVEOS_STATUS_FAILED', result.stderr || 'status did not return JSON');
  }
  return payload;
}

export function callOperate({ fiveosPath, operation, exec }) {
  const args = ['--alias', operation.alias];
  if (operation.command) args.push('--command', operation.command);
  if (operation.copy) args.push('--copy', operation.copy, '--dest', operation.dest ?? '.');
  if (operation.admin) args.push('--admin');
  return callFiveos({ fiveosPath, script: 'operate.mjs', args, exec });
}

export function callTargetStates({ fiveosPath, exec }) {
  const result = exec('bash', [join(fiveosPath, 'fiveos', '5os-down.sh'), '--status']);
  if (result.exitCode !== 0) {
    throw new SkillError('FIVEOS_STATUS_FAILED', result.stderr || 'the fiveos status source failed');
  }
  const running = (label) => result.stdout
    .split('\n')
    .some((line) => line.startsWith(label) && /\brunning\s*$/.test(line));
  const windowsRunning = running('Windows VM:');
  const ubuntuRunning = running('Ubuntu VM:');
  const containerRunning = running('Container:');
  return {
    targets: [
      { id: 'macos-arm64', running: true },
      { id: 'windows-arm64', running: windowsRunning },
      { id: 'windows-amd64', running: windowsRunning },
      { id: 'ubuntu-arm64', running: ubuntuRunning },
      { id: 'ubuntu-amd64', running: containerRunning },
    ],
  };
}

export function callUpStep({ fiveosPath, exec }) {
  return callFiveos({ fiveosPath, script: 'up-step.mjs', exec });
}

export function callDownStep({ fiveosPath, exec }) {
  return callFiveos({ fiveosPath, script: 'down-step.mjs', exec });
}
