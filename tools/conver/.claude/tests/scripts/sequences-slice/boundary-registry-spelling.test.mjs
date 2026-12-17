// @verifies C004
/**
 * The registry spells a boundary id `boundary-013` while callers may pass the
 * bare `013`; the declaring-node reader accepts both and rejects an empty id.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  declaringBoundaryNode,
  boundaryDirectionSatisfied,
} from '../../../scripts/sequences-slice/lib/boundary-contract.mjs';

const DECLARING = { id: 'N10', title: '§4.2 boundary-013 — store contract', unitIds: ['ctr-013'] };
const CONSUMER = { id: 'N20', title: '§5.1 consumer — store access', unitIds: ['ctr-013'] };
const PREFIX_TRAP = { id: 'N30', title: '§9.1 boundary-1 — unrelated short id', unitIds: [] };

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
test('C001 normal: registry spelling boundary-013 resolves the same declaring node as bare 013', () => {
  const bare = declaringBoundaryNode([CONSUMER, DECLARING], '013');
  const registry = declaringBoundaryNode([CONSUMER, DECLARING], 'boundary-013');
  assert.equal(bare, DECLARING);
  assert.equal(registry, DECLARING);

  const edge = { from: 'N20', to: 'N10', type: 'depends_on', contracts: [] };
  assert.equal(
    boundaryDirectionSatisfied({ edge, ctrNodes: [CONSUMER, DECLARING], direction: 'consumes', declaringNode: registry }),
    true,
  );
});

test('C001 edge: empty or missing boundary id returns undefined and prefix traps do not match', () => {
  assert.equal(declaringBoundaryNode([CONSUMER, DECLARING], ''), undefined);
  assert.equal(declaringBoundaryNode([CONSUMER, DECLARING], undefined), undefined);
  assert.equal(declaringBoundaryNode([PREFIX_TRAP], '13'), undefined);
  assert.equal(declaringBoundaryNode([PREFIX_TRAP], 'boundary-13'), undefined);
});

test('C001 invariant: the declaring reading only adds passing verdicts', () => {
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
    boundaryDirectionSatisfied({ edge, ctrNodes: [CONSUMER, DECLARING], direction: 'consumes', declaringNode: undefined }),
    false,
  );
});
