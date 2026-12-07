import assert from 'node:assert/strict';
import test from 'node:test';
import { CLEANUP_ORDER, cleanupPlan, detectResidual } from '../scripts/cleanup.mjs';

test('the cleanup order is the eight-step contract', () => {
  assert.deepEqual(CLEANUP_ORDER, [
    'stop-products',
    'stop-capture',
    'hash-archive',
    'disable-tunnels',
    'lab-down',
    'stop-run-vms',
    'remove-exact-rules',
    'confirm-no-residual',
  ]);
  assert.equal(cleanupPlan().length, 8);
});

test('residual processes, listeners, interfaces, and routes are reported', () => {
  const residual = detectResidual({
    processes: ['gaia-node'],
    listeners: ['6881'],
    interfaces: ['vh-a'],
    routes: ['10.77.0.0/16'],
  });
  assert.equal(residual.length > 0, true);
  assert.equal(detectResidual({ processes: [], listeners: [], interfaces: [], routes: [] }).length, 0);
});

test('a failed run is preserved, never pruned', () => {
  const plan = cleanupPlan({ runStatus: 'FAIL', runDir: '/runs/run-1' });
  assert.equal(plan.some((step) => step === 'preserve-failed-run'), true);
});
