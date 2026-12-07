import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { createSession, readSession, writeBlocker, writeSessionAtomic } from '../scripts/session.mjs';
import { tempDir } from './support.mjs';

test('a session starts in AUTO without a gate', () => {
  const session = createSession({ mode: 'up' });
  assert.equal(session.state, 'AUTO');
  assert.equal(session.activeGate, null);
});

test('a gate session is persisted atomically', () => {
  const home = tempDir('natenv-session-');
  const path = join(home, 'session.json');
  const gate = { id: 'wan-vm-boot', class: 'consent', attempts: 0 };
  writeSessionAtomic(path, createSession({ mode: 'up', gate }));
  const read = readSession(path);
  assert.equal(read.state, 'GATE_CARD');
  assert.equal(read.activeGate, 'wan-vm-boot');
});

test('two active gates are refused', () => {
  const home = tempDir('natenv-session-two-');
  const path = join(home, 'session.json');
  writeSessionAtomic(path, createSession({ mode: 'up', gate: { id: 'wan-vm-boot', class: 'consent' } }));
  assert.throws(
    () => writeSessionAtomic(path, createSession({ mode: 'up', gate: { id: 'other', class: 'consent' } })),
    /ONE_ACTIVE_GATE/,
  );
});

test('a blocker records reason, evidence, and resume', () => {
  const home = tempDir('natenv-block-');
  const path = join(home, 'blocker.json');
  writeBlocker(path, { gate: 'wan-vm-boot', reason: 'MEDIA_MISSING', evidence: 'no media', resume: 'provide media' });
  const blocker = readSession(path);
  assert.equal(blocker.reason, 'MEDIA_MISSING');
  assert.equal(blocker.resume, 'provide media');
});
