import { test } from 'node:test';
import assert from 'node:assert/strict';

import { classifyPackageRole, evaluateMandatoryRoles } from '../../../.claude/scripts/workspacify-expand/lib/policy.mjs';
import { computeImplementationOrder, runDagChecks } from '../../../.claude/scripts/workspacify-tree/lib/dag.mjs';
import { deriveImplementationOrder } from '../../../.claude/scripts/workspacify-allocate/lib/implementation-order.mjs';

test('C009 a non-interface workspace has no mandatory-role findings', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const verdict = evaluateMandatoryRoles({ packages: [{ id: 'pkg-1', name: 'alpha', path: 'crates/alpha', layer: 'protocol', kind: 'production-library' }], prefix: 'alpha' });
  assert.equal(verdict.applied, false);
  assert.deepEqual(verdict.missing, []);
});

test('C009 the sorted-depth order is unchanged when no policy is supplied', () => {
  const nodeSet = new Set(['pkg-0002', 'pkg-0001']);
  const edges = [{ from: 'pkg-0002', to: 'pkg-0001' }];
  assert.deepEqual(computeImplementationOrder(nodeSet, edges, 0), {
    serial: ['pkg-0001', 'pkg-0002'],
    levels: [['pkg-0001'], ['pkg-0002']],
  });
  const report = runDagChecks({
    packages: [{ id: 'pkg-0001', layer: 'core', kind: 'production-library' }, { id: 'pkg-0002', layer: 'adapters', kind: 'adapter' }],
    edges,
  });
  assert.deepEqual(report.implementation_order.serial, ['pkg-0001', 'pkg-0002']);
});

test('C009 stage two without order_policy keeps the derived depth order', () => {
  const manifest = {
    workspace: { packages: [{ id: 'pkg-0001' }, { id: 'pkg-0002' }] },
    dependencies: { dag: { implementation_order: { serial: ['pkg-0001', 'pkg-0002'], levels: [['pkg-0001'], ['pkg-0002']] } } },
  };
  const graph = { edges: [{ consumer_package: 'pkg-0002', provider_package: 'pkg-0001' }], cycles: [] };
  assert.deepEqual(deriveImplementationOrder({ graph, manifest }), {
    serial: ['pkg-0001', 'pkg-0002'],
    levels: [['pkg-0001'], ['pkg-0002']],
  });
});

test('C009 role classification does not treat a generic name as an interface', () => {
  assert.equal(classifyPackageRole('doors-svr'), null);
  assert.equal(classifyPackageRole('doors-rest'), 'rest');
});
