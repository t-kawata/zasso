/**
 * Re-link the derived hash tree after an additive change.
 *
 * Only hashes that are pure functions of content are recomputed, through their
 * owner. Approval, attestation, closure and certificate hashes are never
 * recomputed; a content change forces REVIEW_REQUIRED.
 */

import { sha256Hex } from '../../workspacify-tree/lib/hash.mjs';
import { computeSelfHash } from '../../workspacify-tree/lib/render.mjs';

/** Recompute the manifest self-hash and record the parent lineage. */
export function relinkDerivedHashes({ manifest, previousManifestHash = null, changed = false }) {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  if (changed && !previousManifestHash) {
    throw new Error('LINEAGE_MISSING: parent_manifest_hash is required for an extension');
  }

  const next = structuredClone(manifest);
  if (changed) {
    next.extension_provenance = {
      ...(next.extension_provenance ?? {}),
      parent_manifest_hash: previousManifestHash,
    };
    if (next.semantic_review) {
      next.semantic_review = { ...next.semantic_review, status: 'REVIEW_REQUIRED' };
    }
  }
  next.integrity = { ...(next.integrity ?? {}), manifest_hash: '' };
  next.integrity.manifest_hash = computeSelfHash(next);

  return {
    manifest: next,
    approvalStatus: changed ? 'REVIEW_REQUIRED' : (next.semantic_review?.status ?? null),
    attestationTouched: false,
    lineage: { parentManifestHash: previousManifestHash },
  };
}

/**
 * Re-link the manifest after SYSTEM-DESIGN.md changed.
 *
 * The specification hash and the manifest self-hash are derived from content,
 * so they are recomputed here through their owners. Attestation and approval
 * bytes are never recomputed; a content change forces REVIEW_REQUIRED.
 *
 * [::TICKET::] PX-463 changes.
 */
export function relinkExtendedManifest(input = {}) {
  const {
    manifest,
    specBytes,
    previousManifestHash = null,
    changed = true,
    appliedRequest = null,
  } = input;
  if (changed && !previousManifestHash) {
    throw new Error('LINEAGE_MISSING: parent_manifest_hash is required for an extension');
  }
  const next = structuredClone(manifest);
  if (changed) {
    const specText = Buffer.from(specBytes).toString('utf8');
    next.input = {
      ...(next.input ?? {}),
      hash_algorithm: 'SHA-256',
      newline_normalization: 'LF',
      source_bytes: specBytes.byteLength,
      source_characters: [...specText].length,
      source_encoding: 'UTF-8',
      source_hash: sha256Hex(specBytes),
      source_lines: specText.split('\n').length,
      spec_path: 'SYSTEM-DESIGN.md',
    };
    const provenance = {
      ...(next.extension_provenance ?? {}),
      parent_manifest_hash: previousManifestHash,
    };
    const appliedRequests = [...(provenance.applied_requests ?? [])];
    if (appliedRequest && !appliedRequests.some((entry) => entry.request_id === appliedRequest.request_id)) {
      appliedRequests.push(appliedRequest);
    }
    provenance.applied_requests = appliedRequests;
    next.extension_provenance = provenance;
    next.semantic_review = {
      ...(next.semantic_review ?? {}),
      status: 'REVIEW_REQUIRED',
    };
  }
  next.integrity = { ...(next.integrity ?? {}), manifest_hash: '' };
  next.integrity.manifest_hash = computeSelfHash(next);

  return {
    manifest: next,
    approvalStatus: changed ? 'REVIEW_REQUIRED' : (next.semantic_review?.status ?? null),
    attestationTouched: false,
    lineage: { parentManifestHash: previousManifestHash },
  };
}
