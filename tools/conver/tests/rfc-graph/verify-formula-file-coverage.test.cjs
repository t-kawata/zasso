'use strict';

// A prose node's formula is transcribed, not realized: no leaf file is required,
// but a node and a symbol remain mandatory.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.

const { describe, test } = require('node:test');
const assert = require('node:assert');
const {
  verifyFormulaFileCoverage,
} = require('../../.claude/scripts/rfc-graph/verify-formula-file-coverage.js');

const FORMULA_ID = 'fx-0123456789ab';
const SYMBOL = 'crates/pkg-types/src/proof.rs#AuthzProof';

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function carrierNode(id, kind) {
  return { id, kind, title: 'carrier', formulaIds: [FORMULA_ID] };
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function indexEntry(nodeId) {
  return { nodeIds: [nodeId], filePaths: [], symbols: [SYMBOL] };
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function sidecarFormula(implementationClass) {
  return {
    id: FORMULA_ID,
    body: 'x',
    digest: 'deadbeef',
    implementation: { class: implementationClass, symbols: [SYMBOL] },
    tests: ['t'],
  };
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function layers({ carrier, implementationClass = 'structural', symbols = [SYMBOL] }) {
  const graph = { nodes: [carrier] };
  const dirsTree = { distribution: { formulas: { [FORMULA_ID]: indexEntry(carrier.id) } } };
  const sidecar = { formulas: [sidecarFormula(implementationClass)] };
  dirsTree.distribution.formulas[FORMULA_ID].symbols = symbols;
  return { graph, dirsTree, sidecar, root: '/tmp' };
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function codesFor(fixture) {
  return verifyFormulaFileCoverage(fixture).map((finding) => finding.code);
}

describe('formula prose exclusion', () => {
  for (const kind of ['rationale', 'glossary', 'requirement']) {
    test(`a ${kind} carrier needs no leaf file when a symbol names the realization`, () => {
      const fixture = layers({ carrier: carrierNode('N0033', kind) });
      assert.deepStrictEqual(codesFor(fixture), []);
    });
  }

  test('a non-prose carrier without a leaf file is still refused', () => {
    const fixture = layers({ carrier: carrierNode('N0030', 'test_policy') });
    assert.ok(codesFor(fixture).includes('FORMULA_WITHOUT_FILE'));
  });

  test('a prose carrier without a symbol is still refused', () => {
    const fixture = layers({ carrier: carrierNode('N0033', 'rationale'), symbols: [] });
    assert.ok(codesFor(fixture).includes('FORMULA_WITHOUT_SYMBOL'));
  });

  test('a notation formula without a leaf file remains accepted', () => {
    const fixture = layers({
      carrier: carrierNode('N0035', 'api_contract'),
      implementationClass: 'notation',
    });
    assert.deepStrictEqual(codesFor(fixture), []);
  });
});
