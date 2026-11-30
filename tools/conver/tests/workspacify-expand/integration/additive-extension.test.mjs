// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { computeImplementationOrder, runDagChecks } from '../../../.claude/scripts/workspacify-tree/lib/dag.mjs';
import { deriveImplementationOrder } from '../../../.claude/scripts/workspacify-allocate/lib/implementation-order.mjs';
import { runSelfHealLoop } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';
import { runLawApplies } from '../../../.claude/scripts/workspacify-expand/lib/subject.mjs';

test('C003 self-heal loop converges without publishing a failing state', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  let missing = ['mcp', 'a2a'];
  const iterations = [];
  const result = runSelfHealLoop({
    maxIterations: 8,
    evaluate: () => ({ missing: [...missing], ok: missing.length === 0 }),
    plan: (roles) => roles.map((role) => ({ kind: 'create', role })),
    apply: (actions) => {
      iterations.push(actions.map((action) => action.role));
      missing = missing.filter((role) => !actions.some((action) => action.role === role));
    },
  });
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.iterations, 2);
  assert.deepEqual(iterations, [['mcp', 'a2a']]);
});

test('C003 a non-convergent loop is named and finite', () => {
  assert.throws(
    () => runSelfHealLoop({
      maxIterations: 2,
      evaluate: () => ({ missing: ['mcp'], ok: false }),
      plan: () => [{ kind: 'create', role: 'mcp' }],
      apply: () => {},
    }),
    /SELF_HEAL_NONCONVERGENT/,
  );
});

test('C007 the full order keeps every provider before its consumer', () => {
  const nodeSet = new Set(['pkg-0001', 'pkg-0002', 'pkg-0003']);
  const edges = [{ from: 'pkg-0002', to: 'pkg-0001' }, { from: 'pkg-0003', to: 'pkg-0002' }];
  const existing = { serial: ['pkg-0001', 'pkg-0002'], levels: [['pkg-0001'], ['pkg-0002']] };
  const order = computeImplementationOrder(nodeSet, edges, 0, 'append-only', existing);
  assert.deepEqual(order.serial, ['pkg-0001', 'pkg-0002', 'pkg-0003']);
  assert.deepEqual(order.levels, [['pkg-0001'], ['pkg-0002'], ['pkg-0003']]);
  const sorted = computeImplementationOrder(nodeSet, edges, 0);
  assert.deepEqual(sorted.serial, ['pkg-0001', 'pkg-0002', 'pkg-0003']);
});

test('C007 stage one and stage two derive the same full order', () => {
  const manifest = {
    workspace: { packages: [{ id: 'pkg-0001' }, { id: 'pkg-0002' }, { id: 'pkg-0009' }] },
    dependencies: { dag: { order_policy: 'append-only', implementation_order: { serial: ['pkg-0001', 'pkg-0002'], levels: [['pkg-0001'], ['pkg-0002']] } } },
  };
  const graph = { edges: [{ consumer_package: 'pkg-0002', provider_package: 'pkg-0001' }], cycles: [] };
  const derived = deriveImplementationOrder({ graph, manifest });
  assert.deepEqual(derived.serial, ['pkg-0001', 'pkg-0009', 'pkg-0002']);
  assert.deepEqual(derived.levels, [['pkg-0001', 'pkg-0009'], ['pkg-0002']]);
});

test('C008 law applies records exit 0 and exit 3 without writing attestation', () => {
  assert.equal(runLawApplies({ root: '/tmp', paths: [], runner: () => ({ status: 3 }) }).exitCode, 3);
  const applied = runLawApplies({ root: '/tmp', paths: ['crates/a-rest/src/lib.rs'], runner: () => ({ status: 0 }) });
  assert.equal(applied.exitCode, 0);
  assert.equal(applied.attestationWritten, false);
});
