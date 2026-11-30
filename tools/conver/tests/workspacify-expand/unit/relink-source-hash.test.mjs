// @verifies C005
// @verifies C005/precondition
// @verifies C005/postcondition
// @verifies C005/invariant
// [::TICKET::] PX-463 changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sha256Hex } from '../../../.claude/scripts/workspacify-tree/lib/hash.mjs';
import { normalizeTextBytes } from '../../../.claude/scripts/workspacify-tree/lib/normalization.mjs';
import { computeSelfHash } from '../../../.claude/scripts/workspacify-tree/lib/render.mjs';
import { relinkExtendedManifest } from '../../../.claude/scripts/workspacify-expand/lib/relink.mjs';
import { makeManifest, makePackage, makeSpec } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function manifestWithApproval() {
  const manifest = makeManifest([makePackage('pkg-0001', 'demo-core', { path: 'crates/demo-core' })]);
  manifest.integrity.manifest_hash = computeSelfHash(manifest);
  manifest.semantic_review = { status: 'APPROVED', statement: 'old', approver: 'ai-session' };
  manifest.attestation = { sealed: 'never-touch' };
  return manifest;
}

test('C005 relink makes the edited specification hash authoritative', () => {
  const manifest = manifestWithApproval();
  const specBytes = normalizeTextBytes(Buffer.from(makeSpec())).bytes;
  const result = relinkExtendedManifest({
    manifest,
    specBytes,
    previousManifestHash: manifest.integrity.manifest_hash,
    changed: true,
    appliedRequest: { request_id: 'req-test-001', digest: 'digest-001' },
  });
  assert.equal(result.manifest.input.source_hash, sha256Hex(specBytes));
  assert.equal(result.manifest.input.source_bytes, specBytes.byteLength);
  assert.equal(result.manifest.input.source_lines, makeSpec().split('\n').length);
  assert.equal(result.manifest.integrity.manifest_hash, computeSelfHash(result.manifest));
});

test('C005 relink keeps attestation bytes and forces semantic review', () => {
  const manifest = manifestWithApproval();
  const result = relinkExtendedManifest({
    manifest,
    specBytes: normalizeTextBytes(Buffer.from(makeSpec())).bytes,
    previousManifestHash: manifest.integrity.manifest_hash,
    changed: true,
  });
  assert.deepEqual(result.manifest.attestation, { sealed: 'never-touch' });
  assert.equal(result.manifest.semantic_review.status, 'REVIEW_REQUIRED');
  assert.equal(result.attestationTouched, false);
  assert.equal(result.manifest.extension_provenance.parent_manifest_hash, manifest.integrity.manifest_hash);
});

test('C005 relink records the applied request for idempotency', () => {
  const manifest = manifestWithApproval();
  const result = relinkExtendedManifest({
    manifest,
    specBytes: normalizeTextBytes(Buffer.from(makeSpec())).bytes,
    previousManifestHash: manifest.integrity.manifest_hash,
    changed: true,
    appliedRequest: { request_id: 'req-test-001', digest: 'digest-001' },
  });
  assert.deepEqual(result.manifest.extension_provenance.applied_requests, [
    { request_id: 'req-test-001', digest: 'digest-001' },
  ]);
});

test('C005 lineage is mandatory for a changed manifest', () => {
  assert.throws(
    () => relinkExtendedManifest({
      manifest: manifestWithApproval(),
      specBytes: normalizeTextBytes(Buffer.from(makeSpec())).bytes,
      changed: true,
    }),
    /LINEAGE_MISSING/,
  );
});
