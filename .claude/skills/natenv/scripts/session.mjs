// Durable Human Gate Protocol session.
//
// A human "done" is a trigger, never evidence. The gate predicate decides.

import { existsSync, rmSync } from 'node:fs';
import { SkillError, nowIso, readJson, writeJsonAtomic } from './lib/core.mjs';

export function createSession({ mode, gate = null }) {
  return {
    schema: 'natenv-session/v1',
    mode,
    state: gate ? 'GATE_CARD' : 'AUTO',
    gate,
    activeGate: gate?.id ?? null,
    updatedAt: nowIso(),
  };
}

export function readSession(path) {
  if (!existsSync(path)) return null;
  return readJson(path, null);
}

export function writeSessionAtomic(path, session) {
  const existing = readSession(path);
  const existingGate = existing?.gate?.id;
  const incomingGate = session.gate?.id;
  if (existingGate && incomingGate && existingGate !== incomingGate) {
    throw new SkillError('ONE_ACTIVE_GATE', `${existingGate} is already active`);
  }
  const payload = {
    ...session,
    activeGate: session.gate?.id ?? session.activeGate ?? null,
    updatedAt: nowIso(),
  };
  writeJsonAtomic(path, payload);
  return payload;
}

export function clearSession(path) {
  rmSync(path, { force: true });
}

export function writeBlocker(path, record) {
  const blocker = {
    schema: 'natenv-blocker/v1',
    gate: record.gate ?? null,
    reason: record.reason ?? '',
    evidence: record.evidence ?? '',
    resume: record.resume ?? '',
    at: nowIso(),
  };
  writeJsonAtomic(path, blocker);
  return blocker;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [command, path] = process.argv.slice(2);
  if (command === 'read') {
    process.stdout.write(`${JSON.stringify(readSession(path))}\n`);
  } else if (command === 'clear') {
    clearSession(path);
    process.stdout.write('{"ok":true}\n');
  } else {
    process.stderr.write('usage: session.mjs read|clear <path>\n');
    process.exitCode = 2;
  }
}
