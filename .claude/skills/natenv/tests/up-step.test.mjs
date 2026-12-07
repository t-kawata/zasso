import assert from 'node:assert/strict';
import test from 'node:test';
import { applyUpStep, runUpStep } from '../scripts/up-step.mjs';
import { validState } from './support.mjs';

const installed = { installed: true, preflightOk: true, labReady: false };

test('an uninstalled control asks for repair', () => {
  assert.equal(runUpStep({ state: null, deps: { installed: false } }).action, 'repair');
});

test('a missing prerequisite blocks', () => {
  assert.equal(runUpStep({ state: validState(), deps: { installed: true, preflightOk: false } }).action, 'block');
});

test('a stopped WAN VM returns the named gate', () => {
  const step = runUpStep({ state: validState(), deps: installed });
  assert.equal(step.action, 'gate');
  assert.equal(step.gate.id, 'wan-vm-boot');
});

test('a running WAN VM continues to lab-up', () => {
  const state = validState({ wan_vm: { name: 'wan-lab', address: '192.168.83.20', running: true, admin_ssh: 'answered' } });
  const manifest = { clients: [], services: [] };
  const runner = () => ({ exitCode: 0, stdout: '', stderr: '' });
  const step = runUpStep({ state, deps: { ...installed, manifest, runner, skillRoot: '/skill' } });
  assert.equal(step.action, 'continue');
  assert.equal(step.phase, 'lab-up');
});

test('a running WAN VM creates the next namespace router', () => {
  const state = validState({ wan_vm: { name: 'wan-lab', address: '192.168.83.20', running: true, admin_ssh: 'answered' } });
  const manifest = {
    wan_vm: { oob_address: '192.168.83.20' },
    clients: [{ id: 'A', target: 'macos-arm64', source: '192.168.83.1', tunnel: '10.78.1.0/24', namespace: 'ns-a', profile: 'single-basic', route: '10.77.0.0/16', wan_ip: '10.77.0.2', wan_peer: '10.77.0.100' }],
    services: [],
  };
  let seen = null;
  const runner = (script, args) => {
    seen = { script, args };
    return { exitCode: 0, stdout: '', stderr: '' };
  };
  const step = runUpStep({ state, deps: { ...installed, manifest, runner, skillRoot: '/skill' } });
  assert.equal(step.action, 'continue');
  assert.equal(step.step, 'netns');
  assert.match(seen.script, /create-client-router\.sh$/);
});

test('a ready lab is done', () => {
  const state = validState({ wan_vm: { name: 'wan-lab', address: '192.168.83.20', running: true, admin_ssh: 'answered' } });
  assert.equal(runUpStep({ state, deps: { ...installed, labReady: true } }).action, 'done');
});

test('a netns step records the namespace in state', () => {
  const state = validState({ wan_vm: { name: 'wan-lab', address: '192.168.83.20', running: true, admin_ssh: 'answered' } });
  const manifest = {
    clients: [{ id: 'A', target: 'macos-arm64', source: '192.168.83.1', tunnel: '10.78.1.0/24', namespace: 'ns-a', profile: 'single-basic', route: '10.77.0.0/16', wan_ip: '10.77.0.2', wan_peer: '10.77.0.100' }],
    services: [],
  };
  const next = applyUpStep(state, { action: 'continue', step: 'netns', client: 'A' }, manifest);
  assert.equal(next.lab_networks.length, 1);
  assert.equal(next.lab_networks[0].id, 'ns-a');
});
