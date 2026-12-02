// proof-workspace.test.js — the isolated proof tree must mirror what the package needs.
//
// A proof runs in a copied tree. The copy must carry Cargo path dependencies, keep a
// Rust source module named src/build, and must not read include_str! examples out of
// prose. Each defect makes a proof fail for an environmental reason instead of a killed
// mutant, so each one is pinned here.
// @verifies C001
'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  discoverExternalInputs,
  shouldSkipEntry,
} = require('../../scripts/tickets/lib/proof-workspace');
const {
  SKIP_DIRECTORIES,
  walkFiles,
} = require('../../scripts/tickets/lib/adapters/helpers');
const { TEST_ROOTS, enumerate } = require('../../scripts/tickets/lib/adapters/rust');

// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-476) --for-spec --no-implementation-order`.
function write(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-476) --for-spec --no-implementation-order`.
function withFixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-workspace-test-'));
  try {
    fs.mkdirSync(path.join(root, '.git'));
    const pkg = path.join(root, 'crates', 'pkg');
    write(path.join(pkg, 'Cargo.toml'), [
      '[package]',
      'name = "pkg"',
      '',
      '[dependencies]',
      'dep = { path = "../dep" }',
      '',
    ].join('\n'));
    write(path.join(pkg, 'src', 'build', 'guard.rs'), 'fn guard() {}\n');
    write(path.join(pkg, 'src', 'lib.rs'), '#[cfg(test)]\nmod tests {\n    #[test]\n    fn works() {}\n}\n');
    write(path.join(pkg, 'RFC.md'), 'The guide quotes `include_str!("../Cargo.toml")` as an example.\n');
    write(path.join(root, 'crates', 'dep', 'Cargo.toml'), '[package]\nname = "dep"\n');
    run({ root, pkg });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe('proof workspace', () => {
  test('a Cargo path dependency is mirrored beside the package', () => {
    withFixture(({ pkg }) => {
      const discovery = discoverExternalInputs({ cwd: pkg, files: [] });
      assert.deepStrictEqual(discovery.externalPaths, ['crates/dep']);
      assert.deepStrictEqual(discovery.findings, []);
    });
  });

  test('an include example in prose is not read as a real input', () => {
    withFixture(({ pkg }) => {
      const discovery = discoverExternalInputs({ cwd: pkg, files: ['RFC.md'] });
      assert.deepStrictEqual(discovery.findings, []);
      assert.deepStrictEqual(discovery.externalPaths, ['crates/dep']);
    });
  });

  test('src/build is kept while a generated build directory is skipped', () => {
    withFixture(({ pkg }) => {
      write(path.join(pkg, 'build', 'generated.rs'), 'fn generated() {}\n');
      const found = walkFiles({ cwd: pkg, roots: ['.'], extensions: ['.rs'] });
      assert.ok(found.includes('src/build/guard.rs'), 'src/build was dropped from the walk');
      assert.ok(!found.includes('build/generated.rs'), 'generated build was walked');
      assert.ok(SKIP_DIRECTORIES.has('build'));
      assert.strictEqual(shouldSkipEntry(path.join(pkg, 'build'), pkg), true);
      assert.strictEqual(shouldSkipEntry(path.join(pkg, 'src', 'build'), pkg), false);
    });
  });

  test('the Rust adapter indexes a unit test under src', () => {
    withFixture(({ pkg }) => {
      assert.ok(TEST_ROOTS.includes('src'));
      const result = enumerate({ cwd: pkg, io: { listTests: () => null } });
      assert.ok(result.tests.some((entry) => entry.id === 'works'), JSON.stringify(result.tests));
    });
  });
});
