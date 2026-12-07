'use strict';

/**
 * Resolving an ambiguous marker must not delete code that mentions the token.
 *
 * string. The resolver removes the marker comments it owns; it must not treat a
 * code line as a marker, because deleting that line corrupts the file.
 *
 * @verifies C003
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { injectAt } = require('../../scripts/tickets/resolve-ambiguous-markers.js');

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
describe('resolve-ambiguous-markers', () => {
  test('keeps a code line that mentions the ambiguous token', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ambiguous-'));
    try {
      const file = path.join(directory, 'fixture.js');
      fs.writeFileSync(
        file,
        "// [::AMBIGUOUS::] pending\nconst marker = '[::AMBIGUOUS::]';\n",
      );

      const result = injectAt(file, 'PX-487', [1]);

      assert.equal(result.success, true, result.error);
      const text = fs.readFileSync(file, 'utf8');
      assert.ok(text.includes("const marker = '[::AMBIGUOUS::]';"), 'the code line was deleted');
      assert.ok(text.includes('[::TICKET::] PX-487'), 'the annotation was not inserted');
      assert.ok(!text.startsWith('// [::AMBIGUOUS::]'), 'the marker was not removed');
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
