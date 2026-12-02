// declaration-denominator.test.mjs — a present-but-empty population is a measurement.
//
// A declaration-based check whose surface exists and whose denominator is zero has
// measured an explicit empty statement. It is not the same as an absent surface: the
// absent surface must still block. These tests keep the two apart.
// @verifies C003
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildFamilySubChecks,
  classifyCheck,
} from '../../.claude/scripts/smooth-sequences/lib/check-status.mjs';
import { indexArtifact } from '../../.claude/scripts/smooth-sequences/lib/index.mjs';
import { loadWorkspace } from '../../.claude/scripts/smooth-sequences/lib/workspace.mjs';
import { materializeSmoothWorkspace, minimalV3Artifact } from './helpers/workspace-fixture.mjs';

test('C003 normal: a population check with a zero denominator is an executed zero', () => {
// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-476 --for-spec --no-implementation-order`.
  assert.deepEqual(
    classifyCheck({ denominator: 0, evaluatedClaims: 0, emptyPopulationIsExecuted: true }),
    { status: 'executed', reason: null, evaluatedClaims: 0 },
  );
});

test('C003 error: a zero denominator without the population flag stays blocked', () => {
  assert.deepEqual(
    classifyCheck({ denominator: 0, evaluatedClaims: 0, required: true }),
    { status: 'blocked', reason: 'empty denominator', evaluatedClaims: 0 },
  );
});

test('C003 boundary: object-flow over a single-step population is executed zero', () => {
  const artifact = minimalV3Artifact();
  artifact.steps = [artifact.steps[0]];
  artifact.steps[0].contract.consumes = [];
  artifact.steps[0].contract.produces = [];
  const workspace = materializeSmoothWorkspace({ artifact });
  try {
    const index = indexArtifact(loadWorkspace(workspace.root));
    const subChecks = buildFamilySubChecks('danger', index);
    const objectFlow = subChecks.find((entry) => entry.id === 'S6.object-flow-missing');
    assert.ok(objectFlow, JSON.stringify(subChecks));
    assert.equal(objectFlow.status, 'executed');
  } finally {
    workspace.remove();
  }
});

test('C003 invariant: an absent step surface still blocks', () => {
  const artifact = minimalV3Artifact();
  artifact.steps = [];
  artifact.sequences = [];
  const workspace = materializeSmoothWorkspace({ artifact });
  try {
    const index = indexArtifact(loadWorkspace(workspace.root));
    const subChecks = buildFamilySubChecks('danger', index);
    const objectFlow = subChecks.find((entry) => entry.id === 'S6.object-flow-missing');
    assert.ok(objectFlow, JSON.stringify(subChecks));
    assert.equal(objectFlow.status, 'blocked');
  } finally {
    workspace.remove();
  }
});
