// [::TICKET::] PX-502 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-502 --for-spec --no-implementation-order`.
/**
 * A boundary unit can be carried by its declaring section and by a consumer
 * section at the same time. The membership reading alone treats the consumer as
 * the carrier, so a correctly authored consumer-to-boundary depends_on edge is
 * judged reversed. The declaring-node reading names the section whose heading
 * is boundary-<id>; a direction is satisfied when either reading holds.
 *
 * @verifies C001
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  declaringBoundaryNode,
  boundaryDirectionSatisfied,
} from '../../../scripts/sequences-slice/lib/boundary-contract.mjs';

const BOUNDARY_ID = '013';
const DECLARING = { id: 'N10', title: '§4.2 boundary-013 — store contract', unitIds: ['ctr-013'] };
const CONSUMER = { id: 'N20', title: '§5.1 consumer — store access', unitIds: ['ctr-013'] };

test('C001 normal: the declaring reading accepts a consumer-to-declaring edge', () => {
  const edge = { from: 'N20', to: 'N10', type: 'depends_on', contracts: [] };
  const declaringNode = declaringBoundaryNode([CONSUMER, DECLARING], BOUNDARY_ID);

  assert.equal(declaringNode, DECLARING);
  assert.equal(
    boundaryDirectionSatisfied({ edge, ctrNodes: [CONSUMER, DECLARING], direction: 'consumes', declaringNode }),
    true,
  );
});

test('C001 error: a genuinely reversed edge is still rejected', () => {
  const edge = { from: 'N10', to: 'N20', type: 'depends_on', contracts: [] };
  const declaringNode = declaringBoundaryNode([CONSUMER, DECLARING], BOUNDARY_ID);

  assert.equal(
    boundaryDirectionSatisfied({ edge, ctrNodes: [CONSUMER, DECLARING], direction: 'consumes', declaringNode }),
    false,
  );
});

test('C001 edge: no declaring heading falls back to the membership reading', () => {
  const edge = { from: 'N20', to: 'N10', type: 'depends_on', contracts: [] };

  assert.equal(declaringBoundaryNode([CONSUMER], BOUNDARY_ID), undefined);
  assert.equal(
    boundaryDirectionSatisfied({ edge, ctrNodes: [CONSUMER], direction: 'consumes', declaringNode: undefined }),
    false,
  );
});

test('C001 invariant: the union never removes a passing membership verdict', () => {
  const edge = { from: 'N20', to: 'N10', type: 'depends_on', contracts: [] };

  assert.equal(
    boundaryDirectionSatisfied({ edge, ctrNodes: [CONSUMER], direction: 'provides', declaringNode: undefined }),
    true,
  );
  assert.equal(
    boundaryDirectionSatisfied({ edge, ctrNodes: [DECLARING], direction: 'consumes', declaringNode: undefined }),
    true,
  );
  assert.equal(
    boundaryDirectionSatisfied({ edge, ctrNodes: [CONSUMER], direction: null, declaringNode: undefined }),
    true,
  );
});
