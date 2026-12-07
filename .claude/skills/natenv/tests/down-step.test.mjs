import assert from 'node:assert/strict';
import test from 'node:test';
import { applyDownStep, runDownStep } from '../scripts/down-step.mjs';

test('a clean stop is done and preserves state', () => {
  const step = runDownStep({ deps: { residual: [] } });
  assert.equal(step.action, 'done');
  assert.deepEqual(step.residual, []);
});

test('a held lock waits', () => {
  assert.equal(runDownStep({ deps: { lockHeld: true } }).action, 'wait');
});

test('residual state is reported, not hidden', () => {
  const step = runDownStep({ deps: { residual: ['ns-a', 'route:10.77.0.0/16'] } });
  assert.equal(step.action, 'incomplete');
  assert.deepEqual(step.residual, ['ns-a', 'route:10.77.0.0/16']);
});

test('a done step clears the lab networks and status', () => {
  const state = { lab_networks: [{ id: 'ns-a' }], status: 'RUN_PASS', capture: { active: false } };
  const next = applyDownStep(state, { action: 'done' });
  assert.equal(next.lab_networks.length, 0);
  assert.equal(next.status, 'NOT_RUN');
});

test('a manifest stops capture first and then reports done', () => {
  const state = { capture: { active: true }, services: [], routes: [] };
  const manifest = { wan_vm: { oob_address: '192.168.83.20' }, clients: [], services: [] };
  const calls = [];
  const runner = (script, args) => {
    calls.push({ script, args });
    return { exitCode: 0, stdout: '/captures/lab.pcap.0', stderr: '' };
  };
  const step = runDownStep({ state, deps: { manifest, runner, skillRoot: '/skill' } });
  assert.equal(step.action, 'continue');
  assert.equal(step.step, 'capture');
  assert.match(calls[0].script, /capture\.sh$/);
});
