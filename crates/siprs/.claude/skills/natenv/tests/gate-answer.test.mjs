import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyAnswer, onHumanMessage } from '../scripts/gate-answer.mjs';

const session = {
  schema: 'natenv-session/v1',
  state: 'GATE_CARD',
  gate: { id: 'wan-vm-boot', class: 'consent', attempts: 0 },
  activeGate: 'wan-vm-boot',
};

test('only a zero predicate resumes', async () => {
  const resumed = await onHumanMessage(session, 'done', { verify: async () => 0 });
  assert.equal(resumed.state, 'RESUME');
});

test('a non-zero predicate reinstructs and increments attempts', async () => {
  const next = await onHumanMessage(session, 'done', { verify: async () => 3 });
  assert.equal(next.state, 'REINSTRUCT');
  assert.equal(next.gate.attempts, 1);
});

test('a denied predicate is a blocker', () => {
  assert.equal(classifyAnswer(2, 0, 0), 'block');
});

test('three failed attempts with a fallback become fallback', () => {
  assert.equal(classifyAnswer(3, 3, 1), 'fallback');
});

test('a missing gate is none', async () => {
  const next = await onHumanMessage({ ...session, state: 'AUTO', gate: null }, 'done', { verify: async () => 0 });
  assert.deepEqual(next, { action: 'none' });
});
