// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
// PX-482 @verifies C001 @verifies C002
// The crystalize token has one formatter and one reader. conver's header and the
// workspacify-order plan both read this module; the token vocabulary is the one
// PX-477 fixed: --, C?, 💎, C{n}.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as shared from '../../../.claude/scripts/workspacify-order/lib/crystal-token.mjs';
import * as header from '../../../src/progress/stage-progress.ts';

const COMPLETED_AT = '2026-12-02T00:00:00.000Z';
const COMPLETED = { steps: { 0: 'pending', 1: 'done', 2: 'done', 3: 'done' }, completed_at: COMPLETED_AT };

/** A package directory the reader can inspect, removed after the test. */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function packageDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'crystal-token-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C002 without a README the token is --', () => {
  assert.equal(shared.formatCrystalToken({ hasReadme: false, readmeText: '', status: null }), '--');
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C002 without completion proof the token is C?', () => {
  assert.equal(shared.formatCrystalToken({ hasReadme: true, readmeText: '# Package\n', status: null }), 'C?');
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n',
    status: { steps: { 3: 'pending' } },
  }), 'C?');
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C002 a template marker is C? even when the status is complete', () => {
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n<::TEMPLATE-README::>\n',
    status: COMPLETED,
  }), 'C?');
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n<::TEMPLATE-EXAMPLES::>\n',
    status: COMPLETED,
  }), 'C?');
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C002 a residue-free completed README is the gem', () => {
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n\nNo residue here.\n',
    status: COMPLETED,
  }), '💎');
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C002 residue with a run count is C followed by that count', () => {
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n<::README-RESIDUE::>\n',
    status: { ...COMPLETED, runs: 3 },
  }), 'C3');
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n<::EXAMPLES-RESIDUE::>\n',
    status: { ...COMPLETED, runs: 10 },
  }), 'C10');
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C002 a legacy completed status without runs is C1, and an invalid runs is C?', () => {
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n<::README-RESIDUE::>\n',
    status: COMPLETED,
  }), 'C1');
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n<::README-RESIDUE::>\n',
    status: { ...COMPLETED, runs: 0 },
  }), 'C?');
  assert.equal(shared.formatCrystalToken({
    hasReadme: true,
    readmeText: '# Package\n<::README-RESIDUE::>\n',
    status: { ...COMPLETED, runs: '3' },
  }), 'C?');
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C002 readCrystalToken reads the directory and never throws', (t) => {
  const absent = packageDirectory(t);
  assert.equal(shared.readCrystalToken(absent), '--');

  const unreadable = packageDirectory(t);
  mkdirSync(join(unreadable, 'README.md'));
  assert.equal(shared.readCrystalToken(unreadable), 'C?');

  const malformed = packageDirectory(t);
  writeFileSync(join(malformed, 'README.md'), '# Package\n');
  writeFileSync(join(malformed, 'CRYSTALIZE-Status.json'), '{not json');
  assert.equal(shared.readCrystalToken(malformed), 'C?');

  const complete = packageDirectory(t);
  writeFileSync(join(complete, 'README.md'), '# Package\n');
  writeFileSync(join(complete, 'CRYSTALIZE-Status.json'), JSON.stringify(COMPLETED));
  assert.equal(shared.readCrystalToken(complete), '💎');
});

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
test('C001 the header and the plan share one formatter and one reader', () => {
  assert.equal(header.formatCrystalToken, shared.formatCrystalToken);
  assert.equal(header.readCrystalToken, shared.readCrystalToken);
  assert.equal(header.CRYSTAL_TOKEN_ABSENT, shared.CRYSTAL_TOKEN_ABSENT);
  assert.equal(header.CRYSTAL_TOKEN_COMPLETE, shared.CRYSTAL_TOKEN_COMPLETE);
  assert.equal(header.CRYSTAL_TOKEN_UNKNOWN, shared.CRYSTAL_TOKEN_UNKNOWN);

  const source = readFileSync(new URL('../../../src/progress/stage-progress.ts', import.meta.url), 'utf8');
  assert.match(source, /crystal-token\.mjs/);
  assert.doesNotMatch(source, /README_RESIDUE_MARKERS|README_TEMPLATE_MARKERS/);
});
