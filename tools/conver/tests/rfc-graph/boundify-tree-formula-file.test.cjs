'use strict';

// A formula-bearing architecture node keeps a designated entry file.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.

const test = require('node:test');
const assert = require('node:assert/strict');

const { buildDirectoryTree } = require('../../.claude/scripts/rfc-graph/boundify-tree.js');

const HELPERS = {
  languageExtensions: { rust: '.rs' },
  getDeclarationStub: () => '',
};

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function mappedNodeIdsOf(file) {
  return (file.mappedNodeIds || []).map((entry) => (typeof entry === 'string' ? entry : entry.nodeId));
}

test('architecture node carrying formulas keeps a designated entry file', () => {
  const graph = {
    nodes: [{
      id: 'N0023',
      title: 'Owned formula transcription',
      kind: 'architecture',
      slug: 'formula_transcription',
      unitIds: [],
      formulaIds: ['fx-5f63b86cdd00'],
    }],
    edges: [],
  };

  const { tree, files } = buildDirectoryTree(graph, 'rust', HELPERS);

  assert.notEqual(tree, null, 'the formula-bearing directory must survive pruning');
  const carrier = files.find((file) => mappedNodeIdsOf(file).includes('N0023'));
  assert.ok(carrier, 'the formula-bearing architecture node must map to a leaf file');
  assert.equal(carrier.path, 'src/formula_transcription/mod.rs');
  assert.deepEqual(
    carrier.mappedNodeIds[0].formulaIds,
    ['fx-5f63b86cdd00'],
    'the mapped entry must carry the formula ids so the generated header can name them',
  );
});

test('architecture node with neither units nor formulas stays a pruned skeleton', () => {
  const graph = {
    nodes: [{
      id: 'N0001',
      title: 'Abstract value algebra',
      kind: 'architecture',
      slug: 'abstract_value_algebra',
      unitIds: [],
      formulaIds: [],
    }],
    edges: [],
  };

  const { files } = buildDirectoryTree(graph, 'rust', HELPERS);

  assert.equal(
    files.some((file) => mappedNodeIdsOf(file).includes('N0001')),
    false,
    'a bare architecture skeleton owns no implementation file',
  );
});
