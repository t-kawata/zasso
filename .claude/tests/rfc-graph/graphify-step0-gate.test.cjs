// graphify-step0-gate.test.cjs — a failed smooth verdict must not complete Step 0.
//
// The command document used to run verify, dedup and end-step 0 in one shell
// block without fail-fast. A failed gate still marked Step 0 done, so the
// scheduler saw a completed stage with no graph. The script owns the order now.
// @verifies C002
'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CLAUDE_DIR = path.resolve(__dirname, '../..');
const SCRIPT = path.join(CLAUDE_DIR, 'scripts/rfc-graph/run-graphify-step0.sh');

describe('graphify Step 0 gate', () => {
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-475 --for-spec --no-implementation-order`.
  test('a failed smooth verdict leaves step 0 not done and skips dedup', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'graphify-step0-'));
    try {
      const packageDirectory = path.join(root, 'pkg-a');
      fs.mkdirSync(packageDirectory, { recursive: true });
      const rfcPath = path.join(packageDirectory, 'RFC.md');
      const original = '# Title\n\n## Same\n\n## Same\n';
      fs.writeFileSync(rfcPath, original);
      fs.writeFileSync(path.join(root, 'WORKSPACIFY-ALLOCATE-MANIFEST.json'), '{}');
      fs.writeFileSync(path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), '{}');
      const statusPath = path.join(packageDirectory, 'RFC-GRAPHIFY-Status.json');

      const result = spawnSync('bash', [SCRIPT, rfcPath, statusPath], {
        cwd: packageDirectory,
        encoding: 'utf8',
      });

      assert.notStrictEqual(result.status, 0, result.stderr);
      const status = JSON.parse(fs.readFileSync(statusPath, 'utf8'));
      assert.notStrictEqual(status.steps['0'], 'done');
      assert.strictEqual(fs.readFileSync(rfcPath, 'utf8'), original);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
