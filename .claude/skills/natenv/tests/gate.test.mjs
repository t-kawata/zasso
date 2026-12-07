import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GATE_STATES,
  formatVerificationStatus,
  loadGateRegistry,
  renderGateCard,
  renderReinstruction,
  selectGateAction,
  selectPendingGate,
} from '../scripts/gate.mjs';

const registry = {
  schema: 'natenv-gate-registry/v1',
  steps: [
    {
      id: 'wan-vm-boot',
      class: 'consent',
      title: { en: 'Boot the WAN VM' },
      why: { en: 'The lab needs the WAN VM.' },
      actions: [{ en: 'Start the VM.', command: 'vmrun start <vm>', expected: 'SSH answers.' }],
      verify: { kind: 'state', name: 'wan_vm_running' },
      timeout_seconds: 600,
      fallbacks: [],
      safety: ['Do not bypass admin approval.'],
    },
  ],
};

test('the registry accepts a gate with a machine predicate', () => {
  const loaded = loadGateRegistry(registry);
  assert.equal(loaded.steps.length, 1);
  assert.equal(loaded.steps[0].verify.name, 'wan_vm_running');
});

test('a gate without a machine predicate is refused', () => {
  const broken = { ...registry, steps: [{ ...registry.steps[0], verify: undefined }] };
  assert.throws(() => loadGateRegistry(broken), /GATE_PREDICATE_MISSING/);
});

test('only auto runs and every other class returns a card', () => {
  assert.equal(selectGateAction({ class: 'auto' }), 'auto');
  assert.equal(selectGateAction({ class: 'consent' }), 'card');
});

test('the first pending id present in the registry wins', () => {
  assert.equal(selectPendingGate(['missing', 'wan-vm-boot'], registry).id, 'wan-vm-boot');
});

test('the card carries why, do-this, check, time, safety, and done', () => {
  const card = renderGateCard({ gate: registry.steps[0] });
  for (const section of ['WHY', 'DO THIS', 'I WILL CHECK', 'TIME', 'SAFETY', 'DONE']) {
    assert.match(card, new RegExp(section));
  }
});

test('the reinstruct card names the failed attempt and evidence', () => {
  const card = renderReinstruction({
    gate: registry.steps[0],
    attempt: 2,
    evidence: 'admin SSH did not answer',
    cause: 'The VM is still booting.',
    action: 'Wait and run the command again.',
  });
  assert.match(card, /attempt 2/);
  assert.match(card, /admin SSH did not answer/);
});

test('the state vocabulary and verification status are fixed', () => {
  assert.deepEqual(GATE_STATES, ['AUTO', 'GATE_CARD', 'VERIFY', 'REINSTRUCT', 'RESUME', 'BLOCKED']);
  assert.equal(formatVerificationStatus(0), 'passed');
  assert.equal(formatVerificationStatus(2), 'denied');
  assert.equal(formatVerificationStatus(3), 'pending');
});
