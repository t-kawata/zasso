import { test } from 'node:test';
import assert from 'node:assert/strict';

import { runSelfHealLoop } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';

test('C003 the tree self-heal loop never publishes while a gate fails', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  let gate = 'FAIL';
  const result = runSelfHealLoop({
    maxIterations: 4,
    evaluate: () => (gate === 'PASS' ? { ok: true, missing: [] } : { ok: false, missing: ['mcp'] }),
    plan: () => [{ kind: 'create', role: 'mcp' }],
    apply: () => { gate = 'PASS'; },
  });
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.iterations, 2);
});

test('C003 a gate that stays red is reported, not published', () => {
  assert.throws(
    () => runSelfHealLoop({
      maxIterations: 3,
      evaluate: () => ({ ok: false, missing: ['mcp'] }),
      plan: () => [{ kind: 'create', role: 'mcp' }],
      apply: () => {},
    }),
    /SELF_HEAL_NONCONVERGENT/,
  );
});
