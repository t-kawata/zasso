'use strict';

/**
 * A committed candidate ledger must name no producing machine.
 *
 * The ledger is committed, so a host-absolute claudeDir makes a clone on another
 * machine validate every update against a directory that does not exist. Storage
 * is therefore home-relative and expanded before use; a path outside HOME stays
 * absolute.
 *
 * @verifies C003
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const store = require('../../../scripts/pickup-conver-update-candidates/store.js');

const FAKE_HOME = path.resolve(path.sep, 'home', 'tester');
const CLI = path.resolve(__dirname, '../../../scripts/pickup-conver-update-candidates/cli.js');

// [::TICKET::] PX-502 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-502 --for-spec --no-implementation-order`.
function candidateFixture() {
  return {
    id: 'CUC-0001',
    changeType: 'added',
    primaryCriterion: 'correctness',
    secondaryCriteria: [],
    generalization: 'direct',
    adaptationPlan: null,
    symptom: 's',
    remedy: 'r',
    scope: 'sc',
    risk: 'rk',
    verification: 'v',
    impact: 'low',
    confidence: 'high',
    riskLevel: 'low',
    status: 'candidate',
    note: '',
    location: { file: '.claude/scripts/x.js', hunkHeader: '@@ -0,0 +1 @@', lineStart: 1, lineEnd: 1 },
    evidence: {
      patch: 'p',
      upstreamRef: 'origin/master',
      upstreamCommit: 'abc',
      diffStat: '1',
      extractCommand: 'x',
      observedAt: '2026-12-11T00:00:00.000Z',
      contentFingerprint: 'sha256:' + '0'.repeat(64),
    },
  };
}

test('C003 normal: emptyLedger stores a home-relative path and expandHome restores it', () => {
  const workspace = path.join(FAKE_HOME, 'shyme', 'demo');
  const ledger = store.emptyLedger({
    workspace,
    claudeDir: path.join(workspace, '.claude'),
    upstreamRef: 'origin/master',
    home: FAKE_HOME,
  });

  assert.equal(ledger.workspace, '~/shyme/demo');
  assert.equal(ledger.claudeDir, '~/shyme/demo/.claude');
  assert.equal(store.expandHome(ledger.claudeDir, FAKE_HOME), path.join(workspace, '.claude'));
});

test('C003 edge: a path outside home stays absolute', () => {
  const outside = path.resolve(path.sep, 'var', 'tmp', 'conver-demo');

  assert.equal(store.homeRelative(outside, FAKE_HOME), outside);
  assert.equal(store.expandHome(outside, FAKE_HOME), outside);
});

test('C003 invariant: a relocated HOME update expands the stored claudeDir', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'conver-home-'));
  const workspace = path.join(home, 'demo');
  const claudeDir = path.join(workspace, '.claude');
  fs.mkdirSync(path.join(claudeDir, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(claudeDir, 'scripts', 'x.js'), 'function x() {}\n');

  const ledger = {
    schemaVersion: 1,
    criteriaVersion: '1.0.0',
    workspace: '~/demo',
    claudeDir: '~/demo/.claude',
    upstreamRef: 'origin/master',
    generatedAt: '1970-01-01T00:00:00.000Z',
    candidates: [candidateFixture()],
  };
  fs.writeFileSync(path.join(workspace, 'CONVER-UPDATE-CANDIDATES.json'), JSON.stringify(ledger));

  const patchPath = path.join(home, 'patch.json');
  fs.writeFileSync(patchPath, JSON.stringify({ status: 'operated' }));

  const result = spawnSync(
    process.execPath,
    [CLI, 'update', '--workspace=' + workspace, '--id=CUC-0001', '--patch=' + patchPath],
    { env: { ...process.env, HOME: home }, encoding: 'utf8' },
  );

  assert.equal(result.status, 0, result.stderr);
  const written = fs.readFileSync(path.join(workspace, 'CONVER-UPDATE-CANDIDATES.json'), 'utf8');
  assert.equal(written.includes(home), false, 'the ledger must not record the host home path');
  assert.equal(written.includes('~/demo'), true, 'the ledger keeps its home-relative header');
});
