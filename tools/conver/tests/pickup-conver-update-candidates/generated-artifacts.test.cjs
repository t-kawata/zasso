// generated-artifacts.test.cjs — generated output and run configs stay out of conver.
//
// The workspace run added a .pyc, a skill package-lock.json and a watcher run config.
// None of them is a conver source file; the ignore rules make the exclusion durable and
// the absence assertion pins the run-config exclusion.
// @verifies C006
'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../..');

test('generated artifacts are ignored and the rtx run config is absent', () => {
// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-476 --for-spec --no-implementation-order`.
  const gitignore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8');
  assert.match(gitignore, /\*\*\/__pycache__\//);
  assert.match(gitignore, /\*\.pyc/);
  assert.match(gitignore, /\.claude\/skills\/\*\/package-lock\.json/);
  assert.equal(
    fs.existsSync(path.join(REPO_ROOT, '.claude/scripts/conver/watcher-config-deepseek-off-peek-once.json')),
    false,
  );
});
