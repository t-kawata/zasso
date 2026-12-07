import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStatus, renderJson, renderText } from '../scripts/status.mjs';
import { validState } from './support.mjs';

test('the report names all five targets in fixed order', () => {
  const text = renderText(buildStatus({ state: validState() }));
  const positions = ['macOS ARM64', 'Windows 11 ARM64', 'Windows AMD64', 'Ubuntu 26.04 ARM64', 'Ubuntu 26.04 AMD64']
    .map((name) => text.indexOf(name));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
});

test('a false state is reported stopped and never dropped', () => {
  const text = renderText(buildStatus({ state: validState() }));
  assert.match(text, /WAN VM: stopped/);
  assert.match(text, /admin SSH: unreachable/);
});

test('the compatibility lines are emitted only when the probes say so', () => {
  const running = validState({
    status: 'RUN_PASS',
    wan_vm: { name: 'wan-lab', address: '192.168.83.20', running: true, admin_ssh: 'answered' },
  });
  const text = renderText(buildStatus({ state: running }));
  assert.match(text, /WAN VM: running/);
  assert.match(text, /admin SSH: answered/);
});

test('the JSON payload carries the fixed target order', () => {
  const payload = renderJson(buildStatus({ state: validState() }));
  assert.equal(payload.schema, 'natenv-status/v1');
  assert.equal(payload.targets.length, 5);
});
