// @verifies C006
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderGateCard } from '../scripts/gate.mjs';

const gate = {
  id: 'M11',
  class: 'consent',
  title: { en: 'Run the one-time Windows bootstrap' },
  why: { en: 'Windows has no SSH yet.' },
  actions: [{
    en: 'Open Terminal (Admin) and run the printed line.',
    command: 'iwr -UseBasicParsing http://192.168.83.1:63036/b | iex',
    expected: 'bootstrap.json exists and both users authenticate.',
  }],
  verify: { kind: 'internal', name: 'manual_check_M11' },
  timeout_seconds: 1800,
  fallbacks: ['M11-ISO'],
  safety: ['Do not disable UAC.'],
};

test('the card carries every field the human needs', () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  const card = renderGateCard({ gate });
  for (const word of ['why', 'do this', 'expected', 'i will check', 'time', 'safety', 'done']) {
    assert.match(card.toLowerCase(), new RegExp(word));
  }
  assert.match(card, /M11/);
  assert.match(card, /Terminal \(Admin\)/);
  assert.match(card, /iwr -UseBasicParsing/);
  assert.match(card, /M11-ISO/);
});

test('the card never asks for a password', () => {
  const card = renderGateCard({ gate });
  assert.doesNotMatch(card, /password/i);
});
