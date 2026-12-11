'use strict';

/**
 * Test discovery for the harness runner.
 *
 * One module owns the glob and its fallback matcher so a suite cannot be
 * discovered by run-all.js on one Node version and skipped on another. The
 * module is pure over the tree it is pointed at; the caller supplies the
 * directories so a test can exercise discovery without the real harness.
 */

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_TESTS_DIR = path.resolve(__dirname, '..');
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '../../..');

/** The harness test glob: an ESM suite is a first-class suite. */
const TEST_GLOB = 'tests/**/*.test.{js,cjs,mjs}';

/** The same rule as a regex, for Node versions without `path.matchesGlob`. */
const TEST_FILE_PATTERN = /^tests\/(?:.+\/)?[^/]+\.test\.(?:js|cjs|mjs)$/;

/** Matches paths like tests/foo.test.js, tests/foo/bar.test.cjs, tests/foo.test.mjs. */
// [::TICKET::] PX-502 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-502 --for-spec --no-implementation-order`.
function matchesTestGlob(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  if (typeof path.matchesGlob === 'function') {
    return path.matchesGlob(normalized, TEST_GLOB);
  }

  return TEST_FILE_PATTERN.test(normalized);
}

/** Every file beneath `dir`, recursively. */
// [::TICKET::] PX-502 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-502 --for-spec --no-implementation-order`.
function walkFiles(dir, acc = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, acc);
    } else if (entry.isFile()) {
      acc.push(fullPath);
    }
  }
  return acc;
}

/**
 * Discover every test file beneath the harness tests directory and the
 * project-level tests directory.
 *
 * @param {{testsDir?: string, repoRoot?: string}} [options]
 * @returns {string[]} legacy paths relative to testsDir, project paths absolute
 */
// [::TICKET::] PX-502 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-502 --for-spec --no-implementation-order`.
function discoverTestFiles({ testsDir = DEFAULT_TESTS_DIR, repoRoot = DEFAULT_REPO_ROOT } = {}) {
  const testsRoot = path.dirname(testsDir);
  const legacyFiles = walkFiles(testsDir)
    .map((fullPath) => path.relative(testsRoot, fullPath))
    .filter(matchesTestGlob)
    .map((relPath) => path.relative(testsDir, path.join(testsRoot, relPath)));

  const projectTestsDir = path.join(repoRoot, 'tests');
  const projectFiles = fs.existsSync(projectTestsDir)
    ? walkFiles(projectTestsDir)
        .map((fullPath) => path.relative(repoRoot, fullPath))
        .filter(matchesTestGlob)
        .map((repoRelPath) => path.resolve(repoRoot, repoRelPath))
    : [];

  return [...legacyFiles, ...projectFiles].sort();
}

module.exports = {
  TEST_GLOB,
  TEST_FILE_PATTERN,
  matchesTestGlob,
  discoverTestFiles,
};
