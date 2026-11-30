// @verifies C006
// @verifies C006/precondition
// @verifies C006/postcondition
// @verifies C006/invariant
// [::TICKET::] PX-463 changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  READINESS_COMMANDS,
  proveDownstreamReadiness,
  renderReadinessReport,
} from '../../../.claude/scripts/workspacify-expand/lib/downstream-readiness.mjs';
import { makeManifest, makePackage, makeRequest, readyProbes } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function context() {
  return {
    workspaceRoot: '/tmp/demo-workspace',
    manifest: makeManifest([makePackage('pkg-0001', 'demo-core')]),
    request: makeRequest(),
  };
}

test('C006 returns the eight commands in order with ordered successors', () => {
  const report = proveDownstreamReadiness({ ...context(), probes: readyProbes() });
  assert.deepEqual(report.rows.map((row) => row.command), [
    'allocate',
    'educe-sequences',
    'explain-seed',
    'grill-me-for-rfc',
    'smooth-sequences',
    'graphify-rfc',
    'boundify-graph',
    'split-to-tickets',
  ]);
  assert.deepEqual(report.rows.map((row) => row.command), [...READINESS_COMMANDS]);
  assert.equal(report.ok, true);
  assert.equal(report.rows.every((row) => row.status === 'READY'), true);
  assert.equal(report.rows.find((row) => row.command === 'smooth-sequences').waitingOn, 'grill-me-for-rfc');
  assert.equal(report.rows.find((row) => row.command === 'graphify-rfc').waitingOn, 'smooth-sequences');
  assert.equal(report.rows.find((row) => row.command === 'boundify-graph').waitingOn, 'graphify-rfc');
  assert.equal(report.rows.find((row) => row.command === 'split-to-tickets').waitingOn, 'boundify-graph');
});

test('C006 a failed probe is BLOCKED with cause, file, fix and rerun', () => {
  const seedPath = '/tmp/demo-workspace/crates/demo-core/RFC-SEED.md';
  const probes = {
    ...readyProbes(),
    explainSeed: () => ({
      ok: false,
      code: 'SEED_HEADING_MISSING',
      file: seedPath,
      cause: 'section 7 is absent',
      fix: 'add heading 7 to the seed',
      rerun: '/workspacify-expand preflight',
    }),
  };
  const report = proveDownstreamReadiness({ ...context(), probes });
  assert.equal(report.ok, false);
  const row = report.rows.find((entry) => entry.command === 'explain-seed');
  assert.equal(row.status, 'BLOCKED');
  assert.equal(row.code, 'SEED_HEADING_MISSING');
  assert.equal(row.file, seedPath);
  assert.equal(row.cause, 'section 7 is absent');
  assert.match(row.fix, /add heading 7/);
  assert.equal(row.rerun, '/workspacify-expand preflight');
});

test('C006 self-heal re-runs the probe after repair and never reports stale READY', () => {
  let attempts = 0;
  const probes = {
    ...readyProbes(),
    explainSeed: () => {
      attempts += 1;
      return attempts === 1
        ? { ok: false, code: 'SEED_HEADING_MISSING', file: 'seed', cause: 'missing', fix: 'add heading 7', rerun: 'preflight' }
        : { ok: true, exitCode: 0, evidence: 'repaired' };
    },
  };
  let repaired = 0;
  const report = proveDownstreamReadiness({
    ...context(),
    probes,
    repair: () => { repaired += 1; return { repaired: true }; },
    maxIterations: 3,
  });
  assert.equal(report.ok, true);
  assert.equal(attempts, 2);
  assert.equal(repaired, 1);
  assert.equal(report.selfHealIterations, 2);
  assert.equal(report.rows.find((row) => row.command === 'explain-seed').status, 'READY');
});

test('C006 exhaustion stays BLOCKED and renders the concrete cause', () => {
  const probes = {
    ...readyProbes(),
    explainSeed: () => ({ ok: false, code: 'SEED_HEADING_MISSING', file: 'seed', cause: 'missing', fix: 'add heading 7', rerun: 'preflight' }),
  };
  const report = proveDownstreamReadiness({
    ...context(),
    probes,
    repair: () => ({ repaired: false }),
    maxIterations: 2,
  });
  assert.equal(report.ok, false);
  assert.equal(report.selfHealIterations, 2);
  const rendered = renderReadinessReport(report);
  assert.match(rendered, /explain-seed/);
  assert.match(rendered, /SEED_HEADING_MISSING/);
  assert.match(rendered, /add heading 7/);
});
