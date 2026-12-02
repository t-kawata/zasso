// not-applicable-filter.test.mjs — a grounded notApplicable check contributes no finding.
//
// The collector still walks the artifact, so its findings must be removed when the
// authored applicability record says the check family does not apply. An ungrounded
// check keeps its finding: silence must be earned by a citation, not by omission.
// @verifies C004
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { evaluateCheckRegistry } from '../../.claude/scripts/smooth-sequences/lib/check-registry.mjs';
import { indexArtifact } from '../../.claude/scripts/smooth-sequences/lib/index.mjs';
import { loadWorkspace } from '../../.claude/scripts/smooth-sequences/lib/workspace.mjs';
import { materializeSmoothWorkspace, minimalV3Artifact } from './helpers/workspace-fixture.mjs';

const STATUS_GROUND = 'the status graph is not modelled';

// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-476) --for-spec --no-implementation-order`.
function artifactWithUnknownInitialStatus() {
  const artifact = minimalV3Artifact();
  artifact.operations[0].initial_status = 'not-a-declared-status';
  return artifact;
}

test('C004 normal: a grounded notApplicable check removes its findings', () => {
  const artifact = artifactWithUnknownInitialStatus();
  artifact.vocabulary.applicability = {
    'S3.status': {
      applicable: false,
      ground: { line: 1, quote: STATUS_GROUND },
    },
  };
  const workspace = materializeSmoothWorkspace({ artifact });
  try {
    writeFileSync(join(workspace.root, 'spec.md'), `${STATUS_GROUND}\n`, 'utf8');
    const index = indexArtifact(loadWorkspace(workspace.root));
    const result = evaluateCheckRegistry(index);
    assert.equal(
      result.findings.some((finding) => finding.checkId === 'S3.status-initial-unknown'),
      false,
      JSON.stringify(result.findings),
    );
    assert.equal(
      result.subChecks.find((entry) => entry.id === 'S3.status-initial-unknown').status,
      'notApplicable',
    );
  } finally {
    workspace.remove();
  }
});

test('C004 error: an ungrounded check keeps its findings', () => {
  const artifact = artifactWithUnknownInitialStatus();
  const workspace = materializeSmoothWorkspace({ artifact });
  try {
    writeFileSync(join(workspace.root, 'spec.md'), `${STATUS_GROUND}\n`, 'utf8');
    const index = indexArtifact(loadWorkspace(workspace.root));
    const result = evaluateCheckRegistry(index);
    assert.equal(
      result.findings.some((finding) => finding.checkId === 'S3.status-initial-unknown'),
      true,
      JSON.stringify(result.findings),
    );
  } finally {
    workspace.remove();
  }
});
