// operation-line-detector.test.mjs — the detector judges the citation form migration accepts.
//
// migrate-v3 records an authored fact's source on the operation line when the step
// quote is only the operation id. The detector must accept that form, or every contract
// the migration accepts is reported back as missing its source.
// @verifies C002
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { collectCrossingContracts } from '../../.claude/scripts/smooth-sequences/lib/checks-layer-b.mjs';
import { indexArtifact } from '../../.claude/scripts/smooth-sequences/lib/index.mjs';
import { loadWorkspace } from '../../.claude/scripts/smooth-sequences/lib/workspace.mjs';
import { materializeSmoothWorkspace, minimalV3Artifact } from './helpers/workspace-fixture.mjs';

const OPERATION_LINE = 'the producer derives order_id';

// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-476) --for-spec --no-implementation-order`.
function indexWithSource(source) {
  const artifact = minimalV3Artifact();
  artifact.steps[0].contract.authored.post[0].source = source;
  const workspace = materializeSmoothWorkspace({ artifact });
  try {
    const index = indexArtifact(loadWorkspace(workspace.root));
    return {
      workspace,
      index: { ...index, linesByPath: { 'spec.md': [OPERATION_LINE] } },
    };
  } catch (error) {
    workspace.remove();
    throw error;
  }
}

test('C002 normal: an operation-line citation is accepted by the detector', () => {
  const { workspace, index } = indexWithSource({
    operation: 'ProduceFact',
    line: 1,
    quote: OPERATION_LINE,
  });
  try {
    const result = collectCrossingContracts(index);
    assert.equal(
      result.findings.some((finding) => finding.checkId === 'S5.authored-source-missing'),
      false,
      JSON.stringify(result.findings),
    );
  } finally {
    workspace.remove();
  }
});

test('C002 error: a quote absent from the operation line is still reported', () => {
  const { workspace, index } = indexWithSource({
    operation: 'ProduceFact',
    line: 1,
    quote: 'a line the specification does not carry',
  });
  try {
    const result = collectCrossingContracts(index);
    assert.equal(
      result.findings.some((finding) => finding.checkId === 'S5.authored-source-missing'),
      true,
      JSON.stringify(result.findings),
    );
  } finally {
    workspace.remove();
  }
});
