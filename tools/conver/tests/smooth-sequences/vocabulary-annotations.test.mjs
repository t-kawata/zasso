// vocabulary-annotations.test.mjs — an authored vocabulary survives migration.
//
// The declaration may author the vocabulary; the detector validates the grounds it
// cites. Carrying the vocabulary into the v3 artifact keeps the declaration the single
// authored input instead of silently dropping it during migration.
// @verifies C002
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { migrateArtifactToV3 } from '../../.claude/scripts/smooth-sequences/lib/migrate-v3.mjs';
import { loadWorkspace } from '../../.claude/scripts/smooth-sequences/lib/workspace.mjs';
import {
  materializeSmoothWorkspace,
  minimalV2Artifact,
  minimalV3Artifact,
} from './helpers/workspace-fixture.mjs';

const AUTHORED_VOCABULARY = Object.freeze({
  terminalStatuses: ['done'],
  requiredInterfaces: [],
});

// [::TICKET::] PX-476 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-476) --for-spec --no-implementation-order`.
function migrationInput(workspace) {
  const loaded = loadWorkspace(workspace.root);
  return {
    artifact: loaded.artifact,
    treeManifest: loaded.treeManifest,
    allocateManifest: loaded.allocateManifest,
    packages: loaded.packages,
  };
}

test('C002 normal: a v2 migration carries the authored vocabulary', () => {
  const workspace = materializeSmoothWorkspace({ artifact: minimalV2Artifact() });
  try {
    const migrated = migrateArtifactToV3({
      ...migrationInput(workspace),
      annotations: { vocabulary: AUTHORED_VOCABULARY },
    });
    assert.deepEqual(migrated.vocabulary, AUTHORED_VOCABULARY);
  } finally {
    workspace.remove();
  }
});

test('C002 boundary: a v3 merge carries a vocabulary-only annotation', () => {
  const artifact = minimalV3Artifact();
  const workspace = materializeSmoothWorkspace({ artifact });
  try {
    const merged = migrateArtifactToV3({
      ...migrationInput(workspace),
      artifact,
      annotations: { vocabulary: AUTHORED_VOCABULARY },
    });
    assert.deepEqual(merged.vocabulary, AUTHORED_VOCABULARY);
  } finally {
    workspace.remove();
  }
});
