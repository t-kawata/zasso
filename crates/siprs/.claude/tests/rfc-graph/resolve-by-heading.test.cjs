// @verifies C009
// resolve-by-heading.test.cjs — an ambiguous substring must not hide an exact title.
//
// The resolver matches a headingRef by `line.includes(text)`. A design amendment
// appends `## Design Amendments`, which contains the token `Design`, so a node
// pointing at `## Design` became unresolvable and every amendment transaction on
// such a document rolled back. The exact-title preference keeps the resolver
// deterministic without widening or shrinking the token contract.
'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert');

const { resolveByHeading } = require('../../scripts/rfc-graph/resolve-by-heading.js');

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
describe('resolveByHeading exact-title disambiguation', () => {
  test('a substring collision resolves to the heading whose title is exact', () => {
    const sourceLines = [
      '# Document',
      '',
      '## Design',
      '',
      'The design body.',
      '',
      '## Design Amendments',
      '',
      '### Amendment P0-1-1',
    ];

    const resolved = resolveByHeading(sourceLines, 2, ['Design']);

    assert.deepStrictEqual(resolved, { line: 3, confidence: 'exact' });
  });

  test('without an exact title the ambiguous substring stays unresolvable', () => {
    const sourceLines = ['# Document', '', '## Design Overview', '', '## Design Details'];

    assert.strictEqual(resolveByHeading(sourceLines, 2, ['Design']), null);
  });
});
