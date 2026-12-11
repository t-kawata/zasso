// [::TICKET::] PX-502 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-502 --for-spec --no-implementation-order`.
'use strict';

/**
 * An absorbed skill must serve every project, so its code names no project.
 *
 * The FiveOS, NAT environment and Rust interface law skills were absorbed from
 * other workspaces. Their scripts and tests must carry no host workspace path,
 * no host-only constant and no ticket key this project does not own. The one
 * legitimate host path is the canonical upstream source declaration, and the
 * caller names it explicitly.
 *
 * @verifies C006
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const { findWorkspaceLeaks } = require('../../scripts/tickets/lib/genericity-check.js');
const { isDistributableTree } = require('../../scripts/tickets/annotate-ticket-context-by-git-diff.js');

const WORKSPACE_ROOT = path.resolve(__dirname, '../../..');
const SKILL_ROOTS = [
  '.claude/skills/fiveos-on-mac/scripts',
  '.claude/skills/fiveos-on-mac/tests',
  '.claude/skills/fiveos-on-mac/fiveos',
  '.claude/skills/natenv/scripts',
  '.claude/skills/natenv/tests',
  '.claude/skills/natenv/bin',
  '.claude/skills/natenv/natenv',
  '.claude/skills/rust-interface-law/scripts',
  '.claude/skills/rust-interface-law/tests',
];
const SOURCE_EXTENSIONS = /\.(mjs|js|cjs|sh|ps1|py)$/;
const SKIP_DIRECTORIES = new Set(['target', 'node_modules', '.git']);
const CANONICAL_SOURCE = '~/shyme/gaia/docs/fiveos';

function listCodeFiles(root) {
  const files = [];
  for (const entry of fs.readdirSync(root)) {
    const full = path.join(root, entry);
    if (fs.statSync(full).isDirectory()) {
      if (!SKIP_DIRECTORIES.has(entry)) files.push(...listCodeFiles(full));
    } else if (SOURCE_EXTENSIONS.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

function converTicketKeys() {
  const document = JSON.parse(fs.readFileSync(path.join(WORKSPACE_ROOT, 'Tickets.json'), 'utf8'));
  const keys = new Set();
  for (const phase of document.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      keys.add((phase.id === -1 ? 'PX' : 'P' + phase.id) + '-' + ticket.id);
    }
  }
  return keys;
}

// [::TICKET::] PX-488 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-488 --for-spec --no-implementation-order`.
describe('skill genericity', () => {
  test('the absorbed skill code names no host workspace', () => {
    const files = SKILL_ROOTS.flatMap((relativeRoot) => listCodeFiles(path.join(WORKSPACE_ROOT, relativeRoot)));
    assert.ok(files.length > 0, 'no skill code files were found');

    const findings = findWorkspaceLeaks({
      files,
      read: (file) => fs.readFileSync(file, 'utf8'),
      ticketKeys: converTicketKeys(),
      allow: [CANONICAL_SOURCE],
    });

    assert.deepStrictEqual(findings, []);
  });

  test('the canonical source declaration is allowed only when named', () => {
    const read = () => '{"source":"' + CANONICAL_SOURCE + '"}';
    assert.deepStrictEqual(
      findWorkspaceLeaks({ files: ['fiveos.manifest.json'], read, allow: [CANONICAL_SOURCE] }),
      [],
    );
    assert.equal(findWorkspaceLeaks({ files: ['fiveos.manifest.json'], read, allow: [] }).length, 1);
  });
});

/**
 * A distributable skill ships outside this project, so its sources must carry no
 * ticket provenance. The annotator must classify the skill tree as distributable
 * and leave host-project files annotated.
 *
 * @verifies C004
 */
describe('distributable skill provenance', () => {
  test('C004 normal: a skill tree path is distributable', () => {
    assert.equal(isDistributableTree('.claude/skills/rust-interface-law/scripts/cli.mjs'), true);
    assert.equal(isDistributableTree('/repo/.claude/skills/x/a.js'), true);
  });

  test('C004 invariant: a host project file is not distributable', () => {
    assert.equal(isDistributableTree('.claude/scripts/tickets/x.js'), false);
    assert.equal(isDistributableTree('/repo/.claude/tests/x.test.js'), false);
    assert.equal(isDistributableTree('fiveos.manifest.json'), false);
  });

  test('C004 normal: no distributable skill source carries a ticket-provenance marker', () => {
    const files = listCodeFiles(path.join(WORKSPACE_ROOT, '.claude/skills'));
    assert.ok(files.length > 0, 'no skill code files were found');

    const offenders = files.filter((file) => fs.readFileSync(file, 'utf8').includes('[::TICKET::]'));
    assert.deepStrictEqual(offenders, []);
  });
});
