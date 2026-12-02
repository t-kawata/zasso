// single-step-danger.test.mjs — object flow is a step-to-step relation.
//
// When no realized sequence carries two or more steps there is nowhere for a consumed
// fact to come from. The empty graph is the artifact's shape, not an omission a step
// contract owes. A multi-step sequence with no edge still reports S6.graph-empty.
// @verifies C002
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checkDangers } from '../../.claude/scripts/smooth-sequences/lib/checks-danger.mjs';
import { indexArtifact } from '../../.claude/scripts/smooth-sequences/lib/index.mjs';
import { loadWorkspace } from '../../.claude/scripts/smooth-sequences/lib/workspace.mjs';
import { materializeSmoothWorkspace, minimalV3Artifact } from './helpers/workspace-fixture.mjs';

// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-476) --for-spec --no-implementation-order`.
function indexOf(artifact) {
  const workspace = materializeSmoothWorkspace({ artifact });
  return { workspace, index: indexArtifact(loadWorkspace(workspace.root)) };
}

test('C002 boundary: a single-step sequence does not trigger S6.graph-empty', () => {
  const artifact = minimalV3Artifact();
  artifact.steps = [artifact.steps[0]];
  artifact.steps[0].contract.consumes = [];
  artifact.steps[0].contract.produces = [];
  const { workspace, index } = indexOf(artifact);
  try {
    const findings = checkDangers(index);
    assert.equal(
      findings.filter((finding) => finding.checkId === 'S6.graph-empty').length,
      0,
      JSON.stringify(findings),
    );
  } finally {
    workspace.remove();
  }
});

test('C002 boundary: a multi-step sequence with no edge still reports S6.graph-empty', () => {
  const artifact = minimalV3Artifact();
  artifact.steps.forEach((step) => {
    step.contract.consumes = [];
    step.contract.produces = [];
  });
  const { workspace, index } = indexOf(artifact);
  try {
    const findings = checkDangers(index);
    assert.ok(findings.some((finding) => finding.checkId === 'S6.graph-empty'));
  } finally {
    workspace.remove();
  }
});
