// @verifies C003
import assert from 'node:assert/strict';
import test from 'node:test';
import { onHumanMessage } from '../scripts/gate.mjs';

const session = {
  state: 'GATE_CARD',
  gate: { id: 'M11', class: 'consent', attempts: 0 },
};

test('a human message enters VERIFY and fails into REINSTRUCT', async () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  const next = await onHumanMessage(session, 'done', { verify: async () => 3 });
  assert.equal(next.state, 'REINSTRUCT');
  assert.equal(next.gate.id, 'M11');
  assert.equal(next.gate.attempts, 1);
  assert.notEqual(next.state, 'RESUME');
});

test('RESUME is reached only when the predicate passes', async () => {
  const next = await onHumanMessage(session, 'done', { verify: async () => 0 });
  assert.equal(next.state, 'RESUME');
  assert.equal(next.gate.id, 'M11');
});

test('a human message outside GATE_CARD is ignored', async () => {
  const next = await onHumanMessage({ state: 'AUTO' }, 'done', { verify: async () => 0 });
  assert.equal(next.state, 'AUTO');
});
