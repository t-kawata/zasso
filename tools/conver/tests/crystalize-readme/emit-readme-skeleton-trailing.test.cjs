'use strict';

// The trailing examples TOC node renders exactly once.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { emitSkeleton } = require('../../.claude/scripts/crystalize-readme/emit-readme-skeleton.js');

const EXAMPLES_TITLE = 'Examples (implementation samples) spec and design';

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function statusWith(nodes) {
  return {
    sourceFile: '/tmp/RFC.md',
    graphFile: '/tmp/RFC-GRAPH.json',
    grill: { toc: { nodes } },
  };
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function count(text, needle) {
  return text.split(needle).length - 1;
}

test('the trailing examples TOC node renders exactly one examples section', () => {
  const text = emitSkeleton(
    statusWith([
      { id: 'H1', heading: 'Purpose', level: 1 },
      { id: 'H2', heading: EXAMPLES_TITLE, level: 1 },
    ]),
  );

  assert.equal(count(text, `# ${EXAMPLES_TITLE}`), 1);
  assert.equal(count(text, '<::TEMPLATE-README::>'), 1);
  assert.equal(count(text, '<::TEMPLATE-EXAMPLES::>'), 1);
});

test('a preserved trailing node body becomes the examples body', () => {
  const text = emitSkeleton(
    statusWith([
      { id: 'H1', heading: 'Purpose', level: 1 },
      {
        id: 'H2',
        heading: EXAMPLES_TITLE,
        level: 1,
        action: 'preserve',
        body: 'Preserved sample text.',
      },
    ]),
  );

  assert.equal(count(text, `# ${EXAMPLES_TITLE}`), 1);
  assert.equal(count(text, '<::TEMPLATE-EXAMPLES::>'), 0);
  assert.match(text, /Preserved sample text\./);
});

test('a TOC without an examples heading still appends the examples section once', () => {
  const text = emitSkeleton(statusWith([{ id: 'H1', heading: 'Purpose', level: 1 }]));

  assert.equal(count(text, `# ${EXAMPLES_TITLE}`), 1);
  assert.equal(count(text, '<::TEMPLATE-EXAMPLES::>'), 1);
});
