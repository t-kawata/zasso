// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// PX-489 @verifies C004
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  formatCrystalToken,
  readCrystalState,
  readCrystalToken,
  CRYSTAL_TOKEN_COMPLETE,
} from '../../.claude/scripts/workspacify-order/lib/crystal-token.mjs';
import { derivePackageState } from '../../.claude/scripts/conver/progress-gif/loop.js';
import { writeCrystalPackage } from '../workspacify-order/helpers/crystal-package.mjs';

const COMPLETED_AT = '2026-12-02T15:52:29.459Z';

/** Materialize one package directory with the supplied files. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function packageDirectory(files) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-token-'));
  for (const [name, value] of Object.entries(files)) {
    fs.writeFileSync(path.join(directory, name), typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  }
  return directory;
}

/** A completed crystalize status carrying one resolved residue. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function completedStatus(runs = 2) {
  return {
    steps: { 0: 'done', 1: 'done', 2: 'done', 3: 'done' },
    completed_at: COMPLETED_AT,
    runs,
    grill: { residues: [{ id: 'RSD-1', state: 'resolved' }] },
  };
}

/** Minimal artifact bag whose only evidence is one crystalize status. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function makeArtifacts(directory, crystalize) {
  return {
    info: null,
    explain: null,
    designTree: null,
    designTreePath: null,
    status: null,
    graphPath: null,
    graph: null,
    graphStatus: null,
    dirsPath: null,
    dirs: null,
    boundifyStatus: null,
    ticketsPath: null,
    tickets: null,
    splitStatus: null,
    malfeasance: null,
    crystalize,
    crystalizePath: path.join(directory, 'CRYSTALIZE-Status.json'),
    drillStatus: null,
    drillTree: null,
    drillRounds: [],
    ticketSnapshots: [],
    omissions: [],
    manifests: [],
    historyPath: path.join(directory, '.conver-history.jsonl'),
    historyRecords: [],
  };
}

test('C004 one shared token decides the badge for resolved residues and a clean README', () => {
  const directory = packageDirectory({});
  writeCrystalPackage(directory, {
    readme: '# package\n',
    completedAt: COMPLETED_AT,
    runs: 2,
    statusExtras: { grill: { residues: [{ id: 'RSD-1', state: 'resolved' }] } },
  });
  const status = JSON.parse(fs.readFileSync(path.join(directory, 'CRYSTALIZE-Status.json'), 'utf8'));
  const expected = formatCrystalToken({ hasReadme: true, readmeText: '# package\n', status });
  const state = readCrystalState(directory);

  assert.equal(expected, CRYSTAL_TOKEN_COMPLETE);
  assert.equal(state.token, expected);
  assert.equal(state.token, CRYSTAL_TOKEN_COMPLETE);
  assert.equal(state.completedAt, Date.parse(COMPLETED_AT));
  assert.equal(readCrystalToken(directory), state.token);

  const pkg = derivePackageState(
    { id: 'pkg-1', path: 'pkg-1', dir: directory },
    makeArtifacts(directory, status),
    { initialT: 0 },
    [],
    [],
  ).packageModel;
  assert.equal(pkg.crystalizedAt, Date.parse(COMPLETED_AT));
});

test('C004 the same token is returned for template markers, residue runs, and absence', () => {
  const rows = [
    {
      files: {
        'CRYSTALIZE-Status.json': completedStatus(),
        'README.md': '# package\n<::TEMPLATE-README::>\n',
      },
      expected: 'C?',
      completedAt: null,
    },
    {
      files: {
        'CRYSTALIZE-Status.json': completedStatus(2),
        'README.md': '# package\n<::README-RESIDUE::>\n',
      },
      expected: 'C2',
      completedAt: null,
    },
    {
      files: { 'CRYSTALIZE-Status.json': completedStatus() },
      expected: '--',
      completedAt: null,
    },
    {
      files: { 'README.md': '# package\n' },
      expected: 'C?',
      completedAt: null,
    },
  ];

  for (const row of rows) {
    const directory = packageDirectory(row.files);
    const state = readCrystalState(directory);
    assert.equal(state.token, row.expected);
    assert.equal(state.completedAt, row.completedAt);
    assert.equal(readCrystalToken(directory), row.expected);
  }
});
