// evidence-policy-status.test.mjs — status.json states whether the run claimed closure.
//
// A legacy pass and a strict closure pass are different terminal records. The status
// must carry the evidence policy so a downstream stage cannot read a structural pass as
// the closure guarantee.
// @verifies C002
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { writeGeneration } from '../../.claude/scripts/smooth-sequences/lib/generation.mjs';
import { buildReport } from '../../.claude/scripts/smooth-sequences/lib/report.mjs';
import { materializeSmoothWorkspace } from './helpers/workspace-fixture.mjs';

test('C002 normal: status.json records the evidence policy', () => {
// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-476 --for-spec --no-implementation-order`.
  const workspace = materializeSmoothWorkspace();
  try {
    const report = buildReport({
      workspace: { root: workspace.root },
      findings: [],
      withheld: [],
      checks: { run: 7, failed: 0 },
      evidencePolicy: 'legacy',
    });
    writeGeneration({
      root: workspace.root,
      report,
      inputDigest: 'policy',
      exitCode: 0,
      now: '2026-12-02T00:00:00.000Z',
    });
    const status = JSON.parse(readFileSync(join(workspace.root, 'smooth-sequences', 'status.json'), 'utf8'));
    assert.equal(status.evidencePolicy, 'legacy');
  } finally {
    workspace.remove();
  }
});
