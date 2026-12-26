// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// PX-537 C002 — canonical ticket-set digest is invariant to PX phase position.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeCanonicalTicketSetDigest,
  computeLegacyTicketSetDigest,
  ticketSetDigestMatches,
  isPhaseOrderOnlyTicketsChange,
} from '../../../.claude/scripts/workspacify-order/lib/ticket-set-digest.mjs';

const P0 = { id: 0, name: 'P0', tickets: [{ id: 1, phaseId: 0, status: 'reviewed' }] };
const PX = { id: -1, name: 'PX', tickets: [{ id: 1, phaseId: -1, status: 'reviewed' }] };

test('C002 canonical digest is invariant to PX phase position', () => {
  const pxLast = { phases: [P0, PX] };
  const pxFirst = { phases: [PX, P0] };
  assert.equal(computeCanonicalTicketSetDigest(pxLast), computeCanonicalTicketSetDigest(pxFirst));
});

test('C002 canonical digest preserves the existing value for PX-first documents', () => {
  const pxFirst = { phases: [PX, P0] };
  assert.equal(computeCanonicalTicketSetDigest(pxFirst), computeLegacyTicketSetDigest(pxFirst));
});

test('C002 legacy matcher accepts both pre-repair and canonical digests', () => {
  const pxLast = { phases: [P0, PX] };
  const legacy = computeLegacyTicketSetDigest(pxLast);
  const canonical = computeCanonicalTicketSetDigest(pxLast);
  assert.notEqual(legacy, canonical);
  assert.equal(ticketSetDigestMatches(legacy, pxLast), true);
  assert.equal(ticketSetDigestMatches(canonical, pxLast), true);
  assert.equal(ticketSetDigestMatches('sha256:stale', pxLast), false);
});

test('C002 phase-order-only detection accepts reorder but rejects semantic changes', () => {
  const before = { phases: [P0, PX] };
  const after = { phases: [PX, P0] };
  assert.equal(isPhaseOrderOnlyTicketsChange(before, after), true);
  const changed = { phases: [PX, { ...P0, tickets: [{ ...P0.tickets[0], status: 'todo' }] }] };
  assert.equal(isPhaseOrderOnlyTicketsChange(before, changed), false);
  assert.equal(isPhaseOrderOnlyTicketsChange(before, before), false);
});
