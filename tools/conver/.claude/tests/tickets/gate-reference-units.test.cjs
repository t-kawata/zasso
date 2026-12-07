'use strict';

// The split-stage distribution validator must treat a gate reference unit as a
// prerequisite edge, not as a unit the artifact distributes. Amendment PX-5-1 makes the
// gate a schema-native `distribution.units` reference entry, so without the exemption the
// validator reports every readiness gate as an invented distribution unit.
//

const { describe, test } = require('node:test');
const assert = require('node:assert');
const { verifyTicketDistribution } = require('../../scripts/tickets/add-tickets-for-phase.js');

/** A view that distributes no unit, so only the gate rule decides the outcome. */
const VIEW_WITHOUT_UNITS = {
  ownedOperationUnits: [],
  ownedSequenceUnits: [],
  crossBoundarySequenceUnits: [],
  obligationUnits: [],
};

/** A graph with no node, so no unit is graph-covered. */
const EMPTY_GRAPH = { nodes: [], edges: [] };

/** A phase carrying exactly one unit on one ticket. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function phaseCarrying(unit) {
  return {
    id: 3,
    nodeIds: [],
    tickets: [
      {
        id: 1,
        phaseId: 3,
        nodeIds: [],
        distribution: { units: [unit] },
      },
    ],
  };
}

/** The reference unit the amendment declares for the OKF skill gate. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function okfGateReferenceUnit() {
  return {
    unitId: 'gate:okf-skill',
    kind: 'gate',
    obligation: { mode: 'reference', implementerTicketKey: 'P1-6' },
    specRefs: [],
  };
}

describe('the split-stage distribution validator', () => {
  test('accepts a gate reference unit as a prerequisite, not a distribution unit', () => {
    const findings = verifyTicketDistribution(
      phaseCarrying(okfGateReferenceUnit()),
      VIEW_WITHOUT_UNITS,
      EMPTY_GRAPH,
      {},
    );
    assert.deepStrictEqual(
      findings.filter((finding) => finding.code === 'INVENTED_UNIT'),
      [],
      'a gate reference unit is not an invented distribution unit',
    );
  });

  test('still refuses an unknown non-gate unit', () => {
    const unknownUnit = {
      unitId: 'obl-mystery',
      kind: 'obl',
      obligation: { mode: 'reference' },
      specRefs: [],
    };
    const findings = verifyTicketDistribution(
      phaseCarrying(unknownUnit),
      VIEW_WITHOUT_UNITS,
      EMPTY_GRAPH,
      {},
    );
    assert.ok(
      findings.some((finding) => finding.code === 'INVENTED_UNIT'),
      'an unknown distribution unit stays invented',
    );
  });
});
