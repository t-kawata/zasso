import { test } from 'node:test';
import assert from 'node:assert/strict';

import { computeSelfHash } from '../../../.claude/scripts/workspacify-tree/lib/render.mjs';
import { relinkDerivedHashes } from '../../../.claude/scripts/workspacify-expand/lib/relink.mjs';
import { makeManifest, completePackages } from '../helpers/fixtures.mjs';

test('C006 relink recomputes the derived manifest hash through its owner', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const manifest = makeManifest(completePackages());
  manifest.integrity.manifest_hash = computeSelfHash(manifest);
  const before = manifest.integrity.manifest_hash;
  manifest.workspace.packages.push({ ...completePackages()[0], id: 'pkg-0099', name: 'doors-extra' });
  const result = relinkDerivedHashes({ manifest, previousManifestHash: before, changed: true });
  assert.equal(result.manifest.integrity.manifest_hash, computeSelfHash(result.manifest));
  assert.equal(result.lineage.parentManifestHash, before);
  assert.equal(result.attestationTouched, false);
});

test('C006 a content change invalidates approval and never touches attestation', () => {
  const manifest = makeManifest(completePackages());
  manifest.semantic_review = { status: 'APPROVED', statement: 'old', approver: 'ai-session' };
  const result = relinkDerivedHashes({ manifest, previousManifestHash: 'old-hash', changed: true });
  assert.equal(result.approvalStatus, 'REVIEW_REQUIRED');
  assert.equal(result.manifest.semantic_review.status, 'REVIEW_REQUIRED');
  assert.equal(result.attestationTouched, false);
});

test('C006 lineage is mandatory for an extension', () => {
  const manifest = makeManifest(completePackages());
  assert.throws(
    () => relinkDerivedHashes({ manifest, changed: true }),
    /LINEAGE_MISSING/,
  );
});
