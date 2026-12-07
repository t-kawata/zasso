// @verifies C013
// schema.test.js — a candidate is created with status computed by the store, so
// validation must not require the caller to supply it. A supplied status is still
// checked against the closed set.
'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const { validateCandidate } = require('../../../scripts/pickup-conver-update-candidates/schema');

const WORKSPACE = '/tmp/pickup-schema-workspace';
const OPTIONS = {
  workspace: WORKSPACE,
  claudeDir: path.join(WORKSPACE, '.claude'),
};

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function candidate(overrides = {}) {
  return {
    location: { file: '.claude/scripts/x.js', hunkHeader: '@@ -1 +1 @@', lineStart: 1, lineEnd: 1 },
    changeType: 'modified',
    primaryCriterion: 'safety',
    generalization: 'direct',
    symptom: 'a symptom',
    remedy: 'a remedy',
    scope: 'a scope',
    risk: 'a risk',
    verification: 'node --test x',
    impact: 'low',
    confidence: 'high',
    riskLevel: 'low',
    evidence: {
      patch: 'diff --git a/x b/x',
      upstreamRef: 'origin/main',
      upstreamCommit: '0123456789abcdef',
      diffStat: 'x: +1 -0',
      extractCommand: 'git diff origin/main -- .claude/scripts/x.js',
      observedAt: '2026-01-01T00:00:00.000Z',
    },
    ...overrides,
  };
}

describe('candidate schema', () => {
  test('a candidate without status is valid because create computes it', () => {
    const result = validateCandidate(candidate(), OPTIONS);
    assert.strictEqual(result.ok, true, JSON.stringify(result.findings));
  });

  test('a supplied status must be one of the closed set', () => {
    const result = validateCandidate(candidate({ status: 'invented' }), OPTIONS);
    assert.strictEqual(result.ok, false);
    assert.ok(result.findings.some((finding) => finding.field === 'status'));
  });

  test('a supplied valid status is valid', () => {
    const result = validateCandidate(candidate({ status: 'accepted' }), OPTIONS);
    assert.strictEqual(result.ok, true, JSON.stringify(result.findings));
  });

  test('omitted optional fields take their create defaults', () => {
    const result = validateCandidate(candidate(), OPTIONS);
    assert.strictEqual(result.ok, true, JSON.stringify(result.findings));
  });

  test('a supplied secondaryCriteria must be an array of value categories', () => {
    const notArray = validateCandidate(candidate({ secondaryCriteria: 'safety' }), OPTIONS);
    assert.strictEqual(notArray.ok, false);
    assert.ok(notArray.findings.some((finding) => finding.field === 'secondaryCriteria'));

    const unknownValue = validateCandidate(candidate({ secondaryCriteria: ['invented'] }), OPTIONS);
    assert.strictEqual(unknownValue.ok, false);
    assert.ok(unknownValue.findings.some((finding) => finding.field === 'secondaryCriteria'));
  });
});
