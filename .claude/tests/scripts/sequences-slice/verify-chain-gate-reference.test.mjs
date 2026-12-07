/**
 * The chain verifier compares the ticket unit set against the graph unit set.
 *
 * A gate reference unit (kind `gate`, obligation mode `reference`) names the readiness
 * ticket a work ticket waits for; the graph distributes nothing for it. The ticket
 * authoring gate already exempts it, so the chain verifier must apply the same exemption
 * or every readiness gate is reported as an invented unit.
 *
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { distributedTicketUnitIds } from '../../../scripts/sequences-slice/verify-chain.mjs';

/** One ticket carrying the units a distribution declares. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function ticketWithUnits(units) {
  return { id: 1, distribution: { units } };
}

/** One distribution unit. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function unit(unitId, kind, mode) {
  return { unitId, kind, obligation: { mode } };
}

test('a gate reference unit is not part of the distributed unit set', () => {
  const tickets = {
    phases: [{
      id: 3,
      tickets: [ticketWithUnits([
        unit('op-0001', 'operation', 'implement'),
        unit('gate:okf-skill', 'gate', 'reference'),
        unit('gate:nat-lab', 'gate', 'reference'),
      ])],
    }],
  };

  const distributed = distributedTicketUnitIds(tickets);

  assert.deepEqual([...distributed].sort(), ['op-0001']);
});

test('an implement unit of any kind remains in the distributed unit set', () => {
  const tickets = {
    phases: [{
      id: 1,
      tickets: [ticketWithUnits([
        unit('ctr-boundary-001', 'contract', 'implement'),
        unit('seq-0001', 'sequence', 'implement'),
      ])],
    }],
  };

  const distributed = distributedTicketUnitIds(tickets);

  assert.deepEqual([...distributed].sort(), ['ctr-boundary-001', 'seq-0001']);
});

test('a gate unit that does not declare reference mode stays in the set', () => {
  const tickets = {
    phases: [{
      id: 1,
      tickets: [ticketWithUnits([unit('gate:unusual', 'gate', 'implement')])],
    }],
  };

  const distributed = distributedTicketUnitIds(tickets);

  assert.deepEqual([...distributed], ['gate:unusual']);
});
