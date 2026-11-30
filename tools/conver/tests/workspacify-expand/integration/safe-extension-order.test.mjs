// @verifies C006
// @verifies C010
//
// A new package may be a provider of an existing package. The order must move
// the existing consumer after the new provider; it must never append the new id
// as a terminal wave, and no baseline edge may be fabricated.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extendImplementationOrder } from '../../../.claude/scripts/workspacify-tree/lib/dag.mjs';
import { buildDerivedExtensionPlan } from '../../../.claude/scripts/workspacify-expand/lib/package-derivation.mjs';
import { makeManifest, makePackage, makeRequest } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function levelMap(levels) {
  return new Map(levels.flatMap((ids, index) => ids.map((id) => [id, index])));
}

test('C006 a new provider moves the existing consumer after itself', () => {
  const order = extendImplementationOrder({
    nodeIds: ['A', 'B', 'C'],
    edges: [{ from: 'C', to: 'B' }],
    existingOrder: { serial: ['A', 'C'], levels: [['A'], ['C']] },
  });
  assert.deepEqual(order.levels, [['A', 'B'], ['C']]);
  assert.ok(order.serial.indexOf('B') < order.serial.indexOf('C'));
});

test('C006 a new consumer of an existing provider remains after it', () => {
  const order = extendImplementationOrder({
    nodeIds: ['A', 'B'],
    edges: [{ from: 'A', to: 'B' }],
    existingOrder: { serial: ['B'], levels: [['B']] },
  });
  assert.deepEqual(order.levels, [['B'], ['A']]);
});

test('C006 an unknown endpoint fails closed with the endpoint named', () => {
  assert.throws(
    () => extendImplementationOrder({ nodeIds: ['A'], edges: [{ from: 'A', to: 'B' }] }),
    /B/,
  );
});

test('C006 a cycle has no order', () => {
  const order = extendImplementationOrder({
    nodeIds: ['A', 'B'],
    edges: [{ from: 'A', to: 'B' }, { from: 'B', to: 'A' }],
  });
  assert.deepEqual(order, { serial: [], levels: [] });
});

test('C006 derived extension has no fabricated baseline edge', () => {
  const manifest = makeManifest([
    makePackage('pkg-0001', 'demo-core', { path: 'crates/demo-core', layer: 'core', kind: 'production-library' }),
    makePackage('pkg-0002', 'demo-operation', { path: 'crates/demo-operation', layer: 'core', kind: 'production-library' }),
    makePackage('pkg-0003', 'demo-conformance', { path: 'crates/demo-conformance', layer: 'conformance', kind: 'conformance' }),
  ]);
  manifest.dependencies.dag = {
    canonical_edges: [
      { from: 'pkg-0002', to: 'pkg-0001' },
      { from: 'pkg-0003', to: 'pkg-0002' },
    ],
    implementation_order: { serial: ['pkg-0001', 'pkg-0002', 'pkg-0003'], levels: [['pkg-0001'], ['pkg-0002'], ['pkg-0003']] },
  };

  const plan = buildDerivedExtensionPlan({
    manifest,
    prefix: 'demo',
    request: makeRequest({
      packages: [{ name: 'demo-store-port', path: 'crates/demo-store-port', kind: 'production-library', layer: 'core' }],
      boundaries: [{
        consumer: 'demo-conformance',
        provider: 'demo-store-port',
        connection_kind: 'store_adapter',
        reason_code: 'store-port',
      }],
    }),
  });

  assert.equal(plan.ok, true);
  const newPackage = plan.packages.find((pkg) => pkg.name === 'demo-store-port');
  const baselineEdges = plan.manifest.dependencies.dag.canonical_edges.filter((edge) => (
    edge.from === newPackage.id && ['pkg-0001', 'pkg-0002', 'pkg-0003'].includes(edge.to)
  ));
  assert.deepEqual(baselineEdges, []);

  const levels = levelMap(plan.manifest.dependencies.dag.implementation_order.levels);
  assert.ok(levels.get(newPackage.id) < levels.get('pkg-0003'));
});

test('C010 first-run and incremental derivation produce the same relation', () => {
  const nodeIds = ['pkg-0001', 'pkg-0002', 'pkg-0003', 'pkg-0004'];
  const edges = [
    { from: 'pkg-0002', to: 'pkg-0001' },
    { from: 'pkg-0003', to: 'pkg-0002' },
    { from: 'pkg-0004', to: 'pkg-0001' },
  ];
  const firstRun = extendImplementationOrder({ nodeIds, edges });
  const priorEdges = edges.filter((edge) => edge.from !== 'pkg-0004' && edge.to !== 'pkg-0004');
  const incremental = extendImplementationOrder({
    nodeIds,
    edges,
    existingOrder: extendImplementationOrder({ nodeIds: ['pkg-0001', 'pkg-0002', 'pkg-0003'], edges: priorEdges }),
  });
  assert.deepEqual(incremental.levels, firstRun.levels);
  const levels = levelMap(incremental.levels);
  for (const edge of edges) assert.ok(levels.get(edge.to) < levels.get(edge.from));
});
