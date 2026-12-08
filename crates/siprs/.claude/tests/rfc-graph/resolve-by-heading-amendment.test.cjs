// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
// @verifies C009
// resolve-by-heading-amendment.test.cjs — the amendment container heading is provenance.
//
// `design-amendment.js` appends a `## Design Amendments` section to an RFC that
// carries no such section yet. `verify.js` treats that level-2 heading as provenance
// and never a coverage obligation. The heading resolver used to scan it as if it
// were design text, so a document whose top section is `## Design` produced two
// level-2 lines containing the token "Design" and every amendment transaction
// refused with an unresolvable headingRef before it could promote.
//
// The container heading is the only provenance line. The appended amendment
// sections beneath it are design input: the owner rederive graphs them, and the
// resolver must resolve their headingRefs, otherwise the derived graph fails
// graph-integrity on every package that carries an amendment.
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

  test('an amendment heading inside the container resolves as design input', () => {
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

    const resolved = resolveByHeading(sourceLines, 3, ['Amendment P0-6-1']);

    assert.deepStrictEqual(resolved, { line: 7, confidence: 'exact' });
  });

  test('the container heading itself is provenance and does not resolve', () => {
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

    const resolved = resolveByHeading(sourceLines, 2, ['Design Amendments']);

    assert.strictEqual(resolved, null);
  });
});
