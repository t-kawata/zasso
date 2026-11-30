import { test } from 'node:test';
import assert from 'node:assert/strict';

import { runSelfHealLoop } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';

test('C003 allocate reruns the gate after each expansion iteration', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const seen = [];
  const result = runSelfHealLoop({
    maxIterations: 8,
    evaluate: () => ({ ok: seen.length >= 2, missing: seen.length < 2 ? ['mcp'] : [] }),
    plan: () => [{ kind: 'create', role: 'mcp' }],
    apply: (actions) => { seen.push(...actions.map((action) => action.role)); },
  });
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.iterations, 3);
});
