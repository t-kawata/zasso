#!/usr/bin/env node

/**
 * PX-503 C007 — the root no-excuse gate judges root-owned stubs only; a declared
 * package keeps judging its own sources.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { validateStubs } = require('../../../scripts/tickets/validate-no-external-excuses');

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return file;
}

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function workspaceWithPackageStub() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px503-no-excuse-'));
  writeJson(path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), {
    status: 'COMPLETE',
    workspace: { packages: [{ id: 'pkg-1', name: 'pkg', path: 'crates/pkg' }] },
  });
  const tickets = {
    title: 'root',
    round: 1,
    metadata: { source: 'test', generatedAt: '2026-12-13' },
    phases: [{ id: 0, name: 'P0', tickets: [] }],
  };
  writeJson(path.join(root, 'Tickets.json'), tickets);
  const packageDirectory = path.join(root, 'crates/pkg');
  fs.mkdirSync(packageDirectory, { recursive: true });
  writeJson(path.join(packageDirectory, 'Tickets.json'), tickets);
  fs.writeFileSync(
    path.join(packageDirectory, 'stub.js'),
    '// [::STUB::] MUST RESOLVE: package-owned work the root does not own\nmodule.exports = 1;\n',
    'utf8',
  );
  return { root, packageDirectory, tickets };
}

describe('validate-no-external-excuses root scope (PX-503 C007)', () => {
  // @verifies C007
  test('C007: the root aggregate excludes declared package sources', () => {
    const { root, tickets } = workspaceWithPackageStub();
    const result = validateStubs(root, tickets, false);
    assert.strictEqual(result.fail, 0, JSON.stringify(result.failures));
    assert.strictEqual(result.total, 0);
  });

  // @verifies C007
  test('C007: each package gate keeps judging its own sources', () => {
    const { packageDirectory, tickets } = workspaceWithPackageStub();
    const result = validateStubs(packageDirectory, tickets, false);
    assert.strictEqual(result.fail, 1);
  });
});
