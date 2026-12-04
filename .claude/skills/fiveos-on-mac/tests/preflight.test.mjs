// @verifies C002
import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateHost } from '../scripts/preflight.mjs';

const base = {
  unameS: 'Darwin',
  unameM: 'arm64',
  arm64: '1',
  macos: '26.5.2',
  commands: new Set(['bash', 'curl', 'jq', 'shasum', 'ssh', 'ssh-keygen', 'scp', 'shlock', 'hdiutil', 'uuidgen', 'security', 'python3', 'openssl', 'cargo', 'node']),
};

test('accepts an Apple Silicon macOS host', () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  assert.equal(evaluateHost(base).ok, true);
});

test('rejects a non-Darwin host', () => {
  const verdict = evaluateHost({ ...base, unameS: 'Linux' });
  assert.equal(verdict.ok, false);
  assert.match(verdict.reasons.join(' '), /Darwin/);
});

test('rejects an Intel Mac', () => {
  assert.equal(evaluateHost({ ...base, unameM: 'x86_64' }).ok, false);
  assert.equal(evaluateHost({ ...base, arm64: '0' }).ok, false);
});

test('rejects macOS before 15', () => {
  assert.equal(evaluateHost({ ...base, macos: '14.7' }).ok, false);
});

test('rejects a missing host command', () => {
  const commands = new Set(base.commands);
  commands.delete('jq');
  const verdict = evaluateHost({ ...base, commands });
  assert.equal(verdict.ok, false);
  assert.match(verdict.reasons.join(' '), /jq/);
});
