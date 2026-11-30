/**
 * Self-heal must not discard authored design judgement.
 *
 * A design evolution can move an edge between the permitted and forbidden sets,
 * which flips the one decision the graph permits. The alignment step may repair
 * that decision, but it must preserve the rationale, the alternatives and every
 * other field the AI authored; a candidate with no record yet receives a
 * provisional review the AI can replace.
 *
 * Absorbed from gaia PR #8 (2026-11-30), where the gate regenerated every review.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { alignReviewsToCandidates } from '../../../.claude/scripts/workspacify-tree/lib/dependency-review.mjs';

function authoredCandidates() {
  return [
    { id: 'review-000001', kind: 'unnecessary_serialization', packages: ['pkg-0001', 'pkg-0002'], edge_ref: 'pkg-0001->pkg-0002' },
    { id: 'review-000002', kind: 'forbidden_edge_alternative', packages: ['pkg-0002', 'pkg-0003'], edge_ref: 'pkg-0002->pkg-0003' },
  ];
}

function authoredReviews() {
  return [
    {
      candidate_id: 'review-000001',
      decision: 'keep',
      rationale: 'the authority package encodes the object the foundation validates',
      alternatives: ['merge the two packages', 'route the coupling through core composition'],
    },
    {
      candidate_id: 'review-000002',
      decision: 'replace_with_port',
      rationale: 'commerce must not read asset lineage directly',
      alternatives: ['introduce a port owned by commerce', 'record the residual'],
    },
  ];
}

test('a review whose decision the graph permits survives byte-for-byte', () => {
  const reviews = authoredReviews();

  const aligned = alignReviewsToCandidates({ candidates: authoredCandidates(), reviews });

  assert.deepEqual(aligned, reviews);
});

test('only a forbidden candidate recorded as keep is repaired, preserving its rationale', () => {
  const reviews = authoredReviews();
  reviews[1].decision = 'keep';

  const aligned = alignReviewsToCandidates({ candidates: authoredCandidates(), reviews });

  assert.equal(aligned[0].decision, 'keep');
  assert.equal(aligned[0].rationale, reviews[0].rationale);
  assert.equal(aligned[1].decision, 'replace_with_port');
  assert.match(aligned[1].rationale, /commerce must not read asset lineage directly/);
  assert.ok(aligned[1].alternatives.length > 0);
});

test('a candidate with no recorded review receives a provisional review', () => {
  const candidates = [
    ...authoredCandidates(),
    { id: 'review-000003', kind: 'forbidden_edge_alternative', packages: ['pkg-0004', 'pkg-0005'], edge_ref: 'pkg-0004->pkg-0005' },
  ];

  const aligned = alignReviewsToCandidates({ candidates, reviews: authoredReviews() });

  assert.equal(aligned.length, 3);
  assert.equal(aligned[2].candidate_id, 'review-000003');
  assert.equal(aligned[2].decision, 'replace_with_port');
  assert.ok(aligned[2].rationale.trim().length > 0);
  assert.ok(aligned[2].alternatives.length > 0);
});
