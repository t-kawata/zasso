import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnoseState } from '../scripts/diagnose.mjs';
import { validState } from './support.mjs';

test('the decision tree starts with target identity and ends with product protocol', () => {
  const checks = diagnoseState(validState());
  assert.equal(checks[0].id, 'target');
  assert.equal(checks.at(-1).id, 'protocol');
  assert.ok(checks.every((check) => typeof check.nextAction === 'string'));
});

test('a stopped WAN VM names the exact next action', () => {
  const checks = diagnoseState(validState());
  const wan = checks.find((check) => check.id === 'wan-vm');
  assert.equal(wan.ok, false);
  assert.match(wan.nextAction, /WAN VM/);
});
