#!/usr/bin/env node
// @verifies C005
'use strict';

/**
 * Unit tests for resolveProofPlan in proof-plan.js.
 *
 * A PROVEN experiment is part of the input tuple and stays authoritative so a
 * fresh proof is reused. A failed experiment is not: the operator revises the
 * plan through the disposition, and the revised mutation and command must take
 * effect. Keeping a failed experiment authoritative forever makes the clause
 * impossible to prove.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');

const { resolveProofPlan } = require('../../../scripts/tickets/lib/proof-plan');

const adapter = { runner: 'adapter {test}' };
const recorded = {
  mutation: { file: 'src/a.rs', find: 'old', replace: '' },
  command: 'recorded {test}',
  inputs: { commandTemplate: 'recorded {test}' },
};
const disposition = {
  proof: { mutation: { file: 'src/a.rs', find: 'new', replace: '' }, command: 'revised {test}' },
};

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
describe('resolveProofPlan', () => {
  test('a PROVEN recorded experiment stays authoritative', () => {
    const plan = resolveProofPlan({
      coverageEntry: { proof: { ...recorded, status: 'PROVEN' } },
      disposition,
      adapter,
    });
    assert.deepStrictEqual(plan.mutation, recorded.mutation);
    assert.strictEqual(plan.commandTemplate, 'recorded {test}');
  });

  test('a failed recorded experiment yields to the disposition plan', () => {
    const plan = resolveProofPlan({
      coverageEntry: { proof: { ...recorded, status: 'CLAUSE_PROOF_FAILED' } },
      disposition,
      adapter,
    });
    assert.deepStrictEqual(plan.mutation, disposition.proof.mutation);
    assert.strictEqual(plan.commandTemplate, 'revised {test}');
  });

  test('a failed recorded experiment is retried when no disposition plan exists', () => {
    const plan = resolveProofPlan({
      coverageEntry: { proof: { ...recorded, status: 'CLAUSE_PROOF_FAILED' } },
      disposition: null,
      adapter,
    });
    assert.deepStrictEqual(plan.mutation, recorded.mutation);
    assert.strictEqual(plan.commandTemplate, 'recorded {test}');
  });
});
