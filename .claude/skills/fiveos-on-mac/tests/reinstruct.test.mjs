// @verifies C003
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderGateCard, renderReinstruction } from '../scripts/gate.mjs';

const gate = {
  id: 'M11',
  class: 'consent',
  title: { en: 'Run the Windows bootstrap' },
  why: { en: 'Windows has no SSH yet.' },
  actions: [{ en: 'Open Terminal (Admin).', expected: 'bootstrap.json exists.' }],
  verify: { kind: 'internal', name: 'manual_check_M11' },
  timeout_seconds: 1800,
  fallbacks: ['M11-ISO'],
  safety: ['Do not disable UAC.'],
};

test('a re-instruction names the failed check and the corrected action', () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  const card = renderReinstruction({
    gate,
    attempt: 2,
    evidence: 'fiveos-amd64 SSH authentication failed',
    cause: 'The command ran in a normal PowerShell window.',
    action: 'Open Terminal (Admin) and rerun the same line.',
  });
  assert.match(card, /M11/);
  assert.match(card, /2nd|second|attempt 2/i);
  assert.match(card, /fiveos-amd64 SSH authentication failed/);
  assert.match(card, /normal PowerShell/);
  assert.match(card, /Terminal \(Admin\)/);
});

test('a re-instruction differs from the first card', () => {
  const first = renderGateCard({ gate });
  const again = renderReinstruction({
    gate,
    attempt: 2,
    evidence: 'still pending',
    cause: 'The request did not run elevated.',
    action: 'Rerun in an elevated terminal.',
  });
  assert.notEqual(first, again);
});
