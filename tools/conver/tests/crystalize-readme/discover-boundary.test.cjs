'use strict';

// A catch-all unit must not shadow a concrete unit declared after it.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const { discoverBoundary } = require('../../.claude/scripts/crystalize-readme/discover-boundary.js');

const ROOT_UNIT_MAP = [
  '[[unit]]',
  'id = "workspace-root"',
  'crate = "workspace-root"',
  'role = "core"',
  'interfaces = []',
  'paths = ["/**"]',
  'phases = ["contract","core"]',
  '[[unit]]',
  'id = "pkg-specific"',
  'crate = "pkg-specific"',
  'role = "core"',
  'interfaces = []',
  'paths = ["crates/pkg-specific/**"]',
  'phases = ["contract","core"]',
  '[[unit]]',
  'id = "pkg-multi"',
  'crate = "pkg-multi"',
  'role = "core"',
  'interfaces = []',
  'paths = ["crates/alpha/**","crates/beta/**"]',
  'phases = ["contract","core"]',
  '',
].join('\n');

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function makeWorkspace() {
  const workspaceRoot = mkdtempSync(join(tmpdir(), 'boundary-'));
  mkdirSync(join(workspaceRoot, '.git'));
  writeFileSync(join(workspaceRoot, 'workspace-map.auto.toml'), ROOT_UNIT_MAP);
  mkdirSync(join(workspaceRoot, 'crates', 'pkg-specific'), { recursive: true });
  writeFileSync(
    join(workspaceRoot, 'crates', 'pkg-specific', 'Cargo.toml'),
    '[package]\nname = "pkg-specific"\n',
  );
  mkdirSync(join(workspaceRoot, 'crates', 'beta'), { recursive: true });
  writeFileSync(join(workspaceRoot, 'crates', 'beta', 'Cargo.toml'), '[package]\nname = "beta"\n');
  return workspaceRoot;
}

test('a specific unit wins over a catch-all root unit', () => {
  const workspaceRoot = makeWorkspace();
  const boundary = discoverBoundary({ rfcDir: join(workspaceRoot, 'crates', 'pkg-specific') });

  assert.equal(boundary.unitId, 'pkg-specific');
  assert.equal(boundary.packageRoot, join(workspaceRoot, 'crates', 'pkg-specific'));
  assert.equal(boundary.packageReadmePath, join(workspaceRoot, 'crates', 'pkg-specific', 'README.md'));
  assert.equal(boundary.workspaceReadmePath, join(workspaceRoot, 'README.md'));
});

test('the workspace root itself still resolves to the catch-all unit', () => {
  const workspaceRoot = makeWorkspace();
  const boundary = discoverBoundary({ rfcDir: workspaceRoot });

  assert.equal(boundary.unitId, 'workspace-root');
  assert.equal(boundary.packageRoot, workspaceRoot);
});

test('a multi-path unit resolves the package root to the matching path', () => {
  const workspaceRoot = makeWorkspace();
  const boundary = discoverBoundary({ rfcDir: join(workspaceRoot, 'crates', 'beta') });

  assert.equal(boundary.unitId, 'pkg-multi');
  assert.equal(boundary.packageRoot, join(workspaceRoot, 'crates', 'beta'));
});
