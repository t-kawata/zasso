#!/usr/bin/env node

/**
 * PX-503 C005 — the amend-final condense refusal is a finding; the amendment
 * outcome is never downgraded and never rolled back.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { runApply } = require('../../../scripts/amend-rfc-up/apply.js');

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function packageDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'px503-amend-'));
}

const claim = { target: { id: 'N0001' }, postcondition: 'p' };
const appliedRunner = () => ({ outcome: 'applied', designAmended: true });

describe('amend-final condense (PX-503 C005)', () => {
  // @verifies C005
  test('C005: a successful amendment runs the condense transaction as its final step', () => {
    let called = 0;
    const result = runApply({
      claim,
      ticketKey: 'PX-2',
      packageDir: packageDirectory(),
      runner: appliedRunner,
      condenseTransaction: () => { called += 1; return { ok: true }; },
    });
    assert.strictEqual(called, 1);
    assert.strictEqual(result.outcome, 'applied');
    assert.strictEqual(result.condenseFinding, undefined);
  });

  // @verifies C005
  test('C005: a condense refusal is a finding and never blocks DESIGN_AMENDED', () => {
    const result = runApply({
      claim,
      ticketKey: 'PX-2',
      packageDir: packageDirectory(),
      runner: appliedRunner,
      condenseTransaction: () => ({ ok: false, code: 'CONDENSE_GATE_FAILED', message: 'cycle' }),
    });
    assert.strictEqual(result.outcome, 'applied');
    assert.strictEqual(result.designAmended, true);
    assert.deepStrictEqual(result.condenseFinding, { code: 'CONDENSE_GATE_FAILED', message: 'cycle' });
  });

  // @verifies C005
  test('C005: a rolled-back amendment does not run condense', () => {
    let called = 0;
    const result = runApply({
      claim,
      ticketKey: 'PX-2',
      packageDir: packageDirectory(),
      runner: appliedRunner,
      gateRunner: () => ({ findings: [{ code: 'GATE_FINDING' }] }),
      condenseTransaction: () => { called += 1; return { ok: true }; },
    });
    assert.strictEqual(result.outcome, 'rolled-back');
    assert.strictEqual(called, 0);
  });
});
