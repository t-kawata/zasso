'use strict';

/**
 * The harness test runner must discover every suite it owns.
 *
 * An ESM suite named *.test.mjs was silently skipped while the runner reported
 * green. Discovery lives in one module so the glob and its fallback regex are
 * pinned together by a test rather than by the runner's own top-level code.
 *
 * @verifies C002
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { TEST_GLOB, matchesTestGlob, discoverTestFiles } = require('./test-discovery.js');

// [::TICKET::] PX-502 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-502 --for-spec --no-implementation-order`.
function makeHarness(relativeFiles) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'test-discovery-'));
  for (const relativeFile of relativeFiles) {
    const absolute = path.join(root, relativeFile);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, '');
  }
  return { root, testsDir: path.join(root, '.claude', 'tests') };
}

test('C002 normal: an ESM test file matches the glob and is discovered', () => {
  assert.match(TEST_GLOB, /mjs/);
  assert.equal(matchesTestGlob('tests/scripts/x/y.test.mjs'), true);

  const { root, testsDir } = makeHarness(['.claude/tests/scripts/a.test.mjs']);
  assert.deepEqual(discoverTestFiles({ testsDir, repoRoot: root }), ['scripts/a.test.mjs']);
});

test('C002 invariant: js and cjs discovery is unchanged', () => {
  const { root, testsDir } = makeHarness([
    '.claude/tests/lib/b.test.js',
    '.claude/tests/lib/c.test.cjs',
  ]);

  assert.deepEqual(
    discoverTestFiles({ testsDir, repoRoot: root }),
    ['lib/b.test.js', 'lib/c.test.cjs'],
  );
});

test('C002 error: a malformed mjs suite is discovered instead of silently skipped', () => {
  assert.equal(matchesTestGlob('tests/scripts/broken.test.mjs'), true);
  assert.equal(matchesTestGlob('tests/scripts/broken.spec.mjs'), false);
});
