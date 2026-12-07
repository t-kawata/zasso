// @verifies C005
// proof-inputs.test.js — a proof's cached outcome must depend on every input the
// proof reads. The proof workspace copies the package's declared project inputs, so
// a change to that declaration changes what the proof measured and must invalidate
// the recorded outcome.
'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { computeProofInputs, invalidationReasonOf } = require('../../scripts/tickets/lib/proof-inputs');

const ADAPTER = Object.freeze({
  language: 'rust',
  runner: 'cargo test {test}',
  version: 1,
});

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function write(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function withFixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-inputs-test-'));
  try {
    fs.mkdirSync(path.join(root, '.git'));
    const pkg = path.join(root, 'crates', 'pkg');
    write(path.join(pkg, 'src', 'lib.rs'), 'fn works() {}\n');
    write(path.join(root, 'crates', 'prebuilt', 'artifact.bin'), 'artifact');
    run({ root, pkg });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function inputsFor(pkg) {
  return computeProofInputs({
    cwd: pkg,
    clauseKey: 'clause|pkg|C001|invariant|0000000000000000',
    coverageEntry: null,
    testEntry: { id: 'works', file: 'src/lib.rs', digest: 'sha256:test' },
    mutation: { file: 'src/lib.rs', find: 'works', replace: 'breaks' },
    commandTemplate: ADAPTER.runner,
    adapter: ADAPTER,
  });
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function declare(pkg, files) {
  write(
    path.join(pkg, 'PROOF-WORKSPACE-CONFIG.json'),
    JSON.stringify({ version: 1, proofWorkspaceFiles: files }) + '\n',
  );
}

describe('proof inputs', () => {
  test('a package without a declaration records no workspace input digest', () => {
    withFixture(({ pkg }) => {
      const computed = inputsFor(pkg);
      assert.strictEqual(computed.ok, true, JSON.stringify(computed));
      assert.strictEqual(computed.inputs.proofWorkspaceConfigDigest, undefined);
    });
  });

  test('changing the declared project inputs invalidates a recorded proof', () => {
    withFixture(({ pkg }) => {
      declare(pkg, ['crates/prebuilt']);
      const first = inputsFor(pkg);
      assert.strictEqual(first.ok, true, JSON.stringify(first));
      assert.match(first.inputs.proofWorkspaceConfigDigest, /^sha256:[0-9a-f]{64}$/);

      const recorded = {
        status: 'PROVEN',
        restored: true,
        inputsVersion: first.inputs.version,
        inputsDigest: first.inputsDigest,
        digests: {
          source: first.inputs.mutationFileDigest,
          test: first.inputs.testDigest,
          command: first.inputs.commandDigest,
        },
        closureScope: first.inputs.closureScope,
        inputs: first.inputs,
      };
      const stale = invalidationReasonOf({ proof: recorded, inputs: first.inputs, inputsOk: true });
      assert.strictEqual(stale, null);

      declare(pkg, ['crates/prebuilt', 'SYSTEM-DESIGN.md']);
      write(path.join(pkg, 'SYSTEM-DESIGN.md'), '# design\n');
      const second = inputsFor(pkg);
      assert.strictEqual(second.ok, true, JSON.stringify(second));
      assert.notStrictEqual(second.inputsDigest, first.inputsDigest);
      assert.notStrictEqual(
        invalidationReasonOf({ proof: recorded, inputs: second.inputs, inputsOk: true }),
        null,
      );
      assert.strictEqual(
        invalidationReasonOf({ proof: recorded, inputs: second.inputs, inputsOk: true }),
        'closure',
      );
    });
  });
});
