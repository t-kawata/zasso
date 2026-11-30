/**
 * A rendered contract must carry the owners the AI authored.
 *
 * A coupling contract states, for each slot, which package owns the semantic, the
 * state, the side effect, the port and the adapter side of the relation. The
 * decisions document is its authored input; a render that silently replaces every
 * slot with not_applicable erases the coupling's authority while the bilateral gate
 * still passes, because both sides lost the same values.
 *
 * Absorbed from gaia PR #8 (2026-11-30), where the owners were passed to the edge
 * builder outside its content envelope and therefore dropped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildContractEdgesForPackage } from '../../../.claude/scripts/workspacify-allocate/run.mjs';

const MANIFEST = {
  workspace: {
    packages: [
      { id: 'pkg-0001', name: 'sample-provider', path: 'crates/provider', layer: 'protocol', kind: 'production-library' },
      { id: 'pkg-0002', name: 'sample-consumer', path: 'crates/consumer', layer: 'adapters', kind: 'adapter' },
    ],
  },
  dependencies: {
    boundaries: [
      {
        id: 'boundary-001',
        consumer_package: 'pkg-0002',
        provider_package: 'pkg-0001',
        connection_kind: 'typed_protocol_input',
      },
    ],
  },
};

const AUTHORED_OWNERS = {
  semantic: 'pkg-0001',
  state: 'pkg-0001',
  side_effect: 'pkg-0002',
  port: 'not_applicable',
  adapter: 'pkg-0002',
};

function decisionCarryingAuthoredContract(packageId) {
  return {
    packageId,
    contractEdges: [
      {
        contract_id: 'contract-boundary-001',
        boundary_id: 'boundary-001',
        direction: 'consumer_to_provider',
        connection_kind: 'typed_protocol_input',
        owners: AUTHORED_OWNERS,
        clauses: { input: 'the canonical input', output: 'the canonical result' },
        source_refs: ['s-000001'],
      },
    ],
  };
}

test('a rendered contract keeps the owners recorded in the decisions', () => {
  const edges = buildContractEdgesForPackage({
    manifest: MANIFEST,
    packageId: 'pkg-0002',
    decision: decisionCarryingAuthoredContract('pkg-0002'),
  });

  assert.equal(edges.length, 1);
  assert.equal(edges[0].contract_id, 'contract-boundary-001');
  assert.equal(edges[0].direction, 'consumer_to_provider');
  assert.deepEqual(edges[0].owners, AUTHORED_OWNERS);
  assert.deepEqual(edges[0].source_refs, ['s-000001']);
});

test('the provider side renders the mirrored direction with the same owners', () => {
  const edges = buildContractEdgesForPackage({
    manifest: MANIFEST,
    packageId: 'pkg-0001',
    decision: decisionCarryingAuthoredContract('pkg-0001'),
  });

  assert.equal(edges.length, 1);
  assert.equal(edges[0].direction, 'provider_to_consumer');
  assert.deepEqual(edges[0].owners, AUTHORED_OWNERS);
});
