'use strict';

/**
 * Document-parity tests for /prepare-conver-update.
 *
 * The command is a prompt, so its document is the contract: arguments, both input
 * sources, generic-absorption criteria, the operated transition, and the rendering
 * rule. These tests pin that contract before the command exists.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { REPO_ROOT } = require('./fixtures.cjs');

const criteria = require(path.join(
  __dirname,
  '..',
  '..',
  '.claude',
  'scripts',
  'pickup-conver-update-candidates',
  'criteria.js'
));

const COMMAND_PATH = path.join(REPO_ROOT, '.claude', 'commands', 'prepare-conver-update.md');
const README_PATH = path.join(REPO_ROOT, 'README.md');

/** Read the command document under test. */
// [::TICKET::] PX-490 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-490 --for-spec --no-implementation-order`.
function readCommand() {
  return fs.readFileSync(COMMAND_PATH, 'utf8');
}

test('C004 the command exists with frontmatter, an argument hint, and disabled model invocation', () => {
  const document = readCommand();
  assert.ok(document.startsWith('---\n'));
  assert.ok(document.includes('description:'));
  assert.ok(document.includes('argument-hint:'));
  assert.ok(document.includes('[from=YYYY-MM-DD] [to=YYYY-MM-DD]'));
  assert.ok(document.includes('disable-model-invocation: true'));
});

test('C004 the command keeps the non-interactive contract and the language protocol', () => {
  const document = readCommand();
  assert.ok(document.includes('NON-INTERACTIVE'));
  assert.ok(document.includes('Language Protocol'));
  assert.ok(document.includes('CLAUDE_DIR'));
});

test('C003 the command names directories, dates, the .claude scope, and git log', () => {
  const document = readCommand();
  for (const token of ['<dir>', 'from=', 'to=', '.claude', 'git log', '-- .claude']) {
    assert.ok(document.includes(token), token);
  }
  assert.match(document, /neither .*skip/i);
  assert.match(document, /per-directory failure/i);
  assert.match(document, /git findings never write the ledger/i);
});

test('C003 candidate reading is independent of the from/to window', () => {
  const document = readCommand();
  assert.ok(document.includes('date-independent'));
  assert.ok(document.includes('`from`/`to` never filter this input'));
  assert.ok(document.includes('bound the git scan only'));
});

test('C003 the command names operated, render, and the pickup CLI', () => {
  const document = readCommand();
  for (const token of ['operated', 'render', 'pickup-conver-update-candidates/cli.js', '--status=candidate']) {
    assert.ok(document.includes(token), token);
  }
});

test('C004 every gate, exclusion, category, and status appears in the command document', () => {
  const document = readCommand();
  for (const gate of criteria.ADMISSION_GATES) assert.ok(document.includes(gate.id), gate.id);
  for (const exclusion of criteria.EXCLUSION_CODES) assert.ok(document.includes(exclusion.id), exclusion.id);
  for (const category of criteria.VALUE_CATEGORIES) assert.ok(document.includes(category), category);
  for (const status of criteria.STATUSES) assert.ok(document.includes(status), status);
});

// [::TICKET::] PX-501 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-501 --for-spec --no-implementation-order`.
test('C002 the command declares absorption as the default and requires an adaptation attempt', () => {
  const document = readCommand();
  assert.match(document, /absorption is the default/i);
  assert.match(document, /actively consider/i);
  assert.match(document, /adaptation/i);
  assert.ok(document.includes('A1'));
  assert.ok(document.includes('X1'));
  assert.ok(document.includes('X2'));
  assert.ok(document.includes('X3'));
});

test('C004 the command document is English-only, placeholder-free, and within 120 lines', () => {
  const document = readCommand();
  assert.equal(/[ぁ-んァ-ン一-龥]/.test(document), false);
  for (const token of ['TO' + 'DO', 'TB' + 'D', 'FIX' + 'ME']) {
    assert.equal(document.includes(token), false, token);
  }
  assert.equal(document.split('\n').length <= 120, true);
});

test('C004 README documents /prepare-conver-update and the candidate-only rule', () => {
  const readme = fs.readFileSync(README_PATH, 'utf8');
  assert.ok(readme.includes('/prepare-conver-update'));
  assert.ok(readme.includes('status=candidate'));
});

test('C004 workspace-specific non-generic absorption is explicitly forbidden', () => {
  const document = readCommand();
  assert.match(document, /strictly forbidden/i);
  assert.match(document, /individual workspace/i);
  assert.match(document, /non-generic absorption/i);
  const readme = fs.readFileSync(README_PATH, 'utf8');
  assert.ok(readme.includes('厳禁'));
  assert.ok(readme.includes('非汎用'));
});

test('C004 the final report is Japanese', () => {
  const document = readCommand();
  assert.match(document, /report in Japanese/i);
  const readme = fs.readFileSync(README_PATH, 'utf8');
  assert.ok(readme.includes('報告言語'));
  assert.ok(readme.includes('日本語'));
});

test('C004 the command prepares /make-ticket ticketization after the report', () => {
  const document = readCommand();
  for (const token of [
    '/make-ticket',
    'P{phaseID}-{ticketID}',
    'ticketization brief',
    'acceptance criteria',
    'contracts',
    'testUnit',
    'testIntegration',
  ]) {
    assert.ok(document.includes(token), token);
  }
  assert.match(document, /does not implement/i);
});
