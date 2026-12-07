// @verifies C008
'use strict';

/**
 * A boundary projection must not reuse a contract id an authored edge already holds.
 *
 * Step contracts and boundary projections share the three-digit `C###` space. The
 * registry index gives the preferred id, but when graphify already spent that id the
 * projection takes the next free one. A re-run reuses the contract it already wrote,
 * so the graph keeps a stable, unique id set instead of growing a duplicate per run.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const CLAUDE_DIR = path.resolve(__dirname, '../..');
const PROJECTION_MODULE = path.join(CLAUDE_DIR, 'scripts/rfc-graph/project-boundary-contracts.js');
const { boundaryContractProjection } = require(path.join(
  CLAUDE_DIR,
  'scripts/sequences-slice/lib/boundary-contract.mjs',
));

const TARGET_INDEX = 74;
const PREFERRED_ID = 'C974';

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function registryRow(boundaryId) {
  return {
    contract_id: `contract-${boundaryId}`,
    boundary_id: boundaryId,
    consumer_package: 'pkg-0002',
    provider_package: 'pkg-0001',
    connection_kind: 'store_adapter',
    clauses: {
      construction: [`construction obligation for ${boundaryId}`],
      preconditions: [`preconditions obligation for ${boundaryId}`],
      postconditions: [`postconditions obligation for ${boundaryId}`],
      invariants: [`invariants obligation for ${boundaryId}`],
    },
  };
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function registry() {
  const rows = [];
  for (let index = 0; index < TARGET_INDEX; index += 1) {
    rows.push(registryRow(`filler-${String(index).padStart(3, '0')}`));
  }
  rows.push(registryRow('boundary-091'));
  return rows;
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function contract(id, text) {
  return { id, precondition: text, postcondition: text, invariant: text };
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function graphWithAuthoredCollision() {
  return {
    mainLanguage: 'rust',
    nodes: [
      { id: 'N0001', title: 'provider', kind: 'api_contract', summary: 'provider', slug: 'provider', headingRefs: [{ refId: 'REF001', heading: 2, texts: ['provider'] }], unitIds: [] },
      { id: 'N0002', title: 'boundary', kind: 'api_contract', summary: 'boundary', slug: 'boundary', headingRefs: [{ refId: 'REF002', heading: 3, texts: ['boundary'] }], unitIds: ['ctr-boundary-091'] },
      { id: 'N0003', title: 'authored', kind: 'rationale', summary: 'authored', slug: 'authored', headingRefs: [{ refId: 'REF003', heading: 3, texts: ['authored'] }], unitIds: [] },
    ],
    edges: [
      {
        from: 'N0002',
        to: 'N0001',
        type: 'depends_on',
        attributes: { strength: 'hard', bidirectional: false, note: '' },
        contracts: [contract('C001', 'the boundary edge')],
      },
      {
        from: 'N0003',
        to: 'N0002',
        type: 'part_of',
        attributes: { strength: 'hard', bidirectional: false, note: 'section containment' },
        contracts: [contract(PREFERRED_ID, 'an authored contract that already spent the preferred id')],
      },
    ],
  };
}

const VIEW = {
  packageId: 'pkg-0002',
  obligationUnits: [{ unitId: 'ctr-boundary-091', relation: 'carries', subject: 'boundary-091', direction: 'provides', counterpart: 'pkg-0001' }],
};

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function contractIds(graph) {
  return graph.edges.flatMap((edge) => (edge.contracts ?? []).map((entry) => entry.id));
}

describe('boundary projection contract ids', () => {
  test('avoids an authored contract id and stays unique', () => {
    const { projectBoundaryContracts } = require(PROJECTION_MODULE);
    const rows = registry();
    const row = rows[TARGET_INDEX];
    const projected = projectBoundaryContracts({ graph: graphWithAuthoredCollision(), registry: rows, view: VIEW });
    const ids = contractIds(projected);
    assert.strictEqual(new Set(ids).size, ids.length, 'contract ids stay unique');
    const carrying = projected.edges.find((edge) => edge.from === 'N0002' && edge.to === 'N0001');
    const added = (carrying.contracts ?? []).find((entry) => entry.id !== 'C001');
    assert.ok(added, 'the projection added a contract');
    assert.notStrictEqual(added.id, PREFERRED_ID, 'the authored id is not reused');
    const expected = boundaryContractProjection(row, added.id);
    assert.deepStrictEqual(
      { precondition: added.precondition, postcondition: added.postcondition, invariant: added.invariant },
      { precondition: expected.precondition, postcondition: expected.postcondition, invariant: expected.invariant },
    );
  });

  test('a re-run keeps the id it already wrote', () => {
    const { projectBoundaryContracts } = require(PROJECTION_MODULE);
    const rows = registry();
    const once = projectBoundaryContracts({ graph: graphWithAuthoredCollision(), registry: rows, view: VIEW });
    const twice = projectBoundaryContracts({ graph: once, registry: rows, view: VIEW });
    assert.deepStrictEqual(contractIds(twice), contractIds(once), 'the second projection is idempotent');
  });
});
