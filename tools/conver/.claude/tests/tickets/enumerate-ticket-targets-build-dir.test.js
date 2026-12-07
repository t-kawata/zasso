// @verifies C012
// Regression guard for P0-6: `src/build/` is a Dirs-Tree source module in every
// crate of this workspace, so the enumerator must scan it for [::STUB::] markers.
// It previously skipped any directory named `build`, which silently hid live stubs
// and made the Step 8 gate report zero obligations.
const assert = require('assert');
const os = require('os');
const fs = require('fs');
const path = require('path');

const { enumerateTargets } = require('../../scripts/tickets/enumerate-ticket-targets.js');

let passed = 0;
let failed = 0;

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function run(name, fn) {
  try {
    fn();
    process.stdout.write(`  ✓ ${name}\n`);
    passed++;
  } catch (error) {
    process.stdout.write(`  ✗ ${name}\n`);
    process.stdout.write(`    ${error.message}\n`);
    failed++;
  }
}

// Minimal ticket data: a marker that names the scanning ticket is classified as
// a targetStub without consulting the rest of the record.
const ticketsData = { phases: [{ id: 0, tickets: [{ id: 1, title: 'sample' }] }] };
const ownTicketKey = 'P0-1';

const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), '.enumerate-build-'));
fs.mkdirSync(path.join(fixtureDir, 'src', 'build'), { recursive: true });
fs.writeFileSync(
  path.join(fixtureDir, 'src', 'build', 'crate_layout.rs'),
  '// [::STUB::] P0-1: build module stub\n',
);
// Compiled output must stay skipped. `target` is the skip-list name; `build`
// alone no longer is.
fs.mkdirSync(path.join(fixtureDir, 'target', 'debug', 'build'), { recursive: true });
fs.writeFileSync(
  path.join(fixtureDir, 'target', 'debug', 'build', 'generated.rs'),
  '// [::STUB::] P0-1: generated output, not a source obligation\n',
);

process.stdout.write('\n## the enumerator scans a src/build source module\n\n');

run('a stub under src/build is found', () => {
  const result = enumerateTargets(fixtureDir, ownTicketKey, ticketsData);
  assert.ok(result, 'enumerateTargets returned null');
  assert.strictEqual(result.found, 1, JSON.stringify(result));
  assert.strictEqual(result.targetStubs.length, 1);
  assert.ok(
    result.targetStubs[0].file.endsWith('src/build/crate_layout.rs'),
    result.targetStubs[0].file,
  );
});

run('compiled output under target/ is still skipped', () => {
  const result = enumerateTargets(fixtureDir, ownTicketKey, ticketsData);
  assert.ok(
    result.targetStubs.every((stub) => !stub.file.includes('/target/')),
    JSON.stringify(result.targetStubs),
  );
});

fs.rmSync(fixtureDir, { recursive: true, force: true });

process.stdout.write(`\n━━━ Results: ${passed} passed, ${failed} failed ━━━\n`);
if (failed > 0) process.exit(1);
