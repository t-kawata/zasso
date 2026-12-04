// @verifies C001 C003 C004 C005 C006
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { onHumanMessage, renderGateCard, selectGateAction, selectPendingGate } from '../scripts/gate.mjs';

const registry = {
  steps: [
    {
      id: 'M01',
      class: 'portal',
      title: { en: 'Download VMware Fusion' },
      why: { en: 'The Broadcom portal requires a sign-in.' },
      actions: [{ en: 'Download the Fusion DMG from the portal.', expected: 'The DMG exists.' }],
      verify: { name: 'manual_check_M01' },
      timeout_seconds: 7200,
      fallbacks: [],
      safety: [],
    },
    {
      id: 'M02',
      class: 'consent',
      title: { en: 'Accept the Fusion license' },
      why: { en: 'The first launch needs a human.' },
      actions: [{ en: 'Open Fusion and accept the license.', expected: 'vmrun works.' }],
      verify: { name: 'manual_check_M02' },
      timeout_seconds: 1800,
      fallbacks: [],
      safety: [],
    },
    {
      id: 'M03',
      class: 'auto',
      title: { en: 'Clear quarantine' },
      why: { en: 'Gatekeeper may block the first launch.' },
      actions: [{ en: 'Remove the quarantine attribute.', expected: 'Fusion launches.' }],
      verify: { name: 'manual_check_M03' },
      timeout_seconds: 600,
      fallbacks: [],
      safety: [],
    },
  ],
};

test('selects the first pending gate and keeps the registry order', () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  const gate = selectPendingGate(['M02', 'M03'], registry);
  assert.equal(gate.id, 'M02');
  assert.equal(selectGateAction(gate), 'card');
});

test('an auto gate is automated, not rendered as a human card', () => {
  const gate = selectPendingGate(['M03'], registry);
  assert.equal(selectGateAction(gate), 'auto');
});

test('a fresh Mac walks portal, consent, and auto gates in order', async () => {
  const first = selectPendingGate(['M01', 'M02', 'M03'], registry);
  const card = renderGateCard({ gate: first });
  assert.match(card, /Broadcom/);

  const failed = await onHumanMessage({ state: 'GATE_CARD', gate: first }, 'done', { verify: async () => 3 });
  assert.equal(failed.state, 'REINSTRUCT');
  const passed = await onHumanMessage(failed, 'done', { verify: async () => 0 });
  assert.equal(passed.state, 'RESUME');

  const next = selectPendingGate(['M02', 'M03'], registry);
  assert.equal(next.id, 'M02');
  assert.equal(selectGateAction(next), 'card');
});

// @verifies C004/invariant
test('the lifecycle script keeps its documented exit statuses', () => {
  const script = fileURLToPath(new URL('../fiveos/5os-up.sh', import.meta.url));
  const help = execFileSync('/bin/bash', [script, '--help'], { encoding: 'utf8' });
  assert.match(help, /0\s+all mandatory work completed/);
  assert.match(help, /3\s+user action required/);
  assert.match(help, /10\s+internal error/);
});
