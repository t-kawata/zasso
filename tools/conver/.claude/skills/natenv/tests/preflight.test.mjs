import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateHost, REQUIRED_COMMANDS } from '../scripts/preflight.mjs';

function facts(overrides = {}) {
  return {
    platform: 'darwin',
    commands: new Set(REQUIRED_COMMANDS),
    stateRootWritable: true,
    ...overrides,
  };
}

test('a complete host passes', () => {
  const verdict = evaluateHost(facts());
  assert.equal(verdict.ok, true);
  assert.deepEqual(verdict.reasons, []);
});

test('a missing command is a prerequisite failure named in the reason', () => {
  const commands = new Set(REQUIRED_COMMANDS.filter((command) => command !== 'ssh'));
  const verdict = evaluateHost(facts({ commands }));
  assert.equal(verdict.ok, false);
  assert.match(verdict.reasons.join(' '), /ssh/);
});

test('an unwritable state root is a prerequisite failure', () => {
  const verdict = evaluateHost(facts({ stateRootWritable: false }));
  assert.equal(verdict.ok, false);
  assert.match(verdict.reasons.join(' '), /state root/i);
});
