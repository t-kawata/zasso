'use strict';

/**
 * PX-534 C002 — union-joined strings are audited by exact delimited membership.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { auditConservedInformation } = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function beforeDocument() {
  return {
    phases: [{
      id: 0,
      tickets: [
        { id: 1, unlistedFileReason: 'reason A', referenceSection: 'Section one', relatedTicketIds: 'P0-2' },
        { id: 2, unlistedFileReason: 'reason B', referenceSection: 'Section two', relatedTicketIds: 'P0-3' },
      ],
    }],
  };
}

test('C002: pipe- and whitespace-joined strings preserve every original value without loss', () => {
  const before = beforeDocument();
  const after = {
    phases: [{
      id: 0,
      tickets: [{
        id: 1,
        unlistedFileReason: 'reason A | reason B',
        referenceSection: 'Section one | Section two',
        relatedTicketIds: 'P0-2 P0-3',
      }],
    }],
  };
  const result = auditConservedInformation(before, after);
  assert.equal(result.ok, true, JSON.stringify(result.findings));
});

test('C002: missing, truncated, altered or embedded-only union values still fail', () => {
  const before = beforeDocument();
  const base = {
    phases: [{
      id: 0,
      tickets: [{
        id: 1,
        unlistedFileReason: 'reason A | reason B',
        referenceSection: 'Section one | Section two',
        relatedTicketIds: 'P0-2 P0-3',
      }],
    }],
  };
  const missing = structuredClone(base);
  missing.phases[0].tickets[0].unlistedFileReason = 'reason A';
  assert.equal(auditConservedInformation(before, missing).ok, false);

  const truncated = structuredClone(base);
  truncated.phases[0].tickets[0].referenceSection = 'Section on | Section two';
  assert.equal(auditConservedInformation(before, truncated).ok, false);

  const embedded = structuredClone(base);
  embedded.phases[0].tickets[0].referenceSection = 'prefix Section one | Section two';
  assert.equal(auditConservedInformation(before, embedded).ok, false);

  const altered = structuredClone(base);
  altered.phases[0].tickets[0].relatedTicketIds = 'P0-2 P0-9';
  const result = auditConservedInformation(before, altered);
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((finding) => finding.code === 'CONDENSE_INFORMATION_LOST'));
});
