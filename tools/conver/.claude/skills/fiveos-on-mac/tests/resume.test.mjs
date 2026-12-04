// @verifies C009
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSession, readSession, writeSessionAtomic } from '../scripts/session.mjs';

test('writes and reads a session atomically', () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  const root = mkdtempSync(join(tmpdir(), 'fiveos-session-'));
  const path = join(root, 'session.json');
  try {
    writeSessionAtomic(path, createSession({ mode: 'up', gate: { id: 'M11', attempts: 1 } }));
    const loaded = readSession(path);
    assert.equal(loaded.mode, 'up');
    assert.equal(loaded.gate.id, 'M11');
    assert.equal(loaded.gate.attempts, 1);
    assert.deepEqual(readdirSync(root), ['session.json']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('refuses a second active gate', () => {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-session-'));
  const path = join(root, 'session.json');
  try {
    assert.throws(
      () => writeSessionAtomic(path, { state: 'GATE_CARD', activeGate: 'M11', gate: { id: 'M12' } }),
      /ONE_ACTIVE_GATE/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('returns null when no session exists', () => {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-session-'));
  try {
    assert.equal(readSession(join(root, 'missing.json')), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
