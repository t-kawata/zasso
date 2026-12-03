'use strict';

// A pruned flattened directory is remapped to the surviving parent.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  collectDirectoryPaths,
  alignNodeDirectoriesWithTree,
} = require('../../.claude/scripts/rfc-graph/boundify-graph-to-dirs.js');

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function prunedTree() {
  return {
    name: 'src',
    type: 'directory',
    kind: 'root',
    children: [{
      name: 'implementation',
      type: 'directory',
      kind: 'architecture',
      children: [{
        name: 'crate_layout.rs',
        type: 'file',
        kind: 'build_ci',
        mappedNodeIds: [{ nodeId: 'N0041', title: 'crate layout' }],
      }],
    }],
  };
}

test('a flattened directory name is remapped to the directory that holds the node file', () => {
  const tree = prunedTree();
  const nodeToDir = { N0041: 'build' };

  alignNodeDirectoriesWithTree(nodeToDir, tree, collectDirectoryPaths(tree));

  assert.equal(nodeToDir.N0041, 'src/implementation');
});

test('a directory name the tree still resolves is left untouched', () => {
  const tree = prunedTree();
  const nodeToDir = { N0006: 'implementation' };

  alignNodeDirectoriesWithTree(nodeToDir, tree, collectDirectoryPaths(tree));

  assert.equal(nodeToDir.N0006, 'implementation');
});

test('a node the tree does not carry keeps its unresolved name', () => {
  const tree = prunedTree();
  const nodeToDir = { N9999: 'build' };

  alignNodeDirectoriesWithTree(nodeToDir, tree, collectDirectoryPaths(tree));

  assert.equal(nodeToDir.N9999, 'build');
});
