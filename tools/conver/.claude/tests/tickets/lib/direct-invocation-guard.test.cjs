#!/usr/bin/env node
// [::TICKET::] PX-504 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
// [::TICKET::] PX-503 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-503 --for-spec --no-implementation-order`.

/**
 * PX-503 C002 — every direct-invocation guard uses fileURLToPath, and importing a
 * guarded module still has no side effect.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPTS = path.resolve(__dirname, '../../../scripts');

const GUARDED_FILES = [
  'sequences-slice/verify.mjs',
  'grill-me-for-rfc/check-distribution-completeness.js',
  'grill-me-for-rfc/check-ledger-discharge.js',
  'grill-me-for-rfc/check-obligation-coverage.js',
  'grill-me-for-rfc/guard-obligation-on-commit.js',
  'grill-me-for-rfc/report-obligation-state.js',
  'grill-me-for-rfc/sequences-ledger.js',
  'grill-me-for-rfc/sequences-material.js',
  'grill-me-for-rfc/canon-state.js',
  'api-consistency/verify-api-consistency.mjs',
  'api-consistency/cross-package-evidence.mjs',
  'drill-rfc-down/resolve-material.js',
  'drill-rfc-down/sequences-material.js',
];

describe('direct-invocation guard (PX-503 C002)', () => {
  // @verifies C002
  test('C002: every guard resolves the module path with fileURLToPath and no pathname guard remains', () => {
    for (const relative of GUARDED_FILES) {
      const source = fs.readFileSync(path.join(SCRIPTS, relative), 'utf8');
      assert.ok(source.includes('fileURLToPath(import.meta.url)'), relative);
      assert.ok(!source.includes('new URL(import.meta.url).pathname'), relative);
    }
    const remaining = spawnSync('grep', ['-rl', 'new URL(import.meta.url).pathname', SCRIPTS], { encoding: 'utf8' });
    assert.strictEqual(remaining.stdout.trim(), '');
  });

  // @verifies C002
  test('C002: importing a guarded module has no side effect', () => {
    for (const relative of ['grill-me-for-rfc/canon-state.js', 'api-consistency/cross-package-evidence.mjs']) {
      const imported = spawnSync(
        process.execPath,
        ['-e', `import(${JSON.stringify(path.join(SCRIPTS, relative))})`],
        { encoding: 'utf8', cwd: SCRIPTS },
      );
      assert.strictEqual(imported.status, 0, imported.stderr);
      assert.strictEqual(imported.stdout, '', relative);
    }
  });
});
