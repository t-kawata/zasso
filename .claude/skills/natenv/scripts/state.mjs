// Durable state for the natenv control plane.
//
// State is written atomically with mode 0600; one lock is held by one mutation.

import { closeSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  PRIVATE_FILE_MODE,
  SkillError,
  ensureDir,
  nowIso,
  parseJson,
  readJson,
  statePath,
  writeJsonAtomic,
} from './lib/core.mjs';

export function readState(path) {
  return readJson(path, null);
}

export function writeStateAtomic(path, state) {
  return writeJsonAtomic(path, state);
}

export function seedLabState(path) {
  const existing = readState(path);
  if (existing) return existing;
  const state = {
    schema: 'natenv-state/v1',
    generated_at: nowIso(),
    status: 'NOT_RUN',
    wan_vm: { name: null, address: null, running: false, admin_ssh: 'unknown' },
    targets: [],
    lab_networks: [],
    routes: [],
    services: [],
    capture: { active: false, last_path: null },
    last_run: { run_id: null, status: 'NOT_RUN' },
  };
  writeStateAtomic(path, state);
  return state;
}

export function acquireLock(path) {
  ensureDir(dirname(path));
  try {
    const descriptor = openSync(path, 'wx', PRIVATE_FILE_MODE);
    const owner = { pid: process.pid, at: nowIso() };
    writeFileSync(descriptor, `${JSON.stringify(owner)}\n`);
    closeSync(descriptor);
    return { path, ...owner };
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const owner = parseJson(readFileSync(path, 'utf8'), {});
    const ageMs = owner.at ? Date.now() - Date.parse(owner.at) : null;
    throw new SkillError('LOCK_HELD', `owner=${owner.pid ?? 'unknown'} ageMs=${ageMs ?? 'unknown'}`);
  }
}

export function releaseLock(lock) {
  rmSync(lock.path, { force: true });
}

export function readInstallRecord() {
  return readJson(statePath('install.json'), null);
}
