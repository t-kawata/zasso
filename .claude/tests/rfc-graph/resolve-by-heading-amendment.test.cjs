// @verifies C009
// resolve-by-heading-amendment.test.cjs — the amendment container is provenance.
//
// `design-amendment.js` appends a `## Design Amendments` section to an RFC that
// carries no such section yet. `verify.js` treats that heading as provenance and
// never a coverage obligation, but the heading resolver used to scan it as if it
// were design text. A document whose top section is `## Design` then produced two
// level-2 lines containing the token "Design", and every amendment transaction
// refused with an unresolvable headingRef before it could promote.
//
// The container is terminal by construction (the writer appends at end of file),
// so the resolver must skip it as design input while leaving the pre-amendment
// bytes resolvable exactly as before.
'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert');

const { resolveByHeading } = require('../../scripts/rfc-graph/resolve-by-heading.js');

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
describe('resolveByHeading tolerates the amendment container', () => {
  test('a generic Design section resolves despite the appended container', () => {
    const sourceLines = [
      '# example-contract',
      '',
      '## Design',
      '',
      'body',
      '',
      '## Design Amendments',
      '',
      '### Amendment P0-2-1',
      '',
      'design text inside provenance',
      '',
    ];

    const resolved = resolveByHeading(sourceLines, 2, ['Design']);

    assert.deepStrictEqual(resolved, { line: 3, confidence: 'exact' });
  });

  test('a heading that exists only inside the container does not resolve', () => {
    const sourceLines = [
      '# example-types',
      '',
      '## Design',
      '',
      '## Design Amendments',
      '',
      '### Amendment P0-6-1',
      '',
    ];

    const resolved = resolveByHeading(sourceLines, 3, ['Amendment']);

    assert.strictEqual(resolved, null);
  });
});
