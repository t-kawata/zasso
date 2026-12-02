// evaluation-index.test.mjs — the citation detector reads the specification in every policy.
//
// A legacy run that cannot read the spec reports the same authored contract as uncited
// that a strict run accepts. The evaluation index loads the spec lines once, before the
// policy chooses which checks run.
// @verifies C002
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { evaluationIndexFor } from '../../.claude/scripts/smooth-sequences/run.mjs';
import { loadWorkspace } from '../../.claude/scripts/smooth-sequences/lib/workspace.mjs';
import { materializeSmoothWorkspace, minimalV3Artifact } from './helpers/workspace-fixture.mjs';

test('C002 normal: the evaluation index loads specification lines in every policy', () => {
// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-476 --for-spec --no-implementation-order`.
  const workspace = materializeSmoothWorkspace({ artifact: minimalV3Artifact() });
  try {
    writeFileSync(join(workspace.root, 'spec.md'), 'first line\nsecond line\n', 'utf8');
    const loaded = loadWorkspace(workspace.root);
    const index = evaluationIndexFor({ root: workspace.root, loaded });
    assert.deepEqual(index.linesByPath['spec.md'], ['first line', 'second line', '']);
  } finally {
    workspace.remove();
  }
});
