#!/usr/bin/env node

/**
 * PX-503 C010 — a JSON report larger than the 64 KiB pipe buffer survives a pipe.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.resolve(__dirname, '../../../scripts/api-consistency/verify-api-consistency.mjs');
const PACKAGE_COUNT = 300;

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

/** A workspace whose 300 packages each name one undefined symbol. */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function largeReportWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'px503-pipe-'));
  const packages = [];
  for (let index = 1; index <= PACKAGE_COUNT; index += 1) {
    const id = `pkg-${String(index).padStart(4, '0')}`;
    const packagePath = `crates/${id}`;
    packages.push({ id, name: id, path: packagePath });
    fs.mkdirSync(path.join(root, packagePath), { recursive: true });
    fs.writeFileSync(
      path.join(root, packagePath, 'RFC.md'),
      `# ${id}\n\n\`\`\`rust\nfn caller_${index}() { let _ = undefined_symbol_${index}(); }\n\`\`\`\n`,
      'utf8',
    );
  }
  writeJson(path.join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), {
    status: 'COMPLETE',
    workspace: { packages },
  });
  writeJson(path.join(root, 'WORKSPACIFY-ALLOCATE-MANIFEST.json'), {
    status: 'COMPLETE',
    implementation_order: { serial: [], levels: [] },
    contract_registry: [],
  });
  return root;
}

describe('api-consistency pipe flush (PX-503 C010)', () => {
  // @verifies C010
  test('C010: a report larger than 64 KiB parses completely from a pipe and the exit code matches main', () => {
    const workspace = largeReportWorkspace();
    const run = spawnSync(
      process.execPath,
      [SCRIPT, `--workspace=${workspace}`, '--allow-empty-workspace', '--json'],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    assert.ok(run.stdout.length > 65536, `report was ${run.stdout.length} bytes`);
    const report = JSON.parse(run.stdout);
    assert.strictEqual(run.status, report.ok ? 0 : 1);
  });
});
