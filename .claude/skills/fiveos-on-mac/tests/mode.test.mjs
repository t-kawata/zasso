// @verifies C010
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInvocation } from '../scripts/mode.mjs';

// @verifies C010/precondition
test('accepts the five coarse modes', () => {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  for (const mode of ['up', 'down', 'test', 'status', 'operate']) {
    assert.equal(parseInvocation(mode).mode, mode);
  }
});

test('no argument defaults to status', () => {
  assert.equal(parseInvocation('').mode, 'status');
  assert.equal(parseInvocation('   ').mode, 'status');
});

test('rejects an unknown mode', () => {
  assert.equal(parseInvocation('destroy').error, 'USAGE');
});

test('rejects extra tokens on the first line', () => {
  assert.equal(parseInvocation('up now').error, 'USAGE');
});

// @verifies C010/invariant
test('keeps free text after the first newline as request context', () => {
  const parsed = parseInvocation('operate\nrun the audio probe on Windows');
  assert.equal(parsed.mode, 'operate');
  assert.equal(parsed.request, 'run the audio probe on Windows');
});
